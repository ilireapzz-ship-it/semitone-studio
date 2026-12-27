// 27 Dec (Jamie): ＋ Part adds a plain empty track. It says Empty with "Pick an instrument" under the name (the ▾ sound list), takes the
// instrument's name once you pick one, and double-clicking the name opens a small window to type a name and Save. Right-click ＋ Part for
// the other kinds of part.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1300); await p.evaluate(()=>{ try{ startClose(); }catch(e){} S.demo=false; histCheck(true); });
 const n0=await p.evaluate(()=>xList().length);
 await p.click('#addPartBtn'); await p.waitForTimeout(300);
 let r=await p.evaluate(()=>{ const x=xList().slice(-1)[0], row=document.querySelector(`#arrRows .tr-n[data-partpop="${x.id}"]`); return {n:xList().length,id:x.id,notes:Object.values(x.notes).flat().length,name:row&&row.querySelector('b').textContent,sub:row&&row.querySelector('small').textContent,pop:!$('#recipePop').hidden,sel:SHELL.part===x.id,label:(H.past[H.past.length-1]||{}).label,bus:!!(S.mix&&S.mix[x.id]&&S.mix[x.id].route&&/^bus-/.test(S.mix[x.id].route.out||''))}; });
 ok(r.n===n0+1&&r.name==='Empty'&&r.notes===0&&!r.pop&&r.sel&&r.label==='Add an empty track','a click on ＋ Part adds one empty track, picked, as one undo step, no menu',r);
 ok(r.sub==='Pick an instrument'&&!r.bus,'under its name it says Pick an instrument (the sound list), and it joins no bus',r);
 const id=r.id, inst=await p.evaluate(id=>{ const k=Object.keys(INSTR).find(k=>INSTR[k].name); S.parts[id].sound='i:'+k; arrRender(); renderStrips('song'); return INSTR[k].name; },id);
 r=await p.evaluate(id=>({row:document.querySelector(`#arrRows .tr-n[data-partpop="${id}"] b`).textContent,tn:trName(id)}),id);
 ok(r.row===inst&&r.tn===inst,'picking a sound names the track after it',{r,inst});
 await p.dblclick(`#arrRows .tr-n[data-partpop="${id}"] b`); await p.waitForTimeout(200);
 r=await p.evaluate(()=>{ const d=document.querySelector('dialog.channelRename'); return d&&d.open?{v:d.querySelector('input').value,btns:[...d.querySelectorAll('button')].map(x=>x.textContent)}:null; });
 ok(r&&r.v===inst&&r.btns.includes('Save'),'double-clicking the name opens a rename window with Save',r);
 await p.fill('dialog.channelRename input','Strat lead'); await p.click('dialog.channelRename button.primary'); await p.waitForTimeout(200);
 r=await p.evaluate(id=>({row:document.querySelector(`#arrRows .tr-n[data-partpop="${id}"] b`).textContent,tn:trName(id),one:document.querySelectorAll('dialog.channelRename').length}),id);
 ok(r.row==='Strat lead'&&r.tn==='Strat lead'&&!r.one,'Save renames it, and the typed name stays when the sound changes',r);
 await p.dblclick('#arrRows .tr-n[data-partpop="bass"] b'); await p.waitForTimeout(200); r=await p.evaluate(()=>{ const d=document.querySelector('dialog.channelRename'); const v=d&&d.querySelector('input').value; if(d) d.close(); return v; });
 ok(r==='Bass','any track can be renamed the same way',r);
 await p.click('#addPartBtn',{button:'right'}); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!$('#recipePop').hidden&&!!document.querySelector('#recipePop [data-xadd="guitar"]')&&xList().length),'right-click ＋ Part opens the other kinds of part');
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
