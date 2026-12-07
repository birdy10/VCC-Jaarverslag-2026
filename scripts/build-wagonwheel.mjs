// Wagon wheel data for every VCC match with shot data (shot_angle / shot_length from getballs), built incrementally:
//   data/wagon/<matchId>.json   one file per match (loaded on demand by the site)
//   data/wagon-index.json       small index of all matches + batters, embedded in the page
//   data/wagonwheel-matches.json  scan log (checked matches, so finished matches are never fetched twice)
// Usage: node scripts/build-wagonwheel.mjs [lastYear]     (needs cache/<year>/<matchId>.json from fetch-data.mjs)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const last = +(process.argv[2] || 2026), MERGE = { 11299375: 11298676 };
const SECRET = /SHARED_SECRET\s*=\s*'(.*?)'/.exec(fs.readFileSync(path.join(ROOT, 'scripts/fetch-data.mjs'), 'utf8'))[1];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const ts = v => { const m = /\d+/.exec(v || ''); return m ? +m[0] : null; }, mp = p => MERGE[p] || p;
const OUT = path.join(ROOT, 'data', 'wagon'); fs.mkdirSync(OUT, { recursive: true });
const logF = path.join(ROOT, 'data', 'wagonwheel-matches.json');
const log = fs.existsSync(logF) ? JSON.parse(fs.readFileSync(logF, 'utf8')) : { checked: {}, hits: [] };
const getBalls = async (id, t) => { for (let a = 0; a < 3; a++) { try { const r = await fetch(`https://api.resultsvault.co.uk/rv/134453/matches/${id}/?apiid=1002&action=getballs&sportid=1&resultid=${t.result_id}&inningsnumber=1`, { headers: { 'X-IAS-API-REQUEST': tok() } }); if (r.status === 200) { const j = await r.json(); return Array.isArray(j) ? j : []; } } catch {} await new Promise(r => setTimeout(r, 800)); } return null; };
let built = 0, probed = 0;
for (let y = 2020; y <= last; y++) {
  const dir = path.join(ROOT, 'cache', String(y)); if (!fs.existsSync(dir)) continue;
  let S = null;
  for (const f of fs.readdirSync(dir)) {
    const id = f.replace('.json', ''), file = path.join(OUT, id + '.json'), c = log.checked[id];
    if (fs.existsSync(file)) continue;
    if (c && c.vcc === 0) continue;                                   // checked: no shot data in the VCC innings
    if (c && c.vcc == null && !(c.shot > 0)) { if (!(y === last && !c.balls)) continue; } // old scan (both teams): nothing at all, unless a current-season match had not been played yet
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), t = (d.MatchTeams || []).find(x => /^VCC|^HCC-VCC/.test(x.team_name)); if (!t) continue;
    if (y === last && d.date1 && ts(d.date1) > Date.now()) continue;  // not played yet
    const r = await getBalls(id, t); probed++; if (r == null) { console.log('fetch failed', id); continue; }
    const shot = r.filter(b => b.shot_angle != null || b.shot_length != null).length;
    log.checked[id] = { ...(c || {}), y, balls: r.length, vcc: shot, shot: c ? c.shot : shot };
    if (!shot) continue;
    S ||= V.prepare(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `season-${y}.json`), 'utf8')));
    const balls = r.map(b => ({ p: mp(b.batter_id), d: mp(b.dismissed_batter_id || 0), r: b.runs_bat || 0, a: b.shot_angle == null ? null : +b.shot_angle.toFixed(1), l: b.shot_length == null ? null : +b.shot_length.toFixed(1), o: b.over_no, n: b.ball_no, x: b.extras_type || '', t: String(b.l_desc || '').trim(), tm: b.ball_time ? ts(b.ball_time) : null, e: (b.match_highlight_events || []).map(h => h.event_id) }));
    const names = {}; for (const b of balls) { names[b.p] = S.fullName(b.p); if (b.d) names[b.d] = S.fullName(b.d); }
    const ms = (d.matchStreams || []).find(x => x.video_id || x.frogbox_stream_id);
    const video = ms ? { id: ms.video_id || null, frog: ms.frogbox_stream_id || null, rec: ts(ms.recording_started_utc) } : null;
    fs.writeFileSync(file, JSON.stringify({ id, year: y, video, date: ts(d.date1), team: t.team_name, home: d.home_name, away: d.away_name, totalBalls: r.length, balls, names }));
    built++; if (built % 20 === 0) { fs.writeFileSync(logF, JSON.stringify(log)); console.log('built', built); }
  }
}
fs.writeFileSync(logF, JSON.stringify(log));
// index of every match file: who batted, runs, balls, balls with shot data
const idx = [];
for (const f of fs.readdirSync(OUT)) {
  const m = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')), pl = new Map();
  for (const b of m.balls) {
    let e = pl.get(b.p); if (!e) pl.set(b.p, e = [b.p, m.names[b.p] || '', 0, 0, 0]);
    e[2] += b.r; if (!b.x || /^(nb|no)/i.test(b.x)) e[3]++; if (b.a != null) e[4]++;
  }
  idx.push({ id: m.id, year: m.year, date: m.date, team: m.team, home: m.home, away: m.away, vid: !!(m.video && (m.video.id || m.video.frog)), players: [...pl.values()].filter(e => e[4] > 0) });
}
idx.sort((a, b) => b.date - a.date);
fs.writeFileSync(path.join(ROOT, 'data', 'wagon-index.json'), JSON.stringify(idx));
console.log('probed', probed, 'built', built, 'matches', idx.length, 'index', Math.round(fs.statSync(path.join(ROOT, 'data', 'wagon-index.json')).size / 1024) + 'KB');
