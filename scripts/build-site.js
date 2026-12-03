#!/usr/bin/env node
/**
 * BuyCN spreadsheet SEO shell — static site builder.
 * Reads the newest data/clean-top-YYYYMMDD.csv snapshot plus:
 *   - data/title-en-overrides.json  (human-calibrated English titles for CN-only rows)
 *   - data/product-meta-YYYYMMDD.json (goods_id + first product image, read-only DB export)
 * Emits docs/ for GitHub Pages, docs/assets, docs/category/*, the Google Sheets feed,
 * robots.txt and sitemap.xml.
 *
 * Weekly refresh: node scripts/build-site.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'docs');
const BASE = 'https://buycn.com';
const PAGES = 'https://szgitneo.github.io/buycn-spreadsheet/';
const UTM = 'utm_source=github_pages&utm_medium=spreadsheet&utm_campaign=buycn-spreadsheet';
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRBqLigEfFnD8el6FYsG1MYsS061frl4J6Stc2imNQQGcd9cYNF6iUpD08TnzrnEeCeMHPsEYmCqDoM/pubhtml';
const TODAY = new Date().toISOString().slice(0, 10);

const pickNewest = (re, fallback) => {
  const hit = fs.readdirSync(DATA_DIR).filter(f => re.test(f)).sort();
  return path.join(DATA_DIR, hit.length ? hit[hit.length - 1] : fallback);
};
const CSV = pickNewest(/^clean-top-\d{8}\.csv$/, 'clean-top-20261203.csv');
const META = pickNewest(/^product-meta-\d{8}\.json$/, 'product-meta-20261203.json');

let OVERRIDES = {};
try {
  const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'title-en-overrides.json'), 'utf8'));
  delete raw._meta;
  OVERRIDES = raw;
} catch (e) { /* no override file — fall back to raw CSV titles */ }

// Ordered by specificity: precise categories first, generic "home" catch-all last.
// English-only keywords: every published title is now English.
const CATS = [
  { id: 'anime',    name: 'Anime / merch',        icon: '🎎', kw: ['anime', 'badge', 'blind box', 'collectible', 'otaku', 'figure', 'holographic', 'tin badge', 'enamel pin'] },
  { id: 'fitness',  name: 'Fitness',              icon: '🏋️', kw: ['yoga', 'fitness', 'dumbbell', 'gym', 'workout', 'abs', 'weights', 'exercise', 'toning'] },
  { id: 'beauty',   name: 'Beauty',               icon: '💄', kw: ['skincare', 'makeup', 'lipstick', 'foundation', 'nail', 'beauty', 'cosmetic', 'facial mask'] },
  { id: 'digital',  name: 'Digital accessories',  icon: '📱', kw: ['iphone', 'phone', 'huawei', 'magsafe', 'airtag', 'case for', 'earbud', 'charger', 'ring holder', 'camera', 'smartwatch', 'band 11', 'screen', 'usb'] },
  { id: 'drinkware',name: 'Drinkware & thermos',  icon: '🥤', kw: ['cup', 'bottle', 'thermos', 'tumbler', 'mug', 'water', 'tea', 'glass'] },
  { id: 'fashion',  name: 'Fashion & footwear',   icon: '👟', kw: ['sneaker', 'shoe', 'dress', 'jacket', 'sock', 'hat', 'sweater', 'vest', 'apparel', 'bag'] },
  { id: 'diy',      name: 'DIY & craft',          icon: '🧵', kw: ['diy', 'bracelet', 'bead', 'sticker', ' craft', 'jewelry', 'pendant', 'charm', 'keychain', 'cloisonne'] },
  { id: 'home',     name: 'Home & storage',       icon: '🏠', kw: ['storage', 'organizer', 'kitchen', ' box', 'shelf', 'tape', 'glove', 'cleaning', 'home', 'mobile', 'mount'] },
];

