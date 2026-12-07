// Teacher pop-up and block panel (asset C10, plan 4.4): one pop-up at a time, built from a detector's notice; none while the player
// records or types, none in the Quiet setting, none on an empty song; it never takes the keyboard and ignores a press in its first
// moments; Not now is for this song only and three of them rest the topic; the switch turns a topic off for this player and can be
// undone; a pop-up left alone tucks itself away without counting as Not now; nothing the pop-up or the panel does changes the
// song, the undo list or the record (Not now is a snooze beside the record). The panel sits in the Session panel in a Teacher
// song only. No banned word is shown.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 const snap=()=>p.evaluate(()=>{ const d=projectData(); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; });
 const shown=()=>p.evaluate(()=>{ const el=document.getElementById('tfPop'); return !el.hidden&&!!el.querySelector('.tf-pop'); });
 const drop=codes=>p.evaluate(C=>{ selectSection(0); const N=laneRegions().D.slice(); C.forEach((c,i)=>N[i]=c); setBlockChords(N,'x'); H.quietUntil=0; histCheck(true); },codes);
 const regs=await p.evaluate(()=>['pop.show','pop.show-me','pop.why','pop.not-now','pop.stop-topic'].map(id=>{ const e=TEACH_ACTS.find(x=>x.id===id); return !!e&&e.accept===false&&typeof e.run==='function'; }));
 ok(regs.every(Boolean),'the five pop-up actions are registered and none is an accept');
 const rn=await p.evaluate(()=>{ S.demo=false; blankSong(); sessRender(); return {title:document.querySelector('#songSide .ss-head h3').textContent,pn:!!document.getElementById('tfPn'),offer:tfPopOffer({title:'x',si:0})}; });
 ok(rn.title==='Session'&&!rn.pn&&rn.offer===false,'an ordinary song has no Teacher panel and no pop-up');
 // a stand-in detector: role 5's detectors register the same way
 await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); window.__det=si=>{ const m=matOf(S.song.sections[si]).chords.map(c=>c&&!c.rest?c.code:'').slice(0,4).join(' '); const out=[]; if(m==='0:min 10:maj 8:maj 10:maj') out.push({rule:'schema-recognised',layer:'craft',title:'Your loop has a name: the Aeolian shuttle.',body:'It circles without fully landing. You could keep it, or hear what often follows.',tool:'chords',lesson:'modal-colours'}); if(m&&m.indexOf('0:')===0&&window.__two) out.push({rule:'section-ending',layer:'craft',title:'This block starts on home.',body:'A second note, for the queue.',tool:'chords'}); return out; }; tfNoticeReg(si=>window.__det(si)); sessRender(); });
 const pn=await p.evaluate(()=>({title:document.querySelector('#songSide .ss-head h3').textContent,job:!!document.querySelector('#ssSel .tf-pn-job'),dial:document.querySelectorAll('#tfPnDial [data-tf-dial]').length,tools:document.querySelectorAll('#ssSel [data-tf-route]').length,said:document.querySelector('#songSide .ss-foot')?getComputedStyle(document.querySelector('#songSide .ss-foot')).display:'none',feed:SESS.items.filter(x=>x.kind==='teach').length}));
 ok(pn.title==='Teacher'&&pn.job&&pn.dial===3&&pn.tools>=1,'in a Teacher song the Session panel is the Teacher: the block\'s job, tools to open and the loudness setting'); ok(pn.said==='none','"Describe a change" is not shown'); 
 // when the flow module is in the tree it greets the new block with a line of its own; that is its test's business, so put it away here
 await p.waitForTimeout(900); await p.evaluate(()=>{ if(TF_POP.cur&&TF_POP.cur.flow) tfPopClose('test'); TF_POP.q=TF_POP.q.filter(n=>!n.flow); });
 await p.waitForTimeout(700); ok(!(await shown())&&pn.feed===0,'an empty block raises no tip and no note');
 const s0=await (async()=>{ await drop(['0:min','10:maj','8:maj','10:maj','0:min','10:maj','8:maj','10:maj']); return snap(); })();
 const foc0=await p.evaluate(()=>document.activeElement&&(document.activeElement.id||document.activeElement.tagName));
 await p.waitForTimeout(300); ok(await shown(),'after the chords settle, the pop-up shows');
 const a=await p.evaluate(()=>{ const el=document.querySelector('#tfPop .tf-pop'); return {role:el.getAttribute('role'),btns:[...el.querySelectorAll('.tf-pop-btns button')].map(x=>x.textContent),sw:!!el.querySelector('.tf-pop-topic input:checked'),label:el.querySelector('.tf-pop-top .label').textContent,txt:el.textContent,foc:document.activeElement&&(document.activeElement.id||document.activeElement.tagName),n:document.querySelectorAll('.tf-pop').length,feed:SESS.items.filter(x=>x.kind==='teach').map(x=>[x.t,x.act,(x.more||[]).map(m=>m[0])])}; });
 ok(a.role==='status'&&JSON.stringify(a.btns)==='["Show me","Why?","Not now"]'&&a.sw&&a.n===1,'one pop-up, a status not a dialog: Show me, Why?, Not now and the topic switch'); ok(/Songwriting habit/.test(a.label),'it says where the tip comes from');
 ok(a.foc===foc0,'it does not take the keyboard'); ok(!/\b(wrong|error|mistake|should|fix)\b/i.test(a.txt),'no banned word, and no Fix');
 ok(a.feed.length===1&&a.feed[0][1]==='Show me'&&JSON.stringify(a.feed[0][2])==='["Why?","Not now"]','the same note sits in the Teacher tab, with Show me, Why? and Not now');
 await p.evaluate(()=>{ TF_POP.t0=Date.now(); document.querySelector('#tfPop [data-tf-pop="not"]').click(); }); ok(await shown(),'a press in its first moments is ignored');
 await p.waitForTimeout(450); await p.click('#tfPop [data-tf-pop="not"]'); const n1=await p.evaluate(()=>({open:!document.getElementById('tfPop').hidden,z:teachSnoozeGet('schema-recognised')}));
 ok(!n1.open&&n1.z===1,'Not now closes it and is counted for this song'); ok(await snap()===s0,'the pop-up changed nothing: same song, same undo list, same record');
 // one at a time; the newest shows, the rest stay in the panel
 const two=await p.evaluate(()=>{ window.__two=1; TF_POP.seen.clear(); tfNotices(0).forEach(n=>tfPopOffer(n)); return {n:document.querySelectorAll('.tf-pop').length,q:TF_POP.q.length,feed:(sessRender(),SESS.items.filter(x=>x.kind==='teach').length)}; });
 ok(two.n===1&&two.feed===2,'two notes: one pop-up at a time, both in the panel'); await p.evaluate(()=>{ tfPopClose('test'); window.__two=0; TF_POP.q=[]; clearTimeout(TF_POP.pumpT); });
 // waits while recording and while typing
 const rec=await p.evaluate(()=>{ TF_POP.seen.clear(); LIVE.rec=true; tfNotices(0).forEach(n=>tfPopOffer(n)); return !document.getElementById('tfPop').hidden; }); ok(rec===false,'nothing shows while recording');
 await p.evaluate(()=>{ LIVE.rec=false; }); await p.waitForTimeout(1500); ok(await shown(),'it shows once the take is over'); await p.evaluate(()=>tfPopClose('test'));
 const typ=await p.evaluate(()=>{ const t=document.createElement('textarea'); t.id='tfTestType'; document.body.append(t); t.focus(); TF_POP.seen.clear(); tfNotices(0).forEach(n=>tfPopOffer(n)); const r=!document.getElementById('tfPop').hidden; t.remove(); TF_POP.q=[]; clearTimeout(TF_POP.pumpT); return r; }); ok(typ===false,'nothing shows while the player is typing');
 // tuck away: no Not now is counted
 const tk=await p.evaluate(()=>new Promise(res=>{ TF_POP.seen.clear(); TF_POP.tuckMs=250; tfNotices(0).forEach(n=>tfPopOffer(n)); const z=teachSnoozeGet('schema-recognised'); setTimeout(()=>{ TF_POP.tuckMs=20000; res({open:!document.getElementById('tfPop').hidden,same:teachSnoozeGet('schema-recognised')===z}); },500); })); ok(!tk.open&&tk.same,'left alone, it tucks itself away, and that is not a Not now');
 // quiet
 const q=await p.evaluate(()=>{ tfDialSet('quiet'); TF_POP.seen.clear(); const r=tfNotices(0).map(n=>tfPopOffer(n)); const feed=SESS.items.filter(x=>x.kind==='teach').length; tfDialSet('normal'); return {r,feed}; }); ok(q.r.every(x=>x===false)&&q.feed>=1,'in the Quiet setting there is no pop-up; the note stays in the panel');
 // three Not nows rest the topic for this song; the switch turns it off for the player, and Undo brings it back
 const three=await p.evaluate(()=>{ teachAct('pop.not-now',{rule:'schema-recognised',si:0}); teachAct('pop.not-now',{rule:'schema-recognised',si:0}); return {z:teachSnoozeGet('schema-recognised'),left:tfNotices(0).length,toast:document.getElementById('toast').textContent}; });
 ok(three.z===3&&three.left===0&&/Keep telling me/.test(three.toast),'the third Not now rests the topic for this song, and says so with a way back');
 const back=await p.evaluate(()=>{ const n0=teachRecGet().log.length, u=document.querySelector('#toast .toast-act'); if(u) u.click(); return {z:teachSnoozeGet('schema-recognised'),left:tfNotices(0).length,log:teachRecGet().log.length===n0}; });
 ok(back.z===0&&back.left===1&&back.log,'"Keep telling me" brings the topic back for this song, and the record keeps every line');
 const off=await p.evaluate(()=>{ const a=tfNotices(0).length; teachAct('pop.stop-topic',{rule:'schema-recognised'}); const b=tfNotices(0).length, t=document.getElementById('toast'), u=t.querySelector('.toast-act'); const lab=u&&u.textContent; if(u) u.click(); return {a,b,lab,c:tfNotices(0).length,store:localStorage.getItem('ss_teach_off')}; });
 ok(off.a===1&&off.b===0&&off.lab==='Undo'&&off.c===1,'the switch turns the topic off, and Undo turns it back on');
 ok(await snap()===s0,'after all of that the song, the undo list and the record are as they were');
 // Show me and Why? route; Undo closes a pop-up
 const sm=await p.evaluate(()=>{ TF_POP.seen.clear(); tfNotices(0).forEach(n=>tfPopOffer(n)); setLayer('melody'); const r=teachAct('pop.show-me',{rule:'schema-recognised',si:0}); return {r,layer:S.editLayer,open:!document.getElementById('tfPop').hidden}; }); ok(sm.r===true&&sm.layer==='chords'&&!sm.open,'Show me goes to the tool and closes the pop-up');
 const wy=await p.evaluate(()=>{ if(typeof tfLessonData!=='function'||!tfLessonData()['modal-colours']) return null; const r=teachAct('pop.why',{rule:'schema-recognised',si:0}); const o=!!document.querySelector('#tfLesson .modal'); if(o) tfLessonClose(); return r&&o; }); ok(wy!==false,'Why? opens the lesson'+(wy===null?' (lesson module not in this tree: skipped)':''));
 // leaving Teacher mode puts the Session panel back
 const lv=await p.evaluate(()=>{ S.demo=false; blankSong(); sessRender(); return {on:teachOn(),title:document.querySelector('#songSide .ss-head h3').textContent,add:document.querySelectorAll('#songSide .tf-pn-add').length,pn:!!document.getElementById('tfPn')}; });
 ok(!lv.on&&lv.title==='Session'&&lv.add===0&&!lv.pn,'back in an ordinary song the Session panel is as it was');
 const src=await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C10'), j=t.indexOf('TEACH:END C10'); return i>0&&j>i?t.slice(i,j):''; });
 ok(src.length>500&&!/Math\.random|prand\(|teachCommit\(/.test(src),'the pop-up and panel block calls no chance and no commit');
 ok(errs.length===0,'no page errors: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
