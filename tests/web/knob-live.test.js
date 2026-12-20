// 21 Dec (Jamie: "the volume knob in the instrument tabs on the timeline are laggy and not instantaneous ... check that the cause isn't effecting anything else").
// Causes found: in the app the engine heard a new level only when you let go (and then only from each part's next note: Source/Synth.h, tested in
// synth_test "a held note follows the fader"); on a part with a volume lane the page restarted playback 120 ms after the last move; and the live
// mixer's earTick had taken the name of the microphone's listener, so nothing that listens to you singing or playing heard anything.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(), errs=[], fails=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(x===undefined?'':' '+JSON.stringify(x))); };
 const open=async app=>{ const p=await b.newPage({viewport:{width:1500,height:950}}); p.setDefaultTimeout(8000); p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(app=>{ window.__noStart=1; if(!app) return; window.__nlog=[]; const L={}; window.__JUCE__={backend:{addEventListener:(e,f)=>{(L[e]=L[e]||[]).push(f); return [e,f];},removeEventListener(){},emitEvent:(e,d)=>{ __nlog.push([e,performance.now(),d]); }},initialisationData:{}}; window.__fire=(e,d)=>(L[e]||[]).forEach(f=>f(d)); },app);
  await p.goto(url); await p.waitForTimeout(1500); if(app) await p.evaluate(()=>__fire('st_init',{standalone:true,lib:true,lib2:true,sr:44100}));
  await p.evaluate(()=>{ if(!$('#startView').hidden) startClose(); S.demo=false; ensureAudio(); S.auto={}; S.volTrim={}; histCheck(true); arrRender(); renderStrips('song'); }); await p.waitForFunction(()=>{ const x=document.getElementById('boot'); if(!x||x.hidden) return true; const c=getComputedStyle(x); return c.display==='none'||c.visibility==='hidden'||c.pointerEvents==='none'; },null,{timeout:8000}); await p.waitForTimeout(200); return p; }; /* the app's loading cover (#boot) goes after st_init */
 const drag=async(p,sel,dy)=>{ const box=await p.locator(sel).first().boundingBox(), x=box.x+box.width/2, y=box.y+box.height/2; await p.mouse.move(x,y); await p.mouse.down(); for(let i=1;i<=20;i++){ await p.mouse.move(x,y+dy*i/20); await p.waitForTimeout(20); } return async()=>{ await p.mouse.up(); }; };
 const lane=()=>{ autSecs().forEach((s,si)=>{ const A=autoSec('song',si,true); A.chords=A.chords||{}; A.chords.vol=[{t:0,v:.7},{t:s.bars*METERS[S.meter].B,v:.7}]; }); histCheck(true); arrRender(); };

 // the page, a part with a volume lane, playing: the knob moves the part's trim at once, playback is never restarted
 let p=await open(false), J=(f,a)=>p.evaluate(f,a);
 await J(lane); await J(()=>{ play('song'); }); await p.waitForTimeout(900);
 await J(()=>{ window.__starts=0; const pa=window.playAt; window.playAt=function(){ __starts++; return pa.apply(this,arguments); }; });
 const g0=await J(()=>{ const q=master.buses['song:chords']; return {trim:q.trim&&+q.trim.gain.value.toFixed(3),vol:+q.vol.gain.value.toFixed(3)}; });
 let up=await drag(p,'#arr [data-pkn="chords"]',-30); await p.waitForTimeout(80);
 const g1=await J(()=>{ const q=master.buses['song:chords']; return {trim:+q.trim.gain.value.toFixed(3),want:autTrim('chords'),vol:+q.vol.gain.value.toFixed(3)}; }); await up(); await p.waitForTimeout(300);
 ok(g0.trim===1&&Math.abs(g1.trim-g1.want)<.02&&g1.want>1.5,'a part with a volume lane: the knob is heard while you drag (its own trim)',{g0,g1});
 ok(Math.abs(g1.vol-g0.vol)<.02,'and the lane itself is left as it is',[g0.vol,g1.vol]);
 ok(await J(()=>__starts)===0,'playback is never restarted',await J(()=>__starts));
 // after a restart, a fresh bus has the same total: lane on the fader, trim on its own gain
 const g2=await J(async()=>{ stopPlay(); play('song'); await new Promise(r=>setTimeout(r,500)); const q=master.buses['song:chords']; return {tot:+(q.vol.gain.value*q.trim.gain.value).toFixed(3),want:+(tV(tdef('song','chords','vol'),.7)*autTrim('chords')).toFixed(3)}; });
 ok(Math.abs(g2.tot-g2.want)<.02,'played again from the start: lane × trim, the same level',g2);
 // without a lane, as before: straight onto the fader
 await J(()=>{ stopPlay(); S.auto={}; S.volTrim={}; histCheck(true); arrRender(); play('song'); }); await p.waitForTimeout(700);
 up=await drag(p,'#arr [data-pkn="bass"]',30); await p.waitForTimeout(80);
 const g3=await J(()=>{ const q=master.buses['song:bass']; return {g:+q.vol.gain.value.toFixed(3),want:+S.parts.bass.vol.toFixed(3),trim:+q.trim.gain.value.toFixed(3)}; }); await up();
 ok(Math.abs(g3.g-g3.want)<.03&&g3.want<.6&&g3.trim===1,'no lane: the fader moves while you drag',g3);
 await J(()=>stopPlay());

 // renders: a trimmed lane sounds as it did before this change (fader × trim, same numbers)
 const rr=await J(async()=>{ const P=window.__pp=window.__pp||{}; const one=async()=>{ const q=await renderSpan({sr:22050,from:0,to:8,tail:0,only:'chords',pre:true}), d=q.getChannelData(0); let e=0; for(let i=0;i<d.length;i++) e+=d[i]*d[i]; return 10*Math.log10(e/d.length+1e-12); };
  autSecs().forEach((s,si)=>{ const A=autoSec('song',si,true); A.chords={vol:[{t:0,v:.7},{t:s.bars*METERS[S.meter].B,v:.7}]}; }); S.volTrim={}; histCheck(true); const a=await one(); autSetTrim('chords',.5); histCheck(true); const c=await one(); return +(c-a).toFixed(2); });
 ok(Math.abs(rr+6.02)<.15,'a render with the trim at −6 dB is 6 dB quieter',rr);

 // the microphone's listener is its own again, and hears a note
 const mic=await J(()=>{ const ev=[]; const f=e=>ev.push(e); MIC.subs.add(f); const was={an:MIC.an,buf:MIC.buf}; const sr=ac.sampleRate; let ph=0; MIC.an={getFloatTimeDomainData(x){ for(let i=0;i<x.length;i++){ x[i]=.3*Math.sin(ph); ph+=2*Math.PI*220/sr; } }}; MIC.buf=new Float32Array(4096); for(let i=0;i<12;i++) earTick(); MIC.subs.delete(f); MIC.an=was.an; MIC.buf=was.buf; const m=ev.map(e=>e&&(e.m!=null?e.m:e.midi!=null?Math.round(e.midi):e.note)).filter(x=>x!=null); return {mine:/MIC\.an/.test(earTick.toString()),live:typeof hearTick==='function',n:ev.length,m:[...new Set(m)]}; });
 ok(mic.mine&&mic.live,'earTick is the microphone listener again; the live mixer has hearTick',mic);
 ok(mic.n>0&&mic.m.includes(57),'it hears a 220 Hz note as A3',mic);
 await p.close();

 // the app: the engine gets the new level while you drag (not only when you let go), and not more than ~every 60 ms
 p=await open(true); J=(f,a)=>p.evaluate(f,a);
 const st=async(sel,dy)=>{ await J(()=>{ window.__n0=__nlog.length; }); const u=await drag(p,sel,dy); const mid=await J(()=>__nlog.slice(__n0).filter(e=>e[0]==='st_timeline').map(e=>e[1])); await u(); await p.waitForTimeout(250); const all=await J(()=>__nlog.slice(__n0).filter(e=>e[0]==='st_timeline').map(e=>e[1])); const span=mid.length>1?mid[mid.length-1]-mid[0]:0; return {mid:mid.length,all:all.length,span:Math.round(span),most:Math.ceil(span/55)+2}; }; /* Semitone's own resends may land in between, so count, not gaps */
 const a1=await st('#arr [data-pkn="chords"]',30);
 ok(a1.mid>=3,'the part knob: the app hears it while you drag',a1); ok(a1.mid<=a1.most,'not more than about every 60 ms',a1);
 const last=await J(()=>{ const t=[...__nlog].reverse().find(e=>e[0]==='st_timeline')[2], q=(t.sound&&t.sound.parts||[]).find(x=>x&&x.ch===nativeFxCh('chords')); return {sent:q&&q.level,want:+stripVol('song','chords').toFixed(4)}; });
 ok(last.sent!=null&&Math.abs(last.sent-last.want)<.01,'and the last one carries where you stopped',last);
 await J(()=>{ document.querySelector('.lens [data-lens="mix"]').click(); }); await p.waitForTimeout(400);
 const a2=await st('#cMix .strip[data-ch="melody"] .sf[data-sf], #cMix .strip[data-ch="lead"] .sf[data-sf]',40);
 ok(a2.mid>=3,'the mixer fader too',a2);
 await J(lane); const a3=await st('#arr [data-pkn="chords"]',-20);
 ok(a3.mid>=3,'and a part with a volume lane',a3);

 ok(!errs.length,'no page errors',errs); console.log(fails.length?`${fails.length} FAILED`:'all passed'); await b.close(); process.exit(fails.length?1:0); })();