function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function money(n) { return '¥' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function sales(n) { return n >= 10000 ? (n/10000).toFixed(1) + 'K+' : String(n); }
function buyLink() { return BASE + '/?' + UTM; }

// Join product images by (sales, price, site) — stable across the DB export and the CSV snapshot.
const imageByKey = new Map();
try {
  JSON.parse(fs.readFileSync(META, 'utf8')).forEach(m => {
    let first = '';
    try { first = (JSON.parse(m.images || '[]')[0] || ''); } catch (e) {}
    if (first) imageByKey.set(`${m.sales}|${Number(m.price).toFixed(2)}|${m.site}`, BASE + first);
  });
} catch (e) { /* images optional */ }

function readRows() {
  return fs.readFileSync(CSV, 'utf8').trim().split('\n').slice(1).map(line => {
    const p = line.split(',');
    if (p.length < 5) return null;
    const rawTitle = p[1] || p[0] || '';
    const title = OVERRIDES[rawTitle] || p[0] || rawTitle;
    const price = parseFloat(p[2]);
    const salesN = parseInt(p[3], 10) || 0;
    const site = p[4] || '';
    return { en: title, title, price, sales: salesN, site, image: imageByKey.get(`${salesN}|${price.toFixed(2)}|${site}`) || '' };
  }).filter(r => r && r.title && r.price > 0);
}

function catOf(row) {
  const t = (row.title + ' ' + row.en).toLowerCase();
  for (const c of CATS) if (c.kw.some(k => t.includes(k))) return c;
  return CATS.find(c => c.id === 'home') || CATS[CATS.length - 1];
}

const css = `:root{--navy:#0b2545;--blue:#1652a1;--sky:#eaf2ff;--ink:#12212f;--mut:#5a6b7d;--line:#d9e3f0;--gold:#d99a2b}
*{box-sizing:border-box}body{margin:0;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",sans-serif;color:var(--ink);background:#f7f9fc}
a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
header{background:linear-gradient(135deg,var(--navy),var(--blue));color:#fff;padding:26px 0 22px}
header .brand{font-size:26px;font-weight:800;letter-spacing:-.4px}header .brand small{font-size:13px;font-weight:400;opacity:.8;margin-left:10px}
header p{margin:8px 0 0;opacity:.9;max-width:720px}.btn{display:inline-block;background:#fff;color:var(--navy)!important;padding:9px 18px;border-radius:6px;font-weight:700;margin-top:14px}
.btn:hover{background:var(--sky);text-decoration:none}.stats{display:flex;gap:26px;margin-top:16px;flex-wrap:wrap}
.stats div{font-size:13px;opacity:.9}.stats b{display:block;font-size:20px;opacity:1}
.cats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:26px 0}
.cat{background:#fff;border:1px solid var(--line);border-radius:9px;padding:15px;text-align:center;transition:.15s}
.cat:hover{border-color:var(--blue);box-shadow:0 4px 16px #1652a11a;transform:translateY(-2px);text-decoration:none}
.cat span{font-size:24px}.cat b{display:block;color:var(--navy);margin-top:6px;font-size:14px}
.cat i{font-style:normal;color:var(--mut);font-size:12px}
.bar{background:#fff;border:1px solid var(--line);border-radius:9px;padding:14px;margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
input,select{flex:1;min-width:180px;padding:10px 12px;border:1px solid var(--line);border-radius:6px;font-size:14px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:9px;overflow:hidden;box-shadow:0 2px 10px #0b25450a}
th,td{padding:11px 13px;text-align:left;border-bottom:1px solid #eef2f7;font-size:13px;vertical-align:middle}
th{background:var(--sky);color:var(--navy);font-size:12px;letter-spacing:.3px;text-transform:uppercase;cursor:pointer;user-select:none}
tr:hover td{background:#fafcff}.t{font-weight:600;color:var(--ink);max-width:430px}
.p{color:#c0392b;font-weight:700;white-space:nowrap}.s{color:var(--mut);white-space:nowrap}
.tag{background:var(--sky);color:var(--blue);padding:2px 8px;border-radius:20px;font-size:11px;font-weight:600}
.thumb{width:52px;height:52px;object-fit:cover;border-radius:6px;border:1px solid var(--line);background:#f2f5f9;display:block}
.buy{background:var(--blue);color:#fff;padding:5px 12px;border-radius:5px;font-size:12px;font-weight:600;white-space:nowrap}
.buy:hover{background:var(--navy);text-decoration:none}
.hero{display:grid;grid-template-columns:1.05fr .95fr;gap:22px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:18px;margin:24px 0;align-items:center}
.hero img{width:100%;height:320px;object-fit:cover;border-radius:9px;background:#f2f5f9}
.hero .pill{display:inline-block;background:#fff4dc;color:#8a5a00;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700;margin-bottom:8px}
.hero h2{font-size:22px;line-height:1.35;margin:0 0 10px;color:var(--navy)}
.hero .meta{color:var(--mut);font-size:13px}.hero .big{font-size:26px;color:#c0392b;font-weight:800;margin:12px 0}
.picks{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:0 0 26px}
.pick{background:#fff;border:1px solid var(--line);border-radius:9px;overflow:hidden;transition:.15s}
.pick:hover{border-color:var(--blue);box-shadow:0 6px 18px #1652a11a;transform:translateY(-2px)}
.pick img{width:100%;height:180px;object-fit:cover;background:#f2f5f9;display:block}
.pick .body{padding:11px 12px}.pick h3{font-size:12.5px;line-height:1.4;margin:0 0 8px;height:35px;overflow:hidden;color:var(--ink)}
.pick .row{display:flex;justify-content:space-between;align-items:center;font-size:12px}
.pick .row b{color:#c0392b;font-size:14px}.pick .row span{color:var(--mut)}
.pick .buy{margin-top:9px;display:block;text-align:center}
h2.sec{font-size:19px;margin:30px 0 12px;color:var(--navy)}
footer{margin:38px 0 20px;color:var(--mut);font-size:12px;text-align:center;line-height:1.9}
.note{background:#fff8e8;border-left:4px solid var(--gold);padding:10px 14px;border-radius:4px;font-size:13px;margin:16px 0}
.faq{background:#fff;border:1px solid var(--line);border-radius:9px;padding:6px 16px;margin-bottom:10px}
.faq details{border-bottom:1px solid #eef2f7;padding:10px 0}.faq details:last-child{border-bottom:0}
.faq summary{cursor:pointer;font-weight:600;color:var(--navy);font-size:14px}.faq p{margin:8px 0 2px;color:var(--mut);font-size:13px}
@media(max-width:860px){.hero{grid-template-columns:1fr}.hero img{height:240px}.picks{grid-template-columns:repeat(2,1fr)}.cats{grid-template-columns:repeat(2,1fr)}th:nth-child(3),td:nth-child(3),th:nth-child(4),td:nth-child(4){display:none}}
`;

const js = `
const q=document.getElementById('q'),f=document.getElementById('f'),tb=document.querySelector('tbody'),cnt=document.getElementById('cnt');
let rows=[...document.querySelectorAll('tbody tr')],sortAsc=false;
function render(){let n=0;const kw=(q?.value||'').trim().toLowerCase(),cat=f?.value||'';
 rows.forEach(r=>{const ok=(!kw||r.dataset.text.includes(kw))&&(!cat||r.dataset.cat===cat);r.style.display=ok?'':'none';if(ok)n++});
 if(cnt)cnt.textContent=n}
q?.addEventListener('input',render);f?.addEventListener('change',render);
document.querySelectorAll('th[data-sort]').forEach(th=>th.addEventListener('click',()=>{const k=th.dataset.sort;
 rows.sort((a,b)=>{const x=parseFloat(a.dataset[k]),y=parseFloat(b.dataset[k]);return sortAsc?x-y:y-x});sortAsc=!sortAsc;
 rows.forEach(r=>tb.appendChild(r));render()}));render();
`;

const FAQ = [
  { q: 'What is this spreadsheet?', a: 'A curated list of 26,201+ products from Taobao, Weidian, 1688 and Xianyu, updated weekly with real platform sales figures and product photos.' },
  { q: 'How do I order from the spreadsheet?', a: 'Sign up at BuyCN, pick any item in the list (or paste a Taobao / Weidian / 1688 / Xianyu link), and BuyCN purchases it, inspects it, stores it and ships it to you worldwide.' },
  { q: 'Does BuyCN inspect items before shipping?', a: 'Yes. Every item gets free QC photos before dispatch; you can also request ruler photos.' },
  { q: 'How long is free storage?', a: '60 days of free warehousing, so you can consolidate items from multiple sellers into one parcel.' },
  { q: 'Can I order items that are not listed?', a: 'Yes. Paste any China shopping-site link at checkout and BuyCN will buy it for you.' },
  { q: 'Is this an official BuyCN list?', a: 'Yes. Maintained by the BuyCN team from the live catalogue. Sales figures are recorded on the source marketplaces.' },
];

function jsonLd(rows, pageUrl, title, isHome, cat) {
  const itemList = {
    '@context': 'https://schema.org', '@type': 'ItemList',
    name: title, numberOfItems: rows.length, url: pageUrl,
    itemListElement: rows.slice(0, 20).map((r, i) => ({
      '@type': 'ListItem', position: i + 1, name: r.title,
      image: r.image || undefined,
      description: `${r.title} — ${money(r.price)}, ${sales(r.sales)} sold on ${r.site}. Buy via BuyCN with QC photos and worldwide shipping.`
    }))
  };
  const org = {
    '@context': 'https://schema.org', '@type': 'Organization',
    name: 'BuyCN', url: BASE, description: 'China shopping agent: purchase, QC, warehouse and worldwide consolidated shipping.'
  };
  const crumb = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'BuyCN spreadsheet', item: PAGES },
      ...(cat ? [{ '@type': 'ListItem', position: 2, name: cat.name, item: pageUrl }] : [])
    ]
  };
  const blocks = [itemList, org, crumb];
  if (isHome) blocks.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(f => ({
    '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a }
  })) });
  return blocks.map(b => '<script type="application/ld+json">' + JSON.stringify(b).replace(/</g, '\\u003c') + '</script>').join('\n');
}

