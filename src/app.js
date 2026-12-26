import {
  PRESETS, CATEGORIES, PERIODS, ERAS, TYPES, distribution, quietWindow, inWindow, shiftHour, hh, offsetLabel,
  filterClues, filterTimeline, validateSubmission, submissionJson, issueUrl,
} from "./logic.js";

const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c !== false && c != null));
  return node;
}
const link = (source, text = source.label) => el("a", { href: source.url, target: "_blank", rel: "noopener" }, text);
const longDate = (d) => {
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(d)) return d;
  const opts = { timeZone: "UTC", year: "numeric", month: "short", ...(d.length > 7 && { day: "numeric" }) };
  return new Intl.DateTimeFormat("en-GB", opts).format(new Date(d));
};

function chips(host, options, current, pick) {
  host.replaceChildren(...options.map(([value, label]) =>
    el("button", { type: "button", class: "chip", "data-value": value, "aria-pressed": String(value === current), onclick: () => pick(value) }, label)));
}

const load = async (name) => {
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.json();
};
const [corpus, clues, suspects, timeline] = await Promise.all(["corpus", "clues", "suspects", "timeline"].map(load));
const nameOf = Object.fromEntries(suspects.map((s) => [s.id, s.name]));

$("fact-messages").textContent = corpus.count;
$("fact-clues").textContent = clues.length;
$("fact-names").textContent = suspects.length;

/* Clock */
const clock = { offset: -5, preset: "us-east", dst: false, period: "all", hour: null, shown: 6 };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function renderClock() {
  const preset = PRESETS.find((p) => p.id === clock.preset);
  const zone = preset && clock.dst ? preset.zone : null;
  const messages = corpus.messages.filter((m) => PERIODS[clock.period].test(m.t));
  const data = distribution(messages, { offset: clock.offset, zone });
  const quiet = quietWindow(data.hours);
  const max = Math.max(...data.hours);
  const clockName = zone ? `${preset.label} time` : offsetLabel(clock.offset);

  $("offset").value = clock.offset;
  $("offset").setAttribute("aria-valuetext", offsetLabel(clock.offset));
  $("offset-label").textContent = zone ? `${preset.label} (with summer time)` : `${offsetLabel(clock.offset)}${preset ? ` · ${preset.short}` : ""}`;
  $("dst").disabled = !preset;
  $("dst").checked = clock.dst && Boolean(preset);
  $("dst-hint").hidden = Boolean(preset);
  chips($("presets"), PRESETS.map((p) => [p.id, `${p.label} ${p.short}`]), clock.preset, (id) => {
    clock.preset = id;
    clock.offset = PRESETS.find((p) => p.id === id).offset;
    renderClock();
  });
  chips($("periods"), Object.entries(PERIODS).map(([k, v]) => [k, v.label]), clock.period, (p) => { clock.period = p; renderClock(); });

  $("readout").replaceChildren(
    el("strong", {}, `${hh(quiet.start)}–${hh(quiet.end)}`),
    ` is the quietest stretch on a ${clockName} clock: ${quiet.count} of ${data.total} messages.`,
  );

  $("bars").replaceChildren(...data.hours.map((count, hour) =>
    el("button", {
      type: "button", class: `bar${inWindow(hour, quiet) ? " quiet" : ""}`, "data-hour": hour,
      "aria-pressed": String(clock.hour === hour), "aria-label": `${hh(hour)}, ${count} messages`, title: `${hh(hour)} · ${count} messages`,
      onclick: () => { clock.hour = hour; clock.shown = 6; renderClock(); $("bars").children[hour].focus(); },
    },
    el("span", { class: "fill", style: `height:${max ? (count / max) * 100 : 0}%` }),
    el("span", { class: "hour" }, String(hour).padStart(2, "0")))));

  const weekMax = Math.max(...data.week.flat());
  $("week").replaceChildren(...data.week.flatMap((row, day) => [
    el("span", { class: "day" }, DAYS[day]),
    ...row.map((n, hour) => el("span", { class: "cell", style: `--v:${weekMax ? n / weekMax : 0}`, title: `${DAYS[day]} ${hh(hour)} · ${n}` })),
  ]));

  // The quiet block found in UTC, restated on a handful of clocks.
  const utc = quietWindow(distribution(messages).hours);
  const others = [["US West", -8], ["US East", -5], ["UK", 0], ["Central Europe", 1], ["Japan", 9], ["Eastern Australia", 10]];
  $("zones").replaceChildren(...others.map(([label, offset]) =>
    el("li", {}, el("span", {}, `${label} (${offsetLabel(offset)})`), el("b", {}, `${hh(shiftHour(utc.start, offset))}–${hh(shiftHour(utc.end, offset))}`))));

  renderSamples(data, clockName);
}

