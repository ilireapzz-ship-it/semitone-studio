// 27 Dec (Jamie): Practice, the chord game beside Falling notes. It asks for one chord at a time (this section's chords, or Level 1 to 3),
// shows its name and how it looks on sheet music, turns it green when its notes are played together and moves on; Reveal lights the keys.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.removeItem('ss_prac_mode'); }catch(_){} }); await p.goto(url); await p.waitForTimeout(1300);
 await p.evaluate(async()=>{ try{ startClose(); }catch(e){} SHELL.part='chords'; S.editLayer='chords'; shellDock('roll'); await new Promise(r=>setTimeout(r,300)); });
 let r=await p.evaluate(()=>{ const b=$('#pracBtn'), f=$('#fallBtn'), fi=$('#drFill'); return {b:!!b&&b.offsetParent!==null,order:f&&b&&f.nextElementSibling===b&&b.nextElementSibling===fi,icon:!!b.querySelector('svg ellipse')}; });
 ok(r.b&&r.order&&r.icon,'Practice sits between Falling notes and Fill in, with a chord-on-a-staff picture',r);
 await p.click('#pracBtn'); await p.waitForTimeout(400);
 r=await p.evaluate(()=>{ const L=laneRegions().R.filter(x=>x.c&&x.c.pcs&&x.c.pcs.length).map(x=>x.c.sym); return {on:PRAC.on&&FALL.on&&FALL.play,card:!$('#pracCard').hidden,list:PRAC.list.map(c=>c.sym),want:L,name:$('.pr-name b').textContent,sheet:!!$('#pracSheet svg'),tabs:[...document.querySelectorAll('.pr-lv')].map(x=>x.textContent+':'+x.getAttribute('aria-pressed'))}; });
 ok(r.on&&r.card,'Practice opens on the falling keyboard with play-along on',r);
 ok(r.list.join()===r.want.join()&&r.name===r.list[0],'This song asks for the section’s chords in order',r);
 ok(r.sheet,'the chord is drawn on sheet music');
 ok(r.tabs.join()==='This song:true,Level 1:false,Level 2:false,Level 3:false','four tabs: This song and three levels',r.tabs);
 r=await p.evaluate(async()=>{ const c=PRAC.list[0], w=[...c.pcs].map(x=>60+x); w.slice(0,-1).forEach(m=>liveOn(m,.8)); await new Promise(q=>setTimeout(q,150)); const half=PRAC.got[0]; liveOn(w[w.length-1],.8); await new Promise(q=>setTimeout(q,150)); const got=PRAC.got[0], won=$('.pr-main').classList.contains('won'), chip=$('.pr-chip').classList.contains('yes'); Object.keys(LIVE.held).forEach(m=>liveOff(+m)); await new Promise(q=>setTimeout(q,1100)); return {half,got,won,chip,i:PRAC.i,name:$('.pr-name b')&&$('.pr-name b').textContent}; });
 ok(!r.half&&r.got==='yes'&&r.won&&r.chip,'part of the chord isn’t enough; all its notes together turn it green',r);
 ok(r.i===1&&r.name===(await p.evaluate(()=>PRAC.list[1].sym)),'then it moves on to the next chord',r);
 await p.click('[data-pr="hint"]'); await p.waitForTimeout(200);
 r=await p.evaluate(()=>{ const lit={}; pracLit(lit); const c=PRAC.list[PRAC.i]; return {lit:Object.keys(lit).length,hs:Object.values(lit).every(v=>v==='H'),n:c.pad.length,names:!$('.pr-notes').classList.contains('hid')}; });
 ok(r.lit===r.n&&r.hs&&r.names,'Reveal lights the chord’s keys and shows its notes',r);
 for(const [lv,test] of [['1',c=>/^[A-G]m?$/.test(c.sym)],['2',c=>/^[A-G][♯♭]m?$/.test(c.sym)],['3',c=>!/^[A-G][♯♭]?m?$/.test(c.sym)]]){ await p.click(`[data-pr="mode"][data-m="${lv}"]`); await p.waitForTimeout(150);
   const L=await p.evaluate(()=>PRAC.list.map(c=>({sym:c.sym,pcs:c.pcs,sp:c.sp}))); ok(L.length===8&&L.every(test),`Level ${lv}: ${lv==='1'?'major and minor on white keys':lv==='2'?'major and minor on sharps and flats':'sevenths, sus, diminished…'}`,L.map(c=>c.sym)); }
 r=await p.evaluate(()=>{ const c=pracMake('B',-1,'m7♭5'), d=pracMake('F',1,''); return {c:c.sp.map(x=>x.letter+x.acc).join(' '),cp:c.pcs.join(),d:d.sp.map(x=>x.letter+x.acc).join(' ')}; });
 ok(r.c==='B-1 D-1 F-1 A-1'&&r.d==='F1 A1 C1','notes are spelled from the root (B♭m7♭5 = B♭ D♭ F♭ A♭, F♯ = F♯ A♯ C♯)',r);
 r=await p.evaluate(()=>{ const IV={'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],dim:[0,3,6],aug:[0,4,8],sus2:[0,2,7],sus4:[0,5,7],'m7♭5':[0,3,6,10],'6':[0,4,7,9],add9:[0,2,4,7],m6:[0,3,7,9]}, bad=[]; let n=0;
   [...PRAC_NAT,...PRAC_ACC].forEach(([L,a])=>Object.keys(PRAC_Q).forEach(q=>{ const c=pracMake(L,a,q); n++; const want=IV[q].map(i=>(c.root+i)%12).sort((x,y)=>x-y).join(), got=[...c.pcs].sort((x,y)=>x-y).join(), sp=c.sp.map(x=>mod(NAT[LET.indexOf(x.letter)]+x.acc,12)).join(), pad=c.pad.map(m=>mod(m,12)).join(); const id=identifyChord(c.pad); const same=id&&[...new Set(c.pad.map(m=>mod(m,12)))].length===c.pcs.length; if(want!==got||sp!==pad||!same) bad.push(c.sym); }));
   const song=[]; const keep=S.sel; PRAC.mode='song'; for(let si=0;si<S.song.sections.length;si++){ S.sel=si; const want=laneRegions().R.filter(x=>x.c&&x.c.pcs&&x.c.pcs.length).map(x=>x.c.sym+':'+x.c.pcs.map(v=>mod(v,12)).sort((a,b)=>a-b)), got=pracChords().map(c=>c.sym+':'+[...c.pcs].sort((a,b)=>a-b)); if(want.join('|')!==got.join('|')) song.push(S.song.sections[si].name); } S.sel=keep;
   return {n,bad,song}; });
 ok(r.n>150&&!r.bad.length,'every level chord has the right notes and the right spelling ('+r.n+' checked)',r.bad);
 ok(!r.song.length,'This song asks for exactly the chords (and notes) every section has',r.song);
 // records: a first round sets one, a slower round with the same score doesn't, a better one does
 r=await p.evaluate(async()=>{ localStorage.removeItem('ss_prac_best'); PRAC.mode='1'; pracStart(); const run=async(n,secs)=>{ pracStart(); PRAC.got=PRAC.list.map((_,i)=>i<n?'yes':'skip'); PRAC.i=PRAC.list.length; PRAC.t0=performance.now()-secs*1000; pracRender(); return {rec:!!PRAC.rec.better,txt:$('.pr-done').textContent}; };
   const a=await run(6,40), b=await run(6,50), c=await run(7,60), d=await run(7,30); return {a,b,c,d,best:pracBest(),head:(pracStart(),$('.pr-best')&&$('.pr-best').textContent)}; });
 ok(r.a.rec&&/New record/.test(r.a.txt),'the first finished round is a new record',r.a);
 ok(!r.b.rec&&/Your record: 6\/8 in 0:40/.test(r.b.txt),'the same score, slower, is not, and it shows the record to beat',r.b);
 ok(r.c.rec&&r.d.rec&&r.best.right===7&&r.best.secs===30,'more chords right, or the same faster, beats it',r.best);
 ok(/7\/8 · 0:30/.test(r.head||''),'the record shows while you play',r.head);
 // Scales: the chords of a key going up, spelled in that key
 await p.click('[data-pr="kind"][data-k="scales"]'); await p.waitForTimeout(150);
 r=await p.evaluate(()=>{ const C=pracScale('C',0,false,false).map(c=>c.sym+'/'+c.num).join(' '), E=pracScale('E',-1,true,true).map(c=>c.sym+'/'+c.num).join(' '), Bb=pracScale('B',-1,false,false).map(c=>c.sp.map(x=>x.letter+x.acc).join('')).join(' ');
   let bad=[]; ['1','2','3'].forEach(lv=>PRAC_SCALES[lv].forEach(([L,a,mi])=>pracScale(L,a,!!mi,lv==='3').forEach(c=>{ if(/\?/.test(c.sym)||c.sp.map(x=>mod(NAT[LET.indexOf(x.letter)]+x.acc,12)).join()!==c.pad.map(m=>mod(m,12)).join()) bad.push(c.sym); })));
   PRAC.mode='song'; pracStart(); return {C,E,Bb,bad,song:PRAC.list.map(c=>c.sym).join(' '),title:$('.pr-t').textContent,kind:PRAC.kind}; });
 ok(r.C==='C/I Dm/ii Em/iii F/IV G/V Am/vi Bdim/vii°','C major scale: C Dm Em F G Am Bdim with their numerals',r.C);
 ok(r.E==='E♭m7/i7 Fm7♭5/iiø7 G♭maj7/IIImaj7 A♭m7/iv7 B♭m7/v7 C♭maj7/VImaj7 D♭7/VII7','Level 3: E♭ minor in sevenths, spelled in the key (C♭, G♭)',r.E);
 ok(r.Bb.startsWith('B-1D0F0 C0E-1G0')&&!r.bad.length,'every scale chord is spelled in its key',{Bb:r.Bb,bad:r.bad});
 ok(r.kind==='scales'&&r.song==='Em F♯dim G Am Bm C D'&&/E minor/.test(r.title),'This song walks up the song’s own key (E minor)',r);
 await p.click('[data-pr="kind"][data-k="chords"]'); await p.waitForTimeout(100);
 // Stats: rounds and chords are logged; the page shows the trend, the trickiest chords and the easy ones
 r=await p.evaluate(async()=>{ localStorage.removeItem('ss_prac_stats'); PRAC.kind='chords'; PRAC.mode='1'; const C=s=>pracMake(s[0],0,s.slice(1));
   const now=performance.now(); for(let k=0;k<8;k++){ ['C','Am','F'].forEach(s=>{ PRAC.ct=now-(8-k)*1000; PRAC.wrong=0; pracLog(C(s),'yes'); }); PRAC.ct=now-6000; PRAC.wrong=2; pracLog(C('Bdim'.replace('dim','')).sym?pracMake('B',0,'dim'):null,k%2?'hint':'skip'); PRAC.hard=false; pracLogRound(6,8,60-k*5); }
   PRAC.stats=true; pracRender(); const card=$('#pracCard'); const hard=[...card.querySelectorAll('.pr-lists>div:first-child li b')].map(x=>x.textContent), easy=[...card.querySelectorAll('.pr-lists>div:last-child li b')].map(x=>x.textContent);
   const trend=card.querySelector('.pr-trend').textContent, charts=card.querySelectorAll('.pr-spark').length; card.querySelector('[data-pr="hard"]').click(); await new Promise(r=>setTimeout(r,50));
   const list=PRAC.list.map(c=>c.sym), title=$('.pr-t').textContent; PRAC.hard=false; PRAC.stats=false; pracStart(); return {hard,easy,trend,charts,list,title}; });
 ok(r.hard[0]==='Bdim'&&r.easy.includes('C')&&!r.easy.includes('Bdim'),'Stats: Bdim is trickiest, C is one you rarely miss',r);
 ok(/getting faster/.test(r.trend)&&r.charts===2,'it sees you getting faster and draws both history charts',r.trend);
 ok(r.list.includes('Bdim')&&/hardest/.test(r.title),'Practise my hardest builds a round from your trickiest chords',r);
 await p.click('#pracBtn'); await p.waitForTimeout(200); r=await p.evaluate(()=>({prac:PRAC.on,card:!$('#pracCard')||$('#pracCard').hidden,fall:FALL.on,keys:!!LIVE.keys}));
 ok(!r.prac&&r.card&&!r.fall&&!r.keys,'clicking Practice again puts the normal roll back',r);
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
