// VCC Stats visitor tracking: a Cloudflare Worker with a D1 database (binding DB).
//   POST /t          an event from the v2 page (sendBeacon, text/plain, so no CORS preflight)
//   GET  /dash       the dashboard           } only for the owner's IP addresses (OWNER_IPS);
//   GET  /api/stats  its data (?days=N|all)  } everyone else gets a plain 404
//   GET  /api/visit  one visit, every event (?sid=…)  }
// Events: v page view · s section reached · b blocks on screen with their time (ms) + scroll depth (pct) ·
//         l link clicked · t tab opened · f filter used (blk = the block it was in)
// Privacy: no cookies, nothing stored on the device, no IP addresses stored. A visitor is a hash of
// IP + browser + a daily salt (Plausible-style), so the same person counts once per day and can't be followed
// across days. Country comes from Cloudflare; when the network looks like a VPN, proxy, hosting provider or Tor,
// or the browser's time zone doesn't match the IP's, the country is left blank.
// The owner's own visits are not recorded. Events older than 400 days are deleted.
// Build + deploy: node tracker/deploy.mjs (inlines dash.html into this file as DASH).

const DASH = /*__DASH__*/'';
const OWNER_DEFAULT = '77.171.164.235, 185.165.70.164, 2a02:a452:e4e4:0::/64';
const KEEP_DAYS = 400;

// Networks that are VPN exits, proxies, privacy relays or data centres rather than people's own connections.
const VPN_ORG = /vpn|proxy|hosting|datacent|data cent|server|cloud|colo|m247|datacamp|clouvider|leaseweb|ovh|hetzner|digitalocean|amazon|aws|google llc|microsoft|linode|akamai|vultr|choopa|packethub|proton|mullvad|nord|tefincom|zenlayer|xtom|gthost|hostroyale|performive|cdn77|fastly|cloudflare|oracle|alibaba|tencent|contabo|ionos|scaleway|serverius|worldstream|i3d|psychz|quadranet|hivelocity|g-core|gcore|stark industries|aeza|pfcloud|datapacket|tzulo|estnoc|private internet|express ?vpn|surfshark|cyberghost|ipvanish|windscribe/i;
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|telegrambot|headless|lighthouse|pingdom|curl|wget|python|node-fetch|axios/i;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), ip = req.headers.get('cf-connecting-ip') || '';
    const owner = isOwner(ip, env.OWNER_IPS || OWNER_DEFAULT);
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
      if (url.pathname === '/t' && req.method === 'POST') {
        if (!owner) await collect(req, env, ip, ctx);
        return new Response(null, { status: 204, headers: cors() });
      }
      if (!owner) return new Response('Not found', { status: 404 });
      if (url.pathname === '/dash' || url.pathname === '/') return new Response(DASH, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
      if (url.pathname === '/api/stats') return json(await stats(env, url.searchParams.get('days')));
      if (url.pathname === '/api/visit') return json(await visit(env, url.searchParams.get('sid') || ''));
      return new Response('Not found', { status: 404 });
    } catch (e) {
      return owner ? json({ error: String(e && e.stack || e) }, 500) : new Response(null, { status: 204, headers: cors() });
    }
  },
};

const cors = () => ({ 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const cut = (s, n) => (s == null ? null : String(s).slice(0, n));

// ---- schema (created on first use) ----------------------------------------------------------------------
let ready = null;
function schema(env) {
  return ready || (ready = env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sess (sid TEXT PRIMARY KEY, ts INTEGER, last INTEGER, day TEXT, vid TEXT, views INTEGER DEFAULT 0,
      country TEXT, vpn INTEGER, asorg TEXT, src TEXT, ref TEXT, entry TEXT, dev TEXT, os TEXT, br TEXT, lang TEXT)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS sess_ts ON sess(ts)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ev (id INTEGER PRIMARY KEY, ts INTEGER, sid TEXT, k TEXT, key TEXT, nav TEXT, title TEXT, sec TEXT, y INTEGER)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS ev_ts ON ev(ts)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS ev_sid ON ev(sid)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)'),
  ]).then(async () => { // columns added later: ignore "duplicate column"
    for (const c of ['ms INTEGER', 'blk TEXT', 'pct INTEGER']) await env.DB.prepare('ALTER TABLE ev ADD COLUMN ' + c).run().catch(() => {});
  }).catch(e => { ready = null; throw e; }));
}
async function salt(env) {
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k='salt'").first();
  if (r) return r.v;
  const v = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('salt', ?)").bind(v).run();
  return (await env.DB.prepare("SELECT v FROM meta WHERE k='salt'").first()).v;
}
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 10).map(x => x.toString(16).padStart(2, '0')).join('');
}