function renderSamples(data, clockName) {
  const host = $("samples");
  if (clock.hour == null) {
    host.replaceChildren(el("p", { class: "hint" }, "Choose any hour above to read real messages sent then."));
    return;
  }
  const list = data.byHour[clock.hour];
  host.replaceChildren(
    el("h3", {}, `${list.length} message${list.length === 1 ? "" : "s"} in the ${hh(clock.hour)} hour (${clockName})`),
    el("ul", {}, list.slice(0, clock.shown).map((m) =>
      el("li", {},
        el("p", { class: "meta" }, `${longDate(m.t.slice(0, 10))} · ${m.t.slice(11, 16)} UTC · ${m.venue}`),
        el("p", { class: "subject" }, link({ url: m.url }, m.subject)),
        el("p", {}, m.snippet)))),
    list.length > clock.shown && el("button", { type: "button", class: "button", onclick: () => { clock.shown += 12; renderClock(); } }, `Show more (${list.length - clock.shown} left)`),
  );
}

$("offset").addEventListener("input", (e) => {
  clock.offset = Number(e.target.value);
  clock.preset = PRESETS.find((p) => p.offset === clock.offset)?.id ?? null;
  if (!clock.preset) clock.dst = false;
  renderClock();
});
$("dst").addEventListener("change", (e) => { clock.dst = e.target.checked; renderClock(); });

$("method-text").append(
  `${corpus.count} public messages (${corpus.emails} mailing-list e-mails and ${corpus.posts} forum posts) dated ${longDate(corpus.first.slice(0, 10))} to ${longDate(corpus.last.slice(0, 10))}, from the `,
  link({ url: corpus.dataset }, "open data set of the Satoshi Nakamoto Institute"),
  ". The one-line 2014 P2P Foundation reply is left out.",
);
const hits = (list) => list.length
  ? list.map((h, i) => el("a", { href: h.url, target: "_blank", rel: "noopener", "aria-label": `Message of ${h.date}` }, String(i + 1)))
  : "–";
$("tally").append(el("table", {},
  el("thead", {}, el("tr", {}, el("th", {}, "British"), el("th", {}, "Messages"), el("th", {}, "American"), el("th", {}, "Messages"))),
  el("tbody", {}, corpus.spelling.filter((s) => s.britishHits.length || s.americanHits.length).map((s) =>
    el("tr", {}, el("th", {}, s.british.replace("organis", "organis-")), el("td", {}, hits(s.britishHits)), el("th", {}, s.american.replace("organiz", "organiz-")), el("td", {}, hits(s.americanHits)))))));

/* Clues */
const board = { category: "all", suspect: "all", query: "" };

function clueCard(c, heading = "h3") {
  const who = [...c.suspects.supports.map((id) => [id, "points toward"]), ...c.suspects.against.map((id) => [id, "cuts against"])];
  return el("article", { class: "card", "data-category": c.category, id: c.id ? `clue-${c.id}` : null },
    el("p", { class: "meta" }, `${CATEGORIES[c.category]} · ${longDate(c.date)}`),
    el(heading, {}, c.title),
    el("p", {}, c.summary),
    c.quote && el("blockquote", { class: c.quoteKind === "code" ? "code" : c.quoteKind }, c.quote),
    el("dl", {},
      el("dt", {}, "Supports"), el("dd", {}, c.supports),
      el("dt", {}, "Does not show / cuts against"), el("dd", {}, c.contradicts)),
    who.length > 0 && el("p", { class: "tags" }, who.map(([id, how]) => el("span", { class: `tag ${how === "cuts against" ? "against" : ""}` }, `${how} ${nameOf[id]}`))),
    c.challenges?.length > 0 && el("div", { class: "challenges" }, el("h4", {}, "Challenges"), c.challenges.map((x) => el("p", {}, x.summary, " ", link(x.source)))),
    el("p", { class: "source" }, "Source: ", link(c.source)));
}

