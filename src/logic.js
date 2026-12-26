export const HOUR = 3600000;

export const PRESETS = [
  { id: "us-east", label: "US East", short: "EST", offset: -5, zone: "America/New_York" },
  { id: "us-west", label: "US West", short: "PST", offset: -8, zone: "America/Los_Angeles" },
  { id: "uk", label: "UK", short: "GMT", offset: 0, zone: "Europe/London" },
  { id: "central-europe", label: "Central Europe", short: "CET", offset: 1, zone: "Europe/Berlin" },
];

export const CATEGORIES = {
  timezone: "Timestamps & timezone",
  language: "Language & spelling",
  code: "Code style (0.1.0)",
  patoshi: "Patoshi mining",
  timeline: "2008–2014 record",
};

export const PERIODS = {
  all: { label: "All years", test: () => true },
  early: { label: "2008–09", test: (t) => t < "2010" },
  late: { label: "2010", test: (t) => t >= "2010" },
};

const formatters = new Map();
function zoned(iso, zone) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", hour: "numeric", weekday: "short" });
    formatters.set(zone, f);
  }
  const parts = f.formatToParts(new Date(iso));
  const get = (type) => parts.find((p) => p.type === type).value;
  return { hour: Number(get("hour")) % 24, day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) };
}

// Local weekday (0 = Monday) and hour for a UTC timestamp, either at a fixed
// offset or following a named zone's daylight-saving rules.
export function localTime(iso, { offset = 0, zone = null } = {}) {
  if (zone) return zoned(iso, zone);
  const d = new Date(new Date(iso).getTime() + offset * HOUR);
  return { hour: d.getUTCHours(), day: (d.getUTCDay() + 6) % 7 };
}

export function distribution(messages, clock = {}) {
  const hours = Array(24).fill(0);
  const week = Array.from({ length: 7 }, () => Array(24).fill(0));
  const byHour = Array.from({ length: 24 }, () => []);
  for (const m of messages) {
    const { hour, day } = localTime(m.t, clock);
    hours[hour] += 1;
    week[day][hour] += 1;
    byHour[hour].push(m);
  }
  return { hours, week, byHour, total: messages.length };
}

// The stretch of `length` consecutive hours (wrapping past midnight) with the fewest messages.
export function quietWindow(hours, length = 6) {
  let best = null;
  for (let start = 0; start < 24; start += 1) {
    let count = 0;
    for (let i = 0; i < length; i += 1) count += hours[(start + i) % 24];
    if (!best || count < best.count) best = { start, end: (start + length) % 24, count, length };
  }
  return best;
}

export const inWindow = (hour, w) => (hour - w.start + 24) % 24 < w.length;
export const shiftHour = (hour, offset) => (((hour + offset) % 24) + 24) % 24;
export const hh = (hour) => `${String(hour).padStart(2, "0")}:00`;
export const offsetLabel = (offset) => (offset === 0 ? "UTC" : `UTC${offset > 0 ? "+" : "−"}${Math.abs(offset)}`);

export function filterClues(clues, { category = "all", suspect = "all", query = "" } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return clues.filter((c) => {
    if (category !== "all" && c.category !== category) return false;
    if (suspect !== "all" && !c.suspects.supports.includes(suspect) && !c.suspects.against.includes(suspect)) return false;
    const hay = [c.title, c.summary, c.quote, c.supports, c.contradicts, c.source.label, c.date].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export const ERAS = { all: "Everything", during: "2008–2011", after: "After 2011" };
export const TYPES = { all: "All kinds", message: "Messages", release: "Releases", research: "Research", media: "Press & film", court: "Court" };

export function filterTimeline(events, { era = "all", type = "all" } = {}) {
  return events
    .filter((e) => era === "all" || (era === "during" ? e.date < "2012" : e.date >= "2012"))
    .filter((e) => type === "all" || e.type === type)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function isHttps(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "new-clue";

export function validateSubmission(f) {
  const problems = [];
  if (f.type === "challenge" && !f.clue) problems.push("Pick the clue you are challenging.");
  if (f.title.trim().length < 4) problems.push("Add a short title.");
  if (f.summary.trim().length < 20) problems.push("Explain it in a sentence or two (20 characters or more).");
  if (f.type === "new" && !f.supports.trim()) problems.push("Say what it supports.");
  if (f.type === "new" && !f.contradicts.trim()) problems.push("Say what it does not prove, or what it cuts against.");
  if (!isHttps(f.url.trim())) problems.push("Link a primary source that starts with https://");
  return problems;
}

export function submissionJson(f) {
  const source = { label: new URL(f.url.trim()).hostname, url: f.url.trim() };
  if (f.type === "challenge") {
    return { title: f.title.trim(), summary: f.summary.trim(), ...(f.quote.trim() && { quote: f.quote.trim() }), source };
  }
  return {
    id: slug(f.title),
    category: f.category,
    title: f.title.trim(),
    date: new Date().toISOString().slice(0, 10),
    summary: f.summary.trim(),
    quoteKind: "quote",
    quote: f.quote.trim(),
    source,
    supports: f.supports.trim(),
    contradicts: f.contradicts.trim(),
    suspects: { supports: f.suspect ? [f.suspect] : [], against: [] },
  };
}

export const REPO = "https://github.com/beautyofhelin/satoshi-dossier";

export function issueUrl(f) {
  const challenge = f.type === "challenge";
  const params = new URLSearchParams({
    template: challenge ? "challenge-evidence.yml" : "new-clue.yml",
    title: `${challenge ? "Challenge" : "Clue"}: ${f.title.trim()}`,
  });
  const fields = challenge
    ? { clue: f.clue, summary: f.summary, quote: f.quote, source: f.url }
    : { category: f.category, suspect: f.suspect, summary: f.summary, quote: f.quote, supports: f.supports, contradicts: f.contradicts, source: f.url };
  for (const [key, value] of Object.entries(fields)) if (value.trim()) params.set(key, value.trim());
  return `${REPO}/issues/new?${params}`;
}
