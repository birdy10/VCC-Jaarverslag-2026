// Wagon wheel test: shot_angle / shot_length of the VCC innings of one 2024 match -> data/wagonwheel-test.json
// Usage: node scripts/build-wagonwheel.mjs [matchId] [year]   (default 6848456, VRA 1 v VCC 1, 29-6-2024)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const id = process.argv[2] || '6848456', year = +(process.argv[3] || 2024);
const SECRET = /SHARED_SECRET\s*=\s*'(.*?)'/.exec(fs.readFileSync(path.join(ROOT, 'scripts/fetch-data.mjs'), 'utf8'))[1];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache', String(year), id + '.json'), 'utf8'));
const S = V.prepare(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `season-${year}.json`), 'utf8')));
const t = d.MatchTeams.find(x => /^VCC/.test(x.team_name));
const r = await (await fetch(`https://api.resultsvault.co.uk/rv/134453/matches/${id}/?apiid=1002&action=getballs&sportid=1&resultid=${t.result_id}&inningsnumber=1`, { headers: { 'X-IAS-API-REQUEST': tok() } })).json();
const balls = r.map(b => ({ p: b.batter_id, d: b.dismissed_batter_id || 0, r: b.runs_bat || 0, a: b.shot_angle == null ? null : +b.shot_angle.toFixed(1), l: b.shot_length == null ? null : +b.shot_length.toFixed(1), o: b.over_no, n: b.ball_no, x: b.extras_type || '', t: String(b.l_desc || '').trim(), tm: b.ball_time ? +/\d+/.exec(b.ball_time)[0] : null, e: (b.match_highlight_events || []).map(h => h.event_id) })); // all balls in order; a/l null when no shot data
const names = {}; for (const b of balls) { names[b.p] = S.fullName(b.p); if (b.d) names[b.d] = S.fullName(b.d); }
const date = +/\d+/.exec(d.date1)[0];
const ms = (d.matchStreams || []).find(x => x.video_id), ts = v => +/\d+/.exec(v)[0];
const video = ms ? { id: ms.video_id, provider: ms.stream_provider_id, rec: ts(ms.recording_started_utc), start: ts(ms.start_utc) } : null;
const out = { id, year, video, date, team: t.team_name, home: d.home_name, away: d.away_name, totalBalls: r.length, balls, names };
fs.writeFileSync(path.join(ROOT, 'data/wagonwheel-test.json'), JSON.stringify(out));
console.log(out.home, 'v', out.away, new Date(date).toISOString().slice(0, 10), 'balls', r.length, 'with shot', balls.filter(b => b.a != null).length, Object.values(names).join(', '));
