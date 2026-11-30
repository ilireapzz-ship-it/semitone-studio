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
 // ===== Key trainer for producers =====
 // scheduler: Leitner boxes, due dates, today's set
 const sch=await p.evaluate(()=>{ localStorage.removeItem('ss_keytrain'); KT.d=null; const D=KT_DAY, now=1e12, a=ktGrade('loop|0',true,now), b1=a.box, d1=a.due-now, b=ktGrade('loop|0',true,now), b2=b.box, d2=b.due-now, c=ktGrade('loop|0',false,now);
   const r={b1,d1:d1/D,b2,d2:d2/D,b3:c.box,d3:c.due-now}; KT.d=null; localStorage.removeItem('ss_keytrain'); const set=ktBuild(now,10); r.n=set.length; r.worked=set.filter(x=>x.worked).map(x=>x.sc); r.adj=set.some((x,i)=>i&&x.sc===set[i-1].sc); r.order=set.every((x,i)=>x.worked||set.slice(0,i).some(y=>y.worked&&y.sc===x.sc)); r.kinds=[...new Set(set.map(x=>x.sc))];
   // later: three kinds known, one item due and one learned far ahead
   ['degree','loop','bass'].forEach(s=>Object.assign(ktSc(s),{seen:5,right:4})); ktLoad().items={'loop|3':{box:1,due:now-1,n:2,r:1},'degree|5':{box:4,due:now+8*D,n:4,r:4}}; const s2=ktBuild(now,10); r.due=s2.some(x=>x.sc==='loop'&&x.p==='3'); r.notDue=!s2.some(x=>x.sc==='degree'&&x.p==='5'); r.fresh=[...new Set(s2.filter(x=>x.worked).map(x=>x.sc))]; r.adj2=s2.some((x,i)=>i&&x.sc===s2[i-1].sc); KT.d=null; localStorage.removeItem('ss_keytrain'); return r; });
 ok(sch.b1===1&&sch.d1===1&&sch.b2===2&&sch.d2===2&&sch.b3===1&&sch.d3===0,'Leitner: right moves an item up a box and 1, then 2 days away; a miss sends it back to box 1, due now '+JSON.stringify(sch));
 ok(sch.n===10&&sch.worked.join()==='degree,loop,bass'&&sch.order&&!sch.adj,'the first set: ten items, three new kinds each opening with a worked example, mixed so no kind comes twice in a row');
 ok(sch.due&&sch.notDue&&sch.fresh.length===2&&!sch.adj2,'a later set brings back what is due, leaves what is learned for later, and adds at most two new kinds');
 // adaptive difficulty, aiming at about 85% right
 const ad=await p.evaluate(()=>{ const T=true,F=false; return [ktAdapt(2,[T,T,T]),ktAdapt(2,[T,T,T,T]),ktAdapt(2,[T,F,F,T]),ktAdapt(2,[T,T,T,F,T,T]),ktAdapt(5,[T,T,T,T,T]),ktAdapt(1,[F,F,F,F]),ktAdapt(3,[T,T,T,F])].join(); });
 ok(ad==='2,3,1,2,5,1,3','difficulty steps up at 90%+, down under 75%, holds near 85%, stays within 1 to 5 '+ad);
 const lv=await p.evaluate(()=>{ KT.d=null; localStorage.removeItem('ss_keytrain'); Object.assign(ktSc('loop'),{seen:5,right:5,lvl:2,win:[]}); const harder=[1,2,3,4,5].map(l=>{ const s=ktLoopSpec({pc:0,minor:false},l,mulberry(9)); return [s.cadence,s.block,s.parts.bass,s.parts.drums,s.bars]; }); const go=ok=>{ KT.set=[{sc:'loop',p:'7'}]; KT.i=0; KT.retried=new Set(); KT.score=0; ktShow(); KT.pick=ok?KT.q.ans:KT.q.opts.find(o=>o.id!==KT.q.ans).id; ktCommit(true); };
   [1,1,1,1].forEach(go); const up=ktSc('loop').lvl; [0,0,0,0].forEach(go); const down=ktSc('loop').lvl; return {up,down,harder}; });
 ok(lv.up===3&&lv.down===2,'four right in a row raises the loop drills a level, four wrong lowers it '+JSON.stringify({up:lv.up,down:lv.down}));
 ok(JSON.stringify(lv.harder[0])==='[true,true,true,false,4]'&&JSON.stringify(lv.harder[4])==='[false,false,false,true,2]','level 1 has a cadence first, block chords and a clear bass; level 5 has drums, no bass and a short clip '+JSON.stringify(lv.harder));
 // pitching a sample: smallest move, relative = 0, speed change
 const sh=await p.evaluate(()=>{ const K=(pc,minor)=>({pc,minor}); return {up3:ktShift(K(0,false),K(9,false)),dn2:ktShift(K(0,false),K(2,false)),six:[ktShiftOk(K(0,false),K(6,false),6),ktShiftOk(K(0,false),K(6,false),-6)],rel:ktShift(K(0,false),K(9,true)),rel2:ktShift(K(9,true),K(0,false)),minToMaj:ktShift(K(0,false),K(4,true)),majToMin:ktShift(K(9,true),K(7,false)),range:KT_KEYS.every(a=>KT_KEYS.every(b=>{ const n=ktShift(ktKey(a),ktKey(b)); return n>=-5&&n<=6; })),sp:[ktSpeed(12),ktSpeed(-12),+ktSpeed(3).toFixed(3)]}; });
 ok(sh.up3===3&&sh.dn2===-2&&sh.six.every(Boolean),'song C, sample A: up 3; sample D: down 2; a tritone away either way is fine '+JSON.stringify(sh));
 ok(sh.rel===0&&sh.rel2===0&&sh.minToMaj===5&&sh.majToMin===5&&sh.range,'the relative key needs 0; an E minor sample into C major goes to A minor (+5), a G major one into A minor goes to C major (+5); never more than 6 either way');
 ok(sh.sp.join()==='2,0.5,1.189','re-pitching changes speed by 2^(n/12): +12 doubles it, +3 is 19% faster');
 const pw=await p.evaluate(()=>{ const q=KT_BY.pitch.make('3',3,mulberry(5)); return {why:q.why,opts:q.opts.length,after:q.after.map(x=>{ const r=x.f(); return [x.l,r.ev.length,+Math.max(...r.ev.filter(e=>e.patch).map(e=>e.t)).toFixed(2)]; })}; });
 ok(/faster|slower/.test(pw.why)&&/BPM/.test(pw.why)&&/chipmunky/.test(pw.why)&&pw.opts===13&&pw.after.length===2&&pw.after[0][2]!==pw.after[1][2],'the pitch drill explains speed and size, offers −6…+6, and plays the result re-pitched (shorter or longer) and stretched '+JSON.stringify(pw.after));
 // Camelot and label equivalents
 const cam=await p.evaluate(()=>{ const K=(pc,minor)=>({pc,minor}), n=k=>kfName(k); return {c:[K(0,false),K(9,true),K(7,false),K(4,true),K(6,false),K(1,false),K(4,false)].map(ktCam).join(),same:['8A','Am','A min','A minor','a minor'].map(x=>n(ktParse(x))).join('|'),b:n(ktParse('8B')),e:n(ktParse('12B')),bad:ktParse('13A'),round:KT_KEYS.every(x=>ktSame(ktParse(ktCam(ktKey(x))),ktKey(x))),comp:[ktCompat(K(0,false),K(9,true)),ktCompat(K(0,false),K(7,false)),ktCompat(K(0,false),K(5,false)),ktCompat(K(0,false),K(2,false)),ktCompat(K(0,false),K(4,true))].join()}; });
 ok(cam.c==='8B,8A,9B,9A,2B,3B,12B'&&cam.same==='A minor|A minor|A minor|A minor|A minor'&&cam.b==='C major'&&cam.e==='E major'&&cam.bad===null&&cam.round,'Camelot: 8A = Am = A min = A minor; 8B = C major; every key round-trips '+JSON.stringify(cam.c));
 ok(cam.comp==='true,true,true,false,false','compatible without pitching: the relative and a fifth either way, not a tone away or E minor from C '+cam.comp);
 // every scenario at every level: the right answer is offered, ear drills have sound, eye drills have a picture or label, and there's a reason
 const all=await p.evaluate(()=>{ const bad=[], how={}; KT_SC.forEach(s=>{ how[s.id]=s.how; const ps=s.params(); for(let l=1;l<=5;l++) for(let k=0;k<6;k++){ const p=ps[(k*7+l)%ps.length]; let q; try{ q=s.make(p,l,mulberry(k*13+l)); }catch(e){ bad.push([s.id,l,p,e.message]); continue; }
   const ids=q.opts.map(o=>o.id), hit=q.check?ids.some(q.check):ids.includes(q.ans); if(!hit||new Set(ids).size!==ids.length) bad.push([s.id,l,p,'opts',ids,q.ans]); if(!q.why) bad.push([s.id,'why']); if(s.how!=='eye'&&!(q.ev&&q.ev.length)&&!q.secs) bad.push([s.id,'no sound']); if(s.how==='eye'&&!q.show) bad.push([s.id,'nothing to see']); if((q.ev||[]).some(e=>e.m!=null&&!isFinite(e.m)||!isFinite(e.t))) bad.push([s.id,'NaN']); } }); return {bad:bad.slice(0,4),how}; });
 ok(!all.bad.length,'15 scenarios × 5 levels: answers offered, sound or picture present, reasons given '+JSON.stringify(all.bad));
 const H=all.how, by=w=>Object.keys(H).filter(k=>H[k]===w).join(', '); console.log('     by ear: '+by('ear')+'\n     by eye: '+by('eye')+'\n     both:   '+by('both'));
 // by clicks, each scenario: it plays (or shows), a wrong answer asks how sure, is marked, explained, contrasted, and comes back later in the set
 await p.evaluate(()=>{ KT.d=null; localStorage.removeItem('ss_keytrain'); KT_SC.forEach(s=>Object.assign(ktSc(s.id),{seen:3,right:3,lvl:2})); });
 for(const sc of Object.keys(H)){ await p.evaluate(sc=>{ const s=KT_BY[sc]; KT.set=[{sc,p:s.params()[1]},{sc:'names',p:'0'},{sc:'sig',p:'2'},{sc:'labels',p:'3'}]; KT.i=0; KT.score=0; KT.retried=new Set(); KT.last=null; stopAll(); ktShow(); },sc);
   const r0=await p.evaluate(()=>({played:KT.last&&KT.last.label,show:!!document.querySelector('#ktBox .kt-label,#ktBox svg'),opts:document.querySelectorAll('#ktBox [data-kta]').length,stage:KT.q.stage}));
   const wrongId=await p.evaluate(()=>KT.q.opts.find(o=>!(KT.q.check?KT.q.check(o.id):o.id===KT.q.ans)).id);
   await p.click(`#ktBox [data-kta="${wrongId}"]`); const conf=await p.evaluate(()=>!!document.querySelector('#ktBox [data-ktsure]')); await p.click('#ktBox [data-ktsure="0"]');
   const r1=await p.evaluate(()=>({no:!!document.querySelector('#ktBox .quiz-fb.no'),right:!!document.querySelector('#ktBox .btn.right'),why:($('#ktBox .kf-why')||{}).textContent||'',back:KT.set.length===5&&KT.set[3].retry,vs:!!$('#ktVs'),hist:ktLoad().hist.slice(-1)[0]}));
   let vs=null; if(r1.vs){ await p.click('#ktVs'); vs=await p.evaluate(()=>KT.last&&{label:KT.last.label,drone:KT.last.drone.length,notes:KT.last.notes}); }
   const ear=H[sc]!=='eye';
   ok((ear?!!r0.played:r0.show)&&r0.opts>=2&&r0.stage==='alone'&&conf&&r1.no&&r1.right&&r1.why.length>30&&r1.back&&r1.hist.sure===false&&(!r1.vs||vs&&vs.label==='vs'&&vs.notes>0),`${sc} (${H[sc]}): ${ear?'plays':'shows'}, a wrong answer asks how sure, is marked and explained${r1.vs?`, plays yours then the right one${vs&&vs.drone?' over drones':''}`:''}, and comes back later in the set`);
   await p.click('#ktNext'); const q2=await p.evaluate(()=>({sc:KT.q.sc}));
   const rid=await p.evaluate(()=>KT.q.check?KT.q.opts.find(o=>KT.q.check(o.id)).id:KT.q.ans); await p.click(`#ktBox [data-kta="${rid}"]`); await p.click('#ktBox [data-ktsure="1"]');
   if(sc===Object.keys(H)[0]) ok(await p.evaluate(()=>!!document.querySelector('#ktBox .quiz-fb.ok')&&KT.score===10),'a right answer on your own, no hints: +10');
 }
 // a fresh learner: the first item is a worked example (answer shown first), the next is half done, and hints cost points and fade with level
 const sc1=await p.evaluate(()=>{ KT.d=null; localStorage.removeItem('ss_keytrain'); ktStart(); const q=KT.q, w={stage:q.stage,shown:!!document.querySelector('#ktBox .kt-worked'),hl:!!document.querySelector('#ktBox .btn.right')}; document.querySelector(`#ktBox [data-kta="${q.ans}"]`).click(); w.pts=KT.answered&&KT.answered.pts; w.hist=ktLoad().hist.length; const sc=q.sc; KT.set.splice(1,0,{sc,p:q.id.split('|')[1]}); ktNext(); w.next=KT.q.stage; w.nOpts=KT.q.opts.length; return w; });
 ok(sc1.stage==='worked'&&sc1.shown&&sc1.hl&&sc1.pts===0&&sc1.hist===0&&sc1.next==='partial'&&sc1.nOpts<=3,'a new kind starts with a worked example (not scored), then a half-done one with fewer choices '+JSON.stringify(sc1));
 const hint=await p.evaluate(()=>{ Object.assign(ktSc('loop'),{seen:5,right:5,lvl:1,win:[]}); KT.set=[{sc:'loop',p:'0'}]; KT.i=0; KT.score=0; KT.retried=new Set(); ktShow(); const h1=[...document.querySelectorAll('#ktBox [data-kthint]')].map(x=>x.dataset.kthint); document.querySelector('#ktBox [data-kthint="bass"]').click(); const shown=/Bass notes:/.test($('#ktBox').textContent); KT.pick=KT.q.ans; ktCommit(true); const pts=KT.answered.pts;
   ktSc('loop').lvl=4; KT.set=[{sc:'loop',p:'0'}]; KT.i=0; ktShow(); const h4=document.querySelectorAll('#ktBox [data-kthint]').length, sweep=document.querySelectorAll('#ktBox [data-ktdrone]').length; document.querySelector('#ktBox [data-ktdrone="5"]').click(); return {h1,shown,pts,h4,sweep,drone:KT.last.drone}; });
 ok(hint.h1.join()==='bass,hum'&&hint.shown&&hint.pts===7&&hint.h4===0&&hint.sweep===12&&hint.drone.join()==='5','hints cost 3 points and fade by level 4; the drone sweep holds a chosen note under the loop '+JSON.stringify(hint));
 // calibration and the set summary
 const cal=await p.evaluate(()=>{ const h=[...Array(10)].map((_,i)=>({ok:i<9,sure:true})).concat([...Array(6)].map((_,i)=>({ok:i<2,sure:false}))); const c=ktCalib(h); KT.done=true; ktRender(); return {c,txt:$('#ktBox').textContent}; });
 ok(cal.c.sure.pct===90&&cal.c.guess.pct===33&&/trust it/.test(cal.c.msg)&&/Set done/.test(cal.txt)&&/by ear/.test(cal.txt)&&/by eye/.test(cal.txt),'calibration: sure 90%, guess 33%, says to trust sure answers; the summary lists each kind by ear or eye');
 // loops in the song: their key, Camelot and the move to the song, and a drone under the loop
 const lp=await p.evaluate(()=>{ const was=S.loops; S.loops=[{id:'ltest',name:'Dark_keys_Am_90bpm.wav',secs:[0],bars:4,srcBpm:90,srcKey:9,srcMinor:true}]; $('#ktMine').innerHTML=ktMineHTML(); const t=$('#ktMine').textContent; document.querySelector('[data-ktloop="ltest"]').click(); document.querySelector('[data-ktloopdrone="9"]').click(); const d=KT.last.drone; S.loops=was; $('#ktMine').innerHTML=ktMineHTML(); return {t,d,song:kfName({pc:S.key,minor:MINORISH.includes(S.mode)})}; });
 ok(/A minor/.test(lp.t)&&/8A/.test(lp.t)&&/Find this loop’s key/.test(lp.t)&&lp.d.join()==='9','a loop in the song shows its key, Camelot and the move to the song ('+lp.song+'), and plays over a drone: '+JSON.stringify(lp.t.slice(0,120)));
 ok(await p.evaluate(()=>!JSON.stringify(projectData()).includes('ktGo')&&!('ss_keytrain' in (S||{}))),'the trainer keeps its schedule in this computer’s storage, not in the song');
 await p.evaluate(()=>stopAll());
 ok(await sig()===s0,'the song is still not changed');
 await p.setViewportSize({width:390,height:800}); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const r=$('#kfPanel').getBoundingClientRect(); return r.right<=window.innerWidth+1&&document.documentElement.scrollWidth<=window.innerWidth+1; }),'fits a phone-width window');
 console.log(fails.length?`${fails.length} FAILED`:'all passed'); console.log(JSON.stringify(errs)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