// ---- collect -------------------------------------------------------------------------------------------
async function collect(req, env, ip, ctx) {
  const ua = req.headers.get('user-agent') || '';
  if (!ua || BOT_UA.test(ua)) return;
  const raw = await req.text(); if (raw.length > 12000) return;
  let d; try { d = JSON.parse(raw); } catch { return; }
  if (!d || typeof d.sid !== 'string' || !/^[a-z0-9]{6,16}$/.test(d.sid) || !['v', 's', 'b', 'l', 't', 'f'].includes(d.k)) return;
  await schema(env);
  const now = Date.now(), day = new Date(now + 3600e3).toISOString().slice(0, 10); // ~Amsterdam day
  const cf = req.cf || {}, org = cf.asOrganization || '';
  const vpn = cf.country === 'T1' || VPN_ORG.test(org) || tzMismatch(cf.timezone, d.tz);
  const country = vpn ? null : (cf.country || null);
  const vid = await sha(`${await salt(env)}|${day}|${ip}|${ua}`);
  const u = parseUA(ua), entry = cut(d.entry, 500), ref = cut(d.ref, 300);
  const src = d.entry ? source(entry, ref, ua) : null;
  const y = Number.isInteger(d.y) ? d.y : null, ins = (k, o) => env.DB.prepare('INSERT INTO ev (ts, sid, k, key, nav, title, sec, y, ms, blk, pct) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(now, d.sid, k, cut(d.key, 120), cut(d.nav, 20), cut(o.title, 120), cut(o.sec, 120), y, Number.isFinite(o.ms) ? Math.min(Math.round(o.ms), 36e5) : null, cut(o.blk, 100), Number.isFinite(o.pct) ? Math.max(0, Math.min(100, Math.round(o.pct))) : null);
  // b: one row per block (k 'b', ms) and one for the scroll depth (k 'd', pct)
  const evs = d.k === 'b' ? [...(Array.isArray(d.blocks) ? d.blocks.slice(0, 40) : []).filter(b => b && b.blk && b.ms > 0).map(b => ins('b', { title: d.title, sec: b.sec, blk: b.blk, ms: +b.ms })),
    ...(Number.isFinite(d.pct) && d.pct > 0 ? [ins('d', { title: d.title, pct: d.pct })] : [])] : [ins(d.k, d)];
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO sess (sid, ts, last, day, vid, views, country, vpn, asorg, src, ref, entry, dev, os, br, lang)
      VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
      ON CONFLICT(sid) DO UPDATE SET last = ?2, views = views + ?5,
        src = coalesce(src, excluded.src), ref = coalesce(ref, excluded.ref), entry = coalesce(entry, excluded.entry)`)
      .bind(d.sid, now, day, vid, d.k === 'v' ? 1 : 0, country, vpn ? 1 : 0, cut(org, 80), src, ref, entry, u.dev, u.os, u.br, cut(d.lang, 20)),
    ...evs,
  ]);
  if (Math.random() < 0.01) ctx.waitUntil(env.DB.batch([
    env.DB.prepare('DELETE FROM ev WHERE ts < ?').bind(now - KEEP_DAYS * 864e5),
    env.DB.prepare('DELETE FROM sess WHERE ts < ?').bind(now - KEEP_DAYS * 864e5),
  ]));
}

// Where the visit came from: a tag in the link (?src=wa, utm_source=...) wins, then the referrer, then in-app browsers.
// WhatsApp on iPhone sends no referrer, so only a tagged link (…/v2/?src=wa or …/v2/#/?src=wa) is recognised there.
// The tag may sit before the hash or inside it (the v2 router's #/…?src=…).
function source(entry, ref, ua) {
  let q = new URLSearchParams(), hq = new URLSearchParams();
  try { const u = new URL(entry); q = u.searchParams; const i = u.hash.indexOf('?'); if (i >= 0) hq = new URLSearchParams(u.hash.slice(i + 1)); } catch {}
  const get = k => q.get(k) || hq.get(k);
  const tag = (get('src') || get('utm_source') || get('ref') || '').toLowerCase().trim();
  if (tag) return /^(wa|whatsapp|whats)/.test(tag) ? 'WhatsApp' : /^(fb|facebook)/.test(tag) ? 'Facebook' : /^(ig|insta)/.test(tag) ? 'Instagram'
    : /^(web|site|vcc)/.test(tag) ? 'VCC website' : /^(mail|e-?mail|nieuwsbrief|newsletter)/.test(tag) ? 'E-mail' : tag.slice(0, 40);
  let h = '', path = ''; try { const r = new URL(ref); h = r.hostname.replace(/^www\./, ''); path = r.pathname; } catch {}
  if (!h) return /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook' : /Instagram/.test(ua) ? 'Instagram' : 'Direct / no referrer';
  const map = [[/whatsapp|^wa\.me$/, 'WhatsApp'], [/facebook|^fb\.|messenger/, 'Facebook'], [/instagram/, 'Instagram'], [/^t\.co$|twitter|^x\.com$/, 'X'],
    [/linkedin|lnkd/, 'LinkedIn'], [/telegram/, 'Telegram'], [/google/, 'Google'], [/bing/, 'Bing'], [/duckduckgo/, 'DuckDuckGo'],
    [/voorburgcc|voorburg/, 'VCC website'], [/kncb/, 'KNCB'], [/mail|outlook|gmail/, 'E-mail']];
  for (const [re, l] of map) if (re.test(h)) return l;
  if (h === 'birdy10.github.io') return /\/v2/.test(path) ? 'VCC Stats (internal)' : 'VCC Stats classic page';
  return h.slice(0, 60);
}

function parseUA(ua) {
  const dev = /iPad|Tablet/i.test(ua) || (/Android/.test(ua) && !/Mobi/.test(ua)) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) ? 'Mobile' : 'Desktop';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook app' : /Instagram/.test(ua) ? 'Instagram app' : /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  return { dev, os, br };
}

// The UTC offset now in two time zones differs: the IP is somewhere else than the device thinks it is.
function tzMismatch(ipTz, devTz) {
  if (!ipTz || !devTz || ipTz === devTz) return false;
  const off = tz => { try { return new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName').value; } catch { return null; } };
  const a = off(ipTz), b = off(devTz);
  return !!(a && b && a !== b);
}

// ---- owner check: exact addresses or CIDR ranges, IPv4 and IPv6 -------------------------------------------
function ipNum(ip) {
  ip = ip.trim();
  if (ip.includes(':')) {
    const [a, b] = ip.split('::'), ha = a ? a.split(':') : [], hb = b === undefined ? null : (b ? b.split(':') : []);
    const g = hb === null ? ha : [...ha, ...Array(Math.max(0, 8 - ha.length - hb.length)).fill('0'), ...hb];
    if (g.length !== 8 || g.some(h => !/^[0-9a-f]{0,4}$/i.test(h))) return null;
    return { bits: 128, n: g.reduce((x, h) => (x << 16n) + BigInt(parseInt(h || '0', 16)), 0n) };
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(x => !(x >= 0 && x <= 255))) return null;
  return { bits: 32, n: p.reduce((x, o) => (x << 8n) + BigInt(o), 0n) };
}
export function isOwner(ip, list) {
  const me = ipNum(ip || ''); if (!me) return false;
  return String(list).split(',').some(item => {
    const [addr, len] = item.trim().split('/'), r = ipNum(addr || '');
    if (!r || r.bits !== me.bits) return false;
    const shift = BigInt(r.bits - (len ? +len : r.bits));
    return (r.n >> shift) === (me.n >> shift);
  });
}

// ---- dashboard data ------------------------------------------------------------------------------------
async function stats(env, daysArg) {
  await schema(env);
  const days = daysArg === 'all' ? 0 : Math.max(1, Math.min(400, +daysArg || 30));
  let since = 0;
  if (days) { const d = new Date(Date.now() + 3600e3); d.setUTCHours(0, 0, 0, 0); since = d.getTime() - 3600e3 - (days - 1) * 864e5; }
  const all = async (sql, ...b) => (await env.DB.prepare(sql).bind(since, ...b).all()).results;
  const [kpi] = await all('SELECT count(*) visits, count(DISTINCT day || vid) visitors, coalesce(sum(views), 0) views, sum(vpn) vpn, coalesce(avg(last - ts), 0) dur FROM sess WHERE ts >= ?');
  const [daily, pages, secs, years, countries, sources, entries, devs, oss, brs, recent, srcAct, srcLook, dailySrc, heat, depth, durs, blocks, scroll, scrollNav, links, tabs, filters] = await Promise.all([
    all('SELECT day, count(DISTINCT vid) visitors, count(*) visits, coalesce(sum(views), 0) views FROM sess WHERE ts >= ? GROUP BY day ORDER BY day'),
    all("SELECT key, nav, max(title) title, count(*) n, count(DISTINCT sid) u FROM ev WHERE k = 'v' AND ts >= ? GROUP BY key ORDER BY n DESC LIMIT 600"),
    all("SELECT nav, sec, max(title) title, count(*) n, count(DISTINCT sid) u FROM ev WHERE k = 's' AND ts >= ? GROUP BY nav, sec ORDER BY n DESC LIMIT 200"),
    all("SELECT y, count(*) n FROM ev WHERE k = 'v' AND ts >= ? GROUP BY y ORDER BY n DESC"),
    all("SELECT coalesce(country, '') c, count(*) n, count(DISTINCT day || vid) u FROM sess WHERE ts >= ? GROUP BY c ORDER BY n DESC"),
    all("SELECT coalesce(src, '?') s, count(*) n FROM sess WHERE ts >= ? GROUP BY s ORDER BY n DESC"),
    all("SELECT coalesce(entry, '?') e, count(*) n FROM sess WHERE ts >= ? GROUP BY e ORDER BY n DESC LIMIT 100"),
    all('SELECT dev k, count(*) n FROM sess WHERE ts >= ? GROUP BY k ORDER BY n DESC'),
    all('SELECT os k, count(*) n FROM sess WHERE ts >= ? GROUP BY k ORDER BY n DESC'),
    all('SELECT br k, count(*) n FROM sess WHERE ts >= ? GROUP BY k ORDER BY n DESC'),
    all('SELECT sid, ts, last, views, country, vpn, asorg, src, ref, entry, dev, os, br, lang FROM sess WHERE ts >= ? ORDER BY ts DESC LIMIT 150'),
    // activities (page views + opened sections) per source, and what each source looks at
    all("SELECT coalesce(s.src, '?') s, count(*) n, sum(e.k = 'v') v, count(DISTINCT e.sid) u FROM ev e JOIN sess s ON s.sid = e.sid WHERE e.ts >= ? AND e.k IN ('v', 's') GROUP BY 1 ORDER BY n DESC"),
    all(`SELECT coalesce(s.src, '?') s, e.k, e.key, e.nav, e.sec, max(e.title) title, count(*) n, count(DISTINCT e.sid) u
      FROM ev e JOIN sess s ON s.sid = e.sid WHERE e.ts >= ? AND e.k IN ('v', 's') GROUP BY 1, e.k, e.key, e.nav, e.sec ORDER BY n DESC LIMIT 3000`),
    all("SELECT day, coalesce(src, '?') s, count(*) n FROM sess WHERE ts >= ? GROUP BY day, s"),
    // weekday (0 = Sunday) x hour, ~Amsterdam time
    all("SELECT cast(strftime('%w', ts / 1000 + 3600, 'unixepoch') AS INTEGER) d, cast(strftime('%H', ts / 1000 + 3600, 'unixepoch') AS INTEGER) h, count(*) n FROM ev WHERE ts >= ? AND k IN ('v', 's') GROUP BY d, h"),
    all("SELECT CASE WHEN views <= 1 THEN 1 WHEN views = 2 THEN 2 WHEN views <= 5 THEN 3 WHEN views <= 10 THEN 4 ELSE 5 END b, count(*) n FROM sess WHERE ts >= ? GROUP BY b"),
    all("SELECT CASE WHEN last - ts < 10e3 THEN 1 WHEN last - ts < 30e3 THEN 2 WHEN last - ts < 60e3 THEN 3 WHEN last - ts < 180e3 THEN 4 WHEN last - ts < 600e3 THEN 5 ELSE 6 END b, count(*) n FROM sess WHERE ts >= ? GROUP BY b"),
    // engagement: blocks by time on screen, scroll depth per page view, in-page links, tabs, filters
    all("SELECT nav, blk, sum(ms) ms, count(DISTINCT sid) u, count(DISTINCT sid || key) pv FROM ev WHERE k = 'b' AND ts >= ? GROUP BY nav, blk ORDER BY ms DESC LIMIT 400"),
    all("SELECT CASE WHEN p < 25 THEN 1 WHEN p < 50 THEN 2 WHEN p < 75 THEN 3 WHEN p < 95 THEN 4 ELSE 5 END b, count(*) n FROM (SELECT max(pct) p FROM ev WHERE k = 'd' AND ts >= ? GROUP BY sid, key) GROUP BY b"),
    all("SELECT nav, round(avg(p)) p, count(*) n FROM (SELECT nav, max(pct) p FROM ev WHERE k = 'd' AND ts >= ? GROUP BY sid, key) GROUP BY nav ORDER BY n DESC"),
    all("SELECT max(title) title, sec, max(blk) blk, max(nav) nav, count(*) n, count(DISTINCT sid) u FROM ev WHERE k = 'l' AND ts >= ? GROUP BY sec ORDER BY n DESC LIMIT 400"),
    all("SELECT nav, max(title) title, sec, max(blk) blk, count(*) n, count(DISTINCT sid) u FROM ev WHERE k = 't' AND ts >= ? GROUP BY nav, sec ORDER BY n DESC LIMIT 300"),
    all("SELECT title, sec, count(*) n, count(DISTINCT sid) u FROM ev WHERE k = 'f' AND ts >= ? GROUP BY title ORDER BY n DESC LIMIT 300"),
  ]);
  const ids = recent.map(r => r.sid);
  const trail = ids.length ? (await env.DB.prepare(`SELECT sid, ts, k, title, sec FROM ev WHERE k IN ('v', 's') AND sid IN (${ids.map(() => '?').join(',')}) ORDER BY ts`).bind(...ids).all()).results : [];
  return { days, since, now: Date.now(), kpi, daily, pages, secs, years, countries, sources, entries, devs, oss, brs, recent, trail, srcAct, srcLook, dailySrc, heat, depth, durs, blocks, scroll, scrollNav, links, tabs, filters };
}

// One visit, every event in order (the dashboard's visit popup)
async function visit(env, sid) {
  await schema(env);
  if (!/^[a-z0-9]{6,16}$/.test(sid)) return { error: 'bad sid' };
  const s = await env.DB.prepare('SELECT sid, ts, last, views, country, vpn, asorg, src, ref, entry, dev, os, br, lang FROM sess WHERE sid = ?').bind(sid).first();
  const ev = (await env.DB.prepare('SELECT id, ts, k, key, nav, title, sec, y, ms, blk, pct FROM ev WHERE sid = ? ORDER BY id').bind(sid).all()).results;
  return { sess: s, ev };
}
