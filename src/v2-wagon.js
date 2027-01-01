// Full-screen wagon wheel (timeline, autoplay, zones, ball by ball, Frogbox/YouTube highlights): copied unchanged from the classic page (src/index.html).
// Needs: esc(), wwName(pid), CSS classes .btn .sub .rec-seg.
  // Wagon wheel: shot_angle / shot_length of one 2024 match from the ball-by-ball endpoint.
  // Orientation: batter at the top end of the pitch, 0 degrees = behind the batter, 180 = straight down the pitch, clockwise; for a right-hander
  // the off side is on the left. Length is measured from the centre of the field (60 m boundary). Handedness is not in the Matchcentre data:
  // the user switches it (the picture is mirrored for a left-hander).
  const WW = { on: { 1: true, 2: true, 3: true, 4: true, 6: true, 0: false, wkt: true }, k: null, pid: null, m: null, anim: null, timer: null, speed: 1, hand: 'R', hz: null };
  const WW_EV = { 1001: 'WICKET', 1002: 'FOUR', 1003: 'SIX', 1004: 'MILESTONE', 1005: 'FIFTY', 1006: 'WICKET' };
  const wwAng = b => b.a; // the shots stay where they were hit; left- or right-handed only changes which side is called off and leg
  const wwZone = b => Math.floor(wwAng(b) / 45);
  const wagonAll = () => (window.VCC_JV || {}).wagon || [];
  function wagonBalls(pid) { return WW.m ? WW.m.balls.filter(b => b.p === pid || b.d === pid) : []; }
  function wagonSvg(bs, k, big) {
    const S = 400, C = 200, R = 172, half = 26, O = [C, C - half], rad = a => a * Math.PI / 180;
    const col = r => r >= 6 ? '#c0392b' : r >= 4 ? '#2e8b57' : r > 0 ? '#2b3a8c' : '#9aa0b4';
    const grp = r => (r >= 4 && r !== 4 ? 6 : r);
    const at = (a, r) => [C + r * Math.sin(rad(a)), C - r * Math.cos(rad(a))];
    let lines = '', wk = '', n = 0;
    bs.slice(0, k).forEach((b, i) => {
      if (b.d && b.d === WW.pid && WW.on.wkt) { const [x, y] = b.a != null ? at(wwAng(b), b.r >= 4 ? R : Math.min(b.l, 60) / 60 * R) : [O[0], O[1] + 12]; wk += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#c0392b" stroke="#fff" stroke-width="2" data-i="${i}" style="cursor:pointer"><title>Wicket, over ${b.o}.${b.n}</title></circle>`; }
      if (b.p !== WW.pid || b.a == null || !WW.on[grp(b.r)]) return;
      const g = grp(b.r), last = i === k - 1, len = g === 6 ? R + 14 : g === 4 ? R : Math.min(b.l, 60) / 60 * R, [x, y] = at(wwAng(b), len);
      const d = `M${O[0]} ${O[1]} L${x.toFixed(1)} ${y.toFixed(1)}`, dim = WW.hz != null && wwZone(b) !== WW.hz;
      const grow = WW.anim === 'all' || (WW.anim === 'last' && last);
      lines += `<path d="${d}" pathLength="1" fill="none" stroke="${col(b.r)}" stroke-linecap="round" stroke-width="${last ? 3.4 : g >= 4 ? 2.2 : 1.4}" opacity="${dim ? .1 : last ? 1 : b.r > 0 ? .8 : .4}" pointer-events="none"${grow ? ` class="ww-grow" style="animation-delay:${WW.anim === 'all' ? Math.min(n * 14, 900) : 0}ms"` : ''}/>` +
        (big ? `<path d="${d}" fill="none" stroke="transparent" stroke-width="11" data-i="${i}" style="cursor:pointer"><title>${esc(b.t)} (over ${b.o}.${b.n}). Click to go to this ball.</title></path>` : '');
      n++;
    });
    const L = WW.hand === 'L' ? 'LEG SIDE' : 'OFF SIDE';
    const head = big ? `<text x="8" y="16" font-size="15" font-weight="700" fill="#6a7090">${L}</text>` : '';
    return `<svg viewBox="0 0 ${S} ${S + (big ? 26 : 0)}" ${big ? 'style="height:100%;width:auto;max-width:100%;min-height:0"' : 'width="300" height="300"'} role="img" aria-label="Wagon wheel">${head}<g transform="translate(0,${big ? 26 : 0})"><circle cx="${C}" cy="${C}" r="${R}" fill="#eaf3e6" stroke="#7fa07f" stroke-width="${big ? 3 : 1}"/><circle cx="${C}" cy="${C}" r="${R / 2}" fill="none" stroke="#9ab59a" stroke-dasharray="3 3"/><rect x="${C - 5}" y="${C - half}" width="10" height="${half * 2}" rx="2" fill="#d9c7a0"/>${lines}${wk}</g></svg>`;
  }
  // Scoring zones: runs per 45 degree sector up to ball k (same timeline as the wheel). Hover a zone to light up its balls in the timeline.
  function zonesSvg(bs, k) {
    const S = 400, C = 200, R = 172, rad = a => a * Math.PI / 180, z = Array(8).fill(0);
    for (const b of bs.slice(0, k)) if (b.p === WW.pid && b.a != null && b.r > 0) z[wwZone(b)] += b.r;
    const mx = Math.max(1, ...z), tot = z.reduce((t, v) => t + v, 0);
    const mix = f => { const a = [230, 233, 242], c = [43, 58, 140]; return `rgb(${a.map((v, i) => Math.round(v + (c[i] - v) * f)).join(',')})`; };
    const pt = (a, r) => [C + r * Math.sin(rad(a)), C - r * Math.cos(rad(a))];
    let out = '';
    z.forEach((v, i) => {
      const a0 = i * 45, [x0, y0] = pt(a0, R), [x1, y1] = pt(a0 + 45, R), f = v / mx, [lx, ly] = pt(a0 + 22.5, R * .64);
      out += `<path data-z="${i}" d="M${C} ${C} L${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z" fill="${mix(f)}" stroke="${WW.hz === i ? '#c0392b' : '#fff'}" stroke-width="${WW.hz === i ? 5 : 3}" style="cursor:pointer"><title>${v} runs${tot ? ` (${Math.round(v / tot * 100)}%)` : ''}</title></path>` +
        `<text pointer-events="none" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="30" font-weight="700" fill="${f > .55 ? '#fff' : '#3a4060'}">${v}</text>` +
        (tot && v ? `<text pointer-events="none" x="${lx.toFixed(1)}" y="${(ly + 22).toFixed(1)}" text-anchor="middle" font-size="14" fill="${f > .55 ? '#e6e9f2' : '#6a7090'}">${Math.round(v / tot * 100)}%</text>` : '');
    });
    const L = WW.hand === 'L' ? 'OFF SIDE' : 'LEG SIDE';
    return `<svg viewBox="0 0 ${S} ${S + 26}" style="height:100%;width:auto;max-width:100%;min-height:0" role="img" aria-label="Scoring zones"><text x="${S - 8}" y="16" text-anchor="end" font-size="15" font-weight="700" fill="#6a7090">${L}</text><g transform="translate(0,26)">${out}<rect pointer-events="none" x="${C - 11}" y="${C - 26}" width="22" height="52" rx="3" fill="#fff"/></g></svg>`;
  }
  // Timeline: bars = runs per ball, line = cumulative runs, marker = ball k, red tick = wicket. Hovering a zone lights up its balls.
  function wagonChart(bs, k) {
    const n = bs.length, W = 1000, H = 92; let cum = 0; const ys = [0];
    for (const b of bs) { if (b.p === WW.pid) cum += b.r; ys.push(cum); }
    const mx = Math.max(1, cum), X = i => i / n * W, Y = v => H - 4 - v / mx * (H - 14), bw = Math.max(2, W / n * .72);
    const pts = ys.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    const col = r => r >= 6 ? '#c0392b' : r >= 4 ? '#2e8b57' : '#2b3a8c';
    let bars = '', wk = '';
    bs.forEach((b, i) => {
      if (b.p === WW.pid && b.r > 0) {
        const h = Math.min(b.r, 6) / 6 * (H - 10), hz = WW.hz != null, on = hz ? b.a != null && wwZone(b) === WW.hz : true;
        bars += `<rect x="${(X(i) + (W / n - bw) / 2).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${col(b.r)}" opacity="${hz ? (on ? 1 : .12) : i < k ? .85 : .3}"/>`;
      }
      if (b.d === WW.pid) wk += `<line x1="${X(i + 1)}" x2="${X(i + 1)}" y1="2" y2="${H}" stroke="#c0392b" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block;cursor:pointer" data-chart><polyline points="${pts}" fill="none" stroke="#2b3a8c" stroke-width="2" vector-effect="non-scaling-stroke" opacity=".35"/>${bars}${wk}<line x1="${X(k)}" x2="${X(k)}" y1="0" y2="${H}" stroke="#2b3a8c" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function wagonFeed(bs, k, hasVideo) {
    const rows = [];
    for (let i = k - 1; i >= 0 && rows.length < 9; i--) {
      const b = bs[i], ev = (b.e || []).filter(e => WW_EV[e]).map(e => WW_EV[e]), hl = hasVideo && (b.p === WW.pid || b.d === WW.pid) && ev.length;
      const badge = b.d === WW.pid ? '<b style="color:#c0392b">W</b>' : `<b style="color:${b.r >= 6 ? '#c0392b' : b.r >= 4 ? '#2e8b57' : b.r ? '#2b3a8c' : '#9aa0b4'}">${b.r || '·'}</b>`;
      rows.push(`<div data-i="${i}" style="display:grid;grid-template-columns:44px 1fr;gap:6px;padding:6px 8px;border-radius:10px;cursor:pointer;${i === k - 1 ? 'background:#eef0fa;' : 'opacity:.75;'}"><span class="sub">${b.o}.${b.n} ${badge}</span><span style="font-size:13px;line-height:1.3">${esc(b.t)}${ev.length ? ` <span class="rec-new" style="margin-left:2px">${[...new Set(ev)].join(' · ')}</span>` : ''}${hl ? ` <button class="btn" data-hl="${i}" style="padding:2px 10px;font-size:12px;margin-top:4px">▶ Highlight</button>` : ''}</span></div>`);
    }
    return `<div class="sub" style="font-weight:700;margin-bottom:4px">Ball by ball</div>${rows.join('') || '<div class="sub">Before the first ball.</div>'}`;
  }
  function wagonClose() {
    clearTimeout(WW.timer); WW.timer = null; const hl = document.getElementById('ww-hl'); if (hl) hl.remove();
    const ov = document.getElementById('ww-pop'); if (ov) { document.removeEventListener('keydown', ov._esc); ov.remove(); }
    document.documentElement.style.overflow = '';
  }
  // Frogbox highlights: the match recording is an HLS stream whose segments are named by wall-clock time (ms), so a ball (ball_time) maps to a position in the stream.
  const FB = { cache: {} };
  async function fbPlaylist(stream) {
    if (FB.cache[stream]) return FB.cache[stream];
    const url = `https://highlights.frogbox.tv/5-${stream}/index.m3u8`, txt = await (await fetch(url)).text();
    const segs = []; let dur = 8, pos = 0;
    for (const ln of txt.split('\n')) {
      const d = /^#EXTINF:([\d.]+)/.exec(ln); if (d) { dur = +d[1]; continue; }
      const s = /(\d{13})\.ts/.exec(ln); if (s) { segs.push({ ts: +s[1], dur, pos }); pos += dur; }
    }
    return (FB.cache[stream] = { url, segs });
  }
  function fbPos(pl, T) {
    let lo = 0, hi = pl.segs.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (pl.segs[m].ts <= T) { k = m; lo = m + 1; } else hi = m - 1; }
    if (k < 0) return null; const s = pl.segs[k], off = (T - s.ts) / 1000;
    return off > s.dur + 30 ? null : s.pos + Math.min(off, s.dur);
  }
  function loadHls() {
    return window.Hls ? Promise.resolve(window.Hls) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js'; s.onload = () => res(window.Hls); s.onerror = rej; document.head.appendChild(s); });
  }
  // Highlight popup: Frogbox video of the ball (YouTube as fallback). Previous/next step through this batter's highlight balls.
  function wagonHighlight(bs, i0) {
    const M = WW.m, V0 = M && M.video; if (!V0) return;
    const hls = bs.map((b, i) => [b, i]).filter(([b]) => (b.p === WW.pid || b.d === WW.pid) && (b.e || []).some(e => WW_EV[e])).map(([, i]) => i);
    let pos = Math.max(0, hls.indexOf(i0)), hlsObj = null, pl = null; const old = document.getElementById('ww-hl'); if (old) old.remove();
    const hl = document.createElement('div'); hl.id = 'ww-hl';
    hl.style.cssText = 'position:fixed;inset:0;z-index:1100;background:rgba(10,12,30,.55);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:4vh 5vw';
    const sb = 'padding:4px 10px;font-size:13px';
    hl.innerHTML = `<div style="background:#fff;border-radius:22px;box-shadow:0 24px 80px rgba(10,12,30,.5);width:min(100%,1100px);max-height:100%;padding:18px 22px;display:flex;flex-direction:column;gap:10px;overflow:hidden">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><b id="ww-hlt" style="font-size:18px"></b><div class="sub" id="ww-hls"></div></div><button class="btn" data-hlclose>Close ✕</button></div>
      <div style="position:relative;aspect-ratio:16/9;background:#000;border-radius:14px;overflow:hidden;max-height:58vh;margin:0 auto;width:100%" id="ww-hlv"></div>
      <div id="ww-hlc" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:center"><button class="btn" style="${sb}" data-sk="-10">−10 s</button><button class="btn" style="${sb}" data-sk="-5">−5 s</button><button class="btn" style="${sb}" data-sk="-1">−1 s</button><button class="btn" style="${sb}" data-fr="-1" title="One frame back">◀ frame</button><button class="btn" style="${sb}" data-pp>⏯</button><button class="btn" style="${sb}" data-fr="1" title="One frame forward">frame ▶</button><button class="btn" style="${sb}" data-sk="1">+1 s</button><button class="btn" style="${sb}" data-sk="5">+5 s</button><button class="btn" style="${sb}" data-sk="10">+10 s</button><span class="fseg" role="group" aria-label="Speed">${[0.25, 0.5, 1, 2].map(v => `<button data-rate="${v}" aria-pressed="${v === 1}">${v}×</button>`).join('')}</span></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn" data-hlprev>← Previous highlight</button><button class="btn" data-hlnext>Next highlight →</button><span style="flex:1"></span><a class="btn" id="ww-hly" target="_blank" rel="noopener">Open on YouTube</a></div></div>`;
    document.body.appendChild(hl);
    const vid = () => document.getElementById('ww-vid');
    const youtube = (b, t) => { document.getElementById('ww-hlc').style.display = 'none'; document.getElementById('ww-hlv').innerHTML = V0.id ? `<iframe src="https://www.youtube.com/embed/${esc(V0.id)}?start=${t}&autoplay=1&rel=0" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Highlight"></iframe>` : '<p style="color:#fff;padding:20px">No video available for this ball.</p>'; };
    const show = async () => {
      const b = bs[hls[pos]], t = Math.max(0, Math.round((b.tm - V0.rec) / 1000) - 8);
      document.getElementById('ww-hlt').textContent = b.t;
      document.getElementById('ww-hls').textContent = `Over ${b.o}.${b.n} · ${(b.e || []).filter(e => WW_EV[e]).map(e => WW_EV[e]).join(' · ')} · highlight ${pos + 1} of ${hls.length}`;
      if (V0.id) document.getElementById('ww-hly').href = `https://www.youtube.com/watch?v=${V0.id}&t=${t}s`; else document.getElementById('ww-hly').style.display = 'none';
      if (!V0.frog) return youtube(b, t);
      try {
        pl = pl || await fbPlaylist(V0.frog); const p = fbPos(pl, b.tm); if (p == null) throw new Error('outside recording');
        const start = Math.max(0, p - 8);
        if (vid() && hlsObj) { vid().currentTime = start; vid().play().catch(() => {}); return; }
        document.getElementById('ww-hlc').style.display = 'flex';
        document.getElementById('ww-hlv').innerHTML = '<video id="ww-vid" controls playsinline autoplay style="position:absolute;inset:0;width:100%;height:100%;background:#000"></video>';
        const H = await loadHls().catch(() => null), v = vid();
        if (H && H.isSupported()) {
          hlsObj = new H({ startPosition: start, maxBufferLength: 40 }); hlsObj.loadSource(pl.url); hlsObj.attachMedia(v);
          hlsObj.on(H.Events.ERROR, (_, d) => { if (d.fatal) { hlsObj.destroy(); hlsObj = null; youtube(b, t); } });
          v.play().catch(() => {});
        } else if (v.canPlayType('application/vnd.apple.mpegurl')) { v.src = pl.url; v.addEventListener('loadedmetadata', () => { v.currentTime = start; v.play().catch(() => {}); }, { once: true }); }
        else youtube(b, t);
      } catch (e) { if (hlsObj) { hlsObj.destroy(); hlsObj = null; } youtube(b, t); }
    };
    const close = () => { if (hlsObj) hlsObj.destroy(); hl.remove(); };
    hl.addEventListener('click', e => {
      const t = e.target;
      if (t === hl || t.closest('[data-hlclose]')) return close();
      if (t.closest('[data-hlprev]')) { pos = (pos - 1 + hls.length) % hls.length; return show(); }
      if (t.closest('[data-hlnext]')) { pos = (pos + 1) % hls.length; return show(); }
      const v = vid(); if (!v) return;
      const sk = t.closest('[data-sk]'); if (sk) { v.currentTime = Math.max(0, v.currentTime + +sk.dataset.sk); return; }
      const fr = t.closest('[data-fr]'); if (fr) { v.pause(); v.currentTime = Math.max(0, v.currentTime + +fr.dataset.fr / 25); return; }
      if (t.closest('[data-pp]')) { v.paused ? v.play() : v.pause(); }
    });
    hl.addEventListener('click', e => { const b = e.target.closest('[data-rate]'); if (!b) return; if (vid()) vid().playbackRate = +b.dataset.rate; hl.querySelectorAll('[data-rate]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    show();
  }
  function wagonOpen(pid, W) {
    if (!W) return; WW.m = W; const bs = wagonBalls(pid); if (!bs.length) return;
    wagonClose(); WW.pid = pid; WW.k = bs.length; WW.anim = 'all'; WW.hz = null;
    if (!document.getElementById('ww-css')) { const st = document.createElement('style'); st.id = 'ww-css'; st.textContent = '@keyframes wwg{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.ww-grow{stroke-dasharray:1;stroke-dashoffset:1;animation:wwg .55s ease-out forwards}#ww-pop *{scrollbar-width:none}#ww-pop *::-webkit-scrollbar{display:none}'; document.head.appendChild(st); }
    document.documentElement.style.overflow = 'hidden';
    const ov = document.createElement('div'); ov.id = 'ww-pop';
    ov.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(20,24,50,.45);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:2.5vh 2.5vw;overflow:hidden';
    const when = new Date(W.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
    const tg = (key, label, color) => `<label style="display:inline-flex;gap:6px;align-items:center;margin-right:14px;cursor:pointer"><input type="checkbox" data-wwf="${key}"><span style="color:${color};font-weight:700">●</span> ${label}</label>`;
    ov.innerHTML = `<div style="background:#fff;border-radius:22px;box-shadow:0 24px 80px rgba(20,24,50,.35);width:100%;height:100%;overflow:hidden;padding:20px 28px;display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px"><div><h2 style="margin:0;font-size:clamp(22px,3vw,36px)">${esc(wwName(pid))}</h2><p class="sub" style="margin:4px 0 0">Wagon wheel · ${esc(W.home)} v ${esc(W.away)}, ${when} · <a href="https://matchcentre.kncb.nl/match/134453-${esc(W.id)}/" target="_blank" rel="noopener">scorecard</a></p></div><button class="btn" data-wwclose>Close ✕</button></div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 0"><span class="rec-seg" style="margin:0 18px 0 0"><button class="btn" data-wwhand="R">Right-handed</button><button class="btn" data-wwhand="L">Left-handed</button></span>${tg('bnd', 'All fours &amp; sixes', '#2e8b57')}${tg(1, '1 run', '#2b3a8c')}${tg(2, '2 runs', '#2b3a8c')}${tg(3, '3 runs', '#2b3a8c')}${tg(4, 'Four', '#2e8b57')}${tg(6, 'Six', '#c0392b')}${tg(0, 'Dot balls', '#9aa0b4')}${tg('wkt', 'Wicket ball', '#c0392b')}</div>
      <div style="flex:1;display:flex;gap:1.6vw;min-height:0;overflow:hidden"><div id="ww-feed" style="flex:0 0 22%;overflow:hidden"></div><div style="flex:1;display:flex;gap:1.6vw;justify-content:center;align-items:center;min-height:0;min-width:0"><div id="ww-w" style="height:100%;display:flex;align-items:center;min-width:0"></div><div id="ww-z" style="height:100%;display:flex;align-items:center;min-width:0"></div></div></div>
      <div style="display:grid;grid-template-columns:1fr 300px;column-gap:14px;row-gap:6px;align-items:center">
        <div id="ww-chart"></div><div style="text-align:right"><span id="ww-runs" style="font-size:clamp(26px,3.4vw,44px);font-weight:800;color:#2b3a8c"></span> <span class="sub">runs</span></div>
        <input id="ww-range" type="range" min="0" max="${bs.length}" value="${bs.length}" style="width:100%"><div style="display:flex;gap:8px;justify-content:flex-end;align-items:center"><button class="btn" id="ww-play" aria-label="Play">▶ Play</button><select id="ww-speed" class="btn" aria-label="Pace"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></div>
        <b id="ww-lbl"></b><span></span></div></div>`;
    document.body.appendChild(ov);
    const $o = id => document.getElementById(id);
    const sync = () => {
      ov.querySelectorAll('[data-wwf]').forEach(i => { const f = i.dataset.wwf; i.checked = f === 'bnd' ? WW.on[4] && WW.on[6] : WW.on[f]; });
      ov.querySelectorAll('[data-wwhand]').forEach(b => { const on = b.dataset.wwhand === WW.hand; b.setAttribute('aria-pressed', on); b.textContent = (on ? '● ' : '') + (b.dataset.wwhand === 'R' ? 'Right-handed' : 'Left-handed'); });
    };
    const drawW = () => { $o('ww-w').innerHTML = wagonSvg(bs, WW.k, true); $o('ww-chart').innerHTML = wagonChart(bs, WW.k); };
    const draw = () => {
      const k = WW.k, seen = bs.slice(0, k).filter(b => b.p === pid), runs = seen.reduce((t, b) => t + b.r, 0), last = bs[k - 1], out = bs.slice(0, k).some(b => b.d === pid);
      $o('ww-w').innerHTML = wagonSvg(bs, k, true); $o('ww-z').innerHTML = zonesSvg(bs, k); $o('ww-chart').innerHTML = wagonChart(bs, k);
      $o('ww-feed').innerHTML = wagonFeed(bs, k, !!W.video);
      $o('ww-runs').textContent = runs; $o('ww-range').value = k;
      $o('ww-lbl').textContent = k === 0 ? 'Before the first ball' : `Ball ${seen.length} of ${bs.filter(b => b.p === pid).length} · over ${last.o}.${last.n}${out ? ' · out' : ''}`;
    };
    const stop = () => { clearTimeout(WW.timer); WW.timer = null; $o('ww-play').textContent = '▶ Play'; };
    const step = () => {
      if (WW.k >= bs.length) return stop();
      WW.k++; WW.anim = 'last'; draw();
      const b = bs[WW.k - 1], quiet = !(b.p === pid && b.a != null);
      WW.timer = setTimeout(step, (quiet ? 120 : 520) / WW.speed);
    };
    const play = () => { if (WW.timer) return stop(); if (WW.k >= bs.length) WW.k = 0; $o('ww-play').textContent = '⏸ Pause'; step(); };
    const goto = i => { stop(); WW.k = i + 1; WW.anim = null; draw(); };
    ov.addEventListener('input', e => { if (e.target.id === 'ww-range') { WW.k = +e.target.value; WW.anim = null; draw(); } });
    ov.addEventListener('change', e => {
      if (e.target.id === 'ww-speed') { WW.speed = +e.target.value; return; }
      const f = e.target.dataset.wwf; if (f == null) return;
      if (f === 'bnd') { WW.on[4] = WW.on[6] = e.target.checked; } else WW.on[f] = e.target.checked;
      WW.anim = null; sync(); draw();
    });
    ov.addEventListener('click', e => {
      const t = e.target;
      if (t === ov || t.closest('[data-wwclose]')) return wagonClose();
      if (t.id === 'ww-play') return play();
      const h = t.closest('[data-wwhand]'); if (h) { WW.hand = h.dataset.wwhand; WW.anim = null; sync(); return draw(); }
      const hl = t.closest('[data-hl]'); if (hl) { stop(); return wagonHighlight(bs, +hl.dataset.hl); }
      const c = t.closest('[data-chart]'); if (c) { const r = c.getBoundingClientRect(); return goto(Math.min(bs.length - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * bs.length)))); }
      const it = t.closest('#ww-w [data-i], #ww-feed [data-i]'); if (it) return goto(+it.dataset.i);
    });
    ov.addEventListener('mouseover', e => { const z = e.target.closest('[data-z]'); if (z && WW.hz !== +z.dataset.z) { WW.hz = +z.dataset.z; WW.anim = null; drawW(); } });
    ov.addEventListener('mouseout', e => { const z = e.target.closest('[data-z]'); if (z && WW.hz != null && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-z]'))) { WW.hz = null; WW.anim = null; drawW(); } });
    ov._esc = ev => { if (ev.key === 'Escape' && !document.getElementById('ww-hl')) wagonClose(); else if (ev.key === 'Escape') document.getElementById('ww-hl').remove(); };
    document.addEventListener('keydown', ov._esc);
    sync(); draw();
  }

