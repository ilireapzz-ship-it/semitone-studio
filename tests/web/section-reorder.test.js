// Drag a section block in the song row sideways to move it (Alt copies): one undo step, notes and lyrics follow, Esc cancels,
// a click still selects, the timeline scrolls near its edge, and narrow blocks at small sizes still drag.
const path=require('path'), {chromium}=require('playwright');
let fails=0; const ok=(c,m,x)=>{ if(!c){ fails++; console.log('FAIL',m,x===undefined?'':JSON.stringify(x)); } else console.log('ok  ',m); };
async function page(b,w,h){ const p=await b.newPage({viewport:{width:w,height:h}}), errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto('file://'+path.join(__dirname,'..','..','web','semitone-studio.html')); await p.waitForTimeout(1200);
 await p.evaluate(()=>{ const v=document.querySelector('.startview'); if(v) v.hidden=true; partHear=()=>{}; window.names=()=>S.song.sections.map(s=>s.name); window.mel=si=>JSON.stringify(matOf(S.song.sections[si]).melody.map(n=>[n.m,+n.start.toFixed(3)])); });
 return {p,errs}; }
const box=(p,i)=>p.locator(`#timeline .sec[data-i="${i}"]`).boundingBox();
async function drag(p,from,toX,{alt=false,esc=false,steps=8,dy=0}={}){ const a=await box(p,from); const x=a.x+Math.min(14,a.width/2), y=a.y+a.height/2;
 await p.mouse.move(x,y); if(alt) await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.move(toX,y+dy,{steps}); const mid=await p.evaluate(()=>({line:!!document.querySelector('.sreo-line:not([hidden])'),ghost:!!document.querySelector('.sreo-ghost')}));
 if(esc) await p.keyboard.press('Escape'); await p.mouse.up(); if(alt) await p.keyboard.up('Alt'); await p.waitForTimeout(150); return mid; }
