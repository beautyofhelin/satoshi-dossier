import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CATEGORIES, TYPES, PRESETS, distribution, quietWindow, inWindow, shiftHour, localTime,
  filterClues, filterTimeline, validateSubmission, submissionJson, issueUrl, isHttps,
} from "../src/logic.js";

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
const [corpus, clues, suspects, timeline] = ["corpus", "clues", "suspects", "timeline"].map(load);
const ids = suspects.map((s) => s.id);
const unique = (list) => assert.equal(new Set(list).size, list.length, "ids must be unique");
const filled = (object, keys, where) => {
  for (const key of keys) assert.ok(typeof object[key] === "string" && object[key].trim(), `${where}: "${key}" is missing`);
};
const source = (s, where) => {
  assert.ok(s, `${where}: source is missing`);
  filled(s, ["label", "url"], where);
  assert.ok(isHttps(s.url), `${where}: source must be an https:// link, got ${s.url}`);
};

test("every clue has the required fields and an https source", () => {
  unique(clues.map((c) => c.id));
  for (const c of clues) {
    filled(c, ["id", "title", "date", "summary", "quoteKind", "quote", "supports", "contradicts"], c.id);
    assert.ok(c.category in CATEGORIES, `${c.id}: unknown category`);
    assert.ok(["quote", "code", "data"].includes(c.quoteKind), `${c.id}: unknown quoteKind`);
    source(c.source, c.id);
    for (const id of [...c.suspects.supports, ...c.suspects.against]) assert.ok(ids.includes(id), `${c.id}: unknown name "${id}"`);
    for (const challenge of c.challenges ?? []) {
      filled(challenge, ["title", "summary"], `${c.id} challenge`);
      source(challenge.source, `${c.id} challenge`);
    }
  }
});

test("seven names, each with sources, and only the court-tested one marked debunked", () => {
  assert.deepEqual(ids, ["finney", "sassaman", "szabo", "back", "dai", "todd", "wright"]);
  for (const s of suspects) {
    filled(s, ["name", "tagline", "background"], s.id);
    assert.equal(s.status, s.id === "wright" ? "debunked" : "unproven");
    for (const list of [s.supporting, s.contradicting]) {
      assert.ok(list.length, `${s.id}: needs evidence on both sides`);
      for (const point of list) { filled(point, ["text"], s.id); source(point.source, s.id); }
    }
    for (const statement of s.statements) { filled(statement, ["quote", "context"], s.id); source(statement.source, s.id); }
    filled(s.compare, ["timezone", "code", "crypto", "language", "alibi"], `${s.id} compare`);
    assert.ok(s.sources.length);
    for (const item of s.sources) source(item, s.id);
  }
});

test("timeline entries are dated, typed, sourced and sortable", () => {
  unique(timeline.map((e) => e.id));
  for (const e of timeline) {
    filled(e, ["date", "title", "text", "type"], e.id);
    assert.match(e.date, /^\d{4}-\d{2}(-\d{2})?$/);
    assert.ok(e.type in TYPES, `${e.id}: unknown type`);
    source(e.source, e.id);
  }
  const sorted = filterTimeline(timeline).map((e) => e.date);
  assert.deepEqual(sorted, [...sorted].sort());
  const during = filterTimeline(timeline, { era: "during" });
  const after = filterTimeline(timeline, { era: "after" });
  assert.equal(during.length + after.length, timeline.length);
});

