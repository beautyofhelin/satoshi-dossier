// Rebuilds data/corpus.json from the open data of the Satoshi Nakamoto Institute.
// Usage: node scripts/build-corpus.mjs
import { writeFileSync } from "node:fs";

const COMMIT = "3a32a35c1b56bc6792ad4d4099b331a4ad56bf39";
const BASE = `https://raw.githubusercontent.com/NakamotoInstitute/nakamotoinstitute.org/${COMMIT}/server/data`;
const get = async (name) => (await fetch(`${BASE}/${name}.json`)).json();

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–" };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== "#") return ENTITIES[e] ?? m;
  return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
});

// Forum posts quote other people. Drop every quote block, however deeply nested.
function ownForumText(html) {
  let depth = 0;
  let out = "";
  for (const part of html.split(/(<[^>]+>)/)) {
    if (part.startsWith("<")) {
      const open = /^<div\b/i.test(part);
      if (depth > 0) depth += open ? 1 : /^<\/div/i.test(part) ? -1 : 0;
      else if (open && /class="quote(header)?"/.test(part)) depth = 1;
      else if (/^<br/i.test(part)) out += "\n";
    } else if (depth === 0) out += part;
  }
  // Some posts also quote by hand with ">".
  return decode(out).replace(/\u00a0/g, " ").split("\n").filter((line) => !line.trimStart().startsWith(">")).join("\n");
}

// Some list archives wrap quoted lines in HTML, so strip that markup before
// looking for the ">" quote marker and the "… wrote:" lead-ins.
const ownEmailText = (text) => decode(text.replace(/<\/?(i|b|a|br|p|tt|pre)\b[^>]*>/gi, "")).split("\n")
  .filter((line) => !line.trimStart().startsWith(">") && !/ wrote:\s*$/.test(line))
  .join("\n")
  .split(/\n-{5,}\nThe Cryptography Mailing List/)[0];

const [emails, posts] = await Promise.all([get("emails"), get("forum_posts")]);
const all = [
  ...emails.filter((e) => e.sent_from === "Satoshi Nakamoto").map((e) => ({
    kind: "email", venue: e.source, date: e.date, subject: e.subject, url: e.url.replace("http://www.metzdowd", "https://www.metzdowd"), text: ownEmailText(e.text),
  })),
  ...posts.filter((p) => p.poster_name === "satoshi" || p.poster_name === "Satoshi Nakamoto").map((p) => ({
    kind: "post", venue: p.url.includes("p2pfoundation") ? "p2pfoundation" : "bitcointalk",
    date: p.date, subject: p.subject, url: p.url, text: ownForumText(p.text),
  })),
].sort((a, b) => a.date.localeCompare(b.date));

// The 2014 P2P Foundation reply is left out: it came three years after the last
// message and the account's integrity is disputed.
const messages = all.filter((m) => m.date < "2012");

const WORDS = [
  ["colour", "color"], ["grey", "gray"], ["favour", "favor"], ["neighbour", "neighbor"],
  ["cheque", "bank check"], ["defence", "defense"], ["maths", "math"], ["modernised", "modernized"],
  ["optimise", "optimize"], ["analyse", "analyze"], ["realise", "realize"], ["behaviour", "behavior"],
  ["labour", "labor"], ["organis", "organiz"],
];
const find = (word) => {
  if (word === "bank check") return [];
  const stem = word === "organis" || word === "organiz";
  const re = word === "math" ? /\bmath\b/i : new RegExp(`\\b${word}${stem ? "\\w*" : "(s|d)?\\b"}`, "i");
  return messages.filter((m) => re.test(m.text)).map((m) => ({ date: m.date.slice(0, 10), url: m.url }));
};
const spelling = WORDS.map(([british, american]) => ({
  british, american, britishHits: find(british), americanHits: find(american),
}));

let doubleSpace = 0;
let singleSpace = 0;
for (const m of messages) {
  doubleSpace += (m.text.match(/[a-z]\.  +(?=[A-Z])/g) ?? []).length;
  singleSpace += (m.text.match(/[a-z]\. (?=[A-Z])/g) ?? []).length;
}

const snippet = (text) => {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= 150) return flat;
  return flat.slice(0, flat.lastIndexOf(" ", 150)) + " …";
};

const corpus = {
  source: "https://satoshi.nakamotoinstitute.org/",
  dataset: `https://github.com/NakamotoInstitute/nakamotoinstitute.org/tree/${COMMIT}/server/data`,
  count: messages.length,
  emails: messages.filter((m) => m.kind === "email").length,
  posts: messages.filter((m) => m.kind === "post").length,
  first: messages[0].date,
  last: messages.at(-1).date,
  excluded: all.filter((m) => m.date >= "2012").map((m) => ({ date: m.date, url: m.url })),
  sentenceBreaks: { doubleSpace, singleSpace },
  spelling,
  messages: messages.map((m) => ({
    t: m.date, kind: m.kind, venue: m.venue, subject: m.subject, url: m.url, snippet: snippet(m.text),
  })),
};
writeFileSync(new URL("../data/corpus.json", import.meta.url), JSON.stringify(corpus, null, 1) + "\n");
console.log(`${corpus.count} messages, ${corpus.first} to ${corpus.last}`);
