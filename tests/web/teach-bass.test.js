// Teacher "bass from roots" stamp (asset C7, stage K; ruling 8; plan 4.2 and 4.9). A block has no bass until the player presses the
// stamp. It follows one rule: one long note per bar on the root of that bar's chord (a slash chord gives its written bass note), one
// octave under the chord, empty bars left empty. The notes are ordinary stored bass notes: they sound exactly as stored and the player
// can edit them. One labelled undo step, one record line, from a control marked accept. "Hear it first" only plays. No chance.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message));
 const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 await p.evaluate(()=>{ window.__snap=()=>{ H.quietUntil=0; histCheck(true); const d=JSON.parse(JSON.stringify(projectData())); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; }; window.__bass=()=>{ invalidateViews(); return (engTracks('song').tracks.find(t=>t.id==='bass')||{notes:[]}).notes.map(n=>[+n.t.toFixed(3),n.m]); }; window.__last=()=>{ const L=teachRecGet().log; return L[L.length-1]||{}; }; window.__top=()=>(H.past[H.past.length-1]||{}).label; });
 const r0=await p.evaluate(()=>{ S.demo=false; blankSong(); const s0=__snap(), r=teachAct('stamp.bass-roots',{si:0}); return {on:teachOn(),r,same:__snap()===s0}; });
 ok(r0.on===false&&r0.r===false&&r0.same,'in an ordinary song the stamp refuses');

 const st=await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); teachAct('brief.use-mode',{mode:'aeolian'}); teachAct('brief.use-key',{key:0}); c5Open('chords'); const s0=__snap(), r=teachAct('stamp.bass-roots',{si:0}), sec=document.getElementById('c7Bass'), acc=sec.querySelector('[data-c7="stamp"]');
   return {r,same:__snap()===s0,sec:!!sec,dis:acc.disabled,mark:acc.dataset.teachAct==='stamp.bass-roots'&&acc.dataset.teachAccept!=null,hearDis:sec.querySelector('[data-c7="hear"]').disabled,say:sec.textContent}; });
 ok(st.sec&&st.mark,'the stamp has its own labelled section in the chord tools, and its button is marked accept');
 ok(st.r===false&&st.same&&st.dis&&st.hearDis&&/Put some chords in Verse first/.test(st.say),'with no chords in the block there is nothing to stamp, and the section says why');

 const d1=await p.evaluate(()=>{ teachAct('builder.drop',{si:0,schema:'aeolian-shuttle',scope:'only-this'}); H.quietUntil=0; histCheck(true); const sec=document.getElementById('c7Bass'); return {own:Object.keys(S.bassOwn||{}).length,sound:__bass().length,lab:sec.querySelector('[data-c7="stamp"]').textContent,title:sec.querySelector('[data-c7="stamp"]').title,dis:sec.querySelector('[data-c7="stamp"]').disabled,say:sec.querySelector('.qhint').textContent}; });
 ok(d1.own===0&&d1.sound===0,'after chords are dropped the bass is still silent: nothing is stored and nothing sounds');
 ok(!d1.dis&&d1.lab==='Add bass from roots to Verse'&&/Writes 8 bass notes into Verse: C B♭ A♭/.test(d1.title),'the accept names what it will write: "'+d1.lab+'" ('+d1.title+')');
 ok(/Nothing plays in the bass until you add it/.test(d1.say),'the section says the rule in one line: '+d1.say);

 // hear it first: playback only, and the same notes under two different random streams
 const au=await p.evaluate(async()=>{ const s0=__snap(), runs=[]; for(const seed of [3,77777]){ let s=seed; const R=Math.random; Math.random=()=>{ s=(s*1103515245+12345)%2147483648; return s/2147483648; }; const got=[], pp=window.playPart, pi=window.playInstr; let t0=null; const rel=t=>{ if(t0==null) t0=t; return +(t-t0).toFixed(2); };
     window.playPart=function(q,m,t,d){ got.push([q,m,rel(t)]); }; window.playInstr=function(k,m,t){ got.push(['chords',m,rel(t)]); }; let r; try{ r=teachAct('builder.audition',{si:0,bass:true}); } finally{ window.playPart=pp; window.playInstr=pi; Math.random=R; } teachAuditionStop(); runs.push({r,got}); }
   const real=teachAct('builder.audition',{si:0,bass:true}); await new Promise(f=>setTimeout(f,200)); teachAuditionStop(); const g=runs[0].got; return {r:runs[0].r,real,same:JSON.stringify(runs[0].got)===JSON.stringify(runs[1].got),bass:g.filter(x=>x[0]==='bass').map(x=>x[1]),chords:g.filter(x=>x[0]==='chords').length,unchanged:__snap()===s0,own:Object.keys(S.bassOwn||{}).length,sound:__bass().length}; });
 ok(au.r===true&&au.real===true&&au.bass.join()==='48,46,44,46,48,46,44,46'&&au.chords===24,'"Hear it first" plays the block\'s chords with the bass the stamp would add: '+au.bass.join(' '));
 ok(au.same,'the notes it plays are identical under two different random streams');
 ok(au.unchanged&&au.own===0&&au.sound===0,'and it writes nothing: the song, the undo list and the record are as they were, and the bass is still silent');

 const sp=await p.evaluate(()=>{ const n=H.past.length, l=teachRecGet().log.length, d0=JSON.stringify(projectData()); document.querySelector('#c7Bass [data-c7="stamp"]').click(); H.quietUntil=0; histCheck(true); const B=METERS[S.meter].B, own=S.bassOwn[secKey(0)], v=sectionView(0), sec=document.getElementById('c7Bass');
   const o={steps:H.past.length-n,lines:teachRecGet().log.length-l,top:__top(),line:__last(),keys:Object.keys(S.bassOwn),n:own.length,ms:own.map(x=>x.m),starts:own.every((x,i)=>x.start===i*B),dur:own.every(x=>x.dur===B-.125),roots:own.every((x,i)=>mod(x.m,12)===v.chords[i].root),under:own.every((x,i)=>x.m===Math.min(...v.chords[i].pad)-12),sound:JSON.stringify(__bass())===JSON.stringify(own.map(x=>[+x.start.toFixed(3),x.m])),
     say:sec.querySelector('.c7-state').textContent,dis:sec.querySelector('[data-c7="stamp"]').disabled,open:!!sec.querySelector('[data-c7="open"]'),toast:document.getElementById('toast').textContent,other:Object.keys(JSON.parse(d0)).filter(k=>k!=='bassOwn'&&k!=='sel'&&JSON.stringify(JSON.parse(d0)[k])!==JSON.stringify(projectData()[k]))};
   histUndo(); o.undo=JSON.stringify(projectData())===d0; histRedo(); H.quietUntil=0; histCheck(true); o.redo=JSON.stringify(S.bassOwn[secKey(0)].map(x=>x.m))===JSON.stringify(o.ms); return o; });
 ok(sp.steps===1&&sp.lines===1&&sp.top==='Added bass from roots to Verse'&&sp.line.label===sp.top&&sp.line.kind==='shortcut'&&sp.line.act==='stamp.bass-roots','one press is one undo step and one record line: "'+sp.top+'"');
 ok(JSON.stringify(sp.line.choice)===JSON.stringify({si:0,kind:'held-roots',notes:8,replaced:false}),'the record holds the choice: '+JSON.stringify(sp.line.choice));
 ok(sp.keys.join()==='verse1'&&sp.n===8&&sp.starts&&sp.dur&&sp.roots,'it writes one long note per bar into S.bassOwn, each on its chord\'s root, held for the bar: '+sp.ms.join(' '));
 ok(sp.under&&sp.ms.join()==='48,46,44,46,48,46,44,46','each note is exactly one octave under the chord\'s lowest note, so the line steps down and back with the chords');
 ok(sp.sound,'exactly the stored notes sound, and nothing else in the bass'); ok(sp.other.length===0,'nothing but the bass changed in the song'+(sp.other.length?': '+sp.other.join(', '):''));
 ok(sp.undo&&sp.redo,'Undo and Redo are exact');
 ok(/root notes now/.test(sp.say)&&sp.dis&&sp.open,'the section now says the bass is those roots, offers the bass roll, and the stamp rests (pressing it again would change nothing)');
 ok(/Added bass from roots to Verse/.test(sp.toast)&&/Undo/.test(sp.toast)&&/Open the bass roll/.test(sp.toast),'the toast offers Undo and the bass roll');
 const ag=await p.evaluate(()=>{ const s0=__snap(), r=teachAct('stamp.bass-roots',{si:0}); return {r,same:__snap()===s0}; }); ok(ag.r===false&&ag.same,'stamping again when the bass is already those notes makes no step');

 // the stamped notes are ordinary notes: the player edits one; stamping again is a labelled replace
 const ed=await p.evaluate(()=>{ const k=secKey(0); S.bassOwn={...S.bassOwn,[k]:S.bassOwn[k].map((n,i)=>i===1?{...n,m:n.m+7,dur:1}:{...n})}; invalidateViews(); H.quietUntil=0; histCheck(true); renderAll(); const snd=__bass()[1], sec=document.getElementById('c7Bass'), o={snd,say:sec.querySelector('.c7-state').textContent,lab:sec.querySelector('[data-c7="stamp"]').textContent,dis:sec.querySelector('[data-c7="stamp"]').disabled,edit:__last().kind};
   const n=H.past.length; sec.querySelector('[data-c7="stamp"]').click(); H.quietUntil=0; histCheck(true); o.steps=H.past.length-n; o.top=__top(); o.rep=__last().choice.replaced; o.ms=S.bassOwn[k].map(x=>x.m).join(); return o; });
 ok(ed.snd[1]===53&&ed.edit==='edit','the player moves one stamped note and that is what sounds; the record calls it the player\'s own edit');
 ok(/has a bass line already/.test(ed.say)&&!ed.dis&&ed.lab==='Replace the bass in Verse with roots','the section then says a bass line is there, and the accept reads "'+ed.lab+'"');
 ok(ed.steps===1&&ed.top==='Replaced the bass in Verse with roots'&&ed.rep===true&&ed.ms==='48,46,44,46,48,46,44,46','replacing is its own labelled step and gives the same notes as before');

 // empty bars, a slash chord, a seventh chord
 const mix=await p.evaluate(()=>{ selectSection(0); const N=['0:maj/4','x','5:maj','7:7','x','9:min','0:maj/7','0:maj']; setBlockChords(N,'the player typed chords'); H.quietUntil=0; histCheck(true); teachAct('stamp.bass-roots',{si:0}); H.quietUntil=0; histCheck(true); const B=METERS[S.meter].B, own=S.bassOwn[secKey(0)], v=sectionView(0);
   return {bars:own.map(n=>n.start/B),pcs:own.map(n=>mod(n.m,12)),under:own.every(n=>n.m===Math.min(...v.chords[n.start/B].pad)-12),say:document.querySelector('#c7Bass .qhint').textContent,ms:own.map(n=>n.m)}; });
 ok(mix.bars.join()==='0,2,3,5,6,7','empty bars stay empty: notes in bars '+mix.bars.map(x=>x+1).join(', '));
 ok(mix.pcs.join()==='4,5,7,9,7,0'&&mix.under,'a slash chord gives the bass note the player wrote (C/E gives E, C/G gives G); every note is an octave under its chord: '+mix.ms.join(' '));
 ok(/slash chord/.test(mix.say),'and the section says so when the block has a slash chord');

 // every key: under the chord, never below A1, and the same line shape
 const ky=await p.evaluate(()=>{ const d0=JSON.parse(JSON.stringify(projectData())), bad=[], lows=[], highs=[]; let shape=null; for(let k=0;k<12;k++){ const d=JSON.parse(JSON.stringify(d0)); d.key=k; d.mats.verse.prog=['0:min','10:maj','8:maj','7:maj','0:min','5:min','3:maj','2:dim']; d.mats.verse.cv=Array(8).fill(null); H.restoring=true; try{ applyProject(d); } finally{ H.restoring=false; H.reset=false; }
     const N=c7Notes(0), v=sectionView(0), sh=N.map(n=>n.m-N[0].m).join(); if(shape==null) shape=sh; if(sh!==shape) bad.push('shape differs in key '+k); N.forEach((n,i)=>{ if(n.m!==Math.min(...v.chords[i].pad)-12) bad.push('not an octave under in key '+k); if(mod(n.m,12)!==v.chords[i].root) bad.push('not the root in key '+k); }); lows.push(Math.min(...N.map(n=>n.m))); highs.push(Math.max(...N.map(n=>n.m))); }
   H.restoring=true; try{ applyProject(d0); } finally{ H.restoring=false; H.reset=false; } H.cur=histCapture(); return {bad,shape,low:Math.min(...lows),high:Math.max(...highs)}; });
 ok(ky.bad.length===0&&ky.shape==='0,-2,-4,-5,0,5,3,2','in all twelve keys the line has the same shape (home, step down, step down, step down to V, home, up to iv, ♭III, ii°) and sits an octave under the chords'+(ky.bad.length?': '+ky.bad.slice(0,3).join('; '):''));
 ok(ky.low>=33&&ky.high<=55,'the notes it can write lie between A1 and G3 (MIDI '+ky.low+' to '+ky.high+' in this line)');

 // same input, same output
 const det=await p.evaluate(()=>{ H.quietUntil=0; histCheck(true); const k=secKey(0), a=JSON.stringify(S.bassOwn[k]); const n=H.past.length; S.bassOwn={...S.bassOwn,[k]:[]}; invalidateViews(); H.quietUntil=0; histCheck(true); teachAct('stamp.bass-roots',{si:0}); H.quietUntil=0; histCheck(true); const b1=JSON.stringify(S.bassOwn[k]), p1=JSON.stringify(projectData()); histUndo(); teachAct('stamp.bass-roots',{si:0}); H.quietUntil=0; histCheck(true); return {same:a===b1&&JSON.stringify(S.bassOwn[k])===b1&&JSON.stringify(projectData())===p1}; });
 ok(det.same,'stamp, undo, stamp again: the same notes and the same song, byte for byte');
 const fin=await p.evaluate(()=>{ const sec=document.getElementById('c7Bass'), txt=(sec.innerText+' '+Object.values(C7_TXT).join(' ')).toLowerCase(), t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C7'), j=t.indexOf('TEACH:END C7'), src=i>0&&j>i?t.slice(i,j):''; const e=TEACH_ACTS.find(x=>x.id==='stamp.bass-roots');
   return {banned:['wrong','error','mistake','should'].filter(w=>new RegExp('\\b'+w+'\\b').test(txt)),src:src.length,chance:/Math\.random|prand\(|bassGen\(/.test(src),commits:(src.match(/teachCommit\(/g)||[]).length,reg:!!e&&e.accept===true&&typeof e.run==='function',cmd:actSearch('Bass from roots').some(x=>x.a&&x.a.label==='Bass from roots'&&actOk(x.a))}; });
 ok(fin.banned.length===0,'no banned word in the stamp\'s text'); ok(fin.reg&&fin.cmd,'stamp.bass-roots is a registered accept, and "Bass from roots" is a command in a Teacher song');
 ok(fin.src>1000&&!fin.chance&&fin.commits===1,'the block draws on no chance, never calls the app\'s bass generator and commits in exactly one place');
 ok(errs.length===0,'no page errors: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e&&e.stack||e).slice(0,500)); process.exit(1); });
