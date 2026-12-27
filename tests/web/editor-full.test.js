// 27 Dec (Jamie): a full-screen editor, the other half of Hide the editor. ⛶ (or Ctrl+Shift+F, or View › Full-screen editor) gives the
// editor the whole window: the timeline, its divider and the side column hide. Esc or ⛶ again brings them back.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1300);
 await p.evaluate(async()=>{ try{ startClose(); }catch(e){} shellDock('roll'); await new Promise(r=>setTimeout(r,300)); });
 const st=()=>p.evaluate(()=>({full:document.body.classList.contains('sp-full'),arr:$('#arr').offsetParent!==null,side:$('#songSide').offsetParent!==null,dock:Math.round($('#ss_dock').getBoundingClientRect().height),roll:Math.round($('#roll').getBoundingClientRect().height),win:innerHeight}));
 const a=await st(); await p.click('#drFull'); await p.waitForTimeout(250); const f=await st();
 ok(f.full&&!f.arr&&!f.side,'⛶ hides the timeline and the side column',f);
 ok(f.dock>a.dock+150&&f.roll>a.roll+100,'the editor and the piano roll grow into the room',{a,f});
 await p.keyboard.press('Escape'); await p.waitForTimeout(250); const e=await st(); ok(!e.full&&e.arr&&e.side,'Esc brings the timeline back',e);
 await p.keyboard.press('Control+Shift+F'); await p.waitForTimeout(200); ok((await st()).full,'Ctrl+Shift+F goes full screen');
 await p.click('#drFull'); await p.waitForTimeout(200); ok(!(await st()).full,'and ⛶ again comes back');
 await p.evaluate(()=>actRun('Full-screen editor')); await p.waitForTimeout(200); ok((await st()).full,'View › Full-screen editor does it too'); await p.evaluate(()=>edFull(false));
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
