// Classroom › Learn the maths › What key is it in?: six clues with examples that play, a quiz that plays two sections and checks the key named for each (same key, up a semitone or tone, relative, dominant), and Read my song's keys, section by section. The song is never changed.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.removeItem('ss_keyfind'); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1500);
 await p.evaluate(()=>{ S.demo=false; });
 const sig=()=>p.evaluate(()=>JSON.stringify([S.song.sections.map(x=>[x.name,x.bars]),S.key,S.mode,S.lift||0,JSON.stringify(S.song.mats).length]));
 const s0=await sig();
 // found where the other lessons are: Classroom › Learn the maths
 await p.evaluate(()=>{ location.hash='#learn'; }); await p.waitForTimeout(400);
 const v=await p.evaluate(()=>{ const pn=$('#kfPanel'); return {learn:!$('#view-learn').hidden,nav:!$('#classNav').hidden,shown:!!pn&&pn.offsetParent!==null&&pn.closest('#view-learn')!==null,clues:document.querySelectorAll('#kfClues .kf-clue').length,ex:[...document.querySelectorAll('[data-kfex]')].map(x=>x.dataset.kfex),title:pn&&pn.querySelector('h2').textContent}; });
 ok(v.learn&&v.nav&&v.shown&&v.title==='What key is it in?','the lesson is in Classroom › Learn the maths '+JSON.stringify({title:v.title}));
 ok(v.clues===6&&v.ex.length===12,'six clues, twelve examples '+JSON.stringify(v.ex));
 const txt=await p.evaluate(()=>$('#kfClues').textContent);
 ok(['key signature','keep coming back','home','cadence','relative minor','key change','semitone','whole tone','dominant','V–I'].every(w=>txt.toLowerCase().includes(w.toLowerCase())),'the clues cover signature, chords, home note, cadence, relative minor and key changes');
 // every example plays, in Semitone's sound, with the right keys
 for(const id of v.ex){ await p.click(`[data-kfex="${id}"]`); const r=await p.evaluate(()=>({l:KF.last,ac:!!ac&&!!master})); ok(r.l&&r.l.label===id&&r.l.notes>10&&r.l.len>3&&r.ac,`example "${id}" plays ${r.l.notes} notes over ${r.l.len.toFixed(1)} s: ${r.l.secs.map(x=>x.key).join(' → ')}`); }
 const keys=await p.evaluate(()=>Object.fromEntries(['semi','tone','rel','dom','relm'].map(id=>[id,kfPlay(KF_EX[id].s(),id,7).secs.map(x=>x.key).join(' → ')])));
 ok(keys.semi==='C major → D♭ major'&&keys.tone==='C major → D major'&&keys.rel==='C major → A minor'&&keys.dom==='C major → G major'&&keys.relm==='A minor','key-change examples are spelled for their keys '+JSON.stringify(keys));
 // the examples are clear: the melody ends on home, minor keys use their raised 7th, and the song analyser's key finder agrees on every key
 const clear=await p.evaluate(()=>{ let home=0, raised=0, agree=0, n=0; for(let pc=0;pc<12;pc++) for(const minor of [false,true]) (minor?KF_MIN:KF_MAJ).forEach((prog,j)=>{ const s={pc,minor,prog}, r=kfSecEv(s,0,mulberry(pc*31+j),.6,null), lead=r.ev.filter(e=>e.k==='lead'), w=Array(12).fill(0); n++;
   if(mod(lead[lead.length-1].m,12)===pc) home++; if(!minor||r.ev.some(e=>mod(e.m,12)===mod(pc+11,12))) raised++; r.ev.forEach(e=>{ w[mod(e.m,12)]+=e.d*(e.k==='lead'?1:.5); }); const g=keyGuess(w); if(g&&g.best.pc===pc&&g.best.minor===minor) agree++; }); return {n,home,raised,agree}; });
 ok(clear.home===clear.n&&clear.raised===clear.n,`every quiz section's melody ends on home and minor keys use the raised 7th (${clear.home}/${clear.n})`);
 ok(clear.agree>=clear.n*.85,`the key finder hears the intended key in ${clear.agree} of ${clear.n} sections`);
 // many questions: the right answer is always offered, six different choices, and a reason for each
 const qs=await p.evaluate(()=>{ const mv={}, bad=[]; for(let k=0;k<300;k++){ const q=kfQuestion(); mv[q.mv]=(mv[q.mv]||0)+1; q.secs.forEach((s,i)=>{ const ids=s.opts.map(kfId); if(!ids.includes(kfId(s))||new Set(ids).size!==ids.length||ids.length<5) bad.push(['opts',ids,kfId(s)]); if(!kfWhy(s,i,q)) bad.push('why'); });
   const m=kfMove(q.secs[0],q.secs[1]), want={same:'no key change',semi:'up a semitone',tone:'up a whole tone',dom:'up a fifth, to the dominant',rel:q.secs[0].minor?'to the relative major':'to the relative minor'}[q.mv]; if(m!==want) bad.push(['move',q.mv,m]); } return {mv,bad:bad.slice(0,3)}; });
 ok(!qs.bad.length&&Object.keys(qs.mv).length===5,'300 questions: all five kinds, right answer always offered, moves named right '+JSON.stringify(qs));
 ok(await p.evaluate(()=>[kfSig({pc:0,minor:false}),kfSig({pc:9,minor:true}),kfSig({pc:2,minor:false}),kfSig({pc:3,minor:false}),kfSig({pc:3,minor:true}),kfSig({pc:6,minor:false})].join('|'))==='no sharps or flats|no sharps or flats|2 sharps (F♯ C♯)|3 flats (B♭ E♭ A♭)|6 flats (B♭ E♭ A♭ D♭ G♭ C♭)|6 sharps (F♯ C♯ G♯ D♯ A♯ E♯)','key signatures are counted right');
 // the quiz by clicks: New example plays both sections; a wrong answer is marked and explained, a right one counts
 await p.click('#kfGo'); await p.waitForTimeout(100);
 const q=await p.evaluate(()=>({secs:KF.q.secs.map(s=>({name:s.name,id:kfId(s),key:kfName(s),opts:s.opts.map(kfId)})),played:KF.last.label,n:KF.last.secs.length,rows:document.querySelectorAll('#kfQuiz .kf-sec').length}));
 ok(q.played==='quiz'&&q.n===2&&q.rows===2,'New example plays two sections and asks about each '+JSON.stringify(q.secs.map(s=>s.name+': '+s.key)));
 await p.click('[data-kfplay="1"]'); ok(await p.evaluate(()=>KF.last.label==='section'&&KF.last.secs.length===1),'▶ Play on a section plays only that section');
 const wrong=q.secs[0].opts.find(x=>x!==q.secs[0].id); await p.click(`[data-kfa="0:${wrong}"]`);
 const w1=await p.evaluate(()=>({right:!!document.querySelector('[data-kfsec="0"] .btn.right'),wrong:!!document.querySelector('[data-kfsec="0"] .btn.wrong'),dis:[...document.querySelectorAll('[data-kfsec="0"] [data-kfa]')].every(x=>x.disabled),why:($('[data-kfsec="0"] .kf-why')||{}).textContent||'',fb:$('#kfFb').className,st:$('#kfStats').textContent}));
 ok(w1.right&&w1.wrong&&w1.dis&&/comes to rest on/.test(w1.why)&&/no/.test(w1.fb)&&w1.st==='0 of 1 right','a wrong answer shows the right key and why '+JSON.stringify(w1.why.slice(0,120)));
 await p.click(`[data-kfa="1:${q.secs[1].id}"]`);
 const w2=await p.evaluate(()=>({ok:!!document.querySelector('[data-kfsec="1"] .kf-ok'),why:($('[data-kfsec="1"] .kf-why')||{}).textContent||'',fb:$('#kfFb').textContent,st:$('#kfStats').textContent,saved:JSON.parse(localStorage.getItem('ss_keyfind'))}));
 ok(w2.ok&&w2.st==='1 of 2 right'&&w2.saved.tries===2&&(/Key change|No key change/.test(w2.why))&&/key/.test(w2.fb),'a right answer counts, and the second section says whether the key changed '+JSON.stringify(w2.fb));
 // a forced key change: the reason names the new accidental and the V7 that leads in
 const why=await p.evaluate(()=>{ const q={secs:[{name:'Verse',pc:0,minor:false,prog:KF_MAJ[0],pivot:{pc:7,minor:false}},{name:'Chorus',pc:7,minor:false,prog:KF_MAJ[0]}]}; return kfWhy(q.secs[1],1,q); });
 ok(/up a fifth, to the dominant/.test(why)&&/F♯ is new/.test(why)&&/D7, is the V of G major/.test(why),'C to G: names F♯ and the D7 that leads in '+JSON.stringify(why));
 // your song: one row per section; a last-chorus lift shows as a key change
 await p.click('#kfMineGo'); await p.waitForTimeout(100);
 const m1=await p.evaluate(()=>({rows:document.querySelectorAll('#kfMine .kf-row').length,secs:S.song.sections.length,txt:$('#kfMine').textContent.slice(0,200),key:kfName({pc:S.key,minor:MINORISH.includes(S.mode)})}));
 ok(m1.rows===m1.secs&&/sounds like|Too few notes/.test(m1.txt),`Read my song's keys: one row per section (${m1.rows}), song set to ${m1.key}: `+JSON.stringify(m1.txt));
 const lift=await p.evaluate(()=>{ const ch=S.song.sections.filter(s=>s.type==='chorus').length; if(ch<2) return {skip:true}; const was=S.lift; S.lift=2; const r=kfMine(); kfMineRender(); const out={rows:r.map(x=>x.key&&kfName(x.key)),chg:[...document.querySelectorAll('#kfMine .kf-chg')].map(x=>x.textContent)}; S.lift=was; return out; });
 ok(lift.skip||lift.chg.some(x=>/up a whole tone/.test(x)),'a last chorus lifted by two semitones is read as a key change up a whole tone '+JSON.stringify(lift));
 const moved=await p.evaluate(()=>{ const w=k=>{ const a=Array(12).fill(0); kfSecEv({...k,prog:(k.minor?KF_MIN:KF_MAJ)[0]},0,mulberry(3),.6,null).ev.forEach(e=>{ a[mod(e.m,12)]+=e.d; }); return a; }, C={pc:0,minor:false,steps:MODES.ionian.steps}, nm=k=>k&&kfName(k);
   return [nm(kfSecKey(w({pc:0,minor:false}),C)),nm(kfSecKey(w({pc:9,minor:false}),C)),nm(kfSecKey(w({pc:2,minor:false}),C)),nm(kfSecKey(w({pc:4,minor:true}),C))].join('|'); });
 ok(moved==='C major|A major|D major|E minor','a section keeps its song key while it fits, and notes in another key are read in that key '+moved);
 await p.click('#kfStop');
 ok(await sig()===s0,'the song is not changed by the lesson');
 // phone width: nothing spills sideways
 await p.setViewportSize({width:390,height:800}); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const r=$('#kfPanel').getBoundingClientRect(); return r.right<=window.innerWidth+1&&document.documentElement.scrollWidth<=window.innerWidth+1; }),'fits a phone-width window');
 console.log(fails.length?`${fails.length} FAILED`:'all passed'); console.log(JSON.stringify(errs)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
