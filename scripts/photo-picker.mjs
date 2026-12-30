// Choose the 2026 photos for the jaarverslag, on this computer only (nothing is uploaded).
//   python scripts/jaarverslag-photos.py     imports the photos
//   node scripts/photo-picker.mjs [year]     http://localhost:5179/   choices go to media/jaarverslag/photos2026/selection.json
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cropPosition, floatCell } from './print-layout/photo-modules.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const YEAR = process.argv[2] || '2026', PORT = 5179;
const DIR = path.join(ROOT, 'media', 'jaarverslag', `photos${YEAR}`), REPORT = path.join(ROOT, 'dist', `jaarverslag-${YEAR}-test`);
const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const SEL = path.join(DIR, 'selection.json'), CROPS = path.join(DIR, 'crops.json');
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.html': 'text/html; charset=utf-8' };
const publish = () => new Promise((ok, no) => execFile(process.execPath, [path.join(ROOT, 'scripts', 'jv-publish.mjs'), YEAR], { cwd: ROOT, timeout: 600000 }, (e, out, err) => e ? no(new Error(err || e.message)) : ok(out)));
const build = () => new Promise((ok, no) => execFile(process.execPath, [path.join(ROOT, 'scripts', 'build-jaarverslag.mjs'), YEAR], { cwd: ROOT }, (e, out, err) => e ? no(new Error(err || e.message)) : ok(out)));

