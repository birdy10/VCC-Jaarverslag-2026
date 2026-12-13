// Local check of the tracker Worker: a D1 stand-in on node:sqlite (in memory), simulated visits, owner gate, stats.
//   node tracker/test.mjs            run the checks
//   node tracker/test.mjs --serve    also serve the dashboard with the test data on http://localhost:8788/dash
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import assert from 'node:assert/strict';
import { build } from './deploy.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
await build();
const W = (await import(pathToFileURL(path.join(DIR, 'dist', 'worker.js')) + '?' + Date.now())).default;

// D1 subset: prepare().bind().run/all/first, batch
const sql = new DatabaseSync(':memory:');
const stmt = (q, args = []) => ({
  bind: (...a) => stmt(q, a),
  run: async () => (sql.prepare(q).run(...args), { success: true }),
  all: async () => ({ results: sql.prepare(q).all(...args).map(r => ({ ...r })) }),
  first: async () => { const r = sql.prepare(q).get(...args); return r ? { ...r } : null; },
});
const env = { DB: { prepare: q => stmt(q), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } } };
const ctx = { waitUntil: p => p };

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  wabot: 'WhatsApp/2.23.20.0 A',
};
const req = (p, { ip = '203.0.113.5', ua = UA.win, body, cf = { country: 'NL', timezone: 'Europe/Amsterdam', asOrganization: 'Ziggo B.V.' }, method } = {}) => {
  const r = new Request('https://vcc-stats.test.workers.dev' + p, { method: method || (body ? 'POST' : 'GET'), body: body && JSON.stringify(body), headers: { 'cf-connecting-ip': ip, 'user-agent': ua } });
  Object.defineProperty(r, 'cf', { value: cf }); return r;
};
const call = r => W.fetch(r, env, ctx);
const BASE = 'https://birdy10.github.io/VCC-Jaarverslag-2026/v2/';
const ev = (sid, k, extra) => ({ k, sid, tz: 'Europe/Amsterdam', lang: 'nl-NL', ...extra });

// visitor 1: WhatsApp on Android (android-app referrer), team page then a player and a section
let r = await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 'v', { key: 'team:VCC 1', nav: 'teams', title: 'VCC 1', y: 2026, entry: BASE + '#/team/VCC%201', ref: 'android-app://com.whatsapp/' }) }));
assert.equal(r.status, 204);
await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 'v', { key: 'player:123', nav: 'players', title: 'Jan Jansen', y: 2026 }) }));
await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 's', { key: 'player:123', nav: 'players', sec: 'bat', title: 'Batting', y: 2026 }) }));
// visitor 2: iPhone, tagged WhatsApp link, from Belgium
await call(req('/t', { ip: '198.51.100.7', ua: UA.iphone, cf: { country: 'BE', timezone: 'Europe/Brussels', asOrganization: 'Proximus' }, body: ev('bbbbbb2222', 'v', { key: 'records:batting', nav: 'records', title: 'Records', y: 0, entry: BASE + '?src=wa#/records/batting', ref: '' }) }));
// visitor 3: on a VPN (data-centre network): country blank
await call(req('/t', { ip: '185.1.1.1', cf: { country: 'US', timezone: 'America/New_York', asOrganization: 'M247 Europe SRL' }, body: ev('cccccc3333', 'v', { key: 'club', nav: 'club', title: 'Club 2026', y: 2026, entry: BASE, ref: 'https://www.google.com/' }) }));
// visitor 4: home ISP abroad per IP but device clock in Amsterdam: time zone mismatch -> VPN
await call(req('/t', { ip: '192.0.2.44', cf: { country: 'JP', timezone: 'Asia/Tokyo', asOrganization: 'Some Telecom' }, body: ev('dddddd4444', 'v', { key: 'club', nav: 'club', title: 'Club 2026', y: 2026, entry: BASE + '#/club', ref: '' }) }));
// visitor 1 again: blocks on screen + scroll depth, a link, a tab, a filter
await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 'b', { key: 'player:123', nav: 'players', title: 'Jan Jansen', y: 2026, pct: 80, blocks: [{ sec: 'bat', blk: 'Batting › Runs per season', ms: 12000 }, { sec: 'bowl', blk: 'Bowling › Wickets', ms: 4000 }] }) }));
await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 'l', { key: 'player:123', nav: 'players', title: 'VCC 1', sec: '#/team/VCC%201', blk: 'Batting › Runs per season', y: 2026 }) }));
await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 't', { key: 'player:123', nav: 'players', title: 'Bowling', sec: 'ptab=bowl', y: 2026 }) }));
await call(req('/t', { ua: UA.android, body: ev('aaaaaa1111', 'f', { key: 'player:123', nav: 'players', title: 'Season: 2025', sec: 'Season', blk: 'Filters', y: 2026 }) }));
// visitors 5-7: the tag inside the hash (#/?src=…), as in the links shared in WhatsApp, on the website and in mail
await call(req('/t', { ip: '198.51.100.8', ua: UA.iphone, body: ev('gggggg7777', 'v', { key: 'club', nav: 'club', title: 'Club 2026', y: 2026, entry: BASE + '#/?src=wa', ref: '' }) }));
await call(req('/t', { ip: '198.51.100.9', body: ev('hhhhhh8888', 'v', { key: 'club', nav: 'club', title: 'Club 2026', y: 2026, entry: BASE + '#/?src=website', ref: 'https://www.voorburgcc.nl/' }) }));
for (let i = 0; i < 14; i++) await call(req('/t', { ip: '198.51.100.9', body: ev('hhhhhh8888', 'v', { key: 'player:' + (200 + i), nav: 'players', title: 'Player ' + i, y: 2026 }) }));
await call(req('/t', { ip: '198.51.100.10', ua: UA.android, body: ev('iiiiii9999', 'v', { key: 'team:VCC 2', nav: 'teams', title: 'VCC 2', y: 2026, entry: BASE + '#/?src=mail', ref: '' }) }));
// ignored: owner (IPv4, VPN, IPv6 in the /64), link-preview bot, junk
for (const ip of ['77.171.164.235', '185.165.70.164', '2a02:a452:e4e4:0:1234:5678:9abc:def0'])
  await call(req('/t', { ip, body: ev('eeeeee5555', 'v', { key: 'club', title: 'own', entry: BASE }) }));
