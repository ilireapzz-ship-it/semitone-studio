// 27 Dec (Jamie): right-click in the piano roll deletes like FL Studio: right-click a note deletes it, hold the right button and sweep
// across notes to delete them all, and no menu opens afterwards. Ctrl + right-click still opens the roll's menu.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1300);
 const setup=()=>p.evaluate(async()=>{ try{ startClose(); }catch(e){} SHELL.part='lead'; S.editLayer='melody'; shellDock('roll'); await new Promise(r=>setTimeout(r,250)); renderRoll(); const cv=$('#roll'), R=cv.getBoundingClientRect(), notes=[]; for(let x=S.rl.top+5;x<0;x++); for(let px=10;px<S.rl.W-10&&notes.length<6;px+=3){ for(let py=S.rl.top+2;py<cv.clientHeight-2;py+=3){ const q=hitNote(px,py); if(q&&!notes.some(n=>n.src===q.n.src)){ notes.push({src:q.n.src,x:R.left+px,y:R.top+py}); break; } } } return {notes:notes.map(n=>({x:n.x,y:n.y})),count:rollArr().length}; });
 const cnt=()=>p.evaluate(()=>rollArr().length), menu=()=>p.evaluate(()=>{ const m=$('#ctxMenu'); return !!m&&!m.hidden&&getComputedStyle(m).display!=='none'&&m.getBoundingClientRect().width>0; });
 let s=await setup(); ok(s.notes.length>=3,'found notes to try on',s);
 await p.mouse.move(s.notes[0].x,s.notes[0].y); await p.mouse.down({button:'right'}); await p.waitForTimeout(60); await p.mouse.up({button:'right'}); await p.waitForTimeout(150);
 ok(await cnt()===s.count-1,'right-click on a note deletes it'); ok(!await menu(),'and no menu opens');
 s=await setup(); const a=s.notes[1], z=s.notes[s.notes.length-1]; const before=s.count;
 await p.mouse.move(s.notes[0].x,s.notes[0].y); await p.mouse.down({button:'right'}); for(const n of s.notes.slice(1)){ await p.mouse.move(n.x,n.y,{steps:4}); await p.waitForTimeout(30); } await p.mouse.up({button:'right'}); await p.waitForTimeout(200);
 const after=await cnt(); ok(after<=before-s.notes.length+1&&after<before,'holding the right button and sweeping deletes the notes it passes',{before,after,swept:s.notes.length}); ok(!await menu(),'no menu after letting go');
 await p.waitForTimeout(1600); s=await setup(); const ex=await p.evaluate(()=>{ const cv=$('#roll'), R=cv.getBoundingClientRect(); for(let py=cv.clientHeight-4;py>S.rl.top;py-=3) for(let px=S.rl.W-12;px>10;px-=7) if(!hitNote(px,py)) return {x:R.left+px,y:R.top+py}; return null; });
 await p.keyboard.down('Control'); await p.mouse.click(ex.x,ex.y,{button:'right'}); await p.keyboard.up('Control'); await p.waitForTimeout(200);
 ok(await menu()&&await cnt()===s.count,'Ctrl + right-click still opens the menu and deletes nothing');
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