test("the corpus is internally consistent", () => {
  assert.equal(corpus.messages.length, corpus.count);
  assert.equal(corpus.emails + corpus.posts, corpus.count);
  assert.equal(corpus.messages[0].t, corpus.first);
  assert.equal(corpus.messages.at(-1).t, corpus.last);
  for (const m of corpus.messages) {
    assert.match(m.t, /^20(08|09|10)-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    assert.match(m.url, /^https?:\/\//);
    filled(m, ["subject", "snippet", "venue"], m.t);
  }
});

test("hour distributions add up to the corpus size on every clock", () => {
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const clocks = [...Array.from({ length: 11 }, (_, i) => ({ offset: i - 8 })), ...PRESETS.map((p) => ({ zone: p.zone }))];
  for (const clock of clocks) {
    const d = distribution(corpus.messages, clock);
    assert.equal(sum(d.hours), corpus.count);
    assert.equal(sum(d.week.flat()), corpus.count);
    assert.equal(sum(d.byHour.map((h) => h.length)), corpus.count);
  }
});

test("shifting the clock rotates the histogram exactly", () => {
  const utc = distribution(corpus.messages).hours;
  for (let offset = -8; offset <= 2; offset += 1) {
    const local = distribution(corpus.messages, { offset }).hours;
    for (let h = 0; h < 24; h += 1) assert.equal(local[shiftHour(h, offset)], utc[h]);
    assert.equal(quietWindow(local).count, quietWindow(utc).count);
    assert.equal(quietWindow(local).start, shiftHour(quietWindow(utc).start, offset));
  }
});

test("the quiet window quoted on the clue card matches the data", () => {
  const w = quietWindow(distribution(corpus.messages).hours);
  assert.deepEqual([w.start, w.end, w.count], [7, 13, 4]);
  const card = clues.find((c) => c.id === "quiet-hours");
  assert.ok(card.quote.startsWith(`${w.count} of ${corpus.count} `));
  assert.ok(inWindow(7, w) && inWindow(12, w) && !inWindow(13, w) && !inWindow(6, w));
});

test("the double-space card matches the data", () => {
  const { doubleSpace, singleSpace } = corpus.sentenceBreaks;
  const card = clues.find((c) => c.id === "double-space");
  assert.ok(card.quote.includes(doubleSpace.toLocaleString("en-US")) && card.quote.includes(String(singleSpace)));
});

test("daylight saving is applied only when a zone is named", () => {
  assert.deepEqual(localTime("2010-07-05T21:31:00Z", { offset: -5 }), { hour: 16, day: 0 });
  assert.equal(localTime("2010-07-05T21:31:00Z", { zone: "America/New_York" }).hour, 17);
  assert.equal(localTime("2010-01-05T21:31:00Z", { zone: "America/New_York" }).hour, 16);
});

test("clue filters combine category, name and search words", () => {
  assert.equal(filterClues(clues).length, clues.length);
  assert.ok(filterClues(clues, { category: "code" }).every((c) => c.category === "code"));
  assert.ok(filterClues(clues, { suspect: "finney" }).some((c) => c.id === "finney-race"));
  assert.equal(filterClues(clues, { query: "bloody hard" })[0].id, "bloody-hard");
  assert.equal(filterClues(clues, { query: "zzzz" }).length, 0);
});

test("the submission builder refuses weak entries and builds valid links", () => {
  const good = {
    type: "new", clue: "", category: "language", suspect: "back", title: "A new clue",
    summary: "A sentence long enough to explain it.", quote: "exact words", supports: "Something",
    contradicts: "Something else", url: "https://example.org/source",
  };
  assert.deepEqual(validateSubmission(good), []);
  assert.ok(validateSubmission({ ...good, url: "http://example.org" }).length);
  assert.ok(validateSubmission({ ...good, url: "javascript:alert(1)" }).length);
  assert.ok(validateSubmission({ ...good, type: "challenge" }).length, "a challenge needs a target");
  const card = submissionJson(good);
  assert.equal(card.id, "a-new-clue");
  assert.deepEqual(card.suspects.supports, ["back"]);
  const url = new URL(issueUrl(good));
  assert.equal(url.origin + url.pathname, "https://github.com/beautyofhelin/satoshi-dossier/issues/new");
  assert.equal(url.searchParams.get("template"), "new-clue.yml");
  assert.equal(url.searchParams.get("source"), good.url);
  const challenge = { ...good, type: "challenge", clue: "quiet-hours" };
  assert.equal(new URL(issueUrl(challenge)).searchParams.get("clue"), "quiet-hours");
});

test("issue forms have a field for everything the builder pre-fills", () => {
  for (const [type, file] of [["new", "new-clue.yml"], ["challenge", "challenge-evidence.yml"]]) {
    const yml = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${file}`, import.meta.url), "utf8");
    const f = { type, clue: "x", category: "code", suspect: "back", title: "t", summary: "s", quote: "q", supports: "a", contradicts: "b", url: "https://a.b" };
    for (const key of new URL(issueUrl(f)).searchParams.keys()) {
      if (key === "template" || key === "title") continue;
      assert.match(yml, new RegExp(`id: ${key}\\b`), `${file} lacks "${key}"`);
    }
  }
});
