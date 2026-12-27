// 28 Dec (Jamie): in the sampler, click anywhere on the waveform to play from there (or jump there while it plays), instead of waiting for it.
// Also: a loop on the timeline that carries on into the next bar plays as one piece (no click at bar lines), and a picked loop clip has the gold edge.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; window.__smpSync=1; }); await p.goto(url); await p.waitForTimeout(1500);
 // a tone that loops without a seam, 117 BPM, two bars: any jump in the output comes from how it is played
 const id=await p.evaluate(async()=>{ try{ startClose(); }catch(e){} S.bpm=117; const sr=44100, n=Math.round(sr*8*60/117), buf=new ArrayBuffer(44+n*2), v=new DataView(buf), w=(q,s)=>{ for(let i=0;i<s.length;i++) v.setUint8(q+i,s.charCodeAt(i)); }; w(0,'RIFF'); v.setUint32(4,36+n*2,true); w(8,'WAVEfmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,sr,true); v.setUint32(28,sr*2,true); v.setUint16(32,2,true); v.setUint16(34,16,true); w(36,'data'); v.setUint32(40,n*2,true);
   const f0=Math.round(331*n/sr)/(n/sr); for(let i=0;i<n;i++) v.setInt16(44+i*2,Math.round(.5*Math.sin(2*Math.PI*f0*i/sr)*32767),true);
   const l=await loopAddFile({name:'pad_drone_117.wav',arrayBuffer:async()=>buf},1); l.fitK=false; l.kind='drums'; loopRender(l); await new Promise(r=>setTimeout(r,400)); return l.id; });
 const joins=await p.evaluate(async id=>{ const l=S.loops.find(q=>q.id===id); ['lead','chords','bass','drums'].forEach(q=>{ if(S.parts[q]) S.parts[q].on=false; }); const res=await renderSpan({sr:48000,from:trsBeatOfSec(1),to:trsBeatOfSec(2),only:ltOf(l),tail:0}); const d=(res.buf||res).getChannelData(0); let mx=0, lvl=0; for(let i=4800;i<d.length-4800;i++){ lvl=Math.max(lvl,Math.abs(d[i])); mx=Math.max(mx,Math.abs(d[i+1]-2*d[i]+d[i-1])); } return {mx,lvl}; },id);
 ok(joins.lvl>.3&&joins.mx<.003,'a loop plays across bar lines without a jump (no clicks inside it)',joins);
 // the gold edge on a picked loop clip, gone after a click elsewhere
 const bx=await p.evaluate(()=>{ const r=$('#arr .lc').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,ox:r.right+60}; });
 await p.mouse.click(bx.x,bx.y); await p.waitForTimeout(250); const g1=await p.evaluate(()=>getComputedStyle($('#arr .lc')).outlineColor);
 await p.mouse.click(bx.ox,bx.y); await p.waitForTimeout(250); const g2=await p.evaluate(()=>{ const c=$('#arr .lc'), cs=getComputedStyle(c); return {on:c.classList.contains('lc-on'),o:cs.outlineStyle}; });
 ok(g1==='rgb(233, 196, 106)'&&!g2.on&&g2.o==='none','a picked loop has the gold edge, and it goes when you click off',{g1,g2});
 // the sampler: click to play from there
 await p.evaluate(id=>{ smpOpen(id); },id); await p.waitForTimeout(400);
 const at=async fr=>{ const r=await p.evaluate(()=>{ const r=$('#smpCv').getBoundingClientRect(); return {x:r.left,y:r.top+r.height/2,w:r.width}; }); await p.mouse.click(r.x+r.w*fr,r.y); await p.waitForTimeout(120); return p.evaluate(()=>{ const P=SMP.play; if(!P) return null; return +((((ac.currentTime-P.at)%P.dur)+P.dur)%P.dur/P.dur).toFixed(3); }); };
 const a=await at(.5); ok(a!=null&&a>.47&&a<.56,'a click halfway along plays from halfway',a);
 const c=await at(.2); ok(c!=null&&c>.17&&c<.26,'a click while it plays jumps there',c);
 await p.evaluate(()=>smpStop());
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