await call(req('/t', { ua: UA.wabot, body: ev('ffffff6666', 'v', { key: 'club', entry: BASE }) }));
await call(req('/t', { body: { k: 'v', sid: 'x' } }));
r = await call(new Request('https://x/t', { method: 'POST', body: 'not json', headers: { 'user-agent': UA.win } })); assert.equal(r.status, 204);

// owner gate
assert.equal((await call(req('/dash'))).status, 404, 'stranger must not see /dash');
assert.equal((await call(req('/api/stats'))).status, 404, 'stranger must not see /api/stats');
assert.equal((await call(req('/api/stats', { ip: '2a02:a452:e4e5::1' }))).status, 404, 'other /64 must not pass');
assert.equal((await call(req('/dash', { ip: '185.165.70.164' }))).status, 200);
const html = await (await call(req('/dash', { ip: '77.171.164.235' }))).text();
assert.match(html, /Visits per day/);
const S = await (await call(req('/api/stats?days=30', { ip: '2a02:a452:e4e4:0:78b9:a327:28f0:e6be' }))).json();

assert.ok(S.dailySrc.length && S.heat.length && S.depth.length && S.durs.length, "chart data present");
assert.equal(S.kpi.visits, 7, 'owner, bot and junk visits not recorded');
assert.equal(S.kpi.views, 5 + 3 + 14);
const src = Object.fromEntries(S.sources.map(s => [s.s, s.n]));
assert.deepEqual(src, { WhatsApp: 3, Google: 1, 'Direct / no referrer': 1, 'VCC website': 1, 'E-mail': 1 });
const act = Object.fromEntries(S.srcAct.map(s => [s.s, s.n]));
assert.deepEqual(act, { 'VCC website': 15, WhatsApp: 5, Google: 1, 'Direct / no referrer': 1, 'E-mail': 1 }, 'activities per source (views + sections)');
assert.equal(S.srcLook.filter(r => r.s === 'VCC website').length, 15, 'all items per source returned (dashboard shows top 10)');
assert.ok(S.srcLook.find(r => r.s === 'WhatsApp' && r.k === 's' && r.title === 'Batting'));
const cc = Object.fromEntries(S.countries.map(c => [c.c, c.n]));
assert.deepEqual(cc, { NL: 4, BE: 1, '': 2 });
assert.equal(S.kpi.vpn, 2);
assert.ok(S.pages.find(p => p.key === 'team:VCC 1'));
assert.ok(S.pages.find(p => p.key === 'records:batting'));
assert.equal(S.secs[0].title, 'Batting');
assert.deepEqual(S.blocks.map(b => [b.nav, b.blk, b.ms]), [['players', 'Batting › Runs per season', 12000], ['players', 'Bowling › Wickets', 4000]]);
assert.equal(S.scrollNav.find(r => r.nav === 'players').p, 80);
assert.equal(S.links[0].sec, '#/team/VCC%201'); assert.equal(S.tabs[0].title, 'Bowling'); assert.equal(S.filters[0].title, 'Season: 2025');
assert.equal(S.srcAct.find(r => r.s === 'WhatsApp').n, 5, 'engagement events are not counted as activities');
const V = await (await call(req('/api/visit?sid=aaaaaa1111', { ip: '77.171.164.235' }))).json();
assert.deepEqual(V.ev.map(e => e.k), ['v', 'v', 's', 'b', 'b', 'd', 'l', 't', 'f']);
assert.equal((await call(req('/api/visit?sid=aaaaaa1111'))).status, 404, 'stranger must not see a visit');
assert.equal(S.recent.find(x => x.sid === 'aaaaaa1111').entry, BASE + '#/team/VCC%201');
assert.equal(S.trail.filter(e => e.sid === 'aaaaaa1111').length, 3);
const ipCols = sql.prepare("SELECT count(*) n FROM sess WHERE entry LIKE '%203.0.113%' OR asorg LIKE '%203.0.113%' OR vid LIKE '%.%'").get().n;
assert.equal(ipCols, 0, 'no IP addresses stored');
console.log('All tracker checks passed:', JSON.stringify({ visits: S.kpi.visits, views: S.kpi.views, sources: src, countries: cc }));

if (process.argv.includes('--serve')) {
  http.createServer(async (q, s) => {
    const res = await call(req(q.url, { ip: '77.171.164.235' }));
    s.writeHead(res.status, Object.fromEntries(res.headers)); s.end(Buffer.from(await res.arrayBuffer()));
  }).listen(8788, () => console.log('Dashboard with test data: http://localhost:8788/dash'));
}
await fs.rm(path.join(DIR, 'dist', '.keep'), { force: true });
