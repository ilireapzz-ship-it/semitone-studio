// 7 Dec: in the app, a MIDI keyboard you plug in switches on by itself, like FL (a JN-80 sat unticked in Audio device…).
// The app sends st_midi_inputs {on, added}; the first one at start only fills the list. Settings › Audio & MIDI says which play.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const fake=()=>{ window.__nlog=[]; const L={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); };
 const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.addInitScript(fake); await p.goto(url); await p.waitForTimeout(1400);
 await p.evaluate(()=>__fire('st_init',{plugin:false,standalone:true,project:'',recent:[]})); await p.waitForTimeout(500);
 await p.evaluate(()=>{ const r=$('#boot'); if(r) r.remove(); startClose&&!$('#startView').hidden&&startClose(); S.demo=false; });
 const toasts=()=>p.evaluate(()=>[...document.querySelectorAll('.toast,#toast')].map(t=>t.textContent).join(' | '));
 const kbRow=()=>p.evaluate(()=>{ const r=[...document.querySelectorAll('#setModal .set-pane:not([hidden]) .set-row')].find(x=>x.querySelector('.set-l b')&&x.querySelector('.set-l b').textContent==='MIDI keyboard'); return r?r.querySelector('.set-c').textContent:null; });

 // at start: the app says JN-80 is on (it switched it on just now); no message, the list fills
 const before=await toasts();
 await p.evaluate(()=>__fire('st_midi_inputs',{on:['JN-80'],added:['JN-80']})); await p.waitForTimeout(150);
 ok(!/JN-80/.test(await toasts())||/JN-80/.test(before),'the first message at start says nothing');
 await p.evaluate(()=>setOpen('audio')); await p.waitForTimeout(150);
 let k=await kbRow(); ok(k&&/Playing: JN-80/.test(k)&&/Switch one off/.test(k),'Settings › Audio & MIDI says which keyboard plays: '+k);

 // unplugged while Settings is open: the row updates
 await p.evaluate(()=>__fire('st_midi_inputs',{on:[],added:[]})); await p.waitForTimeout(150);
 k=await kbRow(); ok(k&&/None plugged in/.test(k),'unplugged: the row says none, and that one switches on by itself: '+k);

 // plugged back in: a message, and the row
 await p.evaluate(()=>__fire('st_midi_inputs',{on:['JN-80'],added:['JN-80']})); await p.waitForTimeout(200);
 ok(/JN-80 is plugged in and switched on/.test(await toasts()),'plugging it in says so: '+(await toasts()));
 k=await kbRow(); ok(/Playing: JN-80/.test(k),'and the row shows it again');
 await p.evaluate(()=>__fire('st_midi_inputs',{on:['JN-80','Roland Digital Piano'],added:['Roland Digital Piano']})); await p.waitForTimeout(150);
 k=await kbRow(); ok(/JN-80, Roland Digital Piano/.test(k),'two keyboards are both listed');

 // notes still arrive as before
 ok(await p.evaluate(()=>{ try{ __fire('st_midiin',{m:[0x90,60,100,0x80,60,0]}); return true; }catch(e){ return false; } }),'notes from the app still go in');
 ok(!errs.length,'no page errors '+errs.join(' | '));
 console.log(fails.length?'\n'+fails.length+' failed':'\nall passed'); await b.close(); process.exit(fails.length?1:0); })();
