// Teacher chord screen, drag and drop (asset C5, 10 Dec: Jamie chose "keep the Teacher's screen, but make it drag-and-drop").
// Real mouse drags (pointer events, as touch uses) on the chord tools of a Teacher song:
//   a palette chord onto a bar of "In your block" = palette.drop-chord: one undo step with the Teacher's label and one record line;
//   while it hovers over a bar it is heard there (the chord before, it, the chord after), with a drop highlight and a floating label;
//   a palette chord onto the builder lines it up there; builder chords can be dragged to another slot, or out to take them away
//   (the builder is scratch: no undo step, no record line, nothing saved); a named progression or the builder strip dropped on the
//   block fills it, repeating, as builder.drop; a chord dropped on the timeline's chord clip goes into that bar.
// A tap is still a tap (hear only), nothing is ranked or arrives picked, and there are no page errors at 1440x900 and 1000x650.
const {chromium}=require('playwright'); const path=require('path'); const url='file://'+(process.env.SEMITONE_HTML||path.resolve(__dirname,'../../web/semitone-studio.html'));
const SHOT=process.env.TEACH_DRAG_SHOT||'';
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message));
 const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 await p.evaluate(()=>{ window.__snap=()=>{ H.quietUntil=0; histCheck(true); const d=JSON.parse(JSON.stringify(projectData())); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; };
   window.__settle=()=>{ H.quietUntil=0; histCheck(true); }; window.__codes=si=>matOf(S.song.sections[si]).chords.map(c=>String(codeOf(c))); window.__last=()=>{ const L=teachRecGet().log; return L[L.length-1]||{}; }; window.__top=()=>(H.past[H.past.length-1]||{}).label;
   window.__aud=[]; const f=window.teachAudition; window.teachAudition=function(w){ window.__aud.push(JSON.parse(JSON.stringify(w||{}))); return f.apply(this,arguments); }; });
 const ctr=async sel=>{ const r=await p.locator(sel).first().boundingBox(); return r?{x:r.x+r.width/2,y:r.y+r.height/2,r}:null; };
 const inView=(c,vh)=>!!c&&c.y>0&&c.y<vh;
 /* press, move in small steps, optionally wait over the target, then let go */
 const drag=async(from,to,o={})=>{ await p.mouse.move(from.x,from.y); await p.mouse.down(); const n=o.steps||12; for(let i=1;i<=n;i++) await p.mouse.move(from.x+(to.x-from.x)*i/n,from.y+(to.y-from.y)*i/n); if(o.wait) await p.waitForTimeout(o.wait); const mid=o.mid?await o.mid():null; await p.mouse.up(); await p.waitForTimeout(60); await p.evaluate(()=>__settle()); return mid; };
 const top=async sel=>{ await p.evaluate(s=>{ const e=document.querySelector(s); if(e) e.scrollIntoView({block:'start'}); },sel); await p.waitForTimeout(50); };
 const midState=()=>p.evaluate(()=>{ const g=document.querySelector('.sug-ghost'); return {ghost:g?g.textContent:null,dim:!!g&&g.classList.contains('no'),hi:[...document.querySelectorAll('.ci-drop')].map(e=>e.className.split(' ')[0]+(e.dataset.b!=null?':'+e.dataset.b:e.dataset.i!=null?':'+e.dataset.i:'')),aud:window.__aud.slice()}; });

 // ---- a Teacher song with a mode and a home note chosen, one block ----
 await p.evaluate(()=>{ S.demo=false; blankSong(); teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); teachAct('route.go',{tool:'chords',si:0});
   document.querySelector('#c5Box [data-c5="use-mode"][data-mode="aeolian"]').click(); __settle(); document.querySelector('#c5Box [data-c5="use-key"][data-key="0"]').click(); __settle(); if(typeof tfPopClose==="function") tfPopClose(); });
 const scale0=await p.evaluate(()=>[...document.querySelectorAll('#c5Pal .c5-scale .c5-tile')].map(t=>t.dataset.code).join(' '));
 ok(scale0==='0:min,2:dim,3:maj,5:min,7:min,8:maj,10:maj'.split(',').join(' '),'the seven scale chords are draggable tiles, in scale order: '+scale0);
 ok(await p.evaluate(()=>/Tap a chord to hear it\. Drag it onto a bar to use it\./.test(document.querySelector('#c5Pal .c5-lab .qhint').textContent)),'the palette\'s help line says "Tap a chord to hear it. Drag it onto a bar to use it."');

 // ---- a tap is still a tap ----
 await top('#c5Block'); await p.evaluate(()=>{ window.__aud.length=0; window.__s0=__snap(); });
 let c=await ctr('#c5Pal .c5-tile[data-code="0:min"] .c5-t-hear'); await p.mouse.click(c.x,c.y); await p.waitForTimeout(80);
 await p.mouse.move(c.x,c.y); await p.mouse.down(); await p.mouse.move(c.x+3,c.y+2); await p.mouse.up(); await p.waitForTimeout(80);
 const tap=await p.evaluate(()=>({aud:window.__aud.slice(),same:__snap()===window.__s0,ghost:!!document.querySelector('.sug-ghost'),bar:C5.bar}));
 ok(tap.aud.length===2&&tap.aud.every(a=>JSON.stringify(a.codes)==='["0:min"]'&&a.bars===1),'a tap on a chord (and a press that wanders 3px) plays that chord, once per tap: '+JSON.stringify(tap.aud));
 ok(tap.same&&!tap.ghost&&tap.bar==null,'and changes nothing: no undo step, no record line, no drag label, no bar picked');

 // ---- a named progression dragged onto the block fills it, repeating ----
 await top('#c5Block'); await p.evaluate(()=>{ window.__n=H.past.length; window.__l=teachRecGet().log.length; window.__d0=JSON.stringify(projectData()); });
 let from=await ctr('#c5Progs .c5-pr[data-schema="aeolian-shuttle"]:not(.c5-pr-var) .c5-pr-t b'), to=await ctr('#c5Block .c5-bar[data-b="5"]');
 ok(inView(from,900)&&inView(to,900),'the progression and the block are both on screen');
 let mid=await drag(from,to,{mid:midState});
 let r=await p.evaluate(()=>{ const o={steps:H.past.length-__n,lines:teachRecGet().log.length-__l,top:__top(),line:__last(),codes:__codes(0).join()}; histUndo(); o.undo=JSON.stringify(projectData())===__d0; histRedo(); __settle(); o.redo=__codes(0).join()===o.codes; return o; });
 ok(mid.ghost==='Drop to fill Verse with Aeolian shuttle'&&mid.hi.includes('c5-bars'),'while it hovers over the block the label says "'+mid.ghost+'" and the whole block is lit');
 ok(r.steps===1&&r.lines===1&&r.top==='Dropped Aeolian shuttle into Verse'&&r.line.act==='builder.drop'&&r.line.kind==='shortcut','dropping it is one undo step and one record line, the same as the button: "'+r.top+'"');
 ok(JSON.stringify(r.line.choice)===JSON.stringify({si:0,schema:'aeolian-shuttle',scope:'only-this'}),'the record holds the same choice as the button: '+JSON.stringify(r.line.choice));
 ok(r.codes==='0:min,10:maj,8:maj,10:maj,0:min,10:maj,8:maj,10:maj'&&r.undo&&r.redo,'it fills the 8 bars, repeating, and Undo/Redo are exact: '+r.codes);

 // ---- a palette chord dragged onto a bar: heard in place, highlighted, labelled, then one Teacher step ----
 await top('#c5Block'); await p.evaluate(()=>{ window.__aud.length=0; window.__n=H.past.length; window.__l=teachRecGet().log.length; window.__d0=JSON.stringify(projectData()); });
 from=await ctr('#c5Pal .c5-tile[data-code="5:min"] .c5-t-hear'); to=await ctr('#c5Block .c5-bar[data-b="2"]');
 ok(inView(from,900)&&inView(to,900),'the chord and the bar are both on screen');
 mid=await drag(from,to,{wait:420,mid:async()=>{ const m=await midState(); if(SHOT) await p.screenshot({path:SHOT}); return m; }});
 r=await p.evaluate(()=>{ const o={steps:H.past.length-__n,lines:teachRecGet().log.length-__l,top:__top(),line:__last(),codes:__codes(0).join(),cell:document.querySelector('#c5Block [data-b="2"] b').textContent,bar:C5.bar,ghostGone:!document.querySelector('.sug-ghost')&&!document.querySelector('.ci-drop')}; histUndo(); o.undoCodes=__codes(0).join(); o.undo=JSON.stringify(projectData())===__d0; histRedo(); __settle(); return o; });
 ok(mid.ghost==='Drop to put Fm in bar 3'&&!mid.dim,'the floating label says "'+mid.ghost+'"');
 ok(mid.hi.length===1&&mid.hi[0]==='c5-bar:2','only bar 3 is lit as the drop place: '+mid.hi.join(', '));
 const heard=mid.aud.filter(a=>Array.isArray(a.codes)&&a.codes.length>1);
 ok(heard.length===1&&JSON.stringify(heard[0].codes)==='["10:maj","5:min","10:maj"]'&&heard[0].bars===3,'resting over bar 3 plays it in place, through the Teacher\'s audition: the chord before, Fm, the chord after '+JSON.stringify(heard[0]||mid.aud));
 ok(r.steps===1&&r.lines===1&&r.top==='Put Fm in bar 3 of Verse'&&r.line.label===r.top&&r.line.kind==='shortcut'&&r.line.act==='palette.drop-chord','letting go is one undo step and one record line with the Teacher\'s label: "'+r.top+'"');
 ok(JSON.stringify(r.line.choice)===JSON.stringify({si:0,bar:2,code:'5:min',scope:'only-this'}),'the record holds the choice: '+JSON.stringify(r.line.choice));
 ok(r.codes==='0:min,10:maj,5:min,10:maj,0:min,10:maj,8:maj,10:maj'&&r.cell==='Fm'&&r.ghostGone,'only bar 3 changed, and the label and highlight are gone');
 ok(r.undo&&r.undoCodes==='0:min,10:maj,8:maj,10:maj,0:min,10:maj,8:maj,10:maj','one Undo brings bar 3 back exactly');
 ok(r.bar==null,'a drag picks no bar');

 // ---- dropped outside anything: nothing happens; Escape cancels ----
 await top('#c5Block'); await p.evaluate(()=>{ window.__s0=__snap(); });
 from=await ctr('#c5Pal .c5-tile[data-code="3:maj"] .c5-t-hear'); const head=await ctr('#c5Box .c5-head h3');
 mid=await drag(from,{x:head.x,y:head.y},{mid:midState});
 to=await ctr('#c5Block .c5-bar[data-b="0"]'); await p.mouse.move(from.x,from.y); await p.mouse.down(); for(let i=1;i<=10;i++) await p.mouse.move(from.x+(to.x-from.x)*i/10,from.y+(to.y-from.y)*i/10); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(60);
 r=await p.evaluate(()=>({same:__snap()===window.__s0,ghost:!!document.querySelector('.sug-ghost')}));
 ok(mid.dim&&r.same&&!r.ghost,'a chord let go over no bar, or a drag cancelled with Escape, changes nothing');

 // ---- the builder: drop chords in, reorder, take one out (scratch: no undo step, no record line) ----
 await top('#c5Pal'); await p.evaluate(()=>{ teachAct('builder.slot-edit',{clear:true}); window.__s0=__snap(); });
 for(const [code,slot] of [['0:min',0],['5:min',1],['8:maj',2]]){ from=await ctr(`#c5Pal .c5-tile[data-code="${code}"] .c5-t-hear`); to=await ctr(`#c5Build .c5-slot[data-i="${slot}"]`); mid=await drag(from,to,{mid:midState}); if(slot===1) ok(mid.ghost==='Drop to line Fm up in slot 2'&&mid.hi[0]==='c5-slot:1','over the builder the label says "'+mid.ghost+'" and the slot is lit'); }
 let st=await p.evaluate(()=>C5.strip.join());
 ok(st==='0:min,5:min,8:maj','three chords dragged onto the builder line up there: '+st);
 from=await ctr('#c5Build .c5-slot[data-i="0"] .c5-slot-b'); to=await ctr('#c5Build .c5-slot[data-i="2"]'); mid=await drag(from,to,{mid:midState});
 st=await p.evaluate(()=>C5.strip.join()); ok(mid.ghost==='Drop to move Cm to slot 3'&&st==='5:min,8:maj,0:min','dragging the first chord onto slot 3 moves it there: '+st);
 from=await ctr('#c5Build .c5-slot[data-i="1"] .c5-slot-b'); to=await ctr('#c5Pal .c5-scale .label'); mid=await drag(from,to,{mid:midState});
 st=await p.evaluate(()=>C5.strip.join()); ok(/take A♭ out of the builder/.test(mid.ghost)&&st==='5:min,0:min','dragging a chord out of the builder takes it out ("'+mid.ghost+'"): '+st);
 r=await p.evaluate(()=>({same:__snap()===window.__s0,saved:/c5|strip/i.test(songStateJSON().replace(/"label":"[^"]*"/g,''))}));
 ok(r.same&&!r.saved,'none of the builder drags touched the song, the undo list, the record or the saved file');

 // ---- the builder strip dragged onto the block ----
 await top('#c5Block'); await p.evaluate(()=>{ window.__n=H.past.length; window.__l=teachRecGet().log.length; });
 from=await ctr('#c5Build .c5-grip'); to=await ctr('#c5Block .c5-bar[data-b="0"]');
 ok(inView(from,900)&&inView(to,900),'the builder\'s grip and the block are both on screen');
 mid=await drag(from,to,{mid:midState});
 r=await p.evaluate(()=>({steps:H.past.length-__n,lines:teachRecGet().log.length-__l,top:__top(),line:__last(),codes:__codes(0).join()}));
 ok(mid.ghost==='Drop to fill Verse with Fm Cm','the label says "'+mid.ghost+'"');
 ok(r.steps===1&&r.lines===1&&r.top==='Dropped Fm Cm into Verse'&&r.line.act==='builder.drop'&&JSON.stringify(r.line.choice.codes)==='["5:min","0:min"]'&&r.codes==='5:min,0:min,5:min,0:min,5:min,0:min,5:min,0:min','the whole builder fills the block, repeating, as one builder.drop step: "'+r.top+'"');

 // ---- onto the timeline's chord clip ----
 await top('#c5Block'); await p.evaluate(()=>{ window.__aud.length=0; window.__n=H.past.length; });
 from=await ctr('#c5Pal .c5-tile[data-code="3:maj"] .c5-t-hear'); const cell=await ctr('.arr-cell.clip[data-arrpart="chords"][data-arrsec="0"]');
 if(cell&&inView(cell,900)){ const x=cell.r.x+cell.r.width*(5.5/8); mid=await drag(from,{x,y:cell.y},{wait:420,mid:midState});
   r=await p.evaluate(()=>({steps:H.past.length-__n,top:__top(),line:__last(),codes:__codes(0).join()}));
   ok(mid.ghost==='Drop to put E♭ in bar 6'&&mid.hi.length===1,'over the timeline\'s chord clip the label names the bar: "'+mid.ghost+'"');
   ok(mid.aud.some(a=>JSON.stringify(a.codes)==='["5:min","3:maj","5:min"]'),'and it is heard in place there too');
   ok(r.steps===1&&r.top==='Put E♭ in bar 6 of Verse'&&r.line.act==='palette.drop-chord'&&r.codes.split(',')[5]==='3:maj','letting go on the clip puts it in that bar, as one Teacher step');
 } else ok(false,'the timeline\'s chord clip is on screen');

 // ---- linked blocks: a progression waits for the player to say where ----
 r=await p.evaluate(async()=>{ secDup(0); await new Promise(f=>setTimeout(f,150)); __settle(); selectSection(0); c5Open('chords'); return secMates(0).length; });
 await top('#c5Block'); await p.evaluate(()=>{ window.__s0=__snap(); });
 from=await ctr('#c5Progs .c5-pr[data-schema="plagal-vamp"]:not(.c5-pr-var) .c5-pr-t b'); to=await ctr('#c5Block .c5-bar[data-b="1"]');
 if(!(inView(from,900)&&inView(to,900))){ await top('#c5Progs .c5-pr[data-schema="plagal-vamp"]'); from=await ctr('#c5Progs .c5-pr[data-schema="plagal-vamp"]:not(.c5-pr-var) .c5-pr-t b'); to=await ctr('#c5Block .c5-bar[data-b="1"]'); }
 await drag(from,to);
 r=await p.evaluate(()=>{ const P=[...document.querySelectorAll('#c5Pend [data-teach-act="builder.drop"]')]; return {same:__snap()===window.__s0,btns:P.map(e=>[e.dataset.scope,e.dataset.teachAccept!=null,e.getAttribute('aria-pressed')]),pressed:document.querySelectorAll('#c5Box [aria-pressed="true"]').length}; });
 ok(r.same&&r.btns.length===2&&r.btns[0][0]==='all-linked'&&r.btns[1][0]==='only-this'&&r.btns.every(x=>x[1]&&x[2]==null)&&r.pressed===0,'on a linked block nothing is written yet: the same two accepts appear beside the bars, neither picked');
 r=await p.evaluate(()=>{ const n=H.past.length, b=document.querySelector('#c5Pend [data-scope="only-this"]'); b.click(); __settle(); return {steps:H.past.length-n,top:__top(),scope:(__last().choice||{}).scope,gone:!document.getElementById('c5Pend')}; });
 ok(r.steps===1&&r.scope==='only-this'&&/Plagal vamp/.test(r.top)&&r.gone,'pressing "Only …" drops it there as one step: "'+r.top+'"');

 // ---- nothing ranked, nothing picked ----
 r=await p.evaluate(()=>{ const box=document.getElementById('c5Box'); return {pressed:box.querySelectorAll('[aria-pressed="true"],[aria-selected="true"],input:checked').length,stars:/★|best|good here/i.test(box.innerText),scale:[...box.querySelectorAll('#c5Pal .c5-scale .c5-tile')].map(t=>t.dataset.code).join(' '),progs:[...box.querySelectorAll('#c5Progs .c5-pr:not(.c5-pr-var) .c5-pr-t b')].map(e=>e.textContent).join('|'),bar:C5.bar,slot:C5.slot}; });
 ok(r.pressed===0&&r.bar==null&&r.slot==null,'after all those drags no bar, slot or option is picked');
 ok(!r.stars&&r.scale===scale0&&r.progs==='Aeolian shuttle|Subtonic shuttle|Plagal vamp|Dorian shuttle|Lydian shuttle','nothing is starred or ranked, and the lists keep their fixed order');
 r=await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C5'), j=t.indexOf('TEACH:END C5'), src=t.slice(i,j); return {commits:(src.match(/teachCommit\(/g)||[]).length,chance:/Math\.random|prand\(/.test(src)}; });
 ok(r.commits===2&&!r.chance,'the drags add no new way to write: C5 still commits in exactly two places, and draws on no chance');

 // ---- 1000x650 ----
 await p.setViewportSize({width:1000,height:650}); await p.waitForTimeout(300);
 await p.evaluate(()=>{ selectSection(0); c5Open('chords'); }); await top('#c5Block'); await p.evaluate(()=>{ window.__aud.length=0; window.__n=H.past.length; });
 from=await ctr('#c5Pal .c5-tile[data-code="7:min"] .c5-t-hear'); to=await ctr('#c5Block .c5-bar[data-b="3"]');
 ok(inView(from,650)&&inView(to,650),'at 1000x650 the block and the palette are on screen together');
 mid=await drag(from,to,{wait:420,mid:midState}); r=await p.evaluate(()=>({steps:H.past.length-__n,top:__top(),over:(()=>{ const b=document.getElementById('c5Box'); return b.scrollWidth-b.clientWidth; })()}));
 ok(mid.ghost==='Drop to put Gm in bar 4'&&r.steps===1&&r.top==='Put Gm in bar 4 of Verse','at 1000x650 the same drag works: "'+mid.ghost+'"');
 ok(r.over<=1,'and the chord tools fit the width ('+r.over+'px over)');
 ok(errs.length===0,'no page errors at either size: '+JSON.stringify(errs.slice(0,3)));
 await b.close(); process.exit(fails.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e&&e.stack||e).slice(0,600)); process.exit(1); });