const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Jaarverslag ${YEAR}: choose photos</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;font:14px/1.45 'Open Sans',Arial,sans-serif;color:#1b2430;background:#eef2f6}
header{position:sticky;top:0;z-index:3;background:#003366;color:#fff;padding:10px 20px;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
h1{font:700 17px Montserrat,Arial;margin:0}header .sp{flex:1}
button,select,header a{font:inherit;border:1px solid #ffffff80;background:transparent;color:#fff;border-radius:6px;padding:5px 12px;cursor:pointer;text-decoration:none}
select option{color:#1b2430}button.main{background:#CC0000;border-color:#CC0000}button:disabled{opacity:.6;cursor:wait}
:focus-visible{outline:3px solid #f5b400;outline-offset:2px}
section{padding:14px 20px 4px}h2{font:700 16px Montserrat,Arial;color:#003366;margin:0 0 2px}h3{font-size:13px;font-weight:600;color:#566273;margin:10px 0 6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.c{background:#fff;border:3px solid transparent;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px #0002;display:flex;flex-direction:column}
.c.on{border-color:#CC0000}.c .im{position:relative;border:0;border-radius:0;padding:0;background:#dde4ec;height:170px;width:100%}
.c img{width:100%;height:100%;object-fit:contain;display:block}.c:not(.on) img{opacity:.75}
.n{position:absolute;top:6px;left:6px;background:#CC0000;color:#fff;border-radius:50%;width:28px;height:28px;font-weight:700;line-height:28px}
.m{padding:6px 8px;font-size:12px;color:#566273;display:flex;gap:6px;align-items:center}.m span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.m button{color:#003366;border-color:#b9c4d3;padding:1px 7px}.low{color:#a65300;font-weight:600}
.c input{margin:0 8px 8px;padding:5px 7px;border:1px solid #b9c4d3;border-radius:5px;font:inherit;font-size:13px}
nav{position:sticky;top:46px;z-index:2;background:#fff;border-bottom:1px solid #d5dce6;padding:8px 20px;display:grid;gap:6px}nav div{display:flex;flex-wrap:wrap;gap:5px}
nav button{color:#003366;border-color:#b9c4d3;border-radius:14px;padding:3px 11px;font-size:13px}nav button[aria-pressed=true]{background:#003366;border-color:#003366;color:#fff}
.doc{position:absolute;bottom:6px;left:6px;background:#0b766b;color:#fff;border-radius:9px;padding:0 7px;font-size:12px}
#crop{background:#fff;border-radius:10px;padding:14px;color:#1b2430;max-width:none}#crop .fr{position:relative;overflow:hidden;background:#dde4ec;cursor:grab;touch-action:none;margin:8px 0}#crop .fr img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;max-width:none;max-height:none;pointer-events:none}#crop .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}#crop button{color:#003366;border-color:#b9c4d3}#crop button.main{color:#fff}#crop .hint{font-size:12px;color:#566273}.im{display:flex;align-items:center;justify-content:center}.tf{position:relative;display:block;overflow:hidden;outline:1px solid #a65300}.tf img{object-fit:cover}.crp{position:absolute;top:6px;right:6px;background:#a65300;color:#fff;border-radius:9px;padding:0 7px;font-size:12px}
dialog{border:0;padding:0;background:transparent;max-width:96vw;max-height:96vh}dialog img{max-width:96vw;max-height:94vh;display:block}dialog::backdrop{background:#000c}[hidden]{display:none!important}
</style></head><body><header><h1>Jaarverslag ${YEAR}: choose photos</h1><span id="cnt"></span><span class="sp"></span><span id="msg" role="status"></span><button id="build">Put in the report</button><a href="/report/index.html" target="_blank">Open report</a><button class="main" id="pub" title="Chosen photos + print proof on the public page (git push)">Publish on the page</button></header><nav id="chips"><div id="secs" role="group" aria-label="Section"></div><div id="shows" role="group" aria-label="Show"></div></nav><main></main><dialog id="zoom"><img alt=""></dialog><dialog id="crop"><b id="ct"></b><div class="hint">Drag the photo to move it in its frame; zoom with the slider or the mouse wheel. The frame has the shape the photo gets in print.</div><div class="row" id="cf" role="group" aria-label="Frame"></div><div class="fr"><img alt=""></div><div class="row"><label>Zoom <input type="range" id="cz" min="1" max="3" step="0.01"></label><span id="cv"></span><span style="flex:1"></span><button id="cr">Automatic</button><button id="cc">Cancel</button><button class="main" id="cs">Save crop</button></div></dialog>
<script>
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));const $=s=>document.querySelector(s);
let D,sel,SEC='all',SHOW='all';const msg=t=>$('#msg').textContent=t;
let timer,saving=Promise.resolve();
function save(){msg('Saving...');clearTimeout(timer);timer=setTimeout(flush,300)}
function flush(){clearTimeout(timer);const body=JSON.stringify(sel);return saving=saving.catch(()=>{}).then(async()=>{const r=await fetch('/save',{method:'POST',headers:{'content-type':'application/json'},body});if(!r.ok){msg('NOT saved: '+await r.text());throw new Error('save')}msg('Saved')})}
const mine=s=>sel[s]||(sel[s]=[]);
function paint(){let tot=0;D.photos.forEach(p=>{const l=mine(p.sec),i=l.findIndex(x=>x.id===p.id),c=document.getElementById(p.id),on=i>=0;if(!c)return;tot+=on;c.classList.toggle('on',on);c.querySelector('.im').setAttribute('aria-pressed',on);c.querySelector('.n').hidden=!on;c.querySelector('.n').textContent=i+1;c.querySelector('input').hidden=!on;
 const v=SHOW,cr=!!D.crops[p.id];c.hidden=(v==='on'&&!on)||(v==='off'&&on)||(v==='oncrop'&&!(on&&cr))||(v==='onauto'&&!(on&&!cr))});
 document.querySelectorAll('section').forEach(s=>{s.hidden=(SEC!=='all'&&SEC!==s.dataset.s)||(SHOW!=='all'&&![...s.querySelectorAll('.c')].some(c=>!c.hidden));s.querySelector('h2 small').textContent=mine(s.dataset.s).length+' of '+s.querySelectorAll('.c').length+' chosen'});
 $('#cnt').textContent=tot+' of '+D.photos.length+' chosen';
 document.querySelectorAll('#secs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===SEC)));document.querySelectorAll('#shows button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===SHOW)))}
fetch('/data').then(r=>r.json()).then(d=>{D=d;sel=d.selection;const secs=[{id:'cover',name:'Omslag'},...d.sections].filter(s=>d.photos.some(p=>p.sec===s.id));
 $('#secs').innerHTML='<button type="button" data-v="all">All sections</button>'+secs.map(s=>'<button type="button" data-v="'+s.id+'">'+esc(s.name)+' <small>'+d.photos.filter(p=>p.sec===s.id).length+'</small></button>').join('');
 $('#shows').innerHTML=[['all','All photos'],['on','Chosen'],['oncrop','Chosen, cropped'],['onauto','Chosen, not cropped'],['off','Not chosen']].map(([v,l])=>'<button type="button" data-v="'+v+'">'+l+'</button>').join('');
 $('main').innerHTML=secs.map(s=>{const ps=d.photos.filter(p=>p.sec===s.id),gs=[...new Set(ps.map(p=>p.group))];
  return '<section data-s="'+s.id+'"><h2>'+esc(s.name)+' <small></small></h2>'+gs.map(g=>'<h3>'+esc(g)+'</h3><div class="grid">'+ps.filter(p=>p.group===g).map(p=>{const cap=(mine(p.sec).find(x=>x.id===p.id)||{}).cap||'';const low=Math.max(p.w,p.h)<1200;
   return '<div class="c" id="'+p.id+'"><button class="im" title="Choose / remove"><img loading="lazy" src="/img/thumb/'+p.id+'.jpg" alt="'+esc(p.name)+'"><b class="n"></b>'+((d.inDoc[p.sec]||[]).includes(p.id)?'<b class="doc">In the document</b>':'')+(d.crops[p.id]?'<b class="crp">Cropped</b>':'')+'</button><div class="m"><span title="'+esc(p.name)+'">'+esc(p.name)+'</span><i class="'+(low?'low':'')+'" title="'+(low?'Small: print no wider than about '+Math.round(p.w/300*2.54)+' cm':'')+'">'+p.w+'x'+p.h+'</i><button data-z>Zoom</button><button data-c>Crop</button></div><input placeholder="Caption" aria-label="Caption" value="'+esc(cap)+'"></div>'}).join('')+'</div>').join('')+'</section>'}).join('');const h=decodeURIComponent(location.hash.slice(1));if(secs.some(s=>s.id===h))SEC=h;Object.keys(d.crops).forEach(thumb);paint()}).catch(e=>msg(e.message));
addEventListener('hashchange',()=>{const h=decodeURIComponent(location.hash.slice(1));if(document.querySelector('#secs [data-v="'+CSS.escape(h)+'"]')){SEC=h;paint()}});
$('#chips').onclick=e=>{const b=e.target.closest('button[data-v]');if(!b)return;if(b.parentNode.id==='secs'){SEC=b.dataset.v;history.replaceState(null,'',SEC==='all'?'#':'#'+SEC)}else SHOW=b.dataset.v;paint();scrollTo(0,0)};
$('main').onclick=e=>{const c=e.target.closest('.c');if(!c)return;if(e.target.closest('[data-z]')){$('#zoom img').src='/img/web/'+c.id+'.jpg';return $('#zoom').showModal()}if(e.target.closest('[data-c]'))return openCrop(c.id);
 if(!e.target.closest('.im'))return;const l=mine(c.closest('section').dataset.s),i=l.findIndex(x=>x.id===c.id);if(i>=0)l.splice(i,1);else l.push({id:c.id,cap:c.querySelector('input').value});paint();save()};
$('main').oninput=e=>{const c=e.target.closest('.c');if(!c)return;const x=mine(c.closest('section').dataset.s).find(x=>x.id===c.id);if(x){x.cap=e.target.value;save()}};
$('#zoom').onclick=()=>$('#zoom').close();
let CR=null;const fr=$('#crop .fr'),fi=$('#crop .fr img');
function showCrop(){fi.style.objectPosition=CR.x+'% '+CR.y+'%';fi.style.transform='scale('+CR.z+')';fi.style.transformOrigin=CR.x+'% '+CR.y+'%';$('#cz').value=CR.z;$('#cv').textContent='x '+Math.round(CR.x)+'% \u00b7 y '+Math.round(CR.y)+'% \u00b7 zoom '+(+CR.z).toFixed(2)}
const FR=[['16:9',16/9],['3:2',3/2],['6:5',1.19],['1:1',1],['4:5',4/5]];
function frame(r){const W=Math.min(innerWidth*.8,720,innerHeight*.6*r);fr.style.width=W+'px';fr.style.height=(W/r)+'px';CR.r=r;$('#cf').querySelectorAll('button').forEach(b=>b.classList.toggle('main',+b.dataset.r===r))}
function thumb(id){const c=document.getElementById(id);if(!c)return;const im=c.querySelector('.im'),img=im.querySelector('img'),k=D.crops[id],tf=img.parentNode.classList.contains('tf')?img.parentNode:null;if(!k){if(tf){tf.replaceWith(img)}img.style.cssText='';return}const r=(D.frames||{})[id]||(D.auto[id]||{}).ratio||1.5;let w=tf;if(!w){w=document.createElement('span');w.className='tf';img.replaceWith(w);w.appendChild(img)}w.style.cssText='aspect-ratio:'+r+';width:min(100%,'+(170*r)+'px)';img.style.cssText='object-position:'+k.x+'% '+k.y+'%;transform:scale('+k.z+');transform-origin:'+k.x+'% '+k.y+'%'}
function openCrop(id){const p=D.photos.find(q=>q.id===id),a=D.auto[id]||{x:50,y:50,ratio:1.5},c=D.crops[id],art=(D.frames||{})[id];CR={id,x:c?c.x:a.x,y:c?c.y:a.y,z:c?c.z:1,auto:a};const r0=art||a.ratio;$('#cf').innerHTML='<span class="hint">Frame:</span>'+[['In the article'+(art?'':' (not placed)'),r0],...FR].map(([l,r])=>'<button data-r="'+r+'">'+l+'</button>').join('');$('#cf').querySelectorAll('button').forEach(b=>b.onclick=()=>frame(+b.dataset.r));frame(r0);fi.src='/img/web/'+id+'.jpg';$('#ct').textContent=p.name+(c?' (cropped by hand)':' (automatic crop)');showCrop();$('#crop').showModal()}
let drag=null;fr.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,cx:CR.x,cy:CR.y};fr.setPointerCapture(e.pointerId)};
fr.onpointermove=e=>{if(!drag)return;const k=100/CR.z;CR.x=Math.min(100,Math.max(0,drag.cx-(e.clientX-drag.x)/fr.clientWidth*k*1.5));CR.y=Math.min(100,Math.max(0,drag.cy-(e.clientY-drag.y)/fr.clientHeight*k*1.5));showCrop()};
fr.onpointerup=()=>drag=null;fr.onwheel=e=>{e.preventDefault();CR.z=Math.min(3,Math.max(1,CR.z-e.deltaY*.001));showCrop()};
$('#cz').oninput=e=>{CR.z=+e.target.value;showCrop()};$('#cc').onclick=()=>$('#crop').close();
$('#cr').onclick=()=>{CR.x=CR.auto.x;CR.y=CR.auto.y;CR.z=1;CR.reset=true;showCrop()};
$('#cs').onclick=async()=>{const body=CR.reset&&CR.z===1&&CR.x===CR.auto.x&&CR.y===CR.auto.y?{id:CR.id,clear:true}:{id:CR.id,x:Math.round(CR.x*10)/10,y:Math.round(CR.y*10)/10,z:Math.round(CR.z*100)/100};const r=await fetch('/crop',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!r.ok)return msg('Crop NOT saved: '+await r.text());if(body.clear)delete D.crops[CR.id];else D.crops[CR.id]=body;msg('Crop saved: press Put in the report');thumb(CR.id);paint();$('#crop').close();const c=document.getElementById(CR.id),b=c.querySelector('.crp');if(body.clear){if(b)b.remove()}else if(!b)c.querySelector('.im').insertAdjacentHTML('beforeend','<b class="crp">Cropped</b>')};
$('#pub').onclick=async e=>{const b=e.target;if(!confirm('Publish the chosen photos and the print proof on the public page? (git push)'))return;b.disabled=true;try{await flush();msg('Publishing (about a minute)...');const r=await fetch('/publish',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});const t=await r.text();msg(r.ok?'Published: live in about two minutes':'Publish failed: '+t.slice(0,300))}catch(x){}b.disabled=false};
$('#build').onclick=async e=>{const b=e.target;b.disabled=true;try{await flush();msg('Building the report...');const r=await fetch('/build',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});msg(r.ok?'Report is ready':'Build failed: '+await r.text())}catch(x){}b.disabled=false};
</script></body></html>`;

const serveFile = async (res, dir, rel) => {
  const f = path.resolve(dir, rel);
  if (!f.startsWith(dir + path.sep) || !TYPES[path.extname(f).toLowerCase()]) { res.writeHead(404); return res.end(); }
  try { const b = await fs.readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()], 'cache-control': 'no-cache' }); res.end(b); } catch { res.writeHead(404); res.end('Not found'); }
};
http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) { res.writeHead(403); return res.end(); }
    if (req.method === 'POST') {
      if (req.headers['content-type'] !== 'application/json') { res.writeHead(415); return res.end(); } // keeps other websites from posting here
      let body = ''; for await (const c of req) body += c;
      if (p === '/save') {
        const s = JSON.parse(body), ids = new Set((await readJson(path.join(DIR, 'manifest.json'), [])).map(x => x.id)), out = {};
        for (const [k, l] of Object.entries(s)) out[k] = l.filter(x => ids.has(x.id)).map(x => ({ id: x.id, cap: String(x.cap || '') }));
        await fs.writeFile(SEL + '.tmp', JSON.stringify(out, null, 1)); await fs.rename(SEL + '.tmp', SEL);
        return res.end('ok');
      }
      if (p === '/crop') { // hand-set crop of one photo: { id, x, y, z } or { id, clear: true }
        const c = JSON.parse(body), ids = new Set((await readJson(path.join(DIR, 'manifest.json'), [])).map(x => x.id));
        if (!ids.has(c.id)) { res.writeHead(400); return res.end('unknown photo'); }
        const all = await readJson(CROPS, {});
        if (c.clear) delete all[c.id];
        else all[c.id] = { x: Math.min(100, Math.max(0, +c.x || 0)), y: Math.min(100, Math.max(0, +c.y || 0)), z: Math.min(3, Math.max(1, +c.z || 1)) };
        await fs.writeFile(CROPS + '.tmp', JSON.stringify(all, null, 1)); await fs.rename(CROPS + '.tmp', CROPS);
        return res.end('ok');
      }
      if (p === '/build') return res.end(await build());
      if (p === '/publish') return res.end(await publish());
    }
    if (p === '/') { res.writeHead(200, { 'content-type': TYPES['.html'] }); return res.end(PAGE); }
    if (p === '/data') {
      const st = await readJson(path.join(ROOT, 'data', `jv-status-${YEAR}.json`));
      res.writeHead(200, { 'content-type': 'application/json' });
      const inDoc = {}, CD = path.join(ROOT, 'media', 'jaarverslag', `copy${YEAR}`); // photos the documents place themselves (they stay, whatever is chosen here)
      for (const f of (await fs.readdir(CD)).filter(f => f.endsWith('.md'))) for (const m of (await fs.readFile(path.join(CD, f), 'utf8')).matchAll(/\[\[(?:img|tab):([0-9a-f]{12})/g)) (inDoc[f.replace(/\.md$/, '').replace(/^u13\.\d$/, 'u13')] ||= []).push(m[1]);
      // the automatic crop (same rule as the report: the frame the photo gets in the text, focal point at a third from the top)
      const photos = await readJson(path.join(DIR, 'manifest.json'), []), prep = await readJson(path.join(DIR, 'prep.json'), {}), auto = {}, frames = await readJson(path.join(DIR, 'frames.json'), {});
      for (const m of photos) { const q = prep[m.id] || {}, ph = { w: q.w || m.w, h: q.h || m.h, fx: q.fx, fy: q.fy, box: q.faces ? q.box : null }, ratio = frames[m.id] || floatCell(ph)[1], [x, y] = cropPosition(ph, ratio); auto[m.id] = { x, y, ratio }; }
      return res.end(JSON.stringify({ photos, selection: await readJson(SEL, {}), sections: st.sections.map(s => ({ id: s.id, name: s.name })), inDoc, crops: await readJson(CROPS, {}), auto, frames }));
    }
    if (p.startsWith('/img/')) return serveFile(res, DIR, p.slice(5));
    if (p.startsWith('/report/')) return serveFile(res, REPORT, p.slice(8));
    res.writeHead(404); res.end();
  } catch (e) { res.writeHead(500); res.end(e.message); }
}).listen(PORT, '127.0.0.1', () => console.log(`Choose photos: http://localhost:${PORT}/  (Ctrl+C to stop)`));