function renderClues() {
  chips($("categories"), [["all", "All"], ...Object.entries(CATEGORIES)], board.category, (v) => { board.category = v; renderClues(); });
  const found = filterClues(clues, board);
  $("clue-count").textContent = `Showing ${found.length} of ${clues.length} clues`;
  $("clue-list").replaceChildren(...(found.length ? found.map((c) => clueCard(c)) : [el("p", { class: "empty" }, "No clue matches. Try another word, or add the card yourself below.")]));
}
const nameOptions = (first) => [el("option", { value: first[0] }, first[1]), ...suspects.map((s) => el("option", { value: s.id }, s.name))];
$("clue-suspect").append(...nameOptions(["all", "Anyone"]));
$("clue-suspect").addEventListener("change", (e) => { board.suspect = e.target.value; renderClues(); });
$("search").addEventListener("input", (e) => { board.query = e.target.value; renderClues(); });

/* Names */
let open = null;
const badge = (s) => el("span", { class: `badge ${s.status}` }, s.status === "debunked" ? "Debunked in court · 2024 UK High Court" : "Unproven");
const points = (title, items, cls) => el("section", { class: cls }, el("h4", {}, title),
  el("ul", {}, items.map((i) => el("li", {}, i.text, " ", el("span", { class: "source" }, link(i.source))))));

function openDossier(id, focus = true) {
  open = id;
  const s = suspects.find((x) => x.id === id);
  const host = $("dossier");
  for (const b of $("suspect-list").children) b.setAttribute("aria-expanded", String(b.dataset.id === id));
  host.hidden = !s;
  if (!s) return;
  host.replaceChildren(
    el("button", { type: "button", class: "close", onclick: () => { const b = $("suspect-list").querySelector(`[data-id="${id}"]`); openDossier(null); b.focus(); } }, "Close"),
    badge(s),
    el("h3", {}, s.name),
    el("p", { class: "background" }, s.background),
    el("div", { class: "columns" }, points("Supporting clues", s.supporting, "for"), points("Contradicting evidence and alibis", s.contradicting, "against")),
    el("h4", {}, "Public statements and denials"),
    ...s.statements.map((q) => el("figure", {}, el("blockquote", {}, q.quote), el("figcaption", {}, `${q.context}. `, link(q.source)))),
    el("h4", {}, "Primary and further sources"),
    el("ul", { class: "sources" }, s.sources.map((x) => el("li", {}, link(x)))),
  );
  if (focus) { host.focus({ preventScroll: true }); host.scrollIntoView({ behavior: "smooth", block: "start" }); }
}

$("suspect-list").append(...suspects.map((s) =>
  el("button", { type: "button", class: `suspect ${s.status}`, "data-id": s.id, "aria-expanded": "false", "aria-controls": "dossier", onclick: () => openDossier(open === s.id ? null : s.id) },
    badge(s), el("span", { class: "name" }, s.name), el("span", { class: "tagline" }, s.tagline), el("span", { class: "more" }, "Open file →"))));

const ROWS = [["timezone", "Timezone fit"], ["code", "C++ and code fit"], ["crypto", "Cryptography background"], ["language", "Language fit"], ["alibi", "Key alibis and contradictions"]];
function renderCompare() {
  const [a, b] = [$("cmp-a").value, $("cmp-b").value].map((id) => suspects.find((s) => s.id === id));
  $("cmp-out").replaceChildren(el("table", { class: "cmp" },
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Question"), [a, b].map((s) => el("th", { scope: "col" }, s.name, badge(s))))),
    el("tbody", {}, ROWS.map(([key, label]) => el("tr", {}, el("th", { scope: "row" }, label), [a, b].map((s) => el("td", { "data-name": s.name }, s.compare[key])))))));
}
for (const [id, value] of [["cmp-a", "finney"], ["cmp-b", "back"]]) {
  $(id).append(...suspects.map((s) => el("option", { value: s.id }, s.name)));
  $(id).value = value;
  $(id).addEventListener("change", renderCompare);
}

