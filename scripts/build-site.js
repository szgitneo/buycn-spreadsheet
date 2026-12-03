#!/usr/bin/env node
/**
 * BuyCN spreadsheet SEO shell — static site builder.
 * Reads data/clean-top-20261203.csv (live DB snapshot) and emits docs/ for GitHub Pages.
 * Reusable by the weekly refresh automation: node scripts/build-site.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
// Pick the newest clean-top-YYYYMMDD.csv snapshot so weekly refresh only needs to drop in a new file.
const snapshots = fs.readdirSync(DATA_DIR).filter(f => /^clean-top-\d{8}\.csv$/.test(f)).sort();
const CSV = path.join(DATA_DIR, snapshots.length ? snapshots[snapshots.length - 1] : 'clean-top-20261203.csv');
const OUT = path.join(ROOT, 'docs');
const BASE = 'https://buycn.com';
const UTM = 'utm_source=github_pages&utm_medium=spreadsheet&utm_campaign=buycn-spreadsheet';

// Ordered by specificity: precise categories first, generic "home" catch-all last.
const CATS = [
  { id: 'fitness', name: 'Fitness', icon: '🏋️', kw: ['瑜伽','健身','哑铃','运动','yoga','fitness','dumbbell'] },
  { id: 'beauty', name: 'Beauty', icon: '💄', kw: ['面膜','护肤','化妆','护手霜','美妆','mask','skincare','指甲','美甲','粉底','口红'] },
  { id: 'anime', name: 'Anime / merch', icon: '🎎', kw: ['吧唧','徽章','盲盒','动漫','badge','anime','公仔','手办','谷子','立牌'] },
  { id: 'digital', name: 'Digital accessories', icon: '📱', kw: ['手机','壳','耳机','充电','支架','数据线','电池','iphone','led','灯串','灯','表带','智能'] },
  { id: 'drinkware', name: 'Drinkware & thermos', icon: '🥤', kw: ['杯','壶','保温','瓶','thermos','bottle','茶'] },
  { id: 'fashion', name: 'Fashion & footwear', icon: '👟', kw: ['鞋','衣','裙','裤','外套','袜','帽','sneaker','dress','jacket','毛衣','包'] },
  { id: 'diy', name: 'DIY & craft', icon: '🧵', kw: ['diy','配件','珠','贴纸','辅料','材料','手工','吊坠','发圈','饰品','戒指','项链','挂件','钥匙扣'] },
  { id: 'home', name: 'Home & storage', icon: '🏠', kw: ['收纳','整理','家居','厨房','盒','架','storage','organizer','胶带','手套','袋','箱','清洁','家居'] },
];

function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function money(n) { return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 }); }
function sales(n) { return n >= 10000 ? (n/10000).toFixed(1) + 'K+' : String(n); }
function buyLink() { return BASE + '/?' + UTM; }

function readRows() {
  return fs.readFileSync(CSV, 'utf8').trim().split('\n').slice(1).map(line => {
    const p = line.split(',');
    if (p.length < 5) return null;
    return { en: p[0] || '', title: p[1] || p[0] || '', price: parseFloat(p[2]), sales: parseInt(p[3],10) || 0, site: p[4] || '' };
  }).filter(r => r && r.title && r.price > 0);
}

function catOf(row) {
  const t = (row.title + ' ' + row.en).toLowerCase();
  for (const c of CATS) if (c.kw.some(k => t.includes(k.toLowerCase()))) return c;
  return CATS.find(c => c.id === 'home') || CATS[CATS.length - 1];
}

const css = `:root{--navy:#0b2545;--blue:#1652a1;--sky:#eaf2ff;--ink:#12212f;--mut:#5a6b7d;--line:#d9e3f0;--gold:#d99a2b}
*{box-sizing:border-box}body{margin:0;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC",sans-serif;color:var(--ink);background:#f7f9fc}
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
th,td{padding:11px 13px;text-align:left;border-bottom:1px solid #eef2f7;font-size:13px}
th{background:var(--sky);color:var(--navy);font-size:12px;letter-spacing:.3px;text-transform:uppercase;cursor:pointer;user-select:none}
tr:hover td{background:#fafcff}.t{font-weight:600;color:var(--ink);max-width:430px}
.p{color:#c0392b;font-weight:700;white-space:nowrap}.s{color:var(--mut);white-space:nowrap}
.tag{background:var(--sky);color:var(--blue);padding:2px 8px;border-radius:20px;font-size:11px;font-weight:600}
.buy{background:var(--blue);color:#fff;padding:5px 12px;border-radius:5px;font-size:12px;font-weight:600;white-space:nowrap}
.buy:hover{background:var(--navy);text-decoration:none}footer{margin:38px 0 20px;color:var(--mut);font-size:12px;text-align:center;line-height:1.9}
.note{background:#fff8e8;border-left:4px solid var(--gold);padding:10px 14px;border-radius:4px;font-size:13px;margin:16px 0}
@media(max-width:700px){.cats{grid-template-columns:repeat(2,1fr)}th:nth-child(3),td:nth-child(3),th:nth-child(4),td:nth-child(4){display:none}}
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

function layout(title, body, desc, prefix = '') {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="stylesheet" href="${prefix}assets/style.css"></head><body>
<header><div class="wrap"><div class="brand">buycn-spreadsheet <small>curated China finds · QC before shipping</small></div>
<p>26,201+ products from Taobao, Weidian &amp; 1688 — with QC photos, 60-day free warehousing and worldwide consolidated shipping. Browse the list, then order through BuyCN.</p>
<a class="btn" href="${buyLink()}">Sign up at BuyCN · welcome coupon pack →</a>
<p style="margin-top:8px;font-size:13px">Want a copy of the list? <a href="https://docs.google.com/spreadsheets/d/e/2PACX-1vRBqLigEfFnD8el6FYsG1MYsS061frl4J6Stc2imNQQGcd9cYNF6iUpD08TnzrnEeCeMHPsEYmCqDoM/pubhtml" style="color:#fff;text-decoration:underline">Open the Google Sheet →</a></p>
<div class="stats"><div><b>26,201+</b>catalogue items</div><div><b>${readRows().length}</b>top finds listed</div><div><b>60 days</b>free storage</div><div><b>Worldwide</b>DDP lines</div></div>
</div></header><main class="wrap">${body}</main>
<footer>Data snapshot 2026-12-03 · sources: Taobao / Weidian / 1688 · sales figures as recorded on source marketplaces.<br>
Maintained by the BuyCN team · <a href="${buyLink()}">buycn.com</a></footer>
<script src="${prefix}assets/js/app.js"></script></body></html>`;
}

function table(rows) {
  return `<table><thead><tr><th data-sort="sales">Item ↕</th><th data-sort="price">Price ↕</th><th>Sales</th><th>Source</th><th></th></tr></thead><tbody>` +
    rows.map(r => `<tr data-cat="${catOf(r).id}" data-price="${r.price}" data-sales="${r.sales}" data-text="${esc((r.title+' '+r.en+' '+r.site).toLowerCase())}">
<td class="t">${esc(r.title)}</td><td class="p">${money(r.price)}</td><td class="s">${sales(r.sales)}</td>
<td><span class="tag">${esc(r.site)}</span></td><td><a class="buy" href="${buyLink()}">Buy on BuyCN</a></td></tr>`).join('') + `</tbody></table><p id="cnt" style="color:var(--mut);font-size:12px;margin-top:10px"></p>`;
}

const rows = readRows();

// Regenerate Google Sheets feed from the same snapshot so IMPORTDATA auto-refreshes on every push.
const sheetHeader = 'Product,Price (CNY),Sales,Source,Buy on BuyCN\n';
const sheetsUtm = 'utm_source=google_sheets&utm_medium=spreadsheet&utm_campaign=buycn-spreadsheet';
const sheetRows = rows.map(r => `"${String(r.title).replace(/"/g, '""')}",${r.price},${r.sales},${r.site},"${BASE}/?${sheetsUtm}"`).join('\n');
fs.writeFileSync(path.join(ROOT, 'data', 'google-sheets-feed.csv'), sheetHeader + sheetRows + '\n', 'utf8');

fs.mkdirSync(path.join(OUT, 'assets', 'js'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'category'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'assets', 'style.css'), css, 'utf8');
fs.writeFileSync(path.join(OUT, 'assets', 'js', 'app.js'), js, 'utf8');

const ACTIVE_CATS = CATS.filter(c => rows.some(r => catOf(r).id === c.id));
const catLinks = `<div class="cats">${ACTIVE_CATS.map(c => `<a class="cat" href="category/${c.id}.html"><span>${c.icon}</span><b>${c.name}</b><i>${rows.filter(r=>catOf(r).id===c.id).length} finds</i></a>`).join('')}</div>`;
const home = `<h2>Browse by category</h2>${catLinks}
<div class="note">Every item is purchaseable through BuyCN — paste any Taobao / Weidian / 1688 / Xianyu link at checkout, or use the buttons below. New members get a welcome coupon pack.</div>
<div class="bar"><input id="q" placeholder="Search products (Chinese keywords work)…"><select id="f"><option value="">All categories</option>${ACTIVE_CATS.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
${table(rows)}
<h2 style="margin-top:34px">How it works</h2><ol><li>Find an item above or paste any China shopping link into BuyCN.</li><li>We buy it, inspect it with free QC photos, and store it up to 60 days.</li><li>Consolidate your parcels and choose a worldwide DDP shipping line.</li></ol>`;
fs.writeFileSync(path.join(OUT, 'index.html'), layout('BuyCN spreadsheet — 26,201+ curated Taobao / Weidian / 1688 finds', home, 'BuyCN spreadsheet: 26,201+ curated finds from Taobao, Weidian and 1688 with QC photos, 60-day free storage and worldwide shipping.'), 'utf8');

ACTIVE_CATS.forEach(c => {
  const cr = rows.filter(r => catOf(r).id === c.id);
  const body = `<p><a href="../index.html">← All categories</a></p><h2>${c.icon} ${c.name} <small style="font-size:13px;color:var(--mut)">(${cr.length} finds)</small></h2>
<div class="note">Buy ${c.name.toLowerCase()} from China with BuyCN — free QC photos, 60-day free warehousing, consolidated worldwide shipping.</div>
<div class="bar"><input id="q" placeholder="Search within ${c.name}…"></div>${table(cr)}`;
  fs.writeFileSync(path.join(OUT, 'category', c.id + '.html'), layout(c.name + ' spreadsheet — BuyCN', body, `BuyCN spreadsheet: ${cr.length} ${c.name.toLowerCase()} finds from Taobao, Weidian and 1688 with QC photos and worldwide shipping.`, '../'), 'utf8');
});

console.log(`Built ${rows.length} rows → ${OUT}/index.html + ${CATS.length} category pages`);
