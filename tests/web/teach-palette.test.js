// Teacher chord palette and progression builder (asset C5, stage K; plan 4.1 step 3, 4.9). In a Teacher song the player hears chords and
// named stock progressions, lines chords up in a scratch builder, and drops them into one block: one chord per bar, one undo step, one
// record line, plain root-position block chords. Hearing and the builder strip write nothing. Nothing arrives picked: no bar, no mode,
// no scope. A linked block is never given a scope by the app. Same choice, same notes; no chance. Off in an ordinary song.
// The Style Brief data (D5) may not be in the page yet, so its part is tested with a small stand-in card that this test puts in the page.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message));
 const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); }, note=m=>console.log('note '+m);
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} const R=Math.random; window.__rnd=0; Math.random=function(){ window.__rnd++; return R(); }; }); await p.goto(url); await p.waitForTimeout(1800);
 await p.evaluate(()=>{ window.__snap=()=>{ H.quietUntil=0; histCheck(true); const d=JSON.parse(JSON.stringify(projectData())); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; }; window.__codes=si=>matOf(S.song.sections[si]).chords.map(c=>String(codeOf(c))); window.__last=()=>{ const L=teachRecGet().log; return L[L.length-1]||{}; }; window.__top=()=>(H.past[H.past.length-1]||{}).label; });

 // ---- an ordinary song: the tools are not there ----
 const r0=await p.evaluate(()=>{ S.demo=false; blankSong(); shellDock('chords'); const s0=__snap(); const a=teachAct('builder.drop',{si:0,schema:'aeolian-shuttle',scope:'only-this'}), c=teachAct('palette.drop-chord',{si:0,bar:0,code:'0:min'}), h=teachAct('palette.audition',{code:'0:maj'}), e=teachAct('builder.slot-edit',{add:'0:maj'});
   return {on:teachOn(),box:document.getElementById('c5Box').hidden,a,c,h,e,same:__snap()===s0,cmd:actSearch('Chord palette').filter(x=>x.a&&x.a.label==='Chord palette'&&actOk(x.a)).length,pad:chordOf('0:maj').pad}; });
 ok(r0.on===false&&r0.box&&!r0.a&&!r0.c&&!r0.h&&!r0.e&&r0.same,'in an ordinary song the chord tools are hidden and every action refuses');
 ok(r0.cmd===0,'and "Chord palette" is not offered as a command there');

 // ---- a Teacher song: what the tools show before anything is chosen ----
 const st=await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); shellDock('roll'); const s0=__snap(); const go=teachAct('route.go',{tool:'chords',si:0}); const box=document.getElementById('c5Box'), q=s=>[...box.querySelectorAll(s)];
   return {go,same:__snap()===s0,vis:!box.hidden&&box.getClientRects().length>0,pane:document.querySelector('#ss_dock .dock-pane[data-pane="chords"]').hidden===false,pulse:!!box.querySelector('.tf-rt-pulse'),
     pressed:q('[aria-pressed="true"],[aria-selected="true"],input:checked').length,bars:q('#c5Block .c5-bar').length,rest:q('#c5Block .c5-bar-rest').length,ask:!!box.querySelector('.c5-ask'),uses:q('.c5-ask [data-c5="use-mode"]').map(e=>e.textContent),alpha:q('.c5-ask:not(.c5-ask-key) .c5-grp').every(g=>{ const L=[...g.querySelectorAll('[data-c5="use-mode"]')].map(e=>e.textContent); return JSON.stringify(L)===JSON.stringify(L.slice().sort((a,b)=>a.localeCompare(b))); }),keyAsk:q('.c5-ask-key [data-c5="use-key"]').map(e=>e.textContent).join(' '),keyAcc:q('.c5-ask-key [data-c5="use-key"]').every(e=>e.dataset.teachAct==='brief.use-key'&&e.dataset.teachAccept!=null),typeBox:!!document.getElementById('c5Type'),prog0:box.querySelector('.c5-pr[data-schema="aeolian-shuttle"] .c5-pr-c').firstChild.textContent,letters:/[A-G][♭♯]?m? ·/.test(box.querySelector('#c5Progs').textContent),usesAcc:q('.c5-ask [data-c5="use-mode"]').every(e=>e.dataset.teachAct==='brief.use-mode'&&e.dataset.teachAccept!=null),
     scaleTiles:q('#c5Pal .c5-scale .c5-tile').length,progs:q('#c5Progs .c5-pr:not(.c5-pr-var) .c5-pr-t b').map(e=>e.textContent),vars:q('#c5Progs .c5-pr-var .c5-pr-t b').map(e=>e.textContent),putOff:q('[data-c5="put"]').every(e=>e.disabled),dropOff:q('#c5Build [data-teach-act="builder.drop"]').map(e=>[e.disabled,e.textContent]),cmd:actSearch('Chord palette').some(x=>x.a&&x.a.label==='Chord palette'&&actOk(x.a)),meta:box.querySelector('.c5-meta').textContent}; });
 ok(st.go===true&&st.vis&&st.pane&&st.same,'"Show me" for chords opens the chord tools on the block, and opening them changes nothing in the song');
 ok(st.pulse,'the place it lands on is ringed');
 ok(st.pressed===0,'nothing arrives picked: no bar, slot or option is pressed, selected or checked');
 ok(st.bars===8&&st.rest===8,'the block\'s eight bars are shown, all empty');
 ok(st.ask&&st.scaleTiles===0&&st.uses.length===7&&st.usesAcc,'with no mode chosen the palette asks for one in place and lists no scale chords; each "Use" is the Brief\'s own accept: '+st.uses.join(', '));
 ok(st.alpha,'inside each group the modes are in alphabetical order by name, not ranked');
 ok(st.keyAsk.split(' ').length===12&&/^C /.test(st.keyAsk)&&/ B$/.test(st.keyAsk)&&st.keyAcc&&!st.typeBox,'with no home note chosen the palette asks for one in place (twelve accepts, in order from C) and the type-a-chord box waits: '+st.keyAsk);
 ok(st.prog0==='i ♭VII ♭VI ♭VII'&&!st.letters,'and until then chords are written by numeral only, with no letter names: '+st.prog0);
 ok(/home note not chosen yet/.test(st.meta)&&/mode not chosen yet/.test(st.meta),'the head says the home note and mode are not chosen yet: '+st.meta);
 ok(st.progs.join('|')==='Aeolian shuttle|Subtonic shuttle|Plagal vamp|Dorian shuttle|Lydian shuttle','the five stage K progressions are listed by name, in the data file\'s order: '+st.progs.join(', '));
 ok(st.vars.join('|')==='With a minor home chord|Expanded','with their named variants: '+st.vars.join(', '));
 ok(st.putOff&&st.dropOff.length===1&&st.dropOff[0][0]===true,'no accept is live yet: "put in bar" waits for a bar, and the builder\'s drop says what is missing ("'+(st.dropOff[0]||[])[1]+'")');
 ok(st.cmd,'"Chord palette" is a command in a Teacher song');

 // ---- hearing writes nothing ----
 const au=await p.evaluate(async()=>{ const s0=__snap(), r=[]; window.__rnd0=window.__rnd; r.push(teachAct('palette.audition',{si:0,bar:0,code:'10:maj'})); await new Promise(f=>setTimeout(f,150)); r.push(__snap()===s0); r.push(teachAct('palette.audition',{si:0,mode:'dorian'})); r.push(teachAct('builder.audition',{schema:'dorian-shuttle'})); r.push(teachAct('builder.audition',{schema:'dorian-shuttle',variant:'dorian-shuttle.expanded'})); await new Promise(f=>setTimeout(f,150));
   const bad=[teachAct('palette.audition',{code:'x'}),teachAct('palette.audition',{code:'12:nope'}),teachAct('builder.audition',{schema:'doo-wop'}),teachAct('builder.audition',{})]; teachAuditionStop(); return {r,bad,same:__snap()===s0}; });
 ok(au.r.every(x=>x===true)&&au.same,'hearing a chord, a mode\'s chords, a named progression and a variant plays and leaves the song, the undo list and the record as they were');
 ok(au.bad.every(x=>x===false),'an empty bar, an unreadable chord, a progression from a later stage and an empty builder give nothing to hear');
 // the notes an audition plays do not depend on chance: same request, same notes, under two different random streams
 const det=await p.evaluate(async()=>{ const runs=[]; for(const seed of [7,99991]){ let s=seed; const R=Math.random; Math.random=()=>{ s=(s*1103515245+12345)%2147483648; return s/2147483648; }; const got=[], pp=window.playPart, pi=window.playInstr; let t0=null; const rel=t=>{ if(t0==null) t0=t; return +(t-t0).toFixed(3); };
     window.playPart=function(q,m,t,d){ got.push([q,m,rel(t),+d.toFixed(3)]); }; window.playInstr=function(k,m,t,d){ got.push(['i',m,rel(t),+d.toFixed(3)]); }; try{ teachAct('builder.audition',{schema:'aeolian-shuttle'}); } finally{ window.playPart=pp; window.playInstr=pi; Math.random=R; } teachAuditionStop(); runs.push(JSON.stringify(got)); } return {same:runs[0]===runs[1],n:JSON.parse(runs[0]).length}; });
 ok(det.same&&det.n===24,'the Aeolian shuttle is heard twice round (8 chords, 24 notes) and the notes are identical under two different random streams');

 // ---- the builder strip is a scratch area ----
 const sl=await p.evaluate(()=>{ const s0=__snap(), o={}; o.a=teachAct('builder.slot-edit',{add:'0:min'}); o.b=teachAct('builder.slot-edit',{add:'5:maj'}); o.c=teachAct('builder.slot-edit',{slot:0,code:'5:maj'}); o.s1=C5.strip.slice(); o.rm=teachAct('builder.slot-edit',{slot:0,remove:true}); o.s2=C5.strip.slice();
   o.ld=teachAct('builder.slot-edit',{load:'aeolian-shuttle'}); o.s3=C5.strip.slice(); o.later=teachAct('builder.slot-edit',{load:'doo-wop'}); o.badc=teachAct('builder.slot-edit',{add:'banana'}); o.cl=teachAct('builder.slot-edit',{clear:true}); o.s4=C5.strip.slice(); o.same=__snap()===s0; o.saved=/c5|strip/i.test(songStateJSON().replace(/"label":"[^"]*"/g,'')); return o; });
 ok(sl.a&&sl.b&&sl.c&&sl.s1.join()==='5:maj,5:maj'&&sl.rm&&sl.s2.join()==='5:maj'&&sl.ld&&sl.s3.join()==='0:min,10:maj,8:maj,10:maj'&&sl.cl&&sl.s4.length===0,'chords can be lined up, swapped, taken out, loaded from a named progression and cleared in the builder');
 ok(!sl.later&&!sl.badc,'a later-stage progression and an unreadable chord are not accepted into the builder');
 ok(sl.same&&!sl.saved,'none of that touches the song, the undo list, the record or the saved file');

 // ---- a mode, chosen in place ----
 const md=await p.evaluate(()=>{ const n=H.past.length; document.querySelector('#c5Box [data-c5="use-mode"][data-mode="aeolian"]').click(); H.quietUntil=0; histCheck(true); const pre=[...document.querySelectorAll('#c5Pal .c5-scale .c5-t-hear b')].map(e=>e.textContent).join(' '); const s0=__snap(), hk=teachAct('palette.audition',{si:0,code:'0:5',key:9}), hs=__snap()===s0; teachAuditionStop(); const n2=H.past.length; document.querySelector('#c5Box [data-c5="use-key"][data-key="0"]').click(); H.quietUntil=0; histCheck(true); const keySteps=H.past.length-n2, keyTop=(H.past[H.past.length-1]||{}).label; const box=document.getElementById('c5Box'), T=[...box.querySelectorAll('#c5Pal .c5-scale .c5-tile')];
   return {pre,hk,hs,keySteps,keyTop,keyChosen:S.teach.chosen.key,keyAskGone:!box.querySelector('.c5-ask-key'),typeBox:!!document.getElementById('c5Type'),steps:H.past.length-n-keySteps,mode:S.mode,chosen:S.teach.chosen.mode,ask:!!box.querySelector('.c5-ask'),names:T.map(t=>t.querySelector('b').textContent),nums:T.map(t=>t.querySelector('.c5-t-hear span').textContent.replace('•','').trim()),acts:T.every(t=>t.querySelector('.c5-t-hear').dataset.teachAct==='palette.audition'&&t.querySelector('.c5-t-hear').dataset.teachAccept==null&&t.querySelector('.c5-t-add').dataset.teachAct==='builder.slot-edit'&&t.querySelector('.c5-t-put').dataset.teachAccept!=null&&t.querySelector('.c5-t-put').dataset.teachAct==='palette.drop-chord')}; });
 ok(md.steps===1&&md.mode==='aeolian'&&md.chosen===true&&!md.ask,'"Use Natural minor" in the palette is one undo step, and the palette fills in');
 ok(md.pre==='i ii° ♭III iv v ♭VI ♭VII'&&md.hk&&md.hs,'before a home note is chosen the scale chords are tiles named by numeral, and ▶ on a home note only plays: '+md.pre);
 ok(md.keySteps===1&&md.keyChosen===true&&md.keyAskGone&&md.typeBox,'choosing the home note in the palette is one undo step ("'+md.keyTop+'"); the question goes and the type-a-chord box appears');
 ok(md.names.join(' ')==='Cm Ddim E♭ Fm Gm A♭ B♭'&&md.nums.join(' ')==='i ii° ♭III iv v ♭VI ♭VII','the seven chords of the scale, in scale order: '+md.names.join(' ')+' ('+md.nums.join(' ')+')');
 ok(md.acts,'on every tile hearing, lining up and putting are three separate controls, and only "put" is marked accept');

 // ---- one chord into one bar ----
 const pc=await p.evaluate(()=>{ const box=document.getElementById('c5Box'), s0=__snap(), n=H.past.length, l=teachRecGet().log.length; const none=teachAct('palette.drop-chord',{si:0,code:'5:min'}); const noBar=__snap()===s0;
   box.querySelector('[data-c5="bar"][data-b="2"]').click(); const btn=[...box.querySelectorAll('[data-c5="put"]')].find(e=>e.dataset.code==='5:min'), title=btn.title, dis=btn.disabled, txt=btn.textContent.trim(); const d0=JSON.stringify(projectData()); btn.click(); H.quietUntil=0; histCheck(true);
   const o={none,noBar,title,dis,txt,steps:H.past.length-n,lines:teachRecGet().log.length-l,top:__top(),line:__last(),codes:__codes(0),pad:matOfSel().chords[2].pad,next:C5.bar,cell:box.querySelector('#c5Block [data-b="2"] b').textContent,toast:document.getElementById('toast').textContent};
   histUndo(); o.undo=JSON.stringify(projectData())===d0; histRedo(); H.quietUntil=0; histCheck(true); return o; });
 ok(pc.none===false&&pc.noBar,'with no bar picked a chord goes nowhere');
 ok(!pc.dis&&pc.title==='Put Fm in bar 3 of Verse'&&/3/.test(pc.txt),'once a bar is picked the accept names what it will write: "'+pc.title+'"');
 ok(pc.steps===1&&pc.lines===1&&pc.top==='Put Fm in bar 3 of Verse'&&pc.line.label===pc.top&&pc.line.kind==='shortcut'&&pc.line.act==='palette.drop-chord','one press is one undo step and one record line with that label');
 ok(JSON.stringify(pc.line.choice)===JSON.stringify({si:0,bar:2,code:'5:min',scope:'only-this'}),'the record holds the choice: '+JSON.stringify(pc.line.choice));
 ok(pc.codes.join()==='x,x,5:min,x,x,x,x,x'&&pc.cell==='Fm','only that bar changed');
 ok(JSON.stringify(pc.pad)==='[65,68,72]','it is a plain root-position block (F A♭ C, root at the bottom): '+JSON.stringify(pc.pad));
 ok(pc.next===3,'the picked bar moves on to the next one, as the app\'s own chord picker does'); ok(pc.undo,'Undo brings back exactly the song from before');
 ok(/Fm/.test(pc.toast)&&/Undo/.test(pc.toast),'the toast says what happened and offers Undo');
 const em=await p.evaluate(()=>{ const r=teachAct('palette.drop-chord',{si:0,bar:2,code:'x'}); H.quietUntil=0; histCheck(true); return {r,top:__top(),codes:__codes(0).join()}; });
 ok(em.r&&em.top==='Emptied bar 3 of Verse'&&em.codes==='x,x,x,x,x,x,x,x','"Empty bar" clears one bar, as its own labelled step');

 // ---- a named progression, dropped as it is ----
 const dr=await p.evaluate(()=>{ const box=document.getElementById('c5Box'), n=H.past.length, l=teachRecGet().log.length, d0=JSON.stringify(projectData()), btn=box.querySelector('.c5-pr[data-schema="aeolian-shuttle"] [data-c5="pr-drop"]'), lab=btn.textContent, title=btn.title; window.__rnd0=window.__rnd; btn.click(); H.quietUntil=0; histCheck(true);
   const m=matOfSel(), o={lab,title,acc:btn.dataset.teachAccept!=null&&btn.dataset.teachAct==='builder.drop',steps:H.past.length-n,lines:teachRecGet().log.length-l,top:__top(),line:__last(),codes:__codes(0),pads:m.chords.slice(0,4).map(c=>c.pad),nums:m.chords.map(c=>c.num).join(' '),cells:[...document.querySelectorAll('#c5Block .c5-bar b')].map(e=>e.textContent).join(' '),lane:[...document.querySelectorAll('#cLane .cl-reg b')].map(e=>e.textContent).join(' '),bass:Object.keys(S.bassOwn||{}).length,rnd:window.__rnd-window.__rnd0,now:box.querySelector('.c5-pr[data-schema="aeolian-shuttle"] [data-c5="pr-drop"]').textContent,tl:engTracks('song').tracks.map(t=>[t.id,t.notes.length]).filter(x=>x[1])};
   histUndo(); o.undo=JSON.stringify(projectData())===d0; histRedo(); H.quietUntil=0; histCheck(true); o.redo=__codes(0).join()===o.codes.join(); return o; });
 ok(dr.acc&&dr.lab==='Drop into Verse'&&/Fills the 8 bars of Verse: Cm B♭ A♭ B♭/.test(dr.title),'the drop is marked accept and says what it will write: "'+dr.lab+'" ('+dr.title+')');
 ok(dr.steps===1&&dr.lines===1&&dr.top==='Dropped Aeolian shuttle into Verse'&&dr.line.label===dr.top&&dr.line.act==='builder.drop','dropping it is one undo step and one record line: "'+dr.top+'"');
 ok(JSON.stringify(dr.line.choice)===JSON.stringify({si:0,schema:'aeolian-shuttle',scope:'only-this'}),'the record holds the progression and the scope: '+JSON.stringify(dr.line.choice));
 ok(dr.codes.join()==='0:min,10:maj,8:maj,10:maj,0:min,10:maj,8:maj,10:maj','one chord per bar, repeated to fill the eight bars, nothing invented: '+dr.codes.join(' '));
 ok(JSON.stringify(dr.pads)==='[[60,63,67],[58,62,65],[56,60,63],[58,62,65]]','plain root-position blocks whose roots step down and back as the progression does: '+JSON.stringify(dr.pads));
 ok(dr.nums==='i ♭VII ♭VI ♭VII i ♭VII ♭VI ♭VII'&&dr.cells==='Cm B♭ A♭ B♭ Cm B♭ A♭ B♭'&&dr.lane==='Cm B♭ A♭ B♭ Cm B♭ A♭ B♭','the block strip and the piano roll\'s chord lane both show it');
 ok(dr.bass===0&&dr.tl.length===1&&dr.tl[0][0]==='chords'&&dr.tl[0][1]===24,'only chords sound (24 notes); no bass, drums or melody were added: '+JSON.stringify(dr.tl));
 ok(dr.rnd===0,'the drop drew no random number'); ok(dr.undo&&dr.redo,'Undo and Redo are exact');
 ok(dr.now==='Replace Verse’s chords','once the block holds chords the same accept reads "'+dr.now+'"');
 const again=await p.evaluate(()=>{ const n=H.past.length, r=teachAct('builder.drop',{si:0,schema:'aeolian-shuttle',scope:'only-this'}); H.quietUntil=0; histCheck(true); return {r,steps:H.past.length-n}; });
 ok(again.r===false&&again.steps===0,'dropping the same thing again changes nothing and makes no undo step');

 // ---- the player's own order, from the builder ----
 const ow=await p.evaluate(()=>{ const box=()=>document.getElementById('c5Box'), o={}; teachAct('builder.slot-edit',{load:'dorian-shuttle'}); o.pre1=box().querySelector('#c5Build .c5-pre').textContent; box().querySelector('#c5Build [data-c5="b-drop"]').click(); H.quietUntil=0; histCheck(true); o.top1=__top(); o.ch1=__last().choice; o.codes1=__codes(0).join();
   box().querySelector('#c5Build [data-c5="slot"][data-i="1"]').click(); o.sel=C5.slot; teachAct('builder.slot-edit',{add:'8:maj'}); teachAct('builder.slot-edit',{slot:2,code:'3:maj'}); o.pre2=box().querySelector('#c5Build .c5-pre').textContent; box().querySelector('#c5Build [data-c5="b-drop"]').click(); H.quietUntil=0; histCheck(true); o.top2=__top(); o.ch2=__last().choice; o.codes2=__codes(0).join(); teachAct('builder.slot-edit',{clear:true}); o.empty=teachAct('builder.drop',{si:0}); return o; });
 ok(ow.top1==='Dropped Dorian shuttle into Verse'&&ow.ch1.schema==='dorian-shuttle'&&ow.codes1==='0:min,5:maj,0:min,5:maj,0:min,5:maj,0:min,5:maj','a named progression sent to the builder and dropped unchanged is recorded by its name');
 ok(ow.sel===1&&ow.top2==='Dropped Cm A♭ E♭ into Verse'&&JSON.stringify(ow.ch2.codes)==='["0:min","8:maj","3:maj"]'&&ow.ch2.basedOn==='dorian-shuttle'&&!ow.ch2.schema,'once the player changes it, it is recorded as their own chords: "'+ow.top2+'" '+JSON.stringify(ow.ch2));
 ok(ow.codes2==='0:min,8:maj,3:maj,0:min,8:maj,3:maj,0:min,8:maj'&&/stops early/.test(ow.pre2)&&/Cm · A♭ · E♭ · Cm/.test(ow.pre2),'three chords into eight bars go round and stop early, and the preview said so first: '+ow.pre2);
 ok(ow.empty===false,'an empty builder drops nothing');

 // ---- stage gating and refusals ----
 const gt=await p.evaluate(()=>{ const s0=__snap(); const a=teachAct('builder.drop',{si:0,schema:'doo-wop',scope:'only-this'}), h=teachAct('builder.drop',{si:0,schema:'blues-jazz',scope:'only-this'}), z=teachAct('builder.drop',{si:0,schema:'no-such',scope:'only-this'}), c=teachAct('palette.drop-chord',{si:0,bar:0,code:'nope'}); LIVE.rec=true; const busy=teachAct('builder.drop',{si:0,schema:'plagal-vamp',scope:'only-this'}); LIVE.rec=false; return {a,h,z,c,busy,same:__snap()===s0}; });
 ok(!gt.a&&!gt.h&&!gt.z&&!gt.c&&!gt.busy&&gt.same,'a later-stage progression, one that needs half-bar chords, an unknown one, an unreadable chord and a drop while recording all refuse and change nothing');

 // ---- a typed chord ----
 const ty=await p.evaluate(()=>{ const s0=__snap(), inp=document.getElementById('c5Type'); inp.focus(); inp.value='F#m7'; inp.dispatchEvent(new Event('input',{bubbles:true})); const t=document.querySelector('#c5Typed .c5-tile'), o={code:t&&t.querySelector('.c5-t-hear').dataset.code,name:t&&t.querySelector('b').textContent,out:t&&t.classList.contains('c5-out')};
   inp.value='qqq'; inp.dispatchEvent(new Event('input',{bubbles:true})); o.no=document.querySelector('#c5Typed').textContent; inp.value='bVII'; inp.dispatchEvent(new Event('input',{bubbles:true})); o.num=(document.querySelector('#c5Typed .c5-t-hear')||{dataset:{}}).dataset.code; inp.value=''; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.blur(); o.same=__snap()===s0; return o; });
 ok(ty.code==='6:m7'&&/m7$/.test(ty.name)&&ty.out,'typing F#m7 gives a tile for that chord ('+ty.name+', spelled for the key), marked as outside the scale'); ok(ty.num==='10:maj','a numeral works too (♭VII)');
 ok(/can’t read/.test(ty.no)&&ty.same,'text that is not a chord gets a plain line, and typing changes nothing in the song: "'+ty.no+'"');

 // ---- linked blocks: the app never chooses the scope ----
 const lk=await p.evaluate(async()=>{ const o={}; teachAct('builder.drop',{si:0,schema:'aeolian-shuttle',scope:'only-this'}); H.quietUntil=0; histCheck(true); secDup(0); await new Promise(f=>setTimeout(f,150)); H.quietUntil=0; histCheck(true); selectSection(0); c5Open('chords'); const box=()=>document.getElementById('c5Box');
   const B=[...box().querySelectorAll('.c5-pr[data-schema="lydian-shuttle"] [data-c5="pr-drop"]')]; o.btns=B.map(e=>[e.dataset.scope,e.textContent]); o.pressed=box().querySelectorAll('[aria-pressed="true"]').length; o.link=(box().querySelector('.c5-link')||{}).textContent||''; o.names=S.song.sections.map(s=>s.name);
   const s0=__snap(); o.noScope=teachAct('builder.drop',{si:0,schema:'lydian-shuttle'}); o.same=__snap()===s0;
   B.find(e=>e.dataset.scope==='all-linked').click(); H.quietUntil=0; histCheck(true); o.topAll=__top(); o.chAll=__last().choice.scope; o.all=[__codes(0).slice(0,2).join(),__codes(1).slice(0,2).join()]; o.shared=matKey(S.song.sections[0])===matKey(S.song.sections[1]);
   box().querySelector('.c5-pr[data-schema="plagal-vamp"] [data-c5="pr-drop"][data-scope="only-this"]').click(); H.quietUntil=0; histCheck(true); o.topOne=__top(); o.chOne=__last().choice.scope; o.one=[__codes(0).slice(0,2).join(),__codes(1).slice(0,2).join()]; o.split=matKey(S.song.sections[0])!==matKey(S.song.sections[1]); o.after=box().querySelectorAll('.c5-pr[data-schema="plagal-vamp"] [data-c5="pr-drop"]').length;
   histUndo(); o.undo=[__codes(0).slice(0,2).join(),__codes(1).slice(0,2).join(),matKey(S.song.sections[0])===matKey(S.song.sections[1])]; histRedo(); H.quietUntil=0; histCheck(true);
   selectSection(1); c5Open('chords'); const m=secMates(1).length; o.pTitle=''; if(!m){ secDup(1); await new Promise(f=>setTimeout(f,150)); H.quietUntil=0; histCheck(true); selectSection(1); c5Open('chords'); } box().querySelector('[data-c5="bar"][data-b="0"]').click(); const pb=[...box().querySelectorAll('[data-c5="put"]')].find(e=>e.dataset.code==='5:min'); o.pTitle=pb.title; pb.click(); H.quietUntil=0; histCheck(true); o.pTop=__top(); o.pScope=__last().choice.scope; o.pBoth=[__codes(1)[0],__codes(2)[0]]; o.pToast=document.getElementById('toast').textContent; return o; });
 ok(lk.btns.length===2&&lk.btns[0][0]==='all-linked'&&lk.btns[1][0]==='only-this'&&lk.pressed===0,'when a block is linked to another, a drop is two accepts with no default: '+lk.btns.map(x=>'"'+x[1]+'"').join(' and '));
 ok(/linked/.test(lk.link),'the block strip says the blocks are linked: '+lk.link);
 ok(lk.noScope===false&&lk.same,'a drop with no scope given refuses: the app never chooses for a linked block');
 ok(lk.chAll==='all-linked'&&lk.all[0]==='0:maj,2:maj'&&lk.all[1]==='0:maj,2:maj'&&lk.shared&&/ and /.test(lk.topAll),'"both" writes both blocks and the label names them: "'+lk.topAll+'"');
 ok(lk.chOne==='only-this'&&lk.one[0]==='0:maj,5:maj'&&lk.one[1]==='0:maj,2:maj'&&lk.split&&lk.topOne==='Dropped Plagal vamp into '+lk.names[0],'"only this" gives the block its own chords and leaves the other as it was: "'+lk.topOne+'"');
 ok(lk.undo[0]==='0:maj,2:maj'&&lk.undo[1]==='0:maj,2:maj'&&lk.undo[2]===true,'one Undo puts the chords and the link back'); ok(lk.after===1,'a block that is no longer linked gets one drop button again');
 ok(/ and /.test(lk.pTitle)&&lk.pScope==='all-linked'&&lk.pBoth[0]==='5:min'&&lk.pBoth[1]==='5:min'&&/ and /.test(lk.pTop),'a single chord put into a linked block goes to both, and the accept said so beforehand: "'+lk.pTitle+'"');
 ok(/changed too/.test(lk.pToast)&&/Only/.test(lk.pToast),'afterwards the app offers "Only this block", as it does for a chord the player types: "'+lk.pToast+'"');

 // ---- the octave (ruling R3): roots keep their place around home in every key ----
 const oc=await p.evaluate(()=>{ const k0=S.key, bad=[], homes=[]; for(let k=0;k<12;k++){ S.key=k; const r=c=>chordOf(c).pad[0], pad=c=>chordOf(c).pad, h=r('0:maj'); homes.push(h); const want={'10:maj':-2,'8:maj':-4,'7:maj':-5,'9:min':-3,'5:maj':5,'2:min':2,'4:min':4,'6:dim':6};
     Object.entries(want).forEach(([c,d])=>{ if(r(c)-h!==d) bad.push(k+' '+c+' '+(r(c)-h)); }); if(mod(h,12)!==k||h<50||h>61) bad.push('home '+k+' at '+h); ['0:maj','0:m7','5:add9','7:7'].forEach(c=>{ const P=pad(c); if(P.some((x,i)=>i&&x<=P[i-1])||mod(P[0],12)!==chordOf(c).root) bad.push('not stacked from the root: '+k+' '+c); }); } S.key=k0; invalidateViews(); return {bad,homes,low:TEACH.rootLow,knob:TEACH.homeLow}; });
 ok(oc.bad.length===0,'in all twelve keys ♭VII, ♭VI, vi and V sit below home, ii, iii and IV above, each a root-position stack'+(oc.bad.length?': '+oc.bad.slice(0,5).join('; '):''));
 ok(Math.min(...oc.homes)===50&&Math.max(...oc.homes)===61,'the home root sits between D3 and C♯4 (MIDI 50 to 61); TEACH.homeLow is '+oc.knob);

 // ---- a stand-in Style Brief card: the pool, the listed progressions and the mode groups ----
 const hadBrief=await p.evaluate(()=>!!document.getElementById('styleBriefs'));
 const cd=await p.evaluate(()=>{ const real=document.getElementById('styleBriefs'), el=real||document.createElement('script'), was=el.textContent; if(!real){ el.type='application/json'; el.id='styleBriefs'; document.body.append(el); }
   el.textContent=JSON.stringify({cards:[{id:(S.teach.cards||[])[0]||'hazy-slow',label:'Hazy and slow',modes:[{mode:'aeolian',weight:'common',prov:'INFERENCE',c:'low'},{mode:'ionian',weight:'common',prov:'INFERENCE',c:'low'},{mode:'dorian',weight:'occasional',prov:'INFERENCE',c:'low'}],pool:{core:['0:min','8:maj','10:maj','5:min','3:maj','0:maj','5:maj','9:min'],prov:'INFERENCE',c:'low'},progressions:[{id:'aeolian-shuttle',likelihood:'typical',prov:'INFERENCE',c:'low'},{id:'singer-songwriter',likelihood:'optional',prov:'INFERENCE',c:'low'}]}]});
   if(!S.teach.cards.length) S.teach.cards=['hazy-slow']; C5.cards=null; c5Render(); const box=document.getElementById('c5Box'), pool=box.querySelector('#c5Pal .c5-pool');
   const o={poolLab:pool?pool.querySelector('.label').textContent:'',pool:pool?[...pool.querySelectorAll('.c5-t-hear b')].map(e=>e.textContent).join(' '):'',dots:box.querySelectorAll('#c5Pal .c5-tile[data-brief]').length,row:box.querySelector('.c5-pr[data-schema="aeolian-shuttle"] .c5-pr-m').textContent,other:box.querySelector('.c5-pr[data-schema="plagal-vamp"] .c5-pr-m').textContent,later:!!box.querySelector('.c5-pr[data-schema="singer-songwriter"]')};
   const ask=document.createElement('div'); ask.innerHTML=c5ModeAsk(c5Card()); o.groups=[...ask.querySelectorAll('.c5-grp')].map(g=>g.querySelector('.label').textContent.replace(/\s+/g,' ').trim()+': '+[...g.querySelectorAll('[data-c5="use-mode"]')].map(e=>e.dataset.mode).join(',')); o.picked=ask.querySelectorAll('[aria-pressed="true"],.primary').length;
   if(real) el.textContent=was; else el.remove(); C5.cards=null; c5Render(); return o; });
 ok(/Also common in hazy and slow/.test(cd.poolLab)&&/hint/.test(cd.poolLab)&&cd.pool==='C F Am','the card\'s common chords that are not in the scale get their own group, marked as a hint: '+cd.poolLab+' → '+cd.pool);
 ok(cd.dots===5,'and the scale chords that are on the card carry a small mark ('+cd.dots+' of 7)');
 ok(/on your Style Brief/.test(cd.row)&&/hint/.test(cd.row)&&!/Style Brief/.test(cd.other)&&!cd.later,'a progression the card lists says so, with the hint mark; the order does not change, and a later-stage one stays out');
 ok(cd.groups.length===3&&/^Often in hazy and slow.*: ionian,aeolian$/.test(cd.groups[0])&&/^Sometimes in hazy and slow.*: dorian$/.test(cd.groups[1])&&/^Other modes: locrian,lydian,mixolydian,phrygian$/.test(cd.groups[2])&&cd.picked===0,'with a card the mode question groups modes as often, sometimes and other, in alphabetical order by name (Major before Natural minor), none picked: '+cd.groups.join(' | '));
 if(!hadBrief) note('data/style-briefs.json (D5) is not in this page: the four checks above used a stand-in card made by this test, removed again afterwards');

 // ---- the builder route, wording, marks, source ----
 const fin=await p.evaluate(()=>{ shellDock('roll'); const s0=__snap(), go=teachAct('route.go',{tool:'builder',si:0}), el=document.getElementById('c5Build'), box=document.getElementById('c5Box'); const o={go,ring:!!el&&el.classList.contains('tf-rt-pulse'),same:__snap()===s0};
   const txt=(box.innerText+' '+[...box.querySelectorAll('[title]')].map(e=>e.title).join(' ')+' '+Object.values(C5_TXT).join(' ')).toLowerCase(); o.banned=['wrong','error','mistake','should'].filter(w=>new RegExp('\\b'+w+'\\b').test(txt)); o.names=/lana|del rey|ultraviolence/.test(txt);
   const okAcc=['palette.drop-chord','builder.drop','brief.use-mode','stamp.bass-roots'], A=[...box.querySelectorAll('[data-teach-act]')]; o.n=A.length; o.badAcc=A.filter(e=>(e.dataset.teachAccept!=null)!==okAcc.includes(e.dataset.teachAct)).map(e=>e.dataset.teachAct); o.unknown=A.filter(e=>!TEACH_ACTS.some(x=>x.id===e.dataset.teachAct)).map(e=>e.dataset.teachAct);
   const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C5'), j=t.indexOf('TEACH:END C5'), src=i>0&&j>i?t.slice(i,j):''; o.src=src.length; o.chance=/Math\.random|prand\(/.test(src); o.commits=(src.match(/teachCommit\(/g)||[]).length; o.reg=['palette.audition','palette.drop-chord','builder.audition','builder.slot-edit','builder.drop'].map(id=>{ const e=TEACH_ACTS.find(x=>x.id===id); return !!e&&typeof e.run==='function'&&e.accept===/drop/.test(id); }); return o; });
 ok(fin.go===true&&fin.ring&&fin.same,'"Show me" for the builder lands on the builder strip and changes nothing');
 ok(fin.banned.length===0&&!fin.names,'no banned word and no artist or album name anywhere on the tools'+(fin.banned.length?': '+fin.banned.join(', '):''));
 ok(fin.n>40&&fin.badAcc.length===0&&fin.unknown.length===0,`all ${fin.n} marked controls name a registered action, and exactly the ones that write are marked accept`+(fin.badAcc.length?': '+fin.badAcc.join(', '):''));
 ok(fin.reg.every(Boolean),'the five actions are registered: two accepts (the drops) and three that are not');
 ok(fin.src>2000&&!fin.chance&&fin.commits===2,'the block draws on no chance and commits in exactly two places (one chord, one progression): '+fin.commits);
 const lv=await p.evaluate(()=>{ blankSong(); return {on:teachOn(),box:document.getElementById('c5Box').hidden,body:document.body.classList.contains('c5-on'),pad:JSON.stringify(chordOf('0:maj').pad),base:JSON.stringify(TEACH.base.chordOf('0:maj').pad)}; });
 ok(lv.on===false&&lv.box&&!lv.body&&lv.pad===lv.base,'after leaving the Teacher song the tools are hidden again and the app voices chords as it did before: '+lv.pad);
 ok(errs.length===0,'no page errors: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e&&e.stack||e).slice(0,500)); process.exit(1); });
