// Teacher numerals (asset C13, plan 5.2 and section 9 "teach-numerals"): one reading of a chord's Roman numeral on every Teacher surface.
// numShow(code, mode) counts every numeral from the major scale on the home note, in minor modes too (the pop-textbook way: ♭VII, ♭VI),
// so the same chord reads the same in the chord lane, on the chord cards, in the chord picker, in the palette and builder, in a lesson
// and on the Style Brief. numNote says whether the chord is in the song's scale. Reading only: nothing here changes a song.
// With Teacher mode off the app's own numerals are untouched (ruling R9). Surfaces that are not in the page yet are skipped with a note.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message));
 const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); }, note=m=>console.log('note '+m);
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);

 // ---- the helper by itself ----
 const T=await p.evaluate(()=>{ const codes=['0:maj','0:min','2:min','2:dim','3:maj','4:min','5:maj','5:min','7:maj','7:min','7:7','8:maj','9:min','10:maj','11:dim','1:maj','6:dim','0:m7','0:maj7','11:m7b5','11:dim7','0:sus4','0:add9','0:madd9','0:5','0:mmaj7','4:aug','0:maj/4','10:maj/2'], modes=['ionian','aeolian','dorian','lydian','mixolydian','phrygian'];
   return {by:Object.fromEntries(modes.map(m=>[m,codes.map(c=>numShow(c,m))])),codes,rest:[numShow('x','ionian'),numShow(null),numShow('nonsense')],unknown:numShow('3:zzz','ionian')}; });
 const want=['I','i','ii','ii°','♭III','iii','IV','iv','V','v','V7','♭VI','vi','♭VII','vii°','♭II','♯iv°','i7','Imaj7','viiø7','vii°7','Isus4','Iadd9','iadd9','I5','i(maj7)','III+','I','♭VII'];
 ok(JSON.stringify(T.by.ionian)===JSON.stringify(want),'numShow reads each chord from the major scale on the home note: '+T.by.ionian.join(' '));
 ok(Object.values(T.by).every(L=>JSON.stringify(L)===JSON.stringify(want)),'the reading is the same whatever the mode (♭VII is ♭VII in minor too)');
 ok(T.rest.every(x=>x==='')&&T.unknown==='♭III','an empty bar or an unreadable code gives no numeral; an unknown quality reads as the plain chord, as the app does');
 const D=await p.evaluate(()=>{ const row=m=>[0,1,2,3,4,5,6].map(d=>numShow(d,m)); return {ion:row('ionian'),aeo:row('aeolian'),dor:row('dorian'),lyd:row('lydian'),mix:row('mixolydian'),bad:[numShow(9,'ionian'),numShow(-1,'ionian')]}; });
 ok(D.ion.join(' ')==='I ii iii IV V vi vii°','scale steps in major: '+D.ion.join(' '));
 ok(D.aeo.join(' ')==='i ii° ♭III iv v ♭VI ♭VII','scale steps in natural minor: '+D.aeo.join(' '));
 ok(D.dor.join(' ')==='i ii ♭III IV v vi° ♭VII'&&D.lyd.join(' ')==='I II iii ♯iv° V vi vii'&&D.mix.join(' ')==='I ii iii° IV v vi ♭VII','scale steps in Dorian, Lydian and Mixolydian: '+[D.dor.join(' '),D.lyd.join(' '),D.mix.join(' ')].join(' | '));
 ok(D.bad.every(x=>x===''),'a step outside the scale gives no numeral');
 const N=await p.evaluate(()=>({a:numNote('10:maj','aeolian'),b:numNote('10:maj','ionian'),c:numNote('5:maj','aeolian'),d:numNote('2:maj','ionian'),e:numNote('0:maj','ionian'),f:numNote('8:maj','dorian'),g:numNote('x','ionian'),h:numFrom('5:maj','dorian'),i:numNote('1:maj','ionian')}));
 ok(N.a==='in the scale'&&N.e==='in the scale'&&N.h==='in','a chord whose notes are all in the mode is "in the scale"');
 ok(N.b==='borrowed from minor'&&N.c==='borrowed from major'&&N.f==='borrowed from minor','a chord from the plain minor or major scale on the same home note is "borrowed": '+[N.b,N.c,N.f].join(', '));
 ok(N.d==='outside the scale'&&N.i==='outside the scale'&&N.g==='','anything else is "outside the scale"; an empty bar gets no note');

 // ---- with Teacher mode off, the app's numerals are as they were ----
 const R=await p.evaluate(()=>{ S.demo=false; blankSong(); const k=S.key, m=S.mode; S.mode='aeolian'; const a=chordOf('10:maj').num, d=makeChord(6).num; S.mode=m; S.key=k; return {on:teachOn(),a,d}; });
 ok(R.on===false&&R.a==='VII'&&R.d==='VII','in an ordinary song the app still writes VII in a minor scale (Render screens unchanged): '+R.a+', '+R.d);

 // ---- the surfaces of a Teacher song ----
 const st=await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); teachAct('brief.use-mode',{mode:'aeolian'}); if(TEACH_ACTS.some(x=>x.id==='brief.use-key'&&typeof x.run==='function')) teachAct('brief.use-key',{key:0}); selectSection(0);
   const N=laneRegions().D.slice(); ['0:min','10:maj','8:maj','10:maj','0:min','10:maj','8:maj','10:maj'].forEach((c,i)=>N[i]=c); setBlockChords(N,'the player typed the chords'); H.quietUntil=0; histCheck(true); shellDock('roll'); setLayer('chords'); renderAll();
   return {on:teachOn(),mode:S.mode,obj:matOfSel().chords.slice(0,4).map(c=>c.num),step:makeChord(6).num,step5:makeChord(5).num}; });
 const W='i ♭VII ♭VI ♭VII';
 ok(st.on&&st.mode==='aeolian'&&st.obj.join(' ')===W,'in a Teacher song the chords of the Aeolian shuttle carry '+W+': '+st.obj.join(' '));
 ok(st.step==='♭VII'&&st.step5==='♭VI','a chord held as a scale step reads the same way (step 7 of natural minor is ♭VII)');
 const S1=await p.evaluate(()=>{ const lane=[...document.querySelectorAll('#cLane .cl-reg span')].slice(0,4).map(e=>e.textContent.split(' · ')[0]); renderCards(); const cards=[...document.querySelectorAll('#cards .chord-card .num')].map(e=>e.textContent);
   chordPick(1,{at:[300,300]}); const menu=[...document.querySelectorAll('.cl-pick button[data-cd]')].map(e=>e.title), cur=(document.querySelector('.cl-pick button.on')||{}).title||''; closeCMenu(); return {lane,cards,menu,cur}; });
 ok(S1.lane.join(' ')===W,'surface 1, the chord lane: '+S1.lane.join(' '));
 ok(S1.cards.join(' ')===W,'surface 2, the chord cards: '+S1.cards.join(' '));
 ok(S1.menu.slice(0,7).join(' ')==='i ii° ♭III iv v ♭VI ♭VII','the chord picker lists the scale the same way: '+S1.menu.slice(0,7).join(' '));
 const hasPal=await p.evaluate(()=>typeof c5Open==='function'&&!!document.getElementById('c5Box'));
 if(hasPal){ const P=await p.evaluate(()=>{ c5Open('chords'); const bars=[...document.querySelectorAll('#c5Block .c5-bar span')].slice(0,4).map(e=>e.textContent), row=document.querySelector('#c5Progs .c5-pr[data-schema="aeolian-shuttle"] .c5-pr-n'), tiles=[...document.querySelectorAll('#c5Pal .c5-scale .c5-t-hear span')].map(e=>e.textContent.replace('•','').trim());
     teachAct('builder.slot-edit',{load:'aeolian-shuttle'}); const slots=[...document.querySelectorAll('#c5Build .c5-slot-b span')].map(e=>e.textContent); teachAct('builder.slot-edit',{clear:true}); return {bars,row:row?row.textContent:'',tiles,slots}; });
   ok(P.bars.join(' ')===W&&P.row===W&&P.slots.join(' ')===W,'surface 3, the palette and builder (the block\'s bars, the named progression, the builder slots): '+[P.bars.join(' '),P.row,P.slots.join(' ')].join(' | '));
   ok(P.tiles.slice(0,7).join(' ')==='i ii° ♭III iv v ♭VI ♭VII','the palette\'s scale chords: '+P.tiles.slice(0,7).join(' ')); }
 else note('the palette and builder (C5) are not in this page yet: surface 3 not checked here');
 const hasLes=await p.evaluate(()=>typeof tfLessonNum==='function');
 if(hasLes){ const L=await p.evaluate(()=>['0:min','10:maj','8:maj','10:maj'].map(c=>tfLessonNum(c))); ok(L.join(' ')===W,'surface 4, a lesson\'s chord row: '+L.join(' ')); }
 else note('the lesson renderer (C12) is not in this page yet: surface 4 not checked here');
 const hasBrief=await p.evaluate(()=>typeof tfBriefNum==='function');
 if(hasBrief){ const B=await p.evaluate(()=>['0:min','10:maj','8:maj','10:maj'].map(c=>tfBriefNum(c))); ok(B.join(' ')===W,'surface 5, the Style Brief\'s progressions: '+B.join(' ')); }
 else note('the Style Brief (C3) is not in this page yet; it is to show progressions through numShow');
 const same=await p.evaluate(()=>['0:min','10:maj','8:maj','5:maj','3:maj','0:m7'].every(c=>chordOf(c).num===numShow(c,S.mode)));
 ok(same,'every chord the app builds in a Teacher song carries exactly numShow\'s reading');

 // ---- reading only ----
 const ro=await p.evaluate(()=>{ H.quietUntil=0; histCheck(true); const a=JSON.stringify(projectData()), n=H.past.length; for(let i=0;i<50;i++){ numShow('10:maj',S.mode); numNote('5:maj',S.mode); numShow(i%7,S.mode); } histCheck(true); return JSON.stringify(projectData())===a&&H.past.length===n; });
 ok(ro,'numShow and numNote change nothing in the song or the undo list');
 const back=await p.evaluate(()=>{ blankSong(); const m=S.mode; S.mode='aeolian'; const a=chordOf('10:maj').num; S.mode=m; return {on:teachOn(),a}; });
 ok(back.on===false&&back.a==='VII','after leaving the Teacher song the app\'s own numerals are back');
 const src=await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C13'), j=t.indexOf('TEACH:END C13'); return i>0&&j>i?t.slice(i,j):''; });
 ok(src.length>500&&!/Math\.random|prand\(|teachCommit\(/.test(src),'the numeral block draws on no chance and never commits');
 ok(errs.length===0,'no page errors: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e&&e.stack||e).slice(0,400)); process.exit(1); });
