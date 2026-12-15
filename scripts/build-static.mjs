/* VISA WORLD — static SEO page generator (no dependencies).
 *
 * Reads the bundled visa dataset and generates:
 *   - public/passport/<slug>.html   one pre-rendered page per passport (199)
 *   - public/passports.html         crawlable hub directory of all passports
 *   - public/sitemap.xml            complete sitemap
 *   - public/robots.txt             robots file pointing at the sitemap
 *
 * Usage:
 *   node scripts/build-static.mjs
 *   SITE_URL="https://you.github.io/visaa/" node scripts/build-static.mjs
 *
 * Set your real URL once in public/site.json ("siteUrl") — used for
 * sitemap.xml, robots.txt and static canonical/OG tags. A runtime script
 * in ui.js also corrects canonical/OG automatically on any host.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pub = path.join(root, "public");

const siteConfig = JSON.parse(await fs.readFile(path.join(pub, "site.json"), "utf8"));
const siteUrl = (process.env.SITE_URL || siteConfig.siteUrl || "https://example.com/").replace(/\/?$/, "/");
const siteName = siteConfig.siteName || "VISA WORLD";
const year = new Date().getFullYear();

const { meta, rules } = JSON.parse(await fs.readFile(path.join(pub, "data/visa-rules.json"), "utf8"));
const countries = JSON.parse(await fs.readFile(path.join(pub, "data/countries.json"), "utf8"));
const datasetDate = meta.datasetDate || "2026-01-01";
const dataYear = new Date(datasetDate + "T00:00:00Z").getFullYear();

const slug = (name) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const flag = (code) => String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));

function classify(req) {
  if (req === null || req === undefined || req === "") return { key: "unknown", days: null };
  const value = String(req).trim();
  if (/^\d+$/.test(value)) return { key: "visa-free", days: parseInt(value, 10) };
  const map = {
    "visa free": "visa-free", "visa on arrival": "voa", "e-visa": "evisa",
    eta: "eta", "visa required": "required", "no admission": "no-admission", "-1": "home"
  };
  return { key: map[value] || "unknown", days: null };
}

const CAT_LABEL = {
  "visa-free": "Visa-free destinations",
  voa: "Visa on arrival",
  evisa: "eVisa destinations",
  eta: "eTA / electronic authorisation",
  required: "Visa required in advance",
  "no-admission": "No admission recorded",
  unknown: "No data"
};
const CAT_COLOR = { "visa-free": "#22c55e", voa: "#eab308", evisa: "#f97316", eta: "#fb923c", required: "#ef4444", "no-admission": "#9f1239", unknown: "#64748b" };

function statsFor(passport) {
  const stats = { "visa-free": 0, voa: 0, evisa: 0, eta: 0, required: 0, "no-admission": 0, unknown: 0, total: 0 };
  const row = rules[passport] || {};
  for (const dest of Object.keys(countries)) {
    if (dest === passport) continue;
    stats[classify(row[dest]).key]++;
    stats.total++;
  }
  return stats;
}

function destinationsFor(passport) {
  const row = rules[passport] || {};
  const groups = { "visa-free": [], voa: [], evisa: [], eta: [], required: [], "no-admission": [], unknown: [] };
  for (const [dest, raw] of Object.entries(row)) {
    if (dest === passport) continue;
    const info = classify(raw);
    groups[info.key].push({ code: dest, name: countries[dest] ? countries[dest].name : dest, days: info.days });
  }
  groups["visa-free"].sort((a, b) => (b.days || 0) - (a.days || 0) || a.name.localeCompare(b.name));
  for (const key of ["voa", "evisa", "eta", "required", "no-admission", "unknown"]) {
    groups[key].sort((a, b) => a.name.localeCompare(b.name));
  }
  return groups;
}

const rankings = Object.keys(rules).map((code) => {
  const s = statsFor(code);
  return { code, name: countries[code] ? countries[code].name : code, vf: s["visa-free"], voa: s.voa, score: s["visa-free"] + s.voa };
}).sort((a, b) => b.score - a.score || b.vf - a.vf || a.name.localeCompare(b.name));
rankings.forEach((row, index) => { row.rank = index + 1; });

function seoHead({ title, description, path, ogImage }) {
  const canonical = siteUrl + path.replace(/^\//, "");
  const ogImg = siteUrl + "assets/og-image.jpg";
  return `<meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(siteName)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${esc(ogImg)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="theme-color" content="#04060d">
  <script>window.VW_BASE = /\\/passport\\//.test(location.pathname) ? ".." : ".";</script>
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="../assets/css/styles.css">`;
}

function pageShell({ head, body, scripts }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${head}
</head>
<body>
  ${body}
  ${scripts}
</body>
</html>
`;
}

const CORE_SCRIPTS = `<script src="../assets/js/config.js"></script>
  <script src="../assets/js/data.js"></script>
  <script src="../assets/js/affiliates.js"></script>
  <script src="../assets/js/ui.js"></script>
  <script src="../assets/js/passport-page.js"></script>`;

function destList(items, withDays) {
  if (!items.length) return '<p class="dest-empty">None recorded in the current dataset.</p>';
  return '<ul class="dest-list">' + items.map((d) =>
    `<li><span class="flag">${flag(d.code)}</span><span class="dest-name">${esc(d.name)}</span>` +
    (withDays && d.days ? `<span class="dest-days">${d.days} days</span>` : "") + "</li>"
  ).join("") + "</ul>";
}

function buildPassportPage(code) {
  const country = countries[code];
  const name = country ? country.name : code;
  const slugName = slug(name);
  const stats = statsFor(code);
  const groups = destinationsFor(code);
  const rank = rankings.find((r) => r.code === code);
  const topVisaFree = groups["visa-free"].slice(0, 8);
  const vfList = groups["visa-free"].map((d) => d.name + (d.days ? ` (${d.days} days)` : "")).join(", ");
  const title = `${name} Passport Visa-Free Countries ${dataYear} — ${siteName}`;
  const description = `${name} passport holders get visa-free access to ${stats["visa-free"]} countries and visa on arrival in ${stats.voa} more (${stats["visa-free"] + stats.voa} total). See eVisa, eTA and visa-required destinations, stay limits and updates — VISA WORLD, data updated ${datasetDate}.`;
  const pagePath = `passport/${slugName}.html`;
  const globeUrl = `../index.html?passport=${code}`;

  const faqs = [
    [`How many countries can I visit visa-free with a ${name} passport?`,
      `According to the current open dataset (updated ${datasetDate}), a ${name} passport allows visa-free entry to ${stats["visa-free"]} destinations. With visa on arrival, that rises to ${stats["visa-free"] + stats.voa} accessible destinations without obtaining a visa in advance. Global rank: #${rank ? rank.rank : "n/a"} of ${rankings.length} passports.`],
    [`What is the difference between visa-free, visa on arrival, eVisa and eTA for ${name} travellers?`,
      "Visa-free means no visa is needed for the recorded stay. Visa on arrival is issued at the border. An eVisa must be approved online before travel; an eTA is a lighter electronic travel authorisation. eVisas and eTAs are counted separately and are not included in the visa-free total."],
    [`How long can I stay in visa-free countries with a ${name} passport?`,
      `Permitted stays vary by destination. The longest recorded visa-free allowances include: ${topVisaFree.map((d) => `${d.name} (${d.days ? d.days + " days" : "unlimited/not specified"})`).join(", ") || "none recorded"}. The full list with day counts is below.`],
    [`Do I need my passport to be valid for six months to enter these countries?`,
      "Passport-validity rules are not encoded in this dataset and are marked as not verified. Many destinations require validity beyond the planned stay — always confirm with the destination's official immigration site before travelling."],
    [`How up to date is the visa information for the ${name} passport?`,
      `The rule matrix was last updated on ${datasetDate} (open dataset, synced ${meta.retrievedAt}). Rules not individually verified are labelled as such. See the Visa Updates page for sourced policy changes.`],
    [`Is this official travel advice?`,
      "No. VISA WORLD provides general information from an open, sourced dataset — not legal or immigration advice. Border officials make the final admission decision; verify with official government sources before booking."]
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))
  };

  const body = `<main class="container">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="../index.html">Home</a> <span>›</span> <a href="../passports.html">Passports</a> <span>›</span> <span>${esc(name)}</span></nav>
    <section class="pp-hero glass">
      <p class="eyebrow">Passport guide · data updated ${datasetDate}</p>
      <h1>${flag(code)} ${esc(name)} Passport: Visa-Free Countries ${dataYear}</h1>
      <p class="pp-intro">A ${esc(name)} passport ranks <strong>#${rank ? rank.rank : "—"} of ${rankings.length}</strong> globally, with <strong>${stats["visa-free"]} visa-free destinations</strong> and <strong>${stats.voa} visa-on-arrival destinations</strong> — <strong>${stats["visa-free"] + stats.voa} accessible without a visa in advance</strong>. Browse the full breakdown below, or open the interactive 3D globe.</p>
      <div class="pp-actions">
        <a class="btn btn-gold" href="${globeUrl}">🌍 Explore on the interactive globe</a>
        <a class="btn btn-ghost" href="../explore.html">Browse all destinations</a>
        <a class="btn btn-ghost" href="../rankings.html">Compare passports</a>
      </div>
      <div class="pp-stats">
        <div class="stat-card" style="--accent:#22c55e"><span class="stat-icon">✦</span><strong class="stat-value">${stats["visa-free"]}</strong><span class="stat-label">Visa-free</span></div>
        <div class="stat-card" style="--accent:#eab308"><span class="stat-icon">⌖</span><strong class="stat-value">${stats.voa}</strong><span class="stat-label">Visa on arrival</span></div>
        <div class="stat-card" style="--accent:#f97316"><span class="stat-icon">↗</span><strong class="stat-value">${stats.evisa}</strong><span class="stat-label">eVisa</span></div>
        <div class="stat-card" style="--accent:#fb923c"><span class="stat-icon">ϟ</span><strong class="stat-value">${stats.eta}</strong><span class="stat-label">eTA</span></div>
        <div class="stat-card" style="--accent:#ef4444"><span class="stat-icon">▣</span><strong class="stat-value">${stats.required}</strong><span class="stat-label">Visa required</span></div>
        <div class="stat-card" style="--accent:#60a5fa"><span class="stat-icon">◎</span><strong class="stat-value">${stats.total}</strong><span class="stat-label">Total destinations</span></div>
      </div>
      <div class="globe-legend" style="position:static;margin-top:16px;pointer-events:none">
        <span class="legend-item"><i class="legend-dot" style="--c:#22c55e"></i>Visa-free</span>
        <span class="legend-item"><i class="legend-dot" style="--c:#eab308"></i>Visa on arrival</span>
        <span class="legend-item"><i class="legend-dot" style="--c:#f97316"></i>eVisa</span>
        <span class="legend-item"><i class="legend-dot" style="--c:#fb923c"></i>eTA</span>
        <span class="legend-item"><i class="legend-dot" style="--c:#ef4444"></i>Visa required</span>
      </div>
    </section>

    <!-- AdSense slot: remove 'hidden' and paste your ad code here -->
    <div class="ad-slot" data-ad="passport-top" hidden></div>

    <!-- Travel Essentials affiliate card (rendered at runtime from affiliates.json) -->
    <section class="pp-section" data-affiliates></section>

    <section class="pp-section">
      <h2>Visa-free destinations for ${esc(name)} passport holders (${stats["visa-free"]})</h2>
      <p class="pp-note">Longest recorded stays first. Day counts come from the open dataset; “visa-free” without a number means the stay length is not encoded.</p>
      ${destList(groups["visa-free"], true)}
    </section>

    <div class="pp-columns">
      <section class="pp-section"><h2>${esc(CAT_LABEL.voa)} (${stats.voa})</h2>${destList(groups.voa, false)}</section>
      <section class="pp-section"><h2>${esc(CAT_LABEL.evisa)} (${stats.evisa})</h2>${destList(groups.evisa, false)}</section>
      <section class="pp-section"><h2>${esc(CAT_LABEL.eta)} (${stats.eta})</h2>${destList(groups.eta, false)}</section>
      <section class="pp-section"><h2>${esc(CAT_LABEL.required)} (${stats.required})</h2>${destList(groups.required, false)}</section>
    </div>
    ${stats["no-admission"] ? `<section class="pp-section"><h2>${esc(CAT_LABEL["no-admission"])} (${stats["no-admission"]})</h2>${destList(groups["no-admission"], false)}</section>` : ""}

    <section class="pp-section glass pp-related">
      <h2>Compare other passports</h2>
      <p class="pp-note">Top-ranked passports by destinations accessible without a visa in advance:</p>
      <div class="related-grid">
        ${rankings.slice(0, 12).map((r) => `<a class="related-card" href="${slug(r.name)}.html"><span class="flag">${flag(r.code)}</span><span><strong>${esc(r.name)}</strong><small>#${r.rank} · ${r.score} destinations</small></span></a>`).join("")}
      </div>
      <p><a href="../rankings.html">See the full passport ranking →</a></p>
    </section>

    <!-- AdSense slot: remove 'hidden' and paste your ad code here -->
    <div class="ad-slot" data-ad="passport-mid" hidden></div>

    <section class="pp-section pp-faq">
      <h2>Frequently asked questions about the ${esc(name)} passport</h2>
      ${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n      ")}
    </section>

    <section class="pp-section glass pp-source">
      <h2>Data source & verification</h2>
      <p>Figures on this page are calculated from the open Passport Index dataset (community-maintained fork with documented official-source corrections), matrix updated <strong>${datasetDate}</strong>, bundled <strong>${meta.retrievedAt}</strong>. Source: <a href="${esc(meta.sourceUrl)}" rel="nofollow">${esc(meta.sourceUrl)}</a> · Original data: <a href="${esc(meta.originalSource)}" rel="nofollow">passportindex.org</a>.</p>
      <p>Rules are <strong>not individually verified</strong> unless explicitly stated — passport-validity requirements, document checklists and fees are not encoded in the dataset. Always confirm with the destination's <a href="../about.html">official immigration portal</a> before travel. Policy changes are logged on the <a href="../updates.html">Visa Updates</a> page.</p>
      <p class="microcopy">Not legal or immigration advice. Border officials make the final admission decision.</p>
    </section>
  </main>`;

  const head = seoHead({ title, description, path: pagePath }) +
    `\n  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n  <script>window.VW_PAGE_PASSPORT = "${code}";</script>`;

  return pageShell({ head, body, scripts: CORE_SCRIPTS });
}

async function buildPassportsHub() {
  const title = `All Passports — Visa-Free Rankings & Guides ${dataYear} — ${siteName}`;
  const description = `Browse visa guides for all ${rankings.length} passports: visa-free country counts, visa-on-arrival, eVisa and eTA destinations, stay limits and rankings. Data updated ${datasetDate}.`;
  const head = seoHead({ title, description, path: "passports.html" }).replaceAll('href="../', 'href="').replaceAll('src="../', 'src="');
  const hubScripts = `<script src="assets/js/config.js"></script>
  <script src="assets/js/data.js"></script>
  <script src="assets/js/affiliates.js"></script>
  <script src="assets/js/.js"></script>
  <script src="assets/js/data.js"></script>
  <script src="assets/js/ui.js"></script>
  <script>document.addEventListener("DOMContentLoaded", function () { UI.mount("passports"); });</script>`;
  const body = `<main class="container">
    <header class="page-head">
      <p class="eyebrow">Passport directory</p>
      <h1>Browse all passports</h1>
      <p>Every nationality in the visa database with its own SEO-friendly guide page: visa-free counts, visa on arrival, eVisa/eTA lists and stay limits. Sorted by global access rank.</p>
    </header>
    <div class="directory-grid directory-grid-page glass">
      ${rankings.map((r) => `<a class="related-card" href="passport/${slug(r.name)}.html"><span class="flag">${flag(r.code)}</span><span><strong>${esc(r.name)}</strong><small>#${r.rank} · ${r.vf} visa-free + ${r.voa} on arrival</small></span></a>`).join("\n      ")}
    </div>
    <p class="microcopy" style="margin:14px 3px 60px">Rank = visa-free destinations + visa-on-arrival destinations, calculated from the rule matrix updated ${datasetDate}. <a href="rankings.html">Full rankings page →</a></p>
  </main>
  <script src="assets/js/config.js"></script>
  <script src="assets/js/data.js"></script>
  <script src="assets/js/ui.js"></script>
  <script>document.addEventListener("DOMContentLoaded", function () { UI.mount("passports"); });</script>`;
  await fs.writeFile(path.join(pub, "passports.html"), pageShell({ head, body, scripts: "" }).replace("</body>", body + "\n</body>"));
}

async function buildSitemapAndRobots() {
  const lastmod = (meta.retrievedAt || datasetDate).slice(0, 10);
  const pages = ["", "explore.html", "rankings.html", "updates.html", "about.html", "passports.html"];
  const urls = pages.map((p) => `  <url><loc>${esc(siteUrl + p)}</loc><lastmod>${lastmod}</lastmod><changefreq>${p === "" ? "weekly" : "monthly"}</changefreq></url>`);
  for (const code of Object.keys(countries)) {
    urls.push(`  <url><loc>${esc(siteUrl + "passport/" + slug(countries[code].name) + ".html")}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq></url>`);
  }
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  await fs.writeFile(path.join(pub, "sitemap.xml"), sitemap);
  const robots = `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`;
  await fs.writeFile(path.join(pub, "robots.txt"), robots);
  return urls.length;
}

async function main() {
  await fs.mkdir(path.join(pub, "passport"), { recursive: true });
  let count = 0;
  for (const code of Object.keys(countries)) {
    const file = path.join(pub, "passport", slug(countries[code].name) + ".html");
    await fs.writeFile(file, buildPassportPage(code));
    count++;
  }
  await buildPassportsHub();
  const urlCount = await buildSitemapAndRobots();
  console.log(`Generated ${count} passport pages, passports.html, sitemap.xml (${urlCount} URLs), robots.txt`);
  console.log(`siteUrl used: ${siteUrl}`);
}

main().catch((error) => { console.error(error); process.exit(1); });