// 27 Dec (Jamie): zooming the timeline (Ctrl+scroll) keeps the tracks drawn; the volume knob and the roll's notes use the track's own colour;
// the ▾ that opens the sound list is bigger; the Transitions colour tab is as wide as the others; a box dragged in the whole-track piano roll selects notes
// even when it starts in another section.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(), p=await b.newPage({viewport:{width:2000,height:1125}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(2000);
 // 1. zoom in a long way: the track rows are still under the screen, not cut off where the window used to end
 const z=await p.evaluate(async()=>{ for(let i=0;i<6;i++) tlZoomTo(TLZ*1.4,1200); await new Promise(r=>setTimeout(r,300)); const A=$('#arr'), R=$('#arrRows').getBoundingClientRect(), row=document.querySelector('#arrRows .arr-row.track').getBoundingClientRect(), hit=[600,1200].map(x=>{ const e=document.elementFromPoint(x,row.top+row.height/2); return !!(e&&e.closest('#arrRows')); }); return {tlz:TLZ,sl:A.scrollLeft,right:R.right,rowRight:row.right,hit}; });
 console.log(JSON.stringify(z)); ok(z.tlz>5&&z.sl>1000,'zoomed in and scrolled'); ok(z.hit.every(Boolean),'the tracks are drawn across the screen after zooming'); ok(Math.abs(z.right-z.rowRight)<2,'the tracks’ box is as long as the zoomed rows (so the fade sits at the song’s end)');
 await p.evaluate(()=>tlZoomTo(1,0));
 // 2. colours: knob and roll notes match the track's tab
 const c=await p.evaluate(()=>{ arrRender(); const out={}; ['drums','chords','bass','lead'].forEach(t=>{ const row=document.querySelector(`#arrRows .arr-row[data-track="${t}"]`), tab=row.style.getPropertyValue('--vivid').trim().toLowerCase(), lit=[...row.querySelectorAll('[data-pkn] svg line')].map(l=>(l.getAttribute('stroke')||'').toLowerCase()).filter(s=>s.startsWith('#')); out[t]={tab,knob:lit[0]||'',roll:String(partColor(t)).toLowerCase()}; }); return out; });
 console.log(JSON.stringify(c)); ok(Object.values(c).every(x=>x.tab&&x.knob===x.tab),'each track’s volume knob is its tab colour'); ok(Object.values(c).every(x=>x.roll===x.tab),'the piano roll draws its notes in the track’s colour');
 // 3. the ▾ and the Transitions tab
 const s=await p.evaluate(()=>{ const sm=document.querySelector('#arrRows .tr-h:not(.au-h) .tr-n small'), fs=parseFloat(getComputedStyle(sm,'::after').fontSize), tr=document.querySelector('#arrRows .arr-row.trl-row>.arr-name'), tk=document.querySelector('#arrRows .arr-row.track>.arr-name'); return {fs,tr:getComputedStyle(tr).borderLeftWidth,tk:getComputedStyle(tk).borderLeftWidth}; });
 console.log(JSON.stringify(s)); ok(s.fs>=16,'the sound-list ▾ is bigger'); ok(s.tr===s.tk,'the Transitions colour tab is as wide as a track’s');
 // 4. box select in the whole-track roll, starting in the empty intro
 const info=await p.evaluate(()=>{ trSelectPart('lead'); renderRoll(); const r=$('#roll').getBoundingClientRect(); return {whole:rollWhole(),r:[r.left,r.top,r.width,r.height],x0:ROLLW.x0,w:ROLLW.w,off:ROLLW.off||0}; });
 const [L,T,,H]=info.r, drag=async(a,z)=>{ await p.mouse.move(L+a,T+40); await p.mouse.down(); await p.mouse.move(L+(a+z)/2,T+H/2,{steps:5}); await p.mouse.move(L+z,T+H-30,{steps:5}); await p.mouse.up(); return p.evaluate(()=>({n:S.selSet.size,sel:S.sel})); };
 const m1=await drag(info.x0[0]-info.off+5,info.x0[1]-info.off+info.w[1]/2), m2=await drag(info.x0[1]-info.off+5,info.x0[1]-info.off+info.w[1]-5);
 console.log(JSON.stringify({m1,m2})); ok(info.whole,'the roll shows the whole track'); ok(m1.n>0&&m1.sel===1,'a box that starts in an empty section selects the notes it covers in the next one'); ok(m2.n>m1.n,'a box over a whole section selects all of them');
 // 5. with tall tracks the timeline scrolls down: the playhead still runs past the last track
 await p.evaluate(()=>{ for(let i=0;i<6;i++) xAdd('pad'); tlZoomTo(4,600); $('#playBtn')?$('#playBtn').click():play(); }); await p.waitForTimeout(1500);
 const ph=await p.evaluate(()=>{ const A=$('#arr'); A.style.height=A.style.maxHeight='200px'; A.scrollTop=A.scrollHeight; return new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>{ const h=$('#arrHead').getBoundingClientRect(), rows=[...document.querySelectorAll('#arrRows .arr-row')], last=rows[rows.length-1].getBoundingClientRect(), mk=$('#arrMark'); res({st:A.scrollTop,head:h.bottom,last:last.bottom,mk:mk.style.height,hd:$('#arrHead').style.height}); }))); });
 await p.evaluate(()=>{ try{ stopPlay(); }catch(e){} const A=$('#arr'); A.style.height=A.style.maxHeight=''; });
 console.log(JSON.stringify(ph)); ok(ph.st>0&&ph.head>=ph.last-1,'scrolled down, the playhead still reaches the last track'); ok(ph.mk===ph.hd,'the stopped marker is as tall');
 console.log(JSON.stringify(errs)); ok(!errs.length,'no page errors');
 await b.close(); if(fails.length){ console.log('FAILED: '+fails.length); process.exit(1); } console.log('all good'); })();
