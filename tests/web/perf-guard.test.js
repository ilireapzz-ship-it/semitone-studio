// Speed guard (27 Dec, after a round of changes made by another agent froze the app):
// 1. sitting idle restyles little (the visualiser and the timeline mark rest once nothing moves; a few meters and labels still tick),
// 2. clicking sections and opening the mixer restyles only a small share of the page per redraw
//    (a :has() rule on a big container made every redraw restyle ~10x the elements; use a class set from JS instead),
// 3. two parts on one channel never make the app load and unload a plug-in over and over (it loaded Opus twice a second).
const {chromium}=require('playwright'); const fs=require('fs'), os=require('os'), path=require('path');
const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m); };
 const p=await b.newPage({viewport:{width:1500,height:950}}); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const trace=async(name,f)=>{ const file=path.join(os.tmpdir(),'perf-guard-'+name+'-'+process.pid+'.json'); await b.startTracing(p,{path:file,categories:['devtools.timeline','disabled-by-default-devtools.timeline']}); await f(); await b.stopTracing();
   const t=JSON.parse(fs.readFileSync(file,'utf8')); fs.unlinkSync(file); let n=0,el=0; (t.traceEvents||t).forEach(e=>{ if(e.name==='UpdateLayoutTree'&&e.ph==='X'){ n++; el+=(e.args&&e.args.elementCount)||0; } }); return {n,el,per:n?el/n:0}; };
 const dom=await p.evaluate(()=>document.getElementsByTagName('*').length);
 // 1. idle
 await p.mouse.move(5,5); await p.waitForTimeout(4500);
 const idle=await trace('idle',()=>p.waitForTimeout(3000)); console.log('idle',JSON.stringify(idle));
 const idleShare=idle.el/3/dom; ok(idleShare<2,`idle for 3 s: ${idle.n} redraws restyle ${idleShare.toFixed(2)} pages a second (under 2; the meters and labels still tick, 27 Dec: 0.8)`);
 // 2. clicks and the mixer
 const work=await trace('work',async()=>{ for(let i=0;i<6;i++){ await p.evaluate(i=>{ const s=document.querySelectorAll('#timeline .sec'); if(s.length) s[i%s.length].click(); },i); await p.waitForTimeout(300); }
   await p.click('.lens [data-lens="mix"]'); await p.waitForTimeout(1500); await p.click('.lens [data-lens="write"]'); await p.waitForTimeout(800); });
 const share=work.per/dom; console.log('work',JSON.stringify(work),'dom',dom,'share',share.toFixed(3));
 ok(share<0.06,`a redraw restyles ${(share*100).toFixed(1)}% of the page on average (under 6%)`);
 // 3. one plug-in per channel
 const r=await p.evaluate(()=>{ const sent=[]; const was=window.nEmit; window.nEmit=(id,o)=>{ if(id==='st_host_load') sent.push(o); };
   try{ const x=xMake('texture','',[0],{sound:'h:VST3-Test Synth-1-2'}); if(!x) return {err:'no part'}; S.extra=[...xList(),x]; xSync(); const ch=hostCh(x.id); if(((S.parts[x.id]||{}).sound||'')!==x.sound) return {err:'sound not seen',s:(S.parts[x.id]||{}).sound};
     MOUT.map.song.drums={on:true,ch}; const ready=BOOT.ready; BOOT.ready=true; NATIVE.plugin=false;
     for(let i=0;i<6;i++) hostSync(); BOOT.ready=ready; MOUT.map.song.drums={on:true,ch:9}; S.extra=xList().filter(q=>q!==x); xSync();
     const mine=sent.filter(o=>o.ch===ch); return {loads:mine.filter(o=>o.id).length,unloads:mine.filter(o=>!o.id).length}; }
   finally{ window.nEmit=was; } });
 console.log('host',JSON.stringify(r)); ok(r.loads===1&&r.unloads===0,'a part with no plug-in on the same channel never unloads another part\'s plug-in');
 console.log(fails.length?fails.length+' FAILED: '+fails.join(' / '):'all passed'); console.log(errs.slice(0,6)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