(async()=>{ const b=await chromium.launch();
 { const {p,errs}=await page(b,1440,900);
  const n0=await p.evaluate(()=>names()); ok(n0.join()==='Intro,Verse 1,Chorus 1,Verse 2,Chorus 2,Outro','starting song',n0);
  const t=await p.evaluate(()=>document.querySelector('#timeline .sec[data-i="2"]').title); ok(/Drag to move · (Alt|⌥)-drag to copy/.test(t),'the block says how to drag it',t);
  ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#timeline .sec[data-i="2"] b')).cursor)==='grab','grab cursor on a block');
  await p.evaluate(()=>{ secOwn(2); const m=matOf(S.song.sections[2]); m.melody=m.melody.slice(0,3); S.lyrics=S.lyrics||{}; S.lyrics[2]='chorus words here'; histCheck(true); });
  const pre=await p.evaluate(()=>({c1:mel(2),v2:mel(3),undo:H.past.length}));
  // drag Chorus 1 (2) past Verse 2 (3): drop in the right half of Verse 2
  const v2=await box(p,3); const mid=await drag(p,2,v2.x+v2.width*0.8);
  ok(mid.line&&mid.ghost,'an insertion line and a ghost show while dragging',mid);
  let r=await p.evaluate(()=>({n:names(),sel:S.sel,c1:mel(3),v2:mel(2),ly:S.lyrics[3]||'',ly2:S.lyrics[2]||'',undo:H.past.length,lab:H.past.length?H.past[H.past.length-1].label:'',toast:[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|'),left:document.querySelectorAll('.sreo-line,.sreo-ghost').length}));
  ok(r.n.join()==='Intro,Verse 1,Verse 2,Chorus 1,Chorus 2,Outro','Chorus 1 moved after Verse 2',r.n);
  ok(r.c1===pre.c1&&r.v2===pre.v2,'the notes follow their sections');
  ok(r.ly==='chorus words here'&&r.ly2!=='chorus words here','the lyrics follow',[r.ly,r.ly2]);
  ok(r.sel===3,'the moved section is selected',r.sel);
  ok(r.undo===pre.undo+1&&r.lab==='Moved Chorus 1 after Verse 2','one undo step with a plain label',[r.undo,pre.undo,r.lab]);
  ok(/Moved Chorus 1 after Verse 2/.test(r.toast),'toast says what moved',r.toast); ok(r.left===0,'ghost and line are gone');
  await p.evaluate(()=>histUndo()); await p.waitForTimeout(150);
  r=await p.evaluate(()=>({n:names(),c1:mel(2),ly:S.lyrics[2]})); ok(r.n.join()===n0.join()&&r.c1===pre.c1&&r.ly==='chorus words here','undo puts it back',r);
  // Alt copies
  const o=await box(p,5); await drag(p,1,o.x+o.width*0.9,{alt:true});
  r=await p.evaluate(()=>({n:names(),v:mel(1),c:mel(6),lab:H.past[H.past.length-1].label,sel:S.sel}));
  ok(r.n.length===7&&r.n[1]==='Verse 1'&&r.n[6].startsWith('Verse')&&r.n[6]!=='Verse 1','Alt-drag copies Verse 1 to the end with its own name',r.n);
  ok(r.v===r.c&&r.lab==='Copied Verse 1'&&r.sel===6,'the copy has the same notes, label "Copied Verse 1", and is selected',r);
  await p.evaluate(()=>histUndo()); await p.waitForTimeout(150); ok((await p.evaluate(()=>names())).join()===n0.join(),'undo removes the copy');
  // Esc cancels
  const u0=await p.evaluate(()=>H.past.length); const c2=await box(p,4); await drag(p,0,c2.x+c2.width*0.8,{esc:true});
  r=await p.evaluate(()=>({n:names(),u:H.past.length,left:document.querySelectorAll('.sreo-line,.sreo-ghost').length,on:document.body.classList.contains('sreo-on')}));
  ok(r.n.join()===n0.join()&&r.u===u0&&!r.left&&!r.on,'Esc cancels the drag',r);
  // a plain click still just selects; a tiny wobble too
  await p.click('#timeline .sec[data-i="4"]'); await p.waitForTimeout(100); r=await p.evaluate(()=>({sel:S.sel,n:names(),u:H.past.length}));
  ok(r.sel===4&&r.n.join()===n0.join()&&r.u===u0,'a click selects without moving',r);
  { const a=await box(p,1); await p.mouse.move(a.x+20,a.y+8); await p.mouse.down(); await p.mouse.move(a.x+23,a.y+9); await p.mouse.up(); await p.waitForTimeout(100); }
  ok((await p.evaluate(()=>[S.sel,names().join()])).join('|')==='1|'+n0.join(),'a 3px wobble is still a click');
  // dropping back where it was changes nothing
  { const a=await box(p,2); await drag(p,2,a.x+a.width*0.6); } ok((await p.evaluate(()=>[names().join(),H.past.length])).join('|')===n0.join()+'|'+u0,'dropping in its own place does nothing');
  // edge auto-scroll: zoom in so the song is wider than the window, then hold near the right edge
  await p.evaluate(()=>tlZoomTo(8)); await p.waitForTimeout(200);
  const sc=await p.evaluate(()=>{ const A=$('#arr'); A.scrollLeft=0; return {sw:A.scrollWidth,cw:A.clientWidth,r:A.getBoundingClientRect().right}; });
  if(sc.sw>sc.cw+50){ const a=await box(p,0); await p.mouse.move(a.x+10,a.y+a.height/2); await p.mouse.down(); await p.mouse.move(a.x+40,a.y+a.height/2,{steps:4}); await p.mouse.move(sc.r-8,a.y+a.height/2,{steps:6}); await p.waitForTimeout(700);
   const sl=await p.evaluate(()=>$('#arr').scrollLeft); await p.keyboard.press('Escape'); await p.mouse.up(); ok(sl>40,'holding near the right edge scrolls the timeline',sl); }
  else console.log('skip auto-scroll: song fits',sc);
  await p.evaluate(()=>{ tlZoomTo(1); $('#arr').scrollLeft=0; });
  ok(!errs.length,'no page errors',errs); await p.close(); }
 // small window, short sections at small zoom: a 1-bar block still drags
 { const {p,errs}=await page(b,1000,650);
  await p.evaluate(()=>{ secSplitAt(1,1); histCheck(true); }); await p.waitForTimeout(150);
  const n=await p.evaluate(()=>names()); const w=(await box(p,1)).width; console.log('narrow block',n[1],Math.round(w)+'px');
  const t=await box(p,4); await drag(p,1,t.x+t.width*0.8);
  const r=await p.evaluate(()=>names()); ok(r[4]===n[1]&&r.length===n.length,'a narrow block at 1000x650 drags past others',[n,r,w]);
  ok(!errs.length,'no page errors',errs); await p.close(); }
 // plug-in: a sideways drag reorders, a drag that leaves the row downwards goes to the DAW
 { const b2=await b.newContext(); const p=await b2.newPage({viewport:{width:1300,height:900}}), errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ window.__noStart=1; window.__nlog=[]; const H={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(H[id]=H[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(H[id]||[]).forEach(f=>f(o)); });
  await p.goto('file://'+path.join(__dirname,'..','..','web','semitone-studio.html')); await p.waitForTimeout(1500); await p.evaluate(()=>__fire('st_init',{plugin:true,host:'FL Studio',project:'',sr:44100})); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.names=()=>S.song.sections.map(s=>s.name); });
  const n0=await p.evaluate(()=>names()), v2=await box(p,3); await drag(p,2,v2.x+v2.width*0.8);
  let r=await p.evaluate(()=>({n:names(),daw:__nlog.filter(x=>/^st_drag/.test(x[0])).length}));
  ok(r.n[3]==='Chorus 1'&&r.daw===0,'in the plug-in a sideways drag reorders and sends nothing to the DAW',r);
  const a=await box(p,0); await p.mouse.move(a.x+12,a.y+a.height/2); await p.mouse.down(); await p.mouse.move(a.x+60,a.y+a.height/2,{steps:5}); await p.mouse.move(a.x+60,a.y+a.height/2+90,{steps:5}); await p.mouse.up(); await p.waitForTimeout(200);
  r=await p.evaluate(()=>({n:names(),daw:__nlog.filter(x=>x[0]==='st_drag_audio').map(x=>x[1].name)}));
  ok(r.daw.length===1&&/1 Intro$/.test(r.daw[0])&&r.n[0]==='Intro','leaving the row downwards hands over to the DAW drag (Intro), nothing moves',r);
  ok(!errs.length,'no page errors',errs); await b2.close(); }
 await b.close(); console.log(fails?`${fails} FAILED`:'all passed'); process.exit(fails?1:0); })();