function layout(title, body, desc, rows, path = '', cat = null) {
  const pageUrl = PAGES + path;
  const assetPrefix = path.includes('/') ? '../' : '';
  const cover = (rows[0] && rows[0].image) || '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(pageUrl)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="BuyCN spreadsheet">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(pageUrl)}">${cover ? `<meta property="og:image" content="${esc(cover)}">` : ''}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">${cover ? `<meta name="twitter:image" content="${esc(cover)}">` : ''}
<link rel="stylesheet" href="${assetPrefix}assets/style.css">
${jsonLd(rows, pageUrl, title, path === '', cat)}</head><body>
<header><div class="wrap"><div class="brand">buycn-spreadsheet <small>curated China finds · QC before shipping</small></div>
<p>26,201+ products from Taobao, Weidian, 1688 &amp; Xianyu — with QC photos, 60-day free warehousing and worldwide consolidated shipping. Browse the list, then order through BuyCN.</p>
<a class="btn" href="${buyLink()}">Sign up at BuyCN · welcome coupon pack →</a>
<p style="margin-top:8px;font-size:13px">Want a copy of the list? <a href="${SHEET_URL}" style="color:#fff;text-decoration:underline">Open the Google Sheet →</a></p>
<div class="stats"><div><b>26,201+</b>catalogue items</div><div><b>${rows.length}</b>top finds listed</div><div><b>60 days</b>free storage</div><div><b>Worldwide</b>DDP lines</div></div>
</div></header><main class="wrap">${body}</main>
<footer>Data snapshot ${TODAY.replace(/-/g, '').slice(0,4)}-${TODAY.slice(5,7)}-${TODAY.slice(8,10)} · sources: Taobao / Weidian / 1688 / Xianyu · sales figures as recorded on source marketplaces.<br>
Maintained by the BuyCN team · <a href="${buyLink()}">buycn.com</a> · <a href="${SHEET_URL}">Google Sheet copy</a></footer>
<script src="${assetPrefix}assets/js/app.js"></script></body></html>`;
}

function table(rows, imgCol) {
  const head = imgCol ? '<th>Photo</th>' : '';
  return `<table><thead><tr>${head}<th data-sort="sales">Item ↕</th><th data-sort="price">Price ↕</th><th>Sales</th><th>Source</th><th></th></tr></thead><tbody>` +
    rows.map(r => `<tr data-cat="${catOf(r).id}" data-price="${r.price}" data-sales="${r.sales}" data-text="${esc((r.title+' '+r.site).toLowerCase())}">
${imgCol ? `<td>${r.image ? `<img class="thumb" loading="lazy" src="${esc(r.image)}" alt="${esc(r.title)}">` : ''}</td>` : ''}
<td class="t">${esc(r.title)}</td><td class="p">${money(r.price)}</td><td class="s">${sales(r.sales)}</td>
<td><span class="tag">${esc(r.site)}</span></td><td><a class="buy" href="${buyLink()}">Buy on BuyCN</a></td></tr>`).join('') + `</tbody></table><p id="cnt" style="color:var(--mut);font-size:12px;margin-top:10px"></p>`;
}

function heroBlock(rows) {
  if (!rows.length || !rows[0].image) return '';
  const top = rows[0];
  const picks = rows.slice(1, 9).filter(r => r.image);
  return `<section class="hero">
<img src="${esc(top.image)}" alt="${esc(top.title)}" loading="eager">
<div><span class="pill">#1 bestseller · ${sales(top.sales)} sold</span>
<h2>${esc(top.title)}</h2>
<div class="meta">Source: ${esc(top.site)} · verified platform sales</div>
<div class="big">${money(top.price)}</div>
<a class="btn" href="${buyLink()}">Shop this find on BuyCN →</a></div>
</section>
<h2 class="sec">This week's photo picks</h2>
<div class="picks">${picks.map(r => `<a class="pick" href="${buyLink()}">
<img src="${esc(r.image)}" alt="${esc(r.title)}" loading="lazy">
<div class="body"><h3>${esc(r.title)}</h3><div class="row"><b>${money(r.price)}</b><span>${sales(r.sales)} sold · ${esc(r.site)}</span></div><span class="buy">Buy on BuyCN</span></div>
</a>`).join('')}</div>`;
}

const rows = readRows();
const activeCats = CATS.filter(c => rows.some(r => catOf(r).id === c.id));

// Regenerate the Google Sheets feed from the same snapshot (English titles, no images — Sheets stays a table).
const sheetHeader = 'Product,Price (CNY),Sales,Source,Buy on BuyCN\n';
const sheetsUtm = 'utm_source=google_sheets&utm_medium=spreadsheet&utm_campaign=buycn-spreadsheet';
const sheetRows = rows.map(r => `"${String(r.title).replace(/"/g, '""')}",${r.price},${r.sales},${r.site},"${BASE}/?${sheetsUtm}"`).join('\n');
fs.writeFileSync(path.join(ROOT, 'data', 'google-sheets-feed.csv'), sheetHeader + sheetRows + '\n', 'utf8');

