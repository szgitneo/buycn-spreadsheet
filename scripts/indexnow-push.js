#!/usr/bin/env node
/**
 * IndexNow publisher — notifies Bing / Yandex / Seznam of changed URLs so they
 * crawl the GitHub Pages SEO shell without waiting for a scheduled discovery.
 * Google does not participate in IndexNow; GSC sitemap submission remains manual.
 *
 * Key file: docs/<KEY>.txt (published at site root, content = KEY).
 * Usage: node scripts/indexnow-push.js [--all]
 *   default: push homepage + category pages from sitemap.xml
 *   --all:   same (all sitemap URLs; kept for clarity)
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const HOST = 'szgitneo.github.io';
const BASE = `https://${HOST}/buycn-spreadsheet/`;

const keyFile = fs.readdirSync(DOCS).find(f => /^[0-9a-f]{32}\.txt$/i.test(f));
if (!keyFile) { console.error('IndexNow key file missing in docs/'); process.exit(1); }
const KEY = keyFile.replace(/\.txt$/, '');
const keyLocation = BASE + keyFile;

const sitemap = fs.readFileSync(path.join(DOCS, 'sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
if (!urls.length) { console.error('No URLs in sitemap.xml'); process.exit(1); }

const payload = JSON.stringify({ host: HOST, key: KEY, keyLocation, urlList: urls });
const args = ['-sS', '--max-time', '30', '-X', 'POST',
  '-H', 'Content-Type: application/json; charset=utf-8',
  '--data-binary', '@-', '-w', '\nHTTP_CODE:%{http_code}',
  'https://api.indexnow.org/indexnow'];
const out = cp.execFileSync('curl', args, { input: payload, encoding: 'utf8' });
const code = (out.match(/HTTP_CODE:(\d+)/) || [])[1] || '?';
console.log(`IndexNow: ${urls.length} URLs, key ${KEY.slice(0, 8)}…, keyLocation ${keyLocation}`);
console.log(`HTTP ${code} ${out.split('\n')[0]}`);
if (!['200', '202'].includes(code)) { console.error('IndexNow rejected the submission'); process.exit(1); }
