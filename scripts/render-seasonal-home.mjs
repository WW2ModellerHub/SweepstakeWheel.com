import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export function featuredEvent(events, date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date).filter(p => p.type !== "literal").map(p => [p.type, Number(p.value)]));
  const today = parts.month * 100 + parts.day;
  const md = value => Number(value.replace("-", ""));
  return events.filter(e => e.promotion?.windows?.some(w => {
    if (w.years && !w.years.includes(parts.year)) return false;
    const start = md(w.start), end = md(w.end);
    return start <= end ? today >= start && today <= end : today >= start || today <= end;
  })).sort((a,b) => (b.promotion.priority || 0) - (a.promotion.priority || 0))[0];
}

export async function renderSeasonalHome() {
  const events = JSON.parse(await readFile("data/events.json", "utf8"));
  const event = featuredEvent(events);
  const escape = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const original = await readFile("index.html", "utf8");
  let html = original;
  const values = {
    homeHeroEyebrow: event ? `${event.emoji} ${event.promotion.label || "Featured now"}` : "Free sweepstake generator",
    homeHeroTitle: event?.headline || "Free sweepstake generator and random draw wheel",
    homeHeroIntro: event?.intro || "Choose an event, add names and create a free random draw. Print or download the results for your group."
  };
  for (const [id,value] of Object.entries(values)) {
    const pattern = new RegExp(`(<[^>]+id="${id}"[^>]*>)[\\s\\S]*?(</[^>]+>)`);
    if (!pattern.test(html)) throw new Error(`Missing homepage slot: ${id}`);
    html = html.replace(pattern, (_,open,close) => open + escape(value) + close);
  }
  html = html.replace(/<a class="btn btn-primary" id="homeHeroCta"[^>]*>[\s\S]*?<\/a>/, `<a class="btn btn-primary" id="homeHeroCta" href="${event ? `/${event.slug}/` : "#builder"}">${event ? `Open ${escape(event.shortName)}` : "Create a sweepstake"}</a>`);
  const trust = event?.mode === "secret-santa-draw"
    ? ["Free draw", "No self-matches", "Two draw modes", "No email required"]
    : ["Free draw", "Custom entries", "Large groups supported", "Free CSV download"];
  html = html.replace(/(<div class="trust-row" id="homeTrustRow">)[\s\S]*?(<\/div>)/, (_,open,close) => open + trust.map(t => `<span>✓ ${t}</span>`).join("") + close);
  if (html === original) return false;
  await writeFile("index.html", html);
  const sitemap = await readFile("sitemap.xml", "utf8");
  const date = new Intl.DateTimeFormat("en-CA", {timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  await writeFile("sitemap.xml", sitemap.replace(/(<loc>https:\/\/sweepstakewheel\.com\/<\/loc><lastmod>)[^<]+/, `$1${date}`));
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await renderSeasonalHome() ? "Seasonal homepage HTML updated." : "Seasonal homepage already current.");
}