fs.mkdirSync(path.join(OUT, 'assets', 'js'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'category'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'assets', 'style.css'), css, 'utf8');
fs.writeFileSync(path.join(OUT, 'assets', 'js', 'app.js'), js, 'utf8');

const catLinks = `<div class="cats">${activeCats.map(c => `<a class="cat" href="category/${c.id}.html"><span>${c.icon}</span><b>${c.name}</b><i>${rows.filter(r=>catOf(r).id===c.id).length} finds</i></a>`).join('')}</div>`;
const home = `${heroBlock(rows)}
<h2 class="sec">Browse by category</h2>${catLinks}
<div class="note">Every item is purchaseable through BuyCN — paste any Taobao / Weidian / 1688 / Xianyu link at checkout, or use the buttons below. New members get a welcome coupon pack.</div>
<div class="bar"><input id="q" placeholder="Search English product names…"><select id="f"><option value="">All categories</option>${activeCats.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
${table(rows, true)}
<h2 class="sec">How it works</h2><ol><li>Find an item above or paste any China shopping link into BuyCN.</li><li>We buy it, inspect it with free QC photos, and store it up to 60 days.</li><li>Consolidate your parcels and choose a worldwide DDP shipping line.</li></ol>
<h2 class="sec">Frequently asked questions</h2>
<div class="faq">${FAQ.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>`;
const homeTitle = 'BuyCN spreadsheet — 26,201+ curated Taobao / Weidian / 1688 finds';
fs.writeFileSync(path.join(OUT, 'index.html'), layout(homeTitle, home, 'BuyCN spreadsheet: 26,201+ curated finds from Taobao, Weidian, 1688 and Xianyu with product photos, QC photos, 60-day free storage and worldwide shipping.', rows), 'utf8');

