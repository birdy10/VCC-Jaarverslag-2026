// Wagon wheel data: shot_angle / shot_length (+ ball commentary and highlight info) of the VCC innings of chosen matches -> data/wagonwheel.json
// Usage: node scripts/build-wagonwheel.mjs [matchId:year ...]   (default: 6848456:2024 7675384:2026)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const list = (process.argv.slice(2).length ? process.argv.slice(2) : ['6848456:2024', '7675384:2026']).map(x => x.split(':'));
const SECRET = /SHARED_SECRET\s*=\s*'(.*?)'/.exec(fs.readFileSync(path.join(ROOT, 'scripts/fetch-data.mjs'), 'utf8'))[1];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const ts = v => +/\d+/.exec(v)[0];
const matches = [];
for (const [id, year] of list) {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache', year, id + '.json'), 'utf8'));
  const S = V.prepare(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `season-${year}.json`), 'utf8')));
  const t = d.MatchTeams.find(x => /^VCC|^HCC-VCC/.test(x.team_name));
  const r = await (await fetch(`https://api.resultsvault.co.uk/rv/134453/matches/${id}/?apiid=1002&action=getballs&sportid=1&resultid=${t.result_id}&inningsnumber=1`, { headers: { 'X-IAS-API-REQUEST': tok() } })).json();
  const balls = r.map(b => ({ p: b.batter_id, d: b.dismissed_batter_id || 0, r: b.runs_bat || 0, a: b.shot_angle == null ? null : +b.shot_angle.toFixed(1), l: b.shot_length == null ? null : +b.shot_length.toFixed(1), o: b.over_no, n: b.ball_no, x: b.extras_type || '', t: String(b.l_desc || '').trim(), tm: b.ball_time ? ts(b.ball_time) : null, e: (b.match_highlight_events || []).map(h => h.event_id) }));
  const names = {}; for (const b of balls) { names[b.p] = S.fullName(b.p); if (b.d) names[b.d] = S.fullName(b.d); }
  const ms = (d.matchStreams || []).find(x => x.video_id || x.frogbox_stream_id);
  const video = ms ? { id: ms.video_id || null, frog: ms.frogbox_stream_id || null, rec: ts(ms.recording_started_utc) } : null;
  matches.push({ id, year: +year, video, date: ts(d.date1), team: t.team_name, home: d.home_name, away: d.away_name, totalBalls: r.length, balls, names });
  console.log(id, d.home_name, 'v', d.away_name, 'balls', r.length, 'with shot', balls.filter(b => b.a != null).length, 'video', !!video);
}
fs.writeFileSync(path.join(ROOT, 'data/wagonwheel.json'), JSON.stringify({ matches }));
