// Teacher mode gate (asset C2): teachCommit, the record of how the song was made, and the audition.
// Plan 4.9 I4 and 4.10: one accept = one labelled undo step and one record line; the player's own edits are recorded too;
// the record survives save and load, autosave and web projects; Undo adds a line and never shortens it; a commit that
// changes nothing leaves no label behind; teachCommit refuses anything that is not a registered accept; Render writes no record.
// Lead's ruling R6: teachAudition only plays.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:800}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 const PICK=['artist:Lana Del Rey','lana:lana-uv'], log=()=>p.evaluate(()=>(JSON.parse(songStateJSON()).teach||{log:null}).log), settle=()=>p.evaluate(()=>{ H.quietUntil=0; histCheck(true); });
 // Render: an edit makes no record
 const r0=await p.evaluate(()=>{ S.demo=false; blankSong(); selectSection(0); const N=laneRegions().D.slice(); N[0]='0:maj'; setBlockChords(N,'x'); H.quietUntil=0; histCheck(true); return {state:'teach' in JSON.parse(songStateJSON()), mem:TEACH.rec.log.length, refuse:teachCommit('brief.use-tempo','Use 72 BPM',()=>{ S.bpm=72; },{bpm:72})}; });
 ok(!r0.state&&r0.mem===0&&r0.refuse===false,'an ordinary song keeps no record, and the gate is shut there');
 // Start and planner: two shortcut lines
 await p.evaluate(P=>{ teachAct('start.begin',{pick:P,choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); },PICK); await settle();
 let L=await log(); ok(L&&L.length===2&&L[0].kind==='shortcut'&&L[0].act==='start.begin'&&L[0].si===null&&Array.isArray(L[0].choice.tags)&&L[1].act==='planner.commit'&&L[1].label==='Start with one block','the record starts with the start and the planner, each a shortcut line with its choice: '+JSON.stringify(L&&L.map(l=>[l.kind,l.act,l.label])));
 // the player's own edit
 await p.evaluate(()=>{ selectSection(0); const N=laneRegions().D.slice(); N[0]='0:maj'; setBlockChords(N,'typed'); }); await settle(); L=await log();
 ok(L.length===3&&L[2].kind==='edit'&&L[2].si===0&&!L[2].act&&typeof L[2].t==='number','a chord the player types is one line of kind edit, with its section: '+JSON.stringify(L[2]));
 // an accept through the gate
 const c1=await p.evaluate(()=>{ const n=H.past.length, r=teachAct('brief.use-tempo',{bpm:72}); H.quietUntil=0; histCheck(true); return {r, steps:H.past.length-n, top:H.past[H.past.length-1].label, bpm:S.bpm, chosen:S.teach.chosen.tempo}; }); L=await log();
 ok(c1.r===true&&c1.steps===1&&c1.top==='Use 72 BPM'&&c1.bpm===72&&c1.chosen===true,'Use 72 BPM is one labelled undo step that sets the tempo and marks it chosen');
 ok(L.length===4&&L[3].kind==='shortcut'&&L[3].act==='brief.use-tempo'&&L[3].label==='Use 72 BPM'&&L[3].choice.bpm===72,'and one record line naming the action and the choice');
 // the same again changes nothing: no step, no line, and no label left for the next edit
 const c2=await p.evaluate(()=>{ const n=H.past.length, r=teachAct('brief.use-tempo',{bpm:72}), left=H.nextLabel; const m=matOfSel(); m.melody=[{start:0,m:60,dur:1,vel:.9}]; invalidateViews(); H.quietUntil=0; histCheck(true); return {r, left:left||null, steps:H.past.length-n, top:H.past[H.past.length-1].label}; }); L=await log();
 ok(c2.r===false&&c2.left===null&&c2.steps===1&&!/72 BPM/.test(c2.top),'a commit that changes nothing makes no step and leaves no label behind: the next edit is called "'+c2.top+'"');
 ok(L.length===5&&L[4].kind==='edit','and that edit is the only new record line');
 // mode: names the scale, re-pitches nothing
 const md=await p.evaluate(()=>{ const before={mel:JSON.stringify(matOfSel().melody.map(n=>n.m)), pad:JSON.stringify(sectionView(0).chords[0].pad), code:String(codeOf(matOfSel().chords[0]))}; const r=teachAct('brief.use-mode',{mode:'aeolian'}); H.quietUntil=0; histCheck(true); return {r, mode:S.mode, chosen:S.teach.chosen.mode, same:before.mel===JSON.stringify(matOfSel().melody.map(n=>n.m))&&before.pad===JSON.stringify(sectionView(0).chords[0].pad)&&before.code===String(codeOf(matOfSel().chords[0])), top:H.past[H.past.length-1].label}; });
 ok(md.r&&md.mode==='aeolian'&&md.chosen&&md.same,'Use this mode sets the mode and marks it chosen; the chord and the melody the player wrote are untouched ('+md.top+')');
 // undo: the value and its "chosen" mark go back together; the record gains a line
 const un=await p.evaluate(async()=>{ const n=TEACH.rec.log.length; histUndo(); await new Promise(f=>setTimeout(f,150)); const a={mode:S.mode, chosen:S.teach.chosen.mode, lines:TEACH.rec.log.length-n, last:TEACH.rec.log[TEACH.rec.log.length-1]}; histRedo(); await new Promise(f=>setTimeout(f,150)); return {a, mode:S.mode, chosen:S.teach.chosen.mode, lines:TEACH.rec.log.length-n}; });
 ok(un.a.mode==='ionian'&&un.a.chosen===false&&un.mode==='aeolian'&&un.chosen===true,'Undo takes the mode and its chosen mark back together; Redo returns both');
 ok(un.a.lines===1&&un.a.last.kind==='undo'&&/^Undone: Use /.test(un.a.last.label)&&un.lines===2,'Undo and Redo each add a line; the record never gets shorter: '+JSON.stringify(un.a.last.label));
 // the gate refuses what is not a registered accept, and a non-function
 const rf=await p.evaluate(()=>{ const s0=JSON.stringify(projectData()), n=H.past.length, l=TEACH.rec.log.length; const a=teachCommit('made.up','x',()=>{ S.bpm=99; }), b2=teachCommit('pop.show','x',()=>{ S.bpm=99; }), c=teachCommit('T1 direct call',()=>{ S.bpm=99; }), d=teachCommit('brief.use-tempo','x',null); H.quietUntil=0; histCheck(true); return {r:[a,b2,c,d], same:s0===JSON.stringify(projectData()), steps:H.past.length-n, lines:TEACH.rec.log.length-l}; });
 ok(rf.r.every(x=>x===false)&&rf.same&&rf.steps===0&&rf.lines===0,'teachCommit refuses an unknown action, a non-accept action, the two-argument form and a missing function: nothing changes');
 // snooze: beside the record, not a line, not an undo step
 const sn=await p.evaluate(()=>{ const n=H.past.length, l=TEACH.rec.log.length, s0=JSON.stringify(projectData()); const a=teachSnooze('schema-recognised'), b2=teachSnooze('schema-recognised'); H.quietUntil=0; histCheck(true); return {a, b:b2, get:teachSnoozeGet('schema-recognised'), other:teachSnoozeGet('section-ending'), steps:H.past.length-n, lines:TEACH.rec.log.length-l, same:s0===JSON.stringify(projectData()), saved:JSON.parse(songStateJSON()).teach.snooze}; });
 ok(sn.a===1&&sn.b===2&&sn.get===2&&sn.other===0&&sn.steps===0&&sn.lines===0&&sn.same&&sn.saved['schema-recognised']===2,'"Not now" counts are kept beside the record for this song: no undo step, no line, song untouched');
 // the audition only plays
 const au=await p.evaluate(async()=>{ H.quietUntil=0; histCheck(true); const s0=JSON.stringify(projectData()), n=H.past.length, l=TEACH.rec.log.length; let ap=0; const A0=applyProject; applyProject=function(){ ap++; return A0.apply(this,arguments); }; const seen=[]; const P0=playPart; playPart=function(part,m){ seen.push(m); }; const h1=teachAudition({schema:'aeolian-shuttle',si:0}); const first=seen.slice(); h1.stop(); seen.length=0; teachAudition({codes:['0:maj','5:maj'],bars:2,key:2}); const second=seen.slice(); seen.length=0; teachAudition({ab:[{label:'Closed',codes:['5:maj','0:maj']},{label:'Open',codes:['0:maj','7:maj']}]}); const ab=seen.length; teachAuditionStop(); playPart=P0; applyProject=A0; await new Promise(f=>setTimeout(f,100)); H.quietUntil=0; histCheck(true); return {first, second, ab, same:s0===JSON.stringify(projectData()), steps:H.past.length-n, lines:TEACH.rec.log.length-l, ap, restoring:H.restoring, key:S.key}; });
 ok(au.first.length===12&&au.first.slice(0,3).join()==='60,63,67'&&au.second.slice(0,3).join()==='62,66,69'&&au.ab===12,'auditions play plain root-position blocks: a named progression, codes in another key, and an A then B pair: '+JSON.stringify([au.first.slice(0,6),au.second.slice(0,3),au.ab]));
 ok(au.same&&au.steps===0&&au.lines===0&&au.ap===0&&!au.restoring,'and write nothing: same song, no undo step, no record line, no reload');
 // save and open: the record comes back; autosave and a web project carry it too
 const before=await log(); const saved=await p.evaluate(()=>songStateJSON());
 const p2=await b.newPage(); p2.on('pageerror',e=>errs.push(e.message)); await p2.addInitScript(()=>{ window.__noStart=1; }); await p2.goto(url); await p2.waitForTimeout(1800);
 const re=await p2.evaluate(j=>{ const okk=nativeRestore(j,'file'); return {okk, on:teachOn(), log:JSON.parse(songStateJSON()).teach.log, snooze:TEACH.rec.snooze, tempo:S.bpm, chosen:S.teach.chosen}; },saved);
 ok(re.okk&&re.on&&JSON.stringify(re.log)===JSON.stringify(before)&&re.snooze['schema-recognised']===2&&re.tempo===72&&re.chosen.tempo&&re.chosen.mode,'saved and opened in a fresh page: the same record, snoozes and choices ('+before.length+' lines)');
 const as=await p2.evaluate(async()=>{ autosave(); const raw=localStorage.getItem('ss_teach_autosave'); const n=JSON.parse(raw).log.length; blankSong(); H.quietUntil=0; histCheck(true); const off={mem:TEACH.rec.log.length, state:'teach' in JSON.parse(songStateJSON())}; histUndo(); await new Promise(f=>setTimeout(f,200)); return {n, off, backOn:teachOn(), backLines:TEACH.rec.log.length}; });
 ok(as.n===before.length,'the web autosave keeps the record beside the song');
 ok(as.off.mem===0&&!as.off.state&&as.backOn&&as.backLines>=before.length,'leaving for an ordinary blank song empties the record there, and Undo brings the Teacher song and its record back ('+as.backLines+' lines)');
 const wp=await p2.evaluate(async()=>{ const n=TEACH.rec.log.length; $('#projName').value='Teacher test'; await saveProject(true); await new Promise(f=>setTimeout(f,100)); const id=S.project.id; blankSong(); await openProject(id); await new Promise(f=>setTimeout(f,200)); return {id:!!id, on:teachOn(), lines:TEACH.rec.log.length, n}; });
 ok(wp.id&&wp.on&&wp.lines===wp.n,'a web project saved and opened again in this browser comes back with its record');
 ok(!errs.length,'no page errors '+errs.join(' | ')); console.log(errs); await b.close(); console.log(fails.length?fails.length+' failed':'all passed'); process.exit(fails.length||errs.length?1:0); })();
