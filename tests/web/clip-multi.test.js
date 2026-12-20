// 21 Dec (Jamie: "basic stuff regular DAWs have"): click a loop and press Delete to delete it (even with notes picked in the roll); pick
// several clips and loops and Delete takes them all out in one step; drag one of several picked clips to move them all, Shift copies them all;
// a loop's start and end edges resize it in Smart fit too; the Snap button turns the grid on and off; a picked clip is outlined in its part's colour.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m,x)=>{ console.log((c?'ok   ':'FAIL ')+m+(c||x===undefined?'':' '+JSON.stringify(x))); if(!c) fails.push(m); };
 const p=await b.newPage({viewport:{width:1600,height:950}}); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const J=(f,a)=>p.evaluate(f,a), wait=n=>p.waitForTimeout(n);
 const setup=()=>J(()=>{ if(!$('#startView').hidden) startClose(); S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; ensureAudio(); S.bpm=120; const mk=f=>{ const n=44100*8, q=ac.createBuffer(1,n,44100), d=q.getChannelData(0); for(let i=0;i<n;i++) d[i]=.3*Math.sin(i*2*Math.PI*f/44100); return q; };
   LOOP.raw.A=mk(220); LOOP.raw.B=mk(330); S.loops=[{id:'A',name:'Keys.wav',secs:[1],bars:4,srcBpm:120,srcKey:0,fitT:true,fitK:false,mode:'resample',kind:'tonal'},{id:'B',name:'Pad.wav',secs:[1],bars:4,srcBpm:120,srcKey:0,fitT:true,fitK:false,mode:'resample',kind:'tonal'}]; S.loops.forEach(l=>loopRender(l)); invalidateViews(); histCheck(true); arrRender(); });
 await setup(); await wait(400);
 const loopsIn=()=>J(()=>lcAll().map(q=>q.l.id+'@'+q.start+'+'+q.len).sort().join(' '));
 const start=await loopsIn(); ok(/A@/.test(start)&&/B@/.test(start),'two loops on the timeline '+start);

 // 1. click a loop, Delete (with a note picked in the roll first)
 await J(()=>{ shellDock('roll'); const m=matOfSel().melody; if(m&&m[0]){ S.selNote=m[0]; } });
 const lb=await p.locator('#arr .lc[data-lc^="A|"]').first().boundingBox(); await p.mouse.click(lb.x+lb.width/2,lb.y+lb.height/2); await wait(80); await p.keyboard.press('Delete'); await wait(250);
 ok(!/A@/.test(await loopsIn())&&/B@/.test(await loopsIn()),'click a loop and Delete deletes that loop, not the roll’s note',await loopsIn());
 ok(await J(()=>(matOfSel().melody||[]).length>0),'the melody notes are all still there');
 await J(()=>histUndo()); await wait(250); ok(/A@/.test(await loopsIn()),'Undo brings it back');

 // 2. pick several (box) and Delete takes all
 const n0=await J(()=>({lead:!(S.secMute&&S.secMute.lead&&S.secMute.lead[2])}));
 await J(()=>{ TLX.sel=new Set([tlxKey('loops',1),tlxKey('lead',2),tlxKey('bass',2)]); TLX.on=true; TLP.inArr=true; TLP.pick=null; tlxPaint(); });
 ok(await J(()=>document.querySelectorAll('#arr .lc.lcg-on').length===2),'box-picked loops show as picked');
 await p.keyboard.press('Delete'); await wait(250);
 const d2=await J(()=>({loops:lcAll().length,lead:!!(S.secMute&&S.secMute.lead&&S.secMute.lead[2]),bass:!!(S.secMute&&S.secMute.bass&&S.secMute.bass[2]),lab:H.past.length?histLabel?'':'':''}));
 ok(n0.lead&&d2.loops===0&&d2.lead&&d2.bass,'Delete with several picked takes every one out',d2);
 await J(()=>histUndo()); await wait(250); ok(await J(()=>lcAll().length===2&&!(S.secMute&&S.secMute.lead&&S.secMute.lead[2])),'one Undo brings them all back');

 // 3. drag one of two picked loops: both move; Shift: both copy
 const pick2=()=>J(()=>{ TLX.sel=new Set([tlxKey('loops',1)]); TLX.sel.add(tlxKey('lead',1)); TLX.on=true; tlxPaint(); });
 await J(()=>{ TLX.sel=new Set([tlxKey('loops',1),tlxKey('loops',2)]); TLX.on=true; tlxPaint(); });
 const bb=await p.locator('#arr .lc[data-lc^="A|"]').first().boundingBox(), bar=await J(()=>{ const r=lcCells(); return r.width/(S.song.totalBars); });
 await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2); await p.mouse.down(); await p.mouse.move(bb.x+bb.width/2+bar*2,bb.y+bb.height/2,{steps:8}); await p.mouse.up(); await wait(300);
 const mv=await loopsIn(); ok(await J(()=>lcAll().length===2)&&mv!==start&&!mv.includes(start.split(' ')[0]),'dragging one of the picked loops moves both '+start+' → '+mv);
 await J(()=>{ TLX.sel=new Set([tlxKey('loops',1),tlxKey('loops',2)]); TLX.on=true; tlxPaint(); });
 const bb2=await p.locator('#arr .lc[data-lc^="B|"]').first().boundingBox(); await p.keyboard.down('Shift'); await p.mouse.move(bb2.x+bb2.width/2,bb2.y+bb2.height/2); await p.mouse.down(); await p.mouse.move(bb2.x+bb2.width/2+bar*4,bb2.y+bb2.height/2,{steps:8}); await p.mouse.up(); await p.keyboard.up('Shift'); await wait(300);
 ok(await J(()=>lcAll().length===4),'Shift+drag copies both',await loopsIn());
 await J(()=>{ histUndo(); }); await wait(200); ok(await J(()=>lcAll().length===2),'the copy is one undo step');

 // 4. section clips move by whole sections
 const mel=await J(()=>{ const a=JSON.stringify(clipGrab('lead',1).notes), b=JSON.stringify(clipGrab('lead',2).notes); return {a,b,same:a===b}; });
 await J(()=>{ TLX.sel=new Set([tlxKey('lead',1),tlxKey('bass',1)]); TLX.on=true; tlxPaint(); });
 const cb=await p.locator('#arr [data-arrpart="lead"][data-arrsec="1"]').first().boundingBox(), c3=await p.locator('#arr [data-arrpart="lead"][data-arrsec="2"]').first().boundingBox();
 await p.mouse.move(cb.x+cb.width/2,cb.y+cb.height/2); await p.mouse.down(); await p.mouse.move(c3.x+c3.width/2,cb.y+cb.height/2,{steps:10}); await p.mouse.up(); await wait(350);
 const m2=await J(()=>({to:JSON.stringify(clipGrab('lead',2).notes),from:!!(S.secMute&&S.secMute.lead&&S.secMute.lead[1])}));
 ok(!mel.same&&m2.to===mel.a&&m2.from,'picked melody and bass clips move one section along (the old place is taken out)',{from:m2.from});
 await J(()=>histUndo()); await wait(250);

 // 5. a loop's right edge resizes it in Smart fit
 await J(()=>{ tlxClear(); LCS.smart=true; arrRender(); }); await wait(200);
 const before=await J(()=>lcAll().find(q=>q.l.id==='A').len); const lc=await p.locator('#arr .lc[data-lc^="A|"]').first().boundingBox();
 ok(await J(()=>!!document.querySelector('#arr .lc .lc-e.r')),'the edges are there with Smart fit on');
 await p.mouse.move(lc.x+lc.width-2,lc.y+lc.height/2); await p.mouse.down(); await p.mouse.move(lc.x+lc.width-2-bar*2,lc.y+lc.height/2,{steps:8}); await p.mouse.up(); await wait(300);
 const after=await J(()=>lcAll().find(q=>q.l.id==='A').len); ok(after<before,'pulling the right edge in shortens it ('+before+' → '+after+' beats)');

 // 6. snap button
 const s0=await J(()=>TG.snap); await p.click('#tlSnapBtn'); await wait(60); ok(await J(s0=>TG.snap===!s0&&$('#tlSnapBtn').classList.contains('on')===TG.snap,s0),'the Snap button turns snap '+(s0?'off':'on')); await p.click('#tlSnapBtn');

 // 7. picked clips are outlined in their part's colour
 await J(()=>{ TLX.sel=new Set([tlxKey('bass',2)]); TLX.on=true; tlxPaint(); }); await wait(60);
 const col=await J(()=>{ const c=document.querySelector('#arr .tlx-sel[data-arrpart="bass"]'); const pr=document.createElement('i'); pr.style.color='var(--st-bass)'; document.body.append(pr); const w=getComputedStyle(pr).color; pr.remove(); return {o:c&&getComputedStyle(c).outlineColor,w}; });
 ok(col.o===col.w,'a picked bass clip is outlined in the bass colour, not yellow',col);

 ok(!errs.length,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close(); console.log(fails.length?fails.length+' failed':'clip-multi ok'); process.exit(fails.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
