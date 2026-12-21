// 21 Dec (Jamie: "when I click produce, that option ... of automatically printing the MIDIs ... we need to separate write timeline from the produce
// timeline and play head"): opening Produce offers to print every part. Produce then shows and plays the prints, Write shows and plays the notes,
// each lens keeps its own playhead and its own mutes, a change in Write marks prints out of date and asks again, and undo puts it all back.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m,x)=>{ console.log((c?'ok   ':'FAIL ')+m+(c||x===undefined?'':' '+JSON.stringify(x))); if(!c) fails.push(m); };
 const p=await b.newPage({viewport:{width:1600,height:950}}); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ window.__noStart=1; window.__pvAsk=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const J=(f,a)=>p.evaluate(f,a), wait=n=>p.waitForTimeout(n), lens=async l=>{ await p.click(`.lens [data-lens="${l}"]`); await wait(350); };
 await J(()=>{ if(!$('#startView').hidden) startClose(); S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; ensureAudio(); ac.suspend(); lensShow('write'); histCheck(true); }); await wait(300);
 await lens('produce');
 let r=await J(()=>({open:!$('#pvModal').hidden,rows:[...document.querySelectorAll('.pv-row b')].map(x=>x.textContent),checked:document.querySelectorAll('[data-pv]:checked').length,go:$('#pvGo').textContent}));
 ok(r.open&&r.rows.join()==='Melody,Chords,Bass,Drums'&&r.checked===4&&r.go==='Print 4 parts','opening Produce asks to print every part with notes',r);
 await p.click('#pvGo'); await p.waitForFunction(()=>!PV.busy,null,{timeout:120000}); await wait(200);
 r=await J(()=>({tr:(S.loopTr||[]).filter(q=>q.lens).map(q=>[ltName(q.id),q.print,q.off]),on:['lead','chords','bass','drums'].map(x=>S.parts[x].on),rows:[...document.querySelectorAll('#arrRows .tr-n b')].map(x=>x.textContent),loops:(S.loops||[]).filter(l=>l.print).map(l=>!!LOOP.raw[l.id]),stale:['lead','chords','bass','drums'].filter(pvStale),labels:H.past.slice(-4).map(x=>x.label)}));
 ok(r.tr.length===4&&r.tr.every(t=>/\(print\)$/.test(t[0])&&t[2]===false),'four print tracks, playing',r.tr);
 ok(r.on.every(x=>x===false),'in Produce the parts themselves are silent',r.on);
 ok(r.rows.slice(0,4).join()==='Melody (print),Chords (print),Bass (print),Drums (print)','Produce shows the prints in place of the parts',r.rows);
 ok(r.loops.length===4&&r.loops.every(Boolean)&&!r.stale.length,'each print has its audio and is up to date',r);
 ok(r.labels.every(l=>/^Print .* for Produce$/.test(l)),'each print is an undo step',r.labels);
 // own mutes per lens
 await J(()=>{ S.songAt={si:2,beat:0}; const q=pvTr('bass'); ltGet(q.id).off=true; histCheck(true); });
 await lens('write');
 r=await J(()=>({on:['lead','bass'].map(x=>S.parts[x].on),off:(S.loopTr||[]).filter(q=>q.lens).map(q=>q.off),rows:[...document.querySelectorAll('#arrRows .tr-n b')].map(x=>x.textContent),at:S.songAt,open:!$('#pvModal').hidden}));
 ok(r.on.every(Boolean)&&r.off.every(Boolean),'in Write the parts play and the prints are silent',r);
 ok(r.rows.slice(0,4).join()==='Melody,Chords,Bass,Drums'&&!r.rows.some(x=>/print/.test(x)),'Write shows the notes, not the prints',r.rows);
 await J(()=>{ S.songAt={si:1,beat:0}; });
 await lens('produce');
 r=await J(()=>({at:S.songAt,bassPrintOff:ltGet(pvTr('bass').id).off,leadOff:ltGet(pvTr('lead').id).off,open:!$('#pvModal').hidden}));
 ok(r.at&&r.at.si===2,'Produce has its own playhead (where it was left)',r.at);
 ok(r.bassPrintOff===true&&r.leadOff===false,'Produce keeps its own mute on the Bass print',r);
 ok(!r.open,'nothing changed, so it does not ask again',r.open);
 await lens('write'); r=await J(()=>S.songAt); ok(r&&r.si===1,'Write has its own playhead',r);
 // a change in Write
 await J(()=>{ const m=S.song.mats[S.song.sections[1].type]; m.melody=m.melody.map((n,i)=>i?n:{...n,m:n.m+2}); invalidateViews(); histCheck(true); });
 await lens('produce');
 r=await J(()=>({open:!$('#pvModal').hidden,rows:[...document.querySelectorAll('.pv-row')].map(x=>[x.querySelector('b').textContent,x.querySelector('input').checked,x.querySelector('small').textContent]),hdr:[...document.querySelectorAll('#arrRows .lc-row .tr-n small')].map(x=>x.textContent)}));
 ok(r.open&&r.rows.find(x=>x[0]==='Melody')[1]===true&&/changed/.test(r.rows.find(x=>x[0]==='Melody')[2])&&r.rows.find(x=>x[0]==='Bass')[1]===false,'after a melody change it offers to print Melody again, only Melody ticked',r.rows);
 ok(r.hdr.some(x=>/print of Melody · notes changed/.test(x))&&!r.hdr.some(x=>/print of Bass · notes/.test(x)),'the Melody print says its notes changed',r.hdr);
 await p.click('#pvNo'); await wait(150);
 await lens('write'); await lens('produce'); r=await J(()=>!$('#pvModal').hidden); ok(!r,'Not now: not asked again until something changes');
 // undo all the way back
 await J(()=>{ for(let i=0;i<12;i++) histUndo(); }); await wait(300);
 r=await J(()=>({tr:(S.loopTr||[]).filter(q=>q.lens).length,on:['lead','chords','bass','drums'].map(x=>S.parts[x].on),rows:[...document.querySelectorAll('#arrRows .tr-n b')].map(x=>x.textContent).slice(0,4)}));
 ok(r.tr===0&&r.on.every(Boolean)&&r.rows.join()==='Melody,Chords,Bass,Drums','undo takes the prints away and the parts play again',r);
 // saved with the song
 await J(()=>{ for(let i=0;i<12;i++) histRedo(); }); await wait(300);
 r=await J(()=>{ const d=JSON.parse(JSON.stringify(projectData())); applyProject(d); arrRender(); return {tr:(S.loopTr||[]).filter(q=>q.lens).length,on:['lead','bass'].map(x=>S.parts[x].on),rows:[...document.querySelectorAll('#arrRows .tr-n b')].map(x=>x.textContent).slice(0,2)}; });
 ok(r.tr===4&&r.on.every(x=>!x)&&/print/.test(r.rows[0]),'reopened in Produce, the prints play',r);
 r=await J(()=>ACTS.filter(a=>a.label==='Print parts for Produce…').length); ok(r===1,'Mix › Print parts for Produce… is in the menu');
 ok(!errs.length,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close(); console.log(fails.length?fails.length+' failed':'produce-prints ok'); process.exit(fails.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
