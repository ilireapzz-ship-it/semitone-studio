// Key change for one section (14 Dec user test, cinematic composer): right-click a section › Key change for …, or Song › Key change
// for this section…. One undo step; a shared section gets its own copy; melody, chords, own bass and added parts all move; the
// timeline shows "→ Fm"; it survives save and reopen; Arrange for orchestra and its MusicXML keep the new key.
// Also checks the other fixes from the same test: a new song started from the demo is not "Demo song", a library stand-in
// such as "i:strings (stand-in)" becomes a real sound (and is repaired in older songs), and orchestral chord names keep their case.
const path=require('path'), {chromium}=require('playwright');
const url='file://'+path.join(__dirname,'..','..','web','semitone-studio.html');
let fails=0; const ok=(c,m,x)=>{ if(!c){ fails++; console.log('FAIL',m,x===undefined?'':JSON.stringify(x)); } else console.log('ok  ',m); };
(async()=>{ const b=await chromium.launch();
 { const p=await b.newPage({viewport:{width:1440,height:900}}), errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1200);
  await p.evaluate(()=>{ const v=document.querySelector('.startview'); if(v) v.hidden=true; partHear=()=>{}; });
  const pre=await p.evaluate(()=>{ const nm=S.song.sections.map(s=>s.name), si=nm.indexOf('Chorus 2'), c1=nm.indexOf('Chorus 1');
   return {si,c1,shared:matKey(S.song.sections[si])===matKey(S.song.sections[c1]),mel:sectionView(si).melody.map(n=>n.m),roots:sectionView(si).chords.map(c=>c.root),c1mel:sectionView(c1).melody.map(n=>n.m),undo:H.past.length,key:S.key,mode:S.mode}; });
  ok(pre.si>0&&pre.shared,'the demo has Chorus 2 sharing its music with Chorus 1',pre);
  // right-click the section: the menu offers Key change for Chorus 2…
  await p.click(`#timeline .sec[data-i="${pre.si}"]`,{button:'right'}); await p.waitForTimeout(200);
  const item=p.locator('#ctxMenu button').filter({hasText:'Key change for Chorus 2…'}); ok(await item.count()===1,'the section menu has "Key change for Chorus 2…"');
  await item.click(); await p.waitForTimeout(250);
  const opts=await p.evaluate(()=>[...document.querySelectorAll('#ctxMenu button')].map(b=>b.textContent));
  ok(opts.some(t=>/^Up a whole step to /.test(t))&&opts.some(t=>/^Up a minor 3rd to .*film/.test(t)),'it lists the usual key changes with the new key named',opts.slice(0,4));
  await p.locator('#ctxMenu button').filter({hasText:/^Up a minor 3rd/}).click(); await p.waitForTimeout(300);
  const a=await p.evaluate(({si,c1})=>({own:matKey(S.song.sections[si])!==matKey(S.song.sections[c1]),iv:secKeyIv(si),mel:sectionView(si).melody.map(n=>n.m),roots:sectionView(si).chords.map(c=>c.root),c1mel:sectionView(c1).melody.map(n=>n.m),c1iv:secKeyIv(c1),undo:H.past.length,lab:H.past.length?H.past[H.past.length-1].label:'',tag:(document.querySelector(`#timeline .sec[data-i="${si}"] .sec-key`)||{}).textContent||'',name:secKeyName(si),toast:[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|')}),pre);
  ok(a.own&&a.iv===3&&a.c1iv===0,'only Chorus 2 changes key: it gets its own copy, Chorus 1 stays',a);
  ok(a.mel.length===pre.mel.length&&a.mel.every((m,i)=>m===pre.mel[i]+3),'the melody moves up a minor 3rd');
  ok(a.roots.every((r,i)=>r===(pre.roots[i]+3)%12),'the chords move with it',[pre.roots,a.roots]);
  ok(a.c1mel.join()===pre.c1mel.join(),'Chorus 1 keeps its notes');
  ok(a.undo===pre.undo+1&&a.lab==='Chorus 2 in '+a.name,'one undo step, labelled with the new key',[a.undo,pre.undo,a.lab]);
  ok(/^→ /.test(a.tag),'the section block shows its key',a.tag); ok(/Every part came with it/.test(a.toast),'a toast says so',a.toast);
  // Undo puts it back, Redo brings it again
  await p.evaluate(()=>histUndo()); await p.waitForTimeout(200);
  ok(await p.evaluate(si=>secKeyIv(si)===0&&sectionView(si).melody.length>0,pre.si),'undo puts it back in the song key');
  await p.evaluate(()=>histRedo()); await p.waitForTimeout(200);
  ok(await p.evaluate(si=>secKeyIv(si)===3,pre.si),'redo brings the key change back');
  // save and reopen keep it
  const back=await p.evaluate(si=>{ const d=JSON.parse(JSON.stringify(projectData())); H.restoring=true; applyProject(d); H.restoring=false; H.reset=false; return {iv:secKeyIv(si),roots:sectionView(si).chords.map(c=>c.root)}; },pre.si);
  ok(back.iv===3&&back.roots.join()===a.roots.join(),'saving and reopening keeps the key change',back);
  // Arrange for orchestra carries it into the cue and the MusicXML score
  const o=await p.evaluate(si=>{ arrangeSongForOrchestra(); const sec=O.sections[si], x=buildMusicXML(); const f=[...x.matchAll(/<fifths>(-?\d+)<\/fifths>/g)].map(m=>+m[1]);
   const mid=Object.keys(sec.roles).find(id=>sec.roles[id].role==='melody'); const before=mid?(O.parts[si][mid]||[]).map(n=>n.m).join():''; applyWeirdSection(si,true); const after=mid?(O.parts[si][mid]||[]).map(n=>n.m).join():'';
   return {ks:sec.keyShift,f:[...new Set(f)],root:chordAt(sec,0).root,songRoot:sectionView(si).chords[0].root,before,after,mid}; },pre.si);
  ok(o.ks===3,'Arrange for orchestra gives the section its key',o.ks);
  ok(o.f.length>=2,'the MusicXML score changes key signature there',o.f);
  ok(o.root===o.songRoot,'the orchestral chords are the song chords',[o.root,o.songRoot]);
  ok(!o.mid||o.before===o.after,'re-applying the section (no twist) does not move the melody a second time',[o.before.slice(0,40),o.after.slice(0,40)]);
  ok(await p.evaluate(()=>ACTS.some(a=>a.label==='Key change for this section…'&&a.group==='Song')),'Song › Key change for this section… is an action');
  // stand-ins: a library note is never a sound id, and older songs are repaired when they open
  const si=await p.evaluate(()=>{ const r=[standInId(['i:strings (stand-in)']),standInId(['kit:acoustic toms (stand-in)']),standInId(['nothing'])]; const d=JSON.parse(JSON.stringify(projectData())); d.parts.chords.sound='i:strings (stand-in)'; H.restoring=true; applyProject(d); H.restoring=false; H.reset=false; return [...r,S.parts.chords.sound]; });
  ok(si[0]==='i:strings'&&si[2]===null&&si[3]==='i:strings','stand-ins become real sounds, also in songs saved with the old text',si);
  // orchestral chord names keep their case (Dm is not DM)
  const tt=await p.evaluate(()=>{ location.hash='#orch'; const e=document.querySelector('.o-chords'); return e?getComputedStyle(e).textTransform:'none-found'; }); ok(tt==='none'||tt==='none-found','orchestral chord names are not upper-cased',tt);
  ok(!errs.length,'no page errors',errs); await p.close(); }
 // the app's demo: File › New song › start makes a song that is yours, not "Demo song"
 { const p=await b.newPage({viewport:{width:1440,height:900}}), errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.clear(); }catch(e){} window.__nlog=[]; const L={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); });
  await p.goto(url); await p.waitForTimeout(1200); await p.evaluate(()=>__fire('st_init',{plugin:false,host:'',project:'',recent:[]})); await p.waitForTimeout(800);
  ok(await p.evaluate(()=>S.demo&&S.project.name==='Demo song'),'the app opens on the demo');
  await p.click('#stKeep'); await p.waitForTimeout(400); ok(await p.evaluate(()=>!S.demo&&S.project.name!=='Demo song'&&$('#startView').hidden),'Start the song makes it your song, not the demo (Rosa and Dee, 14 Dec)');
  await p.evaluate(()=>actRun('New song…')); await p.waitForTimeout(500);
  await p.click('#stKeep'); await p.waitForTimeout(600);
  const r=await p.evaluate(()=>({demo:S.demo,name:S.project.name,bar:$('#restoreBar').hidden,top:($('#topSong')||{}).textContent}));
  ok(!r.demo&&r.name!=='Demo song'&&r.bar&&!/Demo song/.test(r.top||''),'the new song is not the demo',r);
  ok(!errs.length,'no page errors',errs); await p.close(); }
 await b.close(); console.log(fails?fails+' failed':'all passed'); process.exit(fails?1:0); })();