activeCats.forEach(c => {
  const cr = rows.filter(r => catOf(r).id === c.id);
  const body = `<p><a href="../index.html">← All categories</a></p><h2 class="sec">${c.icon} ${c.name} <small style="font-size:13px;color:var(--mut)">(${cr.length} finds)</small></h2>
<div class="note">Buy ${c.name.toLowerCase()} from China with BuyCN — free QC photos, 60-day free warehousing, consolidated worldwide shipping.</div>
<div class="bar"><input id="q" placeholder="Search within ${c.name}…"></div>${table(cr, true)}`;
  const cTitle = `${c.name} spreadsheet — BuyCN`;
  fs.writeFileSync(path.join(OUT, 'category', c.id + '.html'), layout(cTitle, body, `BuyCN spreadsheet: ${cr.length} ${c.name.toLowerCase()} finds from Taobao, Weidian and 1688 with product photos, QC photos and worldwide shipping.`, cr, `category/${c.id}.html`, c), 'utf8');
});

// SEO surface: robots + sitemap. Sheets is deliberately excluded (Google-owned robots policy).
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${PAGES}sitemap.xml\n`, 'utf8');
const urls = ['', ...activeCats.map(c => `category/${c.id}.html`)].map((u, i) => `  <url>\n    <loc>${PAGES}${u}</loc>\n    <lastmod>${TODAY}</lastmod>\n    <changefreq>${i === 0 ? 'weekly' : 'monthly'}</changefreq>\n    <priority>${i === 0 ? '1.0' : '0.7'}</priority>\n  </url>`).join('\n');
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, 'utf8');

const cnLeft = rows.filter(r => /[\u4e00-\u9fff]/.test(r.title)).length;
console.log(`Built ${rows.length} rows → docs/index.html + ${activeCats.length} category pages`);
console.log(`CN titles left: ${cnLeft} · products with photos: ${rows.filter(r => r.image).length} · sitemap URLs: ${activeCats.length + 1}`);
