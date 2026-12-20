// Teacher guide (K2): "How do I add a section?" rings the real ＋ button and the right-click path; adding a block yourself is
// noticed and tied to the block's job; "Where is…? How do I…?" answers ring the real control and open a menu path one step at a
// time; free words find the best two or three answers (the teacher's own questions plus the app's ACTS list); a skill you have used
// twice stops its pop-up tip but still answers when asked; no tip pops while the song plays; one card at a time; "Show tips again"
// starts over; what you know is saved for you (not in the song) and survives a reload; no page errors at 1440x900 and 1000x650.
// The guide never changes the song, and its block calls no chance and no commit.
const {chromium}=require('playwright'); const path=require('path'); const url='file://'+(process.env.SEMITONE_HTML||path.resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async(w,h)=>{ const p=await b.newPage({viewport:{width:w,height:h}}); p.on('pageerror',e=>errs.push(w+'x'+h+': '+e.message));
   await p.addInitScript(()=>{ window.__noStart=1; if(!sessionStorage.getItem('tgKeep')){ try{ localStorage.clear(); }catch(e){} sessionStorage.setItem('tgKeep','1'); } }); await p.goto(url); await p.waitForTimeout(1800); return p; };
 const start=p=>p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); });
 const quiet=p=>p.evaluate(()=>{ try{ tfPopClose('test'); TF_POP.q=[]; clearTimeout(TF_POP.pumpT); }catch(e){} });
 const p=await open(1440,900);
 const snap=()=>p.evaluate(()=>{ const d=projectData(); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; });
 const pick=async re=>{ await p.locator('#ctxMenu [data-ci]',{hasText:re}).first().click(); };

 // an ordinary song: no guide
 const r0=await p.evaluate(()=>{ S.demo=false; blankSong(); const bt=document.getElementById('tfGdBtn'); return {btn:!bt||bt.hidden||getComputedStyle(bt).display==='none',open:gdOpen('')}; });
 await p.keyboard.press('F1'); ok(r0.btn&&r0.open===false&&!(await p.evaluate(()=>gdIsOpen())),'in an ordinary song there is no guide button and F1 does nothing');
 await start(p); await p.waitForTimeout(900); await quiet(p);
 const bt=await p.evaluate(()=>{ const x=document.getElementById('tfGdBtn'); return !!x&&!x.hidden&&x.getClientRects().length>0; }); ok(bt,'in a Teacher song a small ? button sits in the top bar');
 await p.keyboard.press('F1'); const f1=await p.evaluate(()=>({open:gdIsOpen(),items:document.querySelectorAll('#tfGuide [data-gd-task]').length,q:!!document.getElementById('tfGdQ')})); await p.keyboard.press('F1');
 ok(f1.open&&f1.items>=20&&f1.q&&!(await p.evaluate(()=>gdIsOpen())),'F1 opens and closes "Where is…? How do I…?": '+f1.items+' questions and a box to type in');

 // 1. "How do I add a section?" wherever the teacher talks about the layout
 const pl=await p.evaluate(()=>{ teachPlanOpen(); const t=(document.getElementById('tfGdPlan')||{}).textContent||''; teachPlanClose(); return t; });
 ok(/＋/.test(pl)&&/How do I add a section\?/.test(pl),'the planner says how to add blocks later, with "How do I add a section?"');
 const s0=await snap();
 await p.click('#tfPnAsk [data-tf-ask]'); const ask=await p.evaluate(()=>({items:[...document.querySelectorAll('#tfAskMenu [role="menuitem"]')].map(x=>x.textContent),inputs:document.querySelectorAll('#tfAskMenu input[type="text"],#tfAskMenu input[type="search"],#tfAskMenu textarea').length}));
 ok(ask.items.includes('How do I add a section?')&&ask.items.includes('Where is…? How do I…?')&&ask.items.includes('Things I know')&&ask.inputs===0,'Ask the teacher lists "How do I add a section?", "Where is…? How do I…?" and "Things I know", and stays a fixed menu');
 await p.click('#tfAskMenu [data-tf-route="how:section.add"]'); await p.waitForTimeout(150);
 const a1=await p.evaluate(()=>({open:gdIsOpen(),ask:document.getElementById('tfAskMenu').hidden,ring:document.getElementById('addSecBtn').classList.contains('tf-gd-ring'),say:document.querySelector('#tfGuide .tf-gd-say').textContent,step:document.querySelector('#tfGuide .tf-gd-step').textContent,lab:document.getElementById('tlLabel').textContent}));
 ok(a1.open&&a1.ask&&a1.ring,'"How do I add a section?" rings the real ＋ button on the timeline');
 ok(/＋/.test(a1.say)&&a1.say.includes(a1.lab)&&/verse, chorus/.test(a1.say)&&a1.say.split(/\.\s/).length<=2,'it says in two sentences what to press and what happens: "'+a1.say+'"');
 const wn=await p.evaluate(()=>{ gdClose(); const a=teachAct('flow.what-next',{si:0}); return {alt:a&&a.alt&&a.alt.tool,link:!!document.querySelector('#ssSel .tf-gd-links [data-tf-route="how:section.add"]'),where:!!document.querySelector('#ssSel .tf-gd-links [data-tf-route="how:"]')}; });
 ok(wn.alt==='how:section.add'&&wn.link&&wn.where,'What next? offers "How do I add a section?" and "Where is…?"');
 await p.evaluate(()=>gdOpen('section.add')); await p.click('#tfGuide [data-gd="way"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>!!document.querySelector('#timeline .sec.tf-gd-ring')),'"Another way" rings the block to right-click');
 await p.click('#tfGuide [data-gd="next"]'); await p.waitForTimeout(200);
 const w3=await p.evaluate(()=>{ const r=document.querySelector('#ctxMenu .tf-gd-ring'); return r?r.textContent:''; }); ok(/^Insert a section after/.test(w3),'Next opens the block\'s right-click list and rings Insert a section after…');
 await p.evaluate(()=>{ ctxClose(); gdClose(); }); ok(await snap()===s0,'asking and showing changed nothing: same song, same undo list, same record');
 const lay=await p.evaluate(()=>{ const t=S.teach.layout; S.teach.layout=false; const r=tfFlowTest('layout-chosen',0); S.teach.layout=t; return r; }); ok(lay===false,'with one block and no layout picked, the planner is still the step');

 // 2. adding a section yourself is noticed and confirmed
 await p.evaluate(()=>gdOpen('section.add')); await p.click('#addSecBtn'); await p.waitForTimeout(250);
 const st=await p.evaluate(()=>({step:TGD.step,ring:document.getElementById('ctxMenu').classList.contains('tf-gd-ring'),say:document.querySelector('#tfGuide .tf-gd-step').textContent}));
 ok(st.step===1&&st.ring&&/kind/.test(st.say),'pressing ＋ yourself moves the guide on: the list of kinds is ringed');
 await pick(/^Chorus$/); await p.waitForTimeout(1500);
 const done=await p.evaluate(()=>({secs:S.song.sections.map(s=>s.type).join(),used:KNOW.used['section.add'],guide:gdIsOpen(),pop:(document.querySelector('#tfPop .tf-pop')||{}).textContent||'',n:document.querySelectorAll('.tf-pop').length,lay:tfFlowTest('layout-chosen',0)}));
 ok(done.secs==='verse,chorus'&&done.used===1,'a real add is counted once: '+JSON.stringify(done.used)); ok(!done.guide,'the guide closes once you pick the kind');
 ok(/That's it: Chorus is in\./.test(done.pop)&&/needs a job/.test(done.pop)&&/Say the main thing/.test(done.pop)&&done.n===1,'the teacher confirms and ties it to the block\'s job: "'+done.pop.slice(0,140)+'"');
 ok(done.lay,'blocks you add yourself count as a layout, so the planner is no dead end');
 await p.click('#tfPop [data-tf-pop="show"]'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!!document.querySelector('#songSide .tf-pn-job.tf-rt-pulse')),'Show me rings the new block\'s job in the Teacher panel');

 // 3. "Where is…?" for a menu item rings the path, one step at a time
 await quiet(p); const s1=await snap();
 await p.evaluate(()=>gdOpen('section.rename')); const m1=await p.evaluate(()=>({ring:!!document.querySelector('#menuBar [data-mb="studio"].tf-gd-ring'),path:(document.querySelector('#tfGuide .tf-gd-path')||{}).textContent||'',ctx:!document.getElementById('ctxMenu').hidden||!!($('#stuPop')&&!$('#stuPop').hidden)}));
 ok(m1.ring&&!m1.ctx&&/Song › Rename Chorus…/.test(m1.path),'"How do I rename a section?" rings the Studio menu first and names the path: '+m1.path);
 await p.click('#tfGuide [data-gd="next"]'); await p.waitForTimeout(200);
 const m2=await p.evaluate(()=>{ const r=document.querySelector('#stuPop .tf-gd-ring'); return {item:r?r.textContent:'',btn:(document.querySelector('#tfGuide [data-gd="next"]')||{}).textContent}; });
 ok(/^Rename Chorus…/.test(m2.item)&&m2.btn==='Got it','Next opens the Song menu and rings Rename Chorus…; the last press is yours');
 ok(await snap()===s1,'opening the menu changed nothing');
 await p.locator('#stuPop .tf-gd-ring').click(); await p.waitForTimeout(350); await p.keyboard.press('Control+a'); await p.keyboard.type('Hook'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
 const m3=await p.evaluate(()=>({name:S.song.sections[1].name,used:KNOW.used['section.rename'],guide:gdIsOpen()})); ok(m3.name==='Hook'&&m3.used===1&&!m3.guide,'you press the item yourself: the block is renamed, counted, and the guide steps away');
 const pn=await p.evaluate(async()=>{ setLayer('chords'); gdOpen('roll'); await new Promise(r=>setTimeout(r,120)); const r={layer:S.editLayer,ring:document.getElementById('roll').classList.contains('tf-gd-ring')}; gdClose(); return r; });
 ok(pn.layer==='melody'&&pn.ring,'a control in a closed pane: the guide opens the piano roll and rings it');

 // 4. free words
 await p.evaluate(()=>gdOpen('')); await p.fill('#tfGdQ','how do I make the chorus longer'); await p.waitForTimeout(80);
 const fw=await p.evaluate(()=>[...document.querySelectorAll('#tfGdList [data-gd-task]')].map(x=>x.dataset.gdTask)); ok(fw[0]==='section.length'&&fw.length>=2&&fw.length<=3,'"how do I make the chorus longer" finds the best two or three: '+fw.join(', '));
 await p.fill('#tfGdQ','metronome'); await p.waitForTimeout(80); const mt=await p.evaluate(()=>[...document.querySelectorAll('#tfGdList [data-gd-task]')].map(x=>x.dataset.gdTask));
 ok(mt.includes('act:Click and count-in…'),'words the teacher has no question for still find the app\'s own menu actions (ACTS): '+mt.join(', '));
 await p.press('#tfGdQ','Enter'); await p.waitForTimeout(120); ok(await p.evaluate(()=>!!document.querySelector('#menuBar [data-mb="studio"].tf-gd-ring')),'Enter opens the best answer, which rings its menu');
 await p.evaluate(()=>gdOpen('')); await p.fill('#tfGdQ','zzqx'); await p.waitForTimeout(60); ok(await p.evaluate(()=>/don't have an answer/.test(document.getElementById('tfGdList').textContent)),'no match says so plainly');
 await p.evaluate(()=>gdClose());

 // 5. a skill used twice: its tip stops popping up, but it still answers
 await p.click('#timeline .sec[data-i="0"]',{button:'right'}); await p.waitForTimeout(120); await pick(/^Insert a section after/); await p.waitForTimeout(150); await pick(/^Bridge$/); await p.waitForTimeout(1200);
 const k2=await p.evaluate(()=>({used:KNOW.used['section.add'],known:known('section.add'),secs:S.song.sections.length,pop:(document.querySelector('#tfPop .tf-pop')||{}).textContent||''}));
 ok(k2.used===2&&k2.known&&k2.secs===3,'a second real add (by right-click this time) makes it known'); ok(!/That's it/.test(k2.pop),'the confirmation came once, not again');
 await quiet(p); const k3=await p.evaluate(async()=>{ const tip=gdTip('section.add',null,0); await new Promise(r=>setTimeout(r,300)); const shown=!document.getElementById('tfPop').hidden; const asked=teachAct('route.go',{tool:'how:section.add'}); await new Promise(r=>setTimeout(r,120)); return {tip,shown,asked,ring:document.getElementById('addSecBtn').classList.contains('tf-gd-ring')}; });
 ok(k3.tip===false&&!k3.shown,'once known, its tip no longer pops up'); ok(k3.asked&&k3.ring,'asked for, it still answers and rings ＋');
 const k4=await p.evaluate(()=>{ gdClose(); const F=tfFlowData(); KNOW.used.chords=2; const n=tfPopOffer({flow:'write.chords',title:'Chords first.',si:0}); delete KNOW.used.chords; return n; }); ok(k4===false,'the same holds for the flow\'s own step lines: a step whose skill you know stays quiet');

 // 6. Things I know, and Show tips again
 await p.evaluate(()=>gdOpen('@know')); const kn=await p.evaluate(()=>({rows:[...document.querySelectorAll('#tfGuide .tf-gd-know li')].map(l=>l.textContent),dial:document.querySelectorAll('#tfGuide [data-gd-dial]').length}));
 ok(kn.rows.some(r=>/Adding a section/.test(r)&&/You know this/.test(r)&&/2 times/.test(r))&&kn.rows.some(r=>/Renaming a section/.test(r)&&/Done once/.test(r))&&kn.dial===3,'"Things I know" lists what it has seen you do, with the Quiet / Normal / Chatty setting');
 await p.click('#tfGuide [data-gd="reset"]'); await p.waitForTimeout(100);
 const rs=await p.evaluate(()=>({used:Object.keys(KNOW.used).length,shown:Object.keys(KNOW.shown).length,store:JSON.parse(localStorage.getItem('ss_teach_know')),row:[...document.querySelectorAll('#tfGuide .tf-gd-know li')].find(l=>/Adding a section/.test(l.textContent)).textContent}));
 ok(rs.used===0&&rs.shown===0&&Object.keys(rs.store.used).length===0&&/Not yet/.test(rs.row),'"Show tips again" forgets it all, on screen and in storage');
 await p.evaluate(()=>gdClose()); await quiet(p);
 const again=await p.evaluate(async()=>{ const t=gdTip('section.add',null,0); await new Promise(r=>setTimeout(r,200)); const r={t,shown:!document.getElementById('tfPop').hidden}; tfPopClose('test'); return r; }); ok(again.t&&again.shown,'after that, the tip pops up again');

 // 7. never while playing; what you ask for still answers
 await quiet(p); await p.evaluate(()=>knowReset()); await p.click('#songBtn'); await p.waitForTimeout(300);
 const pl1=await p.evaluate(async()=>{ const playing=!!S.playing; gdTip('section.add',null,0); await new Promise(r=>setTimeout(r,1400)); return {playing,shown:!document.getElementById('tfPop').hidden,q:TF_POP.q.length}; });
 ok(pl1.playing&&!pl1.shown&&pl1.q===1,'while the song plays, a tip waits instead of popping up');
 await p.evaluate(()=>{ stopPlay(); }); await p.waitForTimeout(1500); ok(await p.evaluate(()=>/another block/.test((document.querySelector('#tfPop .tf-pop')||{}).textContent||'')),'once it stops, the waiting tip shows');
 await quiet(p); await p.click('#songBtn'); await p.waitForTimeout(300);
 const pl2=await p.evaluate(async()=>{ const playing=!!S.playing; teachAct('flow.what-next',{si:0,from:'rail'}); await new Promise(r=>setTimeout(r,100)); const t=(document.querySelector('#tfPop .tf-pop')||{}).textContent||''; tfPopClose('quiet'); stopPlay(); return playing&&t; }); ok(/What next\?/.test(pl2),'what you ask for still answers while it plays');

 // 8. one at a time
 await quiet(p); const one=await p.evaluate(async()=>{ knowReset(); gdTip('section.add',null,0); gdDone(1); await new Promise(r=>setTimeout(r,200)); const a=document.querySelectorAll('.tf-pop').length; gdOpen('undo'); await new Promise(r=>setTimeout(r,100)); const b=document.querySelectorAll('#tfPop:not([hidden]) .tf-pop').length; gdClose(); return {a,b}; });
 ok(one.a===1&&one.b===0,'one at a time: two tips give one pop-up, and opening the guide puts the pop-up away');

 // 9. what you know is yours, not the song's, and survives a reload
 await quiet(p); await p.evaluate(()=>knowReset()); await p.click('#setBtn'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
 const sv=await p.evaluate(()=>({used:KNOW.used.settings,song:/section\.add|"used"|teachKnow/.test(JSON.stringify(projectData()))})); ok(sv.used===1&&!sv.song,'opening Settings yourself is counted, and nothing about it goes into the song');
 const sh=await p.evaluate(()=>{ KNOW.shown['tip:section.add']=1; knowSave(); return true; });
 await p.reload(); await p.waitForTimeout(1800); const rl=await p.evaluate(()=>({used:KNOW.used.settings,shown:knowShown('tip:section.add')})); ok(sh&&rl.used===1&&rl.shown,'after a reload the teacher still knows what you have done and which tips it has shown');
 ok(await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN K2'), j=t.indexOf('TEACH:END K2'); const src=i>0&&j>i?t.slice(i,j):''; return src.length>3000&&!/Math\.random|prand\(|teachCommit\(/.test(src); }),'the guide block calls no chance and no commit');
 const data=await p.evaluate(()=>{ const D=gdData(), bad=[]; D.tasks.forEach(t=>{ if(!t.prov||!t.stage) bad.push(t.id+' prov'); (t.ways||[]).flat().forEach(s=>{ if(s.act&&!actFind(s.act)) bad.push(t.id+' '+s.act); }); if(t.skill&&!D.skills[t.skill]) bad.push(t.id+' skill'); }); (D.groups||[]).forEach(g=>g.tasks.forEach(id=>{ if(!D.tasks.some(t=>t.id===id)) bad.push('group '+id); })); const txt=JSON.stringify(D).replace(/"about":"[^"]*"/,''); if(/\b(wrong|error|mistake|should)\b/i.test(txt)) bad.push('banned word'); return bad; });
 ok(data.length===0,'every answer has its prov and stage, every menu path is a real ACTS label, no banned word: '+JSON.stringify(data));
 await p.close();

 // 10. a small window (the plug-in size): the menu bar folds into ☰, and the path still works
 const q=await open(1000,650); await start(q); await q.waitForTimeout(900); await q.evaluate(()=>{ try{ tfPopClose('test'); TF_POP.q=[]; }catch(e){} });
 const sm=await q.evaluate(async()=>{ gdOpen('section.rename'); await new Promise(r=>setTimeout(r,80)); const r0=document.querySelector('#menuBar .tf-gd-ring'), mb=r0&&r0.dataset.mb; document.querySelector('#tfGuide [data-gd="next"]').click(); await new Promise(r=>setTimeout(r,200)); const it=document.querySelector('#stuPop .tf-gd-ring'), box=document.querySelector('#tfGuide .tf-gd').getBoundingClientRect();
   const res={mb,item:it?it.textContent:'',inside:box.left>=0&&box.top>=0&&box.right<=innerWidth&&box.bottom<=innerHeight}; ctxClose(); stuClose(); gdOpen(''); const L=document.querySelector('#tfGuide .tf-gd').getBoundingClientRect(); res.list=L.top>=0&&L.bottom<=innerHeight; gdOpen('@know'); gdClose(); return res; });
 ok(!!sm.mb&&/^Rename Verse…/.test(sm.item)&&sm.inside&&sm.list,'at 1000x650 the path rings '+(sm.mb==='studio'?'the Studio button':'the '+sm.mb+' menu')+', then Rename Verse…, and the card stays on screen');
 await q.close();
 ok(errs.length===0,'no page errors at 1440x900 and 1000x650: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
