// Teacher mode shell (asset C1): the switch on the Style screen, the card that lists what Start will set, Start and the planner,
// the start page button, and leaving Teacher mode. Lead's ruling R1: teachOn() is false on the new-song page, a Render start ends
// Teacher mode and keeps the Teacher song, and Undo or Back brings it back. A song made the usual way saves exactly as before.
// The ownership side (blank state, guard, determinism) is in role 8's teach-blank and teach-offlist tests.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:800}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 const PICK=['artist:Lana Del Rey','lana:lana-uv'];
 // a Render song saves with no trace of Teacher mode
 const r0=await p.evaluate(()=>({key:'teach' in projectData(), on:teachOn(), cls:document.body.classList.contains('teach-on'), state:'teach' in JSON.parse(songStateJSON()), acts:TEACH_ACTS.length, runnable:TEACH_ACTS.filter(a=>typeof a.run==='function').map(a=>a.id)}));
 ok(!r0.key&&!r0.on&&!r0.cls&&!r0.state,'an ordinary song has no Teacher mark in what is saved, and the page is not in Teacher mode');
 ok(r0.acts>=20&&r0.runnable.includes('start.begin')&&r0.runnable.includes('planner.commit'),'the action table lists the stage K actions; Start and the planner can run: '+r0.runnable.join(', '));
 // the switch and the card
 await p.evaluate(P=>{ S.demo=false; tagOpen(); TL.pick=P.slice(); tagRender(); },PICK);
 const s1=await p.evaluate(()=>({seg:!!$('#tchRender')&&!!$('#tchTeach'), use:$('#tagUse').offsetParent!==null, go:$('#tchStart').offsetParent!==null}));
 ok(s1.seg&&s1.use&&!s1.go,'the Style screen has the switch; on "Semitone writes it" the button is Use these tags');
 await p.click('#tchTeach');
 const s2=await p.evaluate(()=>({use:$('#tagUse').offsetParent!==null, go:$('#tchStart').offsetParent!==null&&!$('#tchStart').disabled, sketch:$('#tagSketch').offsetParent!==null, card:$('#tagCard').textContent, act:$('#tchStart').dataset.teachAct, acc:$('#tchStart').dataset.teachAccept!=null}));
 ok(!s2.use&&s2.go&&!s2.sketch,'on "I write it, with a teacher" the button is Start with the teacher, and the sketch button is gone');
 ok(/Set from your tags/.test(s2.card)&&/Sounds: /.test(s2.card)&&/Hazy and slow/.test(s2.card)&&/One empty 8-bar block/.test(s2.card)&&/Silent until you add it/.test(s2.card)&&/Nothing is written for you/.test(s2.card),'the card lists what Start will set, what is left to you and what stays silent');
 ok(await p.evaluate(()=>{ const card=$('#tagCard').textContent, names=[...TL.pick.map(tagLabel),...TL.d.profiles.filter(x=>x.eraName).map(x=>x.eraName)].filter(n=>n&&n.length>3); return !names.some(n=>card.includes(n)); }),'the card names no artist and no album (checked against the names in the style library)');
 ok(s2.act==='start.begin'&&s2.acc,'the Start button is marked as the accept control for start.begin');
 await p.evaluate(()=>{ TL.pick=[]; tagRender(); }); ok(await p.evaluate(()=>$('#tchStart').disabled&&/Pick a style tag/.test($('#tagCard').textContent)),'with no tag picked, Start is disabled and the card says why');
 await p.evaluate(P=>{ TL.pick=P.slice(); tagRender(); },PICK);
 // Start, then the planner
 const n0=await p.evaluate(()=>{ histCheck(true); return H.past.length; }); await p.click('#tchStart'); await p.waitForTimeout(400);
 const a=await p.evaluate(n0=>({on:teachOn(), cls:document.body.classList.contains('teach-on'), tagClosed:$('#tagView').hidden, plan:!$('#tchPlan').hidden, brief:!!($('#tfBrief')&&!$('#tfBrief').hidden), steps:H.past.length-n0, top:H.past[H.past.length-1].label, teach:S.teach, secs:S.song.sections.map(s=>s.type+':'+s.bars).join(), tags:S.tags, fill:!!($('#drFill')&&$('#drFill').offsetParent)}),n0);
 ok(a.on&&a.cls&&a.tagClosed,'Start opens a Teacher song and closes the Style screen'); ok(a.steps===1&&a.top==='Start with the teacher','it is one undo step, labelled: '+a.top);
 ok(a.secs==='verse:8'&&a.teach.layout===false&&a.teach.cards[0]==='hazy-slow'&&JSON.stringify(a.tags)===JSON.stringify(PICK),'one empty 8-bar block, the tags kept as references, layout not chosen yet: '+JSON.stringify(a.teach));
 ok((a.brief||a.plan)&&!(a.brief&&a.plan)&&!a.fill,'one first screen opens (the Style Brief where it is installed, by the lead\'s ruling styles come first; else the planner), and Fill in is not on screen');
 // the planner is the next step after the Brief: open it the way the teacher does when the Brief was first
 await p.evaluate(()=>{ if($('#tchPlan').hidden){ if(typeof tfBriefClose==='function') tfBriefClose(); teachPlanOpen(); } }); await p.waitForTimeout(150);
 await p.click('#tchPlanOne'); await p.waitForTimeout(300);
 const pl=await p.evaluate(n0=>({closed:$('#tchPlan').hidden, layout:S.teach.layout, steps:H.past.length-n0, top:H.past[H.past.length-1].label, secs:S.song.sections.length}),n0);
 ok(pl.closed&&pl.layout===true&&pl.steps===2&&pl.top==='Start with one block'&&pl.secs===1,'"Start with one block" keeps the one block, marks the layout chosen, and is one more labelled undo step');
 // the timeline's bass lane draws only a bass the player has: chords alone leave it empty (in an ordinary song the app sketches it from the chords)
 const bl=await p.evaluate(()=>{ const marks=()=>document.querySelectorAll('[data-arrpart="bass"] svg rect').length; const s0=JSON.stringify(projectData()), n=H.past.length; selectSection(0); const N=laneRegions().D.slice(); N[0]='0:maj'; N[1]='5:maj'; setBlockChords(N,'two chords'); H.quietUntil=0; histCheck(true); arrRender(); const chordsOnly=marks(), sounding=barList('song').reduce((a,x)=>a+bassNotes(x).length,0);
   S.bassOwn={...(S.bassOwn||{}),[secKey(0)]:[{start:0,dur:3.9,m:36,vel:.9},{start:4,dur:3.9,m:41,vel:.9}]}; invalidateViews(); H.quietUntil=0; histCheck(true); arrRender(); const withBass=marks(); histUndo(); histUndo(); return {chordsOnly, sounding, withBass, back:s0===JSON.stringify(projectData())||H.past.length===n}; }); await p.waitForTimeout(400);
 ok(bl.chordsOnly===0&&bl.sounding===0,'with chords and no bass, the timeline\'s bass lane is empty, as the bass is silent ('+bl.chordsOnly+' marks, '+bl.sounding+' notes)');
 ok(bl.withBass===2,'a bass the player has is drawn there, note for note: '+bl.withBass+' marks');
 // the Session panel: teacher cards get their own tab and number; the panel's owner is called after each redraw
 const ss=await p.evaluate(()=>{ let calls=0, went=0; teachSessAdd(()=>[{t:'A teacher card',sub:'Teacher',text:'for the test',si:0,act:'Show me',go:()=>{ went++; },more:[['Why?',()=>{}]]}]); teachSessPanel({render:el=>{ calls+=el&&el.id==='songSide'?1:0; }}); sessRender(); const tab=!!document.querySelector('#ssTabs [data-ssf="teach"]'), row=[...document.querySelectorAll('#ssFeed .ss-item')].find(r=>/A teacher card/.test(r.textContent)), btn=row&&row.querySelector('[data-ssgo]'); if(btn) btn.click(); const tabs=SESS_TABS.write.map(x=>x[0]).join(); TEACH.sess.length=0; teachSessPanel(null); return {tab, row:!!row, num:row?row.querySelector('.ss-n').textContent:'', more:row?!!row.querySelector('[data-ssmore]'):false, went, calls, tabs}; });
 ok(ss.tab&&ss.row&&/^\d+$/.test(ss.num)&&ss.more&&ss.went===1&&ss.calls>=1,'a teacher card shows in the Session panel under its own tab, numbered, with its button and small link working: '+JSON.stringify(ss));
 // answers about a section follow it when sections move
 const rm=await p.evaluate(async()=>{ S.teach.endings={verse1:'open'}; S.teach.jobSet=['verse1']; histCheck(true); secInsert(0,'intro'); await new Promise(f=>setTimeout(f,150)); histCheck(true); const one={e:JSON.stringify(S.teach.endings), j:S.teach.jobSet.join(), secs:S.song.sections.map(s=>s.type).join(), introEmpty:!matOf(S.song.sections[0]).chords.some(c=>!c.rest)}; secDup(1); await new Promise(f=>setTimeout(f,150)); histCheck(true); return {one, two:{e:JSON.stringify(S.teach.endings), secs:S.song.sections.map(s=>s.type).join()}}; });
 ok(rm.one.secs==='intro,verse'&&rm.one.e==='{"verse1":"open"}'&&rm.one.j==='verse1'&&rm.one.introEmpty,'a new section in front arrives empty and the verse keeps its answers: '+JSON.stringify(rm.one));
 ok(rm.two.secs==='intro,verse,verse'&&/"verse1":"open"/.test(rm.two.e)&&/"verse2":"open"/.test(rm.two.e),'a duplicated verse carries the answer with it: '+rm.two.e);
 // save and open again
 const saved=await p.evaluate(()=>songStateJSON()); const re=await p.evaluate(j=>{ blankSong(); sessRender(); const off=!teachOn()&&!('teach' in projectData())&&!SESS_TABS.write.some(x=>x[0]==='teach'); const okk=nativeRestore(j,'file'); return {off, okk, on:teachOn(), teach:S.teach, cls:document.body.classList.contains('teach-on')}; },saved);
 ok(re.off,'Start blank from a Teacher song gives an ordinary blank song (Teacher mode is off there)'); ok(re.okk&&re.on&&re.cls&&re.teach.layout===true&&re.teach.endings.verse2==='open','the saved Teacher song opens again as it was: '+JSON.stringify(re.teach.endings));
 // the new-song page: Semitone's page, so Teacher mode is off there; Back returns to the Teacher song
 const np=await p.evaluate(async()=>{ histCheck(true); const s0=JSON.stringify(projectData()); actNewSong(); const onPage={open:!$('#startView').hidden, on:teachOn(), btn:!!$('#stTeach')&&$('#stTeach').offsetParent!==null, cls:document.body.classList.contains('teach-on')}; $('#keySel').value='5'; $('#keySel').dispatchEvent(new Event('change')); await new Promise(f=>setTimeout(f,200)); const wrote={teach:S.teach, notes:Object.values(S.song.mats).reduce((n,m)=>n+m.melody.length,0)}; newBack(); await new Promise(f=>setTimeout(f,200)); return {onPage, wrote, back:{on:teachOn(), same:JSON.stringify({...projectData(),sel:0})===JSON.stringify({...JSON.parse(s0),sel:0})}}; });
 ok(np.onPage.open&&!np.onPage.on&&np.onPage.btn&&!np.onPage.cls,'File › New song… shows the new-song page; Teacher mode is off there and "Start with the teacher" is offered');
 ok(np.wrote.teach===null&&np.wrote.notes>0,'changing the key on that page lets Semitone write a song again, and that song is not a Teacher song');
 ok(np.back.on&&np.back.same,'Back returns to the Teacher song exactly as it was');
 const nb=await p.evaluate(async()=>{ histCheck(true); const s0=JSON.stringify(projectData()); actNewSong(); const behind=barList('song').reduce((n,x)=>n+bassNotes(x).length,0); $('#stBlank').click(); await new Promise(f=>setTimeout(f,200)); const r={behind, on:teachOn(), teach:S.teach, key:'teach' in projectData(), rec:'teach' in JSON.parse(songStateJSON()), fill:!!($('#drFill')&&$('#drFill').offsetParent)}; histUndo(); await new Promise(f=>setTimeout(f,300)); r.back=teachOn()&&JSON.stringify({...projectData(),sel:0})===JSON.stringify({...JSON.parse(s0),sel:0}); return r; });
 ok(nb.behind===0,'while the new-song page is open, the Teacher song behind it still has no generated bass');
 ok(!nb.on&&nb.teach===null&&!nb.key&&!nb.rec&&nb.fill,'Start blank on that page gives an ordinary blank song: Teacher mode cleared, no record, Fill in back on screen');
 ok(nb.back,'and Undo brings the Teacher song back exactly');
 const pv=await p.evaluate(()=>{ selectSection(0); const N=laneRegions().D.slice(); N[0]='0:maj'; N[1]='5:maj'; setBlockChords(N,'typed'); H.quietUntil=0; histCheck(true); const seen=[]; const P0=window.playPart; window.playPart=function(part,m){ seen.push(part); }; previewChord('7:maj',0,1); window.playPart=P0; sugStop(); try{ stopAll(); }catch(e){} return {parts:[...new Set(seen)].join()}; });
 ok(pv.parts==='chords','the chord preview plays the chord alone, with no bass note under it: '+pv.parts);
 // a Render start from inside a Teacher song: the song is replaced, Teacher mode ends, Undo brings the Teacher song back
 const lv=await p.evaluate(async()=>{ histCheck(true); H.quietUntil=0; const s0=JSON.stringify(projectData()); tagOpen(); $('#tchRender').click(); TL.pick=['genre:disco']; tagRender(); $('#tagUse').click(); await new Promise(f=>setTimeout(f,500)); histCheck(true); const r={on:teachOn(), teach:S.teach, style:S.style.id, notes:Object.values(S.song.mats).reduce((n,m)=>n+m.melody.length,0)}; histUndo(); await new Promise(f=>setTimeout(f,300)); r.back=teachOn()&&JSON.stringify({...projectData(),sel:0})===JSON.stringify({...JSON.parse(s0),sel:0}); return r; });
 ok(!lv.on&&lv.teach===null&&lv.style==='disco'&&lv.notes>0,'"Use these tags" on "Semitone writes it" starts an ordinary song: '+JSON.stringify({style:lv.style,notes:lv.notes}));
 ok(lv.back,'and Undo brings the Teacher song back exactly');
 // the start page button and the menu entry
 const sp=await p.evaluate(async()=>{ actNewSong(); $('#stTeach').click(); await new Promise(f=>setTimeout(f,150)); const r={tag:!$('#tagView').hidden, teach:$('#tchTeach').getAttribute('aria-pressed')==='true', act:!!actFind('Start a song with the teacher')}; tagClose(); newBack(); return r; });
 ok(sp.tag&&sp.teach&&sp.act,'"Start with the teacher" on the start page opens the Style screen on the teacher side; the File menu has the entry too');
 ok(!errs.length,'no page errors '+errs.join(' | ')); console.log(errs); await b.close(); console.log(fails.length?fails.length+' failed':'all passed'); process.exit(fails.length||errs.length?1:0); })();