/* Timeline */
const line = { era: "all", type: "all" };
function renderTimeline() {
  chips($("eras"), Object.entries(ERAS), line.era, (v) => { line.era = v; renderTimeline(); });
  chips($("types"), Object.entries(TYPES), line.type, (v) => { line.type = v; renderTimeline(); });
  const found = filterTimeline(timeline, line);
  $("time-count").textContent = `Showing ${found.length} of ${timeline.length} events`;
  $("event-list").replaceChildren(...(found.length ? found.map((e) =>
    el("li", { class: e.type },
      el("time", { datetime: e.date }, longDate(e.date)),
      el("div", {}, el("h3", {}, e.title), el("p", {}, e.text), el("p", { class: "source" }, link(e.source))))) : [el("li", { class: "empty" }, "Nothing of that kind in this period.")]));
}

/* Contribution builder */
const form = $("builder");
const field = (n) => form.elements.namedItem(n);
field("category").append(...Object.entries(CATEGORIES).map(([v, l]) => el("option", { value: v }, l)));
field("suspect").append(...nameOptions(["", "No one in particular"]));
field("clue").append(el("option", { value: "" }, "Choose a clue…"), ...clues.map((c) => el("option", { value: c.id }, c.title)));

const values = () => Object.fromEntries(["type", "clue", "category", "suspect", "title", "summary", "quote", "supports", "contradicts", "url"].map((n) => [n, field(n).value]));

function renderBuilder() {
  const f = values();
  const challenge = f.type === "challenge";
  for (const node of form.querySelectorAll("[data-only]")) node.hidden = node.dataset.only !== f.type;
  const problems = validateSubmission(f);
  const ready = problems.length === 0;
  const target = clues.find((c) => c.id === f.clue);

  $("preview").replaceChildren(el("article", { class: "card" },
    el("p", { class: "meta" }, challenge ? `Challenge to: ${target?.title ?? "…"}` : CATEGORIES[f.category]),
    el("h4", {}, f.title || "Your title"),
    el("p", {}, f.summary || "Your summary appears here."),
    f.quote && el("blockquote", {}, f.quote),
    !challenge && el("dl", {}, el("dt", {}, "Supports"), el("dd", {}, f.supports || "…"), el("dt", {}, "Does not show"), el("dd", {}, f.contradicts || "…")),
    el("p", { class: "source" }, "Source: ", f.url || "https://…")));
  $("problems").replaceChildren(...problems.map((p) => el("li", {}, p)));

  const issue = $("open-issue");
  issue.setAttribute("aria-disabled", String(!ready));
  if (ready) issue.href = issueUrl(f); else issue.removeAttribute("href");
  $("copy-json").disabled = !ready;
  $("copied").textContent = "";
  $("json-out").hidden = true;
}
form.addEventListener("input", renderBuilder);
form.addEventListener("submit", (e) => e.preventDefault());

$("copy-json").addEventListener("click", async () => {
  const f = values();
  const json = JSON.stringify(submissionJson(f), null, 2);
  const where = f.type === "challenge" ? `the "challenges" list of "${f.clue}" in data/clues.json` : "the list in data/clues.json";
  $("json-out").textContent = json;
  $("json-out").hidden = false;
  try {
    await navigator.clipboard.writeText(json);
    $("copied").textContent = `Copied. Paste it into ${where}.`;
  } catch {
    $("copied").textContent = `Select the text below and paste it into ${where}.`;
  }
});

renderClock();
renderClues();
renderCompare();
renderTimeline();
renderBuilder();
document.documentElement.dataset.ready = "true";
// The sections are filled after the data loads, so jump to a deep link again.
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
