// Chord ideas by drag and drop (10 Dec): a chord dragged onto a bar replaces it as one undo step, click-then-click does the same, a progression fills the section,
// bars reorder and Alt copies, a shared section offers Only <this one>, a drag hovering over a bar plays it in place, theory names hide and show, four window sizes fit.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const fails=[], errs=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async(w,h)=>{ const p=await b.newPage({viewport:{width:w,height:h}}); p.on('pageerror',e=>errs.push(`${w}x${h} `+e.message+' '+(e.stack||'').split('\n')[1]));
  await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; S.key=4; S.mode='ionian'; S.sevenths=false; S.extra=[]; xSync(); syncControls(); structTo('pop',true); blankSong(); selectSection(1); shellDock('chords'); arrRender(); });
  await p.waitForTimeout(1800); await p.evaluate(()=>{ H.quietUntil=0; histCheck(true); }); return p; };
 const p=await open(1440,900);
 const chords=()=>p.evaluate(()=>matOfSel().chords.slice(0,matOfSel().blockBars).map(c=>c.rest?'-':c.sym).join(' '));
 const blk=s=>`#cSug .ci-blk[data-s="${s}"]`;
 const center=async sel=>{ const r=await p.locator(sel).first().boundingBox(); return [r.x+r.width/2,r.y+r.height/2,r]; };
 const drag=async(from,to,o={})=>{ const [x0,y0]=await center(from); const [x1,y1]=Array.isArray(to)?to:await center(to); await p.mouse.move(x0,y0); await p.mouse.down(); if(o.alt) await p.keyboard.down('Alt'); for(let i=1;i<=12;i++){ await p.mouse.move(x0+(x1-x0)*i/12,y0+(y1-y0)*i/12); await p.waitForTimeout(o.slow||15); } if(o.hold) await p.waitForTimeout(o.hold); await p.mouse.up(); if(o.alt) await p.keyboard.up('Alt'); await p.waitForTimeout(300); };
 const steps=()=>p.evaluate(()=>H.past.length);
 // a fresh, plain 4-bar progression of one chord per bar
 await p.evaluate(()=>{ histGroup('test start',()=>setBlockChords([0,4,5,3].concat(Array(Math.max(0,matOfSel().blockBars-4)).fill(0)).slice(0,matOfSel().blockBars),'')); }); await p.waitForTimeout(300);
 const start=await chords(); console.log('start',start);
 const look=await p.evaluate(()=>({help:$('#ciHelp').textContent,blocks:document.querySelectorAll('#cSug .ci-blk').length,groups:[...document.querySelectorAll('#ciPal .ci-grp h4')].map(h=>h.firstChild.textContent.trim()),progs:document.querySelectorAll('#ciProgs .ci-prog').length,job:document.querySelector('#cSug .ci-blk .ci-job').textContent}));
 console.log(JSON.stringify(look)); ok(look.help==='Click a chord to hear it. Drag it onto a bar to use it.','one plain line says what to do');
 ok(look.groups.join('|')==='Feels like home|Moves away|Builds tension (wants to go home)|Adds colour|Surprise (borrowed)','chords are grouped by feeling'); ok(look.progs>=5,'a shelf of ready-made progressions'); ok(look.job==='home','the first block (E) says it is home');

 // 1. pointer drag of a tile onto bar 2 (B, s=1)
 const tileC='1'; // F♯m, not in the start chords
 const tsel=`#ciPal .ci-tile[data-code="${tileC}"]`, tsym=await p.locator(tsel+' b').first().textContent();
 let n0=await steps(); await drag(tsel,blk(1)); let now=await chords(); let n1=await steps(); const lab=await p.evaluate(()=>H.past[H.past.length-1].label);
 console.log(now,lab); ok(now.split(' ')[1]===tsym&&now.split(' ')[0]===start.split(' ')[0]&&now.split(' ')[2]===start.split(' ')[2],`dragging ${tsym} onto bar 2 changes only that bar`); ok(n1===n0+1,'one undo step'); ok(/Changed B to .* in bar 2/.test(lab),'with a plain label: '+lab);
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(300); ok(await chords()===start,'undo puts it back');

 // 2. click a tile, then click a bar
 await p.click(tsel); await p.waitForTimeout(150); const armed=await p.evaluate(()=>$('#ciHelp').textContent); ok(new RegExp('Click a bar above to put '+tsym+' there').test(armed),'clicking a chord says: click a bar to put it there');
 n0=await steps(); await p.click(blk(2)); await p.waitForTimeout(300); now=await chords(); ok(now.split(' ')[2]===tsym&&(await steps())===n0+1,'then clicking bar 3 puts it there, one step');
 ok(await p.evaluate(()=>!CI.arm&&$('#ciHelp').textContent.startsWith('Click a chord')),'and the help line goes back');
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(250);
 // keyboard: focus a tile, Enter, Tab to... focus a block, Enter
 await p.focus(tsel); await p.keyboard.press('Enter'); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.activeElement.classList.contains('ci-blk')),'Enter on a chord moves the focus to your bars'); await p.focus(blk(3)); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok((await chords()).split(' ')[3]===tsym,'the keyboard works too (Enter on a chord, then Enter on a bar)');
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(250);
 // Esc cancels
 await p.click(tsel); await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!CI.arm),'Esc cancels a picked chord');

 // 3. a progression strip fills the section
 n0=await steps(); const pid=await p.evaluate(()=>document.querySelector('#ciProgs .ci-prog').dataset.prog); await drag(`#ciProgs .ci-prog[data-prog="${pid}"]`,blk(2)); now=await chords();
 const want=await p.evaluate(id=>{ const pr=ciProg(id), bl=matOfSel().blockBars; return Array.from({length:bl},(_,b)=>chordOf(pr.codes[b%pr.codes.length]).sym).join(' '); },pid);
 ok(now===want,`dragging “${pid}” fills the section: ${now}`); ok((await steps())===n0+1,'as one undo step'); await p.evaluate(()=>histUndo()); await p.waitForTimeout(250); ok(await chords()===start,'undo puts the section back');
 // and by clicking: the strip, then any bar
 await p.click(`#ciProgs .ci-prog[data-prog="${pid}"]`); await p.waitForTimeout(100); await p.click(blk(0)); await p.waitForTimeout(300); ok(await chords()===want,'click the progression, then a bar, fills it too'); await p.evaluate(()=>histUndo()); await p.waitForTimeout(250);

 // 4. reorder: drag bar 1 (E) onto bar 3; Alt-copy bar 2 onto bar 4
 n0=await steps(); await drag(blk(0),blk(2)); now=await chords(); const s0=start.split(' '); ok(now.split(' ').slice(0,3).join(' ')===[s0[1],s0[2],s0[0]].join(' ')&&(await steps())===n0+1,`moving bar 1 to bar 3 reorders: ${now}`);
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(250);
 n0=await steps(); await drag(blk(1),blk(3),{alt:true}); now=await chords(); ok(now.split(' ')[3]===s0[1]&&now.split(' ')[1]===s0[1]&&(await steps())===n0+1,`Alt-dragging bar 2 onto bar 4 copies it: ${now}`);
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(250); ok(await chords()===start,'undo puts it back');

 // 5. a shared section: Verse 1 and Verse 2 share chords; Only Verse 1 keeps Verse 2 as it was
 const sh=await p.evaluate(()=>({m:secMates(S.sel).map(i=>S.song.sections[i].name),head:$('#ciRowHead').textContent}));
 ok(sh.m.length>0&&/shared with/.test(sh.head),'the row says the chords are shared: '+sh.head);
 await p.evaluate(()=>{ SHARE.si=null; SHARE.base=null; }); /* the shared base is taken at the first change, not at the test's set-up */ await drag(tsel,blk(1)); const toast1=await p.evaluate(()=>({t:$('#toast').textContent,b:[...$('#toast').querySelectorAll('.toast-act')].map(x=>x.textContent)}));
 console.log(JSON.stringify(toast1)); const onlyBtn=toast1.b.find(x=>/^Only /.test(x)); ok(!!onlyBtn,'the toast offers '+onlyBtn);
 const mate=await p.evaluate(()=>secMates(S.sel)[0]); const v2=()=>p.evaluate(i=>sectionView(i).chords.slice(0,4).map(c=>c.rest?'-':c.sym).join(' '),mate);
 ok((await v2()).split(' ')[1]===tsym,'the other verse changed too, before choosing');
 await p.click('#toast .toast-act >> text='+onlyBtn); await p.waitForTimeout(300); ok((await v2())===start.split(' ').slice(0,4).join(' ')&&(await chords()).split(' ')[1]===tsym,'Only this one: this verse keeps the change, the other is as it was');
 await p.evaluate(()=>{ histUndo(); histUndo(); }); await p.waitForTimeout(300);

 // 6. hearing it in place while dragging: previewChord plays the chord before, this one and the one after
 const pv=await p.evaluate(()=>{ window.__pv=[]; const f=previewChord; window.previewChord=function(code,s,len){ window.__pv.push([String(code),s,len]); return f.apply(this,arguments); }; return true; });
 await drag(tsel,blk(2),{hold:450,slow:30}); const calls=await p.evaluate(()=>{ window.previewChord=window.previewChord; return window.__pv; });
 console.log(JSON.stringify(calls)); ok(calls.some(c=>c[0]===String(tileC)&&c[1]===2),'hovering over bar 3 during the drag plays it there'); await p.evaluate(()=>histUndo()); await p.waitForTimeout(250);
 const hl=await p.evaluate(async()=>{ const t=document.querySelector('#ciPal .ci-tile'), r=t.getBoundingClientRect(), bk=document.querySelector('#cSug .ci-blk[data-s="1"]').getBoundingClientRect(); const ev=(type,x,y)=>new PointerEvent(type,{bubbles:true,clientX:x,clientY:y,button:0,pointerType:'mouse'});
   t.dispatchEvent(ev('pointerdown',r.x+5,r.y+5)); document.dispatchEvent(ev('pointermove',r.x+30,r.y+30)); document.dispatchEvent(ev('pointermove',bk.x+bk.width/2,bk.y+bk.height/2)); const on=document.querySelector('#cSug .ci-blk[data-s="1"]').classList.contains('ci-drop'), gh=document.querySelector('.sug-ghost'), txt=gh&&gh.textContent; window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); return {on,txt,left:!!document.querySelector('.sug-ghost')}; });
 ok(hl.on&&/→ bar 2/.test(hl.txt||''),'a clear drop highlight and the ghost says where it goes: '+hl.txt); ok(!hl.left,'Esc drops the drag');

 // 7. a 2-bar block: the left third takes the first bar only
 await p.evaluate(()=>{ histGroup('t2',()=>setBlockChords([0,0,4,5].concat(Array(Math.max(0,matOfSel().blockBars-4)).fill(0)).slice(0,matOfSel().blockBars),'')); }); await p.waitForTimeout(300);
 const [,,r2]=await center(blk(0)); await drag(tsel,[r2.x+r2.width*.15,r2.y+r2.height/2]); now=await chords(); ok(now.split(' ')[0]===tsym&&now.split(' ')[1]==='E','dropping on the left part of a 2-bar chord splits it: '+now); await p.evaluate(()=>{ histUndo(); histUndo(); }); await p.waitForTimeout(250);

 // 8. onto the timeline's chord clip, bar 2 of Verse 1
 const cell='.arr-cell.clip[data-arrpart="chords"][data-arrsec="1"]', [,,rc]=await center(cell), bars=await p.evaluate(()=>S.song.sections[1].bars);
 n0=await steps(); await drag(tsel,[rc.x+rc.width*(1.5/bars),rc.y+rc.height/2]); now=await chords(); ok(now.split(' ')[1]===tsym&&(await steps())===n0+1,'a chord dropped on the timeline’s chord clip lands on that bar: '+now); await p.evaluate(()=>histUndo()); await p.waitForTimeout(250);

 // 9. a picked bar ranks the palette: Good here, with a reason in words
 await p.click(blk(1)); await p.waitForTimeout(200); const good=await p.evaluate(()=>[...document.querySelectorAll('#ciPal .ci-tile.good .ci-good')].map(n=>n.textContent)); console.log(good.slice(0,3)); ok(good.length>=3&&good.every(t=>/^★ Good here: \S/.test(t)),'picking a bar marks the ideas that fit it, in plain words');
 ok(await p.evaluate(()=>/best ideas for bar 2/.test($('#ciPalNote').textContent)),'and says which bar');

 // 10. theory names: hidden by default, shown by the toggle, remembered
 const vis=()=>p.evaluate(()=>{ const n=document.querySelector('#ciPal .ci-tile .ci-num'); return n&&getComputedStyle(n).display!=='none'; });
 const words=()=>p.evaluate(()=>document.querySelector('.sug-box.ci').innerText);
 ok(!(await vis())&&!/\b(VI|IV|ii°|Swap|Borrowed ·)\b/.test(await words()),'no numerals or theory words by default');
 await p.click('#ciTheory'); ok(await vis(),'Show theory names shows the numerals'); ok(await p.evaluate(()=>localStorage.getItem('ss_ci_theory')==='1'),'and it is remembered');
 await p.click('#ciTheory'); ok(!(await vis()),'and hides them again');
 await p.close();

 // 11. four window sizes: no errors, nothing wider than the drawer
 const dir=process.env.CI_SHOTS;
 for(const [w,h] of [[1440,900],[1280,800],[1024,680],[1000,650]]){ const q=await open(w,h); await q.evaluate(()=>{ const b=document.querySelectorAll('#cSug .ci-blk')[1]; if(b) b.click(); }); await q.waitForTimeout(300);
   const fit=await q.evaluate(()=>{ const pane=document.querySelector('#ss_dock .dock-pane[data-pane="chords"]'), box=document.querySelector('.sug-box.ci'), pr=pane.getBoundingClientRect(), bad=[...box.querySelectorAll('.ci-grp,.ci-tile,.ci-prog,.ci-palhead,.ci-rowhead,.ci-top')].filter(n=>{ const r=n.getBoundingClientRect(); return r.width&&(r.right>pr.right+1||r.left<pr.left-1); }).map(n=>n.className); return {visible:!pane.hidden&&pr.width>0,over:pane.scrollWidth>pane.clientWidth+1,bad,row:document.querySelector('#cSug').scrollWidth>=document.querySelector('#cSug').clientWidth}; });
   ok(fit.visible&&!fit.over&&!fit.bad.length,`${w}×${h}: the pane fits the drawer ${fit.bad.slice(0,3).join(',')}`);
   if(dir) await q.screenshot({path:path.join(dir,`after-${w}x${h}.png`)}); await q.close(); }
 console.log(fails.length?fails.length+' FAILED':'all passed'); console.log(errs.slice(0,6)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
