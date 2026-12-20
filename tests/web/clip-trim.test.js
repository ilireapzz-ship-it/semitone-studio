// 21 Dec (Jamie: "clicking on the beginning and end edges of a clip in both MIDI and Prints, to change the length of them"): drag a clip's
// edge to trim it. Notes outside the window don't play (heard, MIDI export and the app's engine), audio prints are cut too, pulling the edge back
// brings it all back, it's one undo step, saved with the song, and follows the section when sections move.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m,x)=>{ console.log((c?'ok   ':'FAIL ')+m+(c||x===undefined?'':' '+JSON.stringify(x))); if(!c) fails.push(m); };
 const p=await b.newPage({viewport:{width:1600,height:950}}); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const J=(f,a)=>p.evaluate(f,a), wait=n=>p.waitForTimeout(n);
 await J(()=>{ if(!$('#startView').hidden) startClose(); S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; TG.snap=true; TG.lines='1'; tlGridSave(); histCheck(true); }); await wait(300);
 const midiLead=()=>J(()=>{ MIDI_SEC=1; let u; try{ u=buildMidi(); } finally { MIDI_SEC=null; } const m=parseMidi(u.buffer||u); const tr=(m.tracks||m).find(t=>/Melody/i.test(t.name||''))||{notes:[]}; return (tr.notes||[]).map(n=>[+(n.b!=null?n.b:n.start).toFixed(2),+(n.bd!=null?n.bd:n.dur).toFixed(2)]); });
 const m0=await midiLead(); ok(m0.length>3&&m0.some(n=>n[0]>=16),'Verse 1’s melody has notes in its second half',m0.length);

 // drag the right edge of Melody in Verse 1 to the middle
 const c=await p.locator('#arr [data-arrpart="lead"][data-arrsec="1"]').first().boundingBox();
 ok(await J(()=>!!document.querySelector('#arr [data-arrpart="lead"][data-arrsec="1"] .cw-e.r')),'a MIDI clip has start and end edges');
 await p.mouse.move(c.x+c.width-2,c.y+c.height/2); await p.mouse.down(); await p.mouse.move(c.x+c.width/2+3,c.y+c.height/2,{steps:10}); await p.mouse.up(); await wait(300);
 const w=await J(()=>({w:S.clipWin&&S.clipWin.lead&&S.clipWin.lead[1],dim:!!document.querySelector('#arr [data-arrpart="lead"][data-arrsec="1"] .cw-dim.r'),editor:H.past.length?H.past[H.past.length-1].label:''}));
 ok(JSON.stringify(w.w)==='[0,16]'&&w.dim,'pulling the end in to the middle trims it to 4 bars on the grid, the cut part drawn dim',w);
 const m1=await midiLead(); ok(m1.length&&m1.every(n=>n[0]<16&&n[0]+n[1]<=16.01)&&m1.length<m0.length,'MIDI (and so the app’s engine) drops the notes past the end and stops a note at it',{before:m0.length,after:m1.length});
 ok(await J(()=>JSON.stringify(projectData()).includes('"clipWin"')),'saved with the song');

 // heard: the second half of Verse 1 is silent on the melody
 const lv=await J(async()=>{ const st=S.song.sections[1].startBar*METERS[S.meter].B; const buf=await renderSpan({sr:22050,only:'lead',from:st,to:st+32}); const d=buf.getChannelData(0), h=Math.floor(d.length/2), rms=(a,z)=>{ let s=0; for(let i=a;i<z;i++) s+=d[i]*d[i]; return Math.sqrt(s/Math.max(1,z-a)); }; return {a:rms(0,h),b:rms(h+Math.floor(.3*22050),d.length)}; });
 ok(lv.a>0.003&&lv.b<lv.a*.02,'heard: the melody stops where the clip ends',lv);

 // undo, redo
 await J(()=>histUndo()); await wait(200); ok(await J(()=>!(S.clipWin&&S.clipWin.lead&&S.clipWin.lead[1])),'Undo puts the whole clip back');
 await J(()=>histRedo()); await wait(200); ok(await J(()=>!!(S.clipWin&&S.clipWin.lead&&S.clipWin.lead[1])),'Redo trims it again');

 // the start edge
 const c2=await p.locator('#arr [data-arrpart="bass"][data-arrsec="2"]').first().boundingBox();
 await p.mouse.move(c2.x+2,c2.y+c2.height/2); await p.mouse.down(); await p.mouse.move(c2.x+c2.width/4+2,c2.y+c2.height/2,{steps:10}); await p.mouse.up(); await wait(300);
 ok(await J(()=>JSON.stringify(S.clipWin.bass&&S.clipWin.bass[2])==='[8,32]'),'pulling the start in trims the beginning',await J(()=>S.clipWin.bass));

 // pull the end back out: untrimmed
 const c3=await p.locator('#arr [data-arrpart="lead"][data-arrsec="1"]').first().boundingBox();
 await p.mouse.move(c3.x+c3.width/2-3,c3.y+c3.height/2); await p.mouse.down(); await p.mouse.move(c3.x+c3.width+20,c3.y+c3.height/2,{steps:10}); await p.mouse.up(); await wait(300);
 ok(await J(()=>!(S.clipWin.lead&&S.clipWin.lead[1])),'pulling the end back out brings everything back');

 // a section move carries the trim
 await J(()=>{ secMove(2,4,false); }); await wait(300);
 ok(await J(()=>{ const i=S.song.sections.findIndex(s=>/Chorus 1/.test(s.name)); return JSON.stringify(S.clipWin.bass&&S.clipWin.bass[i])==='[8,32]'; }),'moving the section takes its trim along',await J(()=>[S.clipWin.bass,S.song.sections.map(s=>s.name)]));
 await J(()=>histUndo()); await wait(200);

 // prints (audio takes): the edges are there, and the app's engine gets the take cut to the window
 const tk=await J(async()=>{ ensureAudio(); const n=44100*8, q=ac.createBuffer(1,n,44100), d=q.getChannelData(0); for(let i=0;i<n;i++) d[i]=.3*Math.sin(i*2*Math.PI*330/44100); const ab=wavEncode(q,{bits:16}); await addTake(ab instanceof ArrayBuffer?ab:(ab.buffer||ab),'Vox take',3,0,0,false); arrRender(); const t=TAKES[TAKES.length-1]; t.file='test.wav'; const tr=takeTr(t), si=takeSi(t); const before=nativeTakes().filter(x=>x.file==='test.wav'); cwSet(tr,si,4,12); const after=nativeTakes().filter(x=>x.file==='test.wav'); const edge=!!document.querySelector(`#arr [data-arrpart="${tr}"][data-arrsec="${si}"] .cw-e.r`); cwSet(tr,si,0,cwLen(si)); return {tr,si,before,after,edge,startBar:S.song.sections[si].startBar}; });
 const B=4, sa=tk.startBar*B; ok(tk.edge,'a print (audio take) has edges too');
 ok(tk.before.length===1&&tk.after.length===1&&Math.abs(tk.after[0].beat-(sa+4))<1e-3&&Math.abs(tk.after[0].beats-8)<1e-3&&tk.after[0].start>tk.before[0].start,'the app plays the print cut to the window',tk);

 ok(!errs.length,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close(); console.log(fails.length?fails.length+' failed':'clip-trim ok'); process.exit(fails.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
