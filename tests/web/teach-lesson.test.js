// Teacher lesson renderer (asset C12, plan section 7, registry D6): "Why?" opens a short lesson of say, show, hear and try steps.
// Every step of every embedded lesson draws; the last step works on the player's own block, or on the lesson's plain example when
// the block has no chords; ▶ only plays; "Mark as done" is remembered on this computer; nothing a lesson does changes the song,
// the undo list or the record; Esc closes it; no banned word is shown; the old title-only lessons are left to the old code.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:800}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 const snap=()=>p.evaluate(()=>{ const d=projectData(); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; });
 const d=await p.evaluate(()=>{ const L=tfLessonData(); return {ids:Object.keys(L),steps:Object.values(L).map(x=>x.steps.length),lastTry:Object.values(L).every(x=>!!x.steps[x.steps.length-1].try)}; });
 ok(d.ids.includes('endings')&&d.ids.includes('modal-colours'),'the two exemplar lessons are embedded: '+d.ids.join(', ')); ok(d.steps.every(n=>n>=3&&n<=6)&&d.lastTry,'each has three to six steps and ends on a try');
 const rn=await p.evaluate(()=>{ S.demo=false; blankSong(); const r=teachAct('lesson.open',{id:'endings'}); return {r,cur:!!TF_LES.cur}; });
 ok(!rn.cur,'in an ordinary song the lesson renderer stays out of the way');
 await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); selectSection(0); });
 const s0=await snap();
 // every step of every lesson draws; collect the words shown
 const all=await p.evaluate(()=>{ const out={n:0,text:'',hear:0,noHear:0}; Object.keys(tfLessonData()).forEach(id=>{ teachAct('lesson.open',{id,si:0,title:'A tip'}); const L=tfLessonData()[id]; L.steps.forEach((s,k)=>{ document.querySelector('#tfLesson [data-tf-ls-step="'+k+'"]').click(); const box=document.querySelector('#tfLesson .modal-box'); out.n++; out.text+=' '+box.textContent; const plays=box.querySelectorAll('[data-tf-hear]').length; if(s.hear&&!plays) out.noHear++; out.hear+=plays; }); tfLessonClose(); }); return out; });
 ok(all.n>=6&&all.noHear===0,'every step draws, and every step with something to hear has a ▶: '+all.n+' steps, '+all.hear+' ▶ buttons');
 ok(!/\b(wrong|error|mistake|should)\b/i.test(all.text),'no banned word in any lesson step');
 // empty block: the last step uses the plain example and says so
 const e1=await p.evaluate(()=>{ teachAct('lesson.open',{id:'endings',si:0}); const n=tfLessonData().endings.steps.length; document.querySelector('#tfLesson [data-tf-ls-step="'+(n-1)+'"]').click(); const t=document.querySelector('#tfLesson .tf-ls-try'); return {has:!!t,note:t?t.textContent:'',dlg:document.querySelector('#tfLesson [role="dialog"]').getAttribute('aria-modal')}; });
 ok(e1.has&&/plain example/i.test(e1.note)&&e1.dlg==='true','with no chords in the block, the try step uses the lesson\'s plain example and says so');
 // ▶ only plays
 const h=await p.evaluate(()=>{ let n=0; const A0=teachAudition; teachAudition=function(w){ n++; window.__aud=w; return {stop(){}}; }; const r1=teachAct('lesson.hear',{id:'endings',step:0}), r2=teachAct('lesson.hear',{id:'endings',step:0,opt:1}); document.querySelector('#tfLesson [data-tf-hear="try"]').click(); teachAudition=A0; return {n,r1,r2,codes:(window.__aud||{}).codes}; });
 ok(h.n===3&&h.r1===true&&h.r2===true&&Array.isArray(h.codes),'every ▶ goes through the playback-only audition'); ok(await snap()===s0,'hearing changed nothing: same song, same undo list, same record');
 await p.keyboard.press('Escape'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!TF_LES.cur&&!document.querySelector('#tfLesson .modal')),'Esc closes the lesson');
 // with chords: the try step shows the player's own chords
 await p.evaluate(()=>{ const N=laneRegions().D.slice(); ['0:min','10:maj','8:maj','10:maj','0:min','10:maj','8:maj','10:maj'].forEach((c,i)=>N[i]=c); setBlockChords(N,'x'); H.quietUntil=0; histCheck(true); });
 const s1=await snap();
 const e2=await p.evaluate(()=>{ teachAct('lesson.open',{id:'modal-colours',si:0,title:'Your loop has a name'}); const n=tfLessonData()['modal-colours'].steps.length; document.querySelector('#tfLesson [data-tf-ls-step="'+(n-1)+'"]').click(); const t=document.querySelector('#tfLesson .tf-ls-try'); return {txt:t.textContent,from:(document.querySelector('#tfLesson .tf-ls-from')||{}).textContent||'',chips:t.querySelectorAll('.tf-ls-ch').length}; });
 ok(/Cm/.test(e2.txt)&&/B♭/.test(e2.txt)&&e2.chips===8&&!/plain example/i.test(e2.txt),'with chords in the block, the try step shows the player\'s own eight bars'); ok(/Your loop has a name/.test(e2.from),'the lesson opens on the question that led to it');
 const dn=await p.evaluate(()=>{ document.querySelector('#tfLesson [data-tf-ls="done"]').click(); return {closed:!TF_LES.cur,saved:!!coachLS('ss_lessons',{})['modal-colours']}; });
 ok(dn.closed&&dn.saved,'"Mark as done" is remembered on this computer and closes the lesson'); ok(await snap()===s1,'a whole lesson changed nothing in the song');
 const wr=await p.evaluate(()=>{ lessonOpen('endings','harmony'); const mine=!!TF_LES.cur; tfLessonClose(); return mine; }); ok(wr,'lessonOpen with a lesson id opens the new renderer in a Teacher song');
 const rt=await p.evaluate(()=>{ if(typeof tfRoute!=='function') return null; const r=tfRoute('lesson:endings',0,{title:'T'}); const o=!!TF_LES.cur&&TF_LES.cur.id==='endings'; tfLessonClose(); return r&&o; }); ok(rt!==false,'the router\'s lesson:<id> key lands on the lesson');
 const src=await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C12'), j=t.indexOf('TEACH:END C12'); return i>0&&j>i?t.slice(i,j):''; });
 ok(src.length>500&&!/Math\.random|prand\(|teachCommit\(/.test(src),'the lesson block calls no chance and no commit');
 ok(errs.length===0,'no page errors: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
