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
const balls = r.filter(b => b.shot_angle != null && b.shot_length != null).map(b => ({ p: b.batter_id, r: b.runs_bat, a: +b.shot_angle.toFixed(1), l: +b.shot_length.toFixed(1), o: b.over_no, n: b.ball_no, w: b.dismissed_batter_id === b.batter_id ? 1 : 0, x: b.extras_type || '' }));
const names = {}; for (const b of balls) names[b.p] = S.fullName(b.p);
const date = +/\d+/.exec(d.date1)[0];
const out = { id, year, date, team: t.team_name, home: d.home_name, away: d.away_name, totalBalls: r.length, balls, names };
fs.writeFileSync(path.join(ROOT, 'data/wagonwheel-test.json'), JSON.stringify(out));
console.log(out.home, 'v', out.away, new Date(date).toISOString().slice(0, 10), 'balls', r.length, 'with shot', balls.length, Object.values(names).join(', '));
