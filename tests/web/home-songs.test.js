// 5 Dec (menus phase 3): Home is only for your songs (start, open, continue, Kept for you, one Keep learning card), and its song list is
// the same one File › Open recent and the Library show (songList). Every full-screen page and pop-up window closes with Esc and has
// "← Back to song" first in its top row. The empty piano roll and the ruler have their own right-click menus; nothing generic.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const page=async app=>{ const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(a=>{ window.__noStart=1; if(!a) return; window.__nlog=[]; const L={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); },app); await p.goto(url); await p.waitForTimeout(1500); await p.evaluate(()=>{ S.demo=false; }); return p; };
 const sep=String.fromCharCode(92), F=n=>['C:','Users','Test','Documents','Semitone Studio','Songs',n+'.semitone'].join(sep);

 // ---- the web page
 let p=await page(false);
 const s0=await p.evaluate(()=>JSON.stringify(S.song.sections.map(x=>[x.name,x.bars])));
 await p.evaluate(async()=>{ $('#projName').value='Web one'; await saveProject(true); $('#projName').value='Web two'; await saveProject(true); });
 await p.click('#hdLogo'); await p.waitForTimeout(300);
 const h=await p.evaluate(()=>{ const v=$('#startView'), lab=[...v.querySelectorAll('.label')].map(x=>x.textContent); return {open:!v.hidden,back:!!$('#stHomeBack'),backFirst:v.querySelector('.st-top').firstElementChild.id,keep:($('#stKeep')||{}).textContent,nw:!!$('#hmNew'),save:!!$('#hmSave'),play:!!$('#stPlay'),theme:!!$('#stTheme'),cards:v.querySelectorAll('[data-area]').length,hub:!!$('#stHub'),ideas:lab.some(x=>/Ideas shelf/.test(x)),songs:lab.includes('Your songs'),learn:v.querySelectorAll('.st-learn').length,tip:!!v.querySelector('.st-tip'),rows:[...v.querySelectorAll('#stSongs .st-rec b')].map(x=>x.textContent),tabs:[...v.querySelectorAll('[data-sttab]')].map(x=>x.textContent)}; });
 ok(h.open&&h.back&&h.backFirst==='stHomeBack'&&/^Back to /.test(h.keep)&&h.nw,'Home: ← Back to your song first in the top row, Back to and New song '+JSON.stringify({back:h.back,first:h.backFirst,keep:h.keep}));
 ok(!h.save&&!h.play&&!h.theme&&!h.cards&&!h.hub&&!h.ideas&&!h.tip,'Home has no Save, ▶, ◐, Go to cards, Ideas shelf or tip '+JSON.stringify(h));
 ok(h.songs&&h.learn===1&&h.tabs.join()==='Songs,Orchestral cues','Home has Your songs (Songs and Orchestral cues) and one Keep learning card');
 const web=await p.evaluate(()=>({list:songList().map(x=>x.name),recent:actRecent().map(x=>x[0])}));
 ok(h.rows.join()===web.list.slice(0,10).join()&&web.recent.join()===web.list.slice(0,10).join()&&h.rows[0]==='Web two'&&h.rows.includes('Web one'),'web: Home and File › Open recent show the same songs, newest first '+JSON.stringify({home:h.rows,recent:web.recent}));
 await p.click('#startView [data-sttab="cues"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>$('#stSongs [data-sttab="cues"]').getAttribute('aria-selected')==='true'&&/Orchestral/.test($('#stSongs').textContent)),'the Orchestral cues tab switches the list');
 await p.click('#startView [data-sttab="songs"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>{ openLibrary('songs'); const n=[...document.querySelectorAll('#libList .lib-name b')].map(x=>x.textContent); closeModals(); return n.includes('Web one')&&n.includes('Web two'); }),'the Library lists the same songs');
 await p.keyboard.press('Escape'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>$('#startView').hidden),'Esc on Home goes back to the song');
 await p.click('#hdLogo'); await p.waitForTimeout(200); await p.click('#stClass'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>$('#startView').hidden&&['learn','time','read','play','ear'].includes(location.hash.slice(1))),'Keep learning opens the last lesson ('+await p.evaluate(()=>location.hash)+')');
 await p.evaluate(()=>{ location.hash='#compose'; }); await p.waitForTimeout(200);
 // Song › Settings: the project bar is a read-only File line
 await p.evaluate(()=>shellDock('style')); await p.waitForTimeout(150);
 const pb=await p.evaluate(()=>{ const bar=document.querySelector('.dock-pane[data-pane="style"] .proj-bar'), vis=[...bar.querySelectorAll('button,input,select')].filter(x=>x.getClientRects().length); return {file:$('#projFile').textContent,label:bar.querySelector('.label').textContent,vis:vis.length,shown:!!bar.getClientRects().length}; });
 ok(pb.shown&&pb.label==='File'&&pb.file===await p.evaluate(()=>S.project.name)&&pb.vis===0,'Song › Settings shows "File: <name>" with no Save, Save as, Open or New '+JSON.stringify(pb));

 // ---- Esc closes every page and window, and each page has ← Back to song first in its top row
 const pages=[['review','reviewShow()','#reviewView','rvBack'],['degree','degreeShow()','#degreeView','dgBack'],['record page','recShow()','#recView','recBack'],['pitch & share','pitchShow()','#pitchView','exClose'],['export','exportOpen("audio")','#exModal','exClose'],['library','openLibrary("songs")','#libModal',''],['settings','setOpen()','#setModal',''],['shortcuts','openHelp()','#helpModal',''],['history','histShow()','#histModal',''],['Home','homeShow()','#startView','stHomeBack']];
 const xs=[];
 for(const [n,fn,sel,back] of pages){ await p.evaluate(fn); await p.waitForTimeout(250); const o=await p.evaluate(([sel,back])=>{ const v=$(sel), bk=back&&document.getElementById(back), row=bk&&bk.parentElement; return {open:!!v&&!v.hidden,back:bk?{t:bk.textContent,first:row.firstElementChild===bk,x:Math.round(bk.getBoundingClientRect().left),y:Math.round(bk.getBoundingClientRect().top)}:null}; },[sel,back]);
  await p.mouse.click(5,895).catch(()=>{}); await p.evaluate(()=>{ if(document.activeElement) document.activeElement.blur(); });
  await p.keyboard.press('Escape'); await p.waitForTimeout(150); const shut=await p.evaluate(sel=>$(sel).hidden,sel);
  ok(o.open&&shut,`Esc closes ${n}`); if(back){ ok(o.back&&/^← Back to /.test(o.back.t)&&o.back.first,`${n} has ← Back to … first in its top row `+JSON.stringify(o.back)); if(o.back) xs.push(o.back); } }
 ok(xs.length>=5&&Math.max(...xs.map(q=>q.x))-Math.min(...xs.map(q=>q.x))<=16&&Math.max(...xs.map(q=>q.y))-Math.min(...xs.map(q=>q.y))<=24,'← Back to song sits in the same place on every page '+JSON.stringify(xs));
 // Focus mode: a visible way out, and Esc
 await p.evaluate(()=>focusToggle()); await p.waitForTimeout(200);
 const fb=await p.evaluate(()=>({on:document.body.classList.contains('focus-on'),btn:!!$('#focusBack')&&$('#focusBack').getClientRects().length>0}));
 await p.keyboard.press('Escape'); await p.waitForTimeout(150);
 ok(fb.on&&fb.btn&&await p.evaluate(()=>!document.body.classList.contains('focus-on')),'Focus mode shows ← Back to song and Esc leaves it '+JSON.stringify(fb));
 await p.evaluate(()=>focusToggle()); await p.waitForTimeout(150); await p.click('#focusBack'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!document.body.classList.contains('focus-on')),'← Back to song leaves Focus mode');
 // a page over Home: Esc closes the top one only
 await p.evaluate(()=>{ homeShow(); setOpen(); }); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(120);
 ok(await p.evaluate(()=>$('#setModal').hidden&&!$('#startView').hidden),'Esc closes the window on top and leaves Home open under it');
 await p.keyboard.press('Escape'); await p.waitForTimeout(120);
 // right-click menus close with Esc, also over a page
 const secAt=await p.evaluate(()=>{ const r=document.querySelector('#timeline .sec[data-i="1"]').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; });
 await p.mouse.click(secAt.x,secAt.y,{button:'right'}); await p.waitForTimeout(150);
 const cm=await p.evaluate(()=>!$('#ctxMenu').hidden); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
 ok(cm&&await p.evaluate(()=>$('#ctxMenu').hidden),'Esc closes a right-click menu');
 await p.evaluate(()=>reviewShow()); await p.waitForTimeout(200); await p.evaluate(()=>ctxOpen(300,300,[['One',()=>{}],['Two',()=>{}]])); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>$('#ctxMenu').hidden&&!$('#reviewView').hidden),'over a page, Esc closes the menu first and leaves the page');
 await p.keyboard.press('Escape'); await p.waitForTimeout(100);
 // the empty roll: Paste, Select all, Quantize (no generic Undo / Play / Full screen)
 await p.evaluate(()=>{ shellDock('roll'); }); await p.waitForTimeout(300);
 const ra=await p.evaluate(()=>{ const c=$('#roll'), r=c.getBoundingClientRect(), L=S.rl; for(let yy=r.bottom-6;yy>r.top+(L?L.top:0)+4;yy-=7){ for(let xx=r.left+20;xx<r.right-10;xx+=23){ const q=rollPos({clientX:xx,clientY:yy}); if(!hitNote(q.x,q.y)&&document.elementFromPoint(xx,yy)===c) return {x:xx,y:yy}; } } return null; });
 let rItems=[]; if(ra){ await p.mouse.click(ra.x,ra.y,{button:'right'}); await p.waitForTimeout(500); rItems=await p.evaluate(()=>$('#ctxMenu').hidden?[]:[...document.querySelectorAll('#ctxMenu [data-ci] span')].map(x=>x.firstChild.textContent)); await p.keyboard.press('Escape'); }
 ok(rItems.join()==='Paste,Select all,Quantize','right-click on the empty roll: Paste, Select all, Quantize '+JSON.stringify({ra,rItems}));
 ok(await p.evaluate(()=>{ const t=document.querySelector('#songSide')||document.body; return ctxFor(t).length===0; }),'a right-click on nothing in particular opens no menu');
 // the ruler: Play from here, Set loop
 const ru=await p.evaluate(()=>{ const r=$('#tlRuler').getBoundingClientRect(), c=document.querySelector('#timeline [data-i="1"]').getBoundingClientRect(); return {x:c.left+5,y:r.top+r.height/2}; });
 await p.mouse.click(ru.x,ru.y,{button:'right'}); await p.waitForTimeout(250);
 const ri=await p.evaluate(()=>[...document.querySelectorAll('#ctxMenu:not([hidden]) [data-ci]')].map(x=>x.textContent));
 ok(ri[0]==='Play from here'&&ri.some(x=>/^Set loop: bar /.test(x))&&ri.some(x=>/^Set loop: /.test(x)&&!/bar/.test(x)),'right-click on the ruler: Play from here and Set loop '+JSON.stringify(ri));
 await p.evaluate(()=>{ [...document.querySelectorAll('#ctxMenu [data-ci]')].find(x=>/^Set loop: /.test(x.textContent)&&!/bar/.test(x.textContent)).click(); }); await p.waitForTimeout(150);
 const lp=await p.evaluate(()=>({L:S.loopSel,want:[S.song.sections[1].startBar,S.song.sections[1].startBar+S.song.sections[1].bars]}));
 ok(lp.L&&lp.L.a===lp.want[0]&&lp.L.b===lp.want[1],'Set loop: <section> loops that section '+JSON.stringify(lp));
 await p.mouse.click(ru.x,ru.y,{button:'right'}); await p.waitForTimeout(250);
 await p.evaluate(()=>{ [...document.querySelectorAll('#ctxMenu [data-ci]')].find(x=>x.textContent==='Clear the loop').click(); }); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>!S.loopSel),'Clear the loop is there once a loop is set');
 ok(await p.evaluate(s0=>JSON.stringify(S.song.sections.map(x=>[x.name,x.bars]))===s0,s0),'none of this changed the song\'s sections');
 await p.close();

 // ---- the app: Home, File › Open recent and the Library show the same files, and a save shows up straight away
 p=await page(true);
 await p.evaluate(r=>__fire('st_init',{plugin:false,host:'',project:'',recent:r}),[{path:F('Night drive'),name:'Night drive'},F('Paper boats'),{path:F('Third one'),name:'Third one'}]); await p.waitForTimeout(600);
 await p.evaluate(()=>{ if(!$('#startView').hidden) startClose(); homeShow(); }); await p.waitForTimeout(250);
 const ah=await p.evaluate(()=>({rows:[...document.querySelectorAll('#stSongs .st-rec b')].map(x=>x.textContent),open:!!$('#stOpen')&&/Open a file/.test($('#stOpen').textContent)}));
 await p.evaluate(()=>startClose());
 await p.evaluate(()=>actRun('Open recent')); await p.waitForTimeout(150);
 const or=await p.evaluate(()=>[...document.querySelectorAll('#ctxMenu:not([hidden]) [data-ci]')].map(x=>x.textContent)); await p.keyboard.press('Escape');
 ok(ah.rows.join()==='Night drive,Paper boats,Third one'&&or.join()===ah.rows.join()&&ah.open,'app: Home and File › Open recent show the same names, plus Open a file… '+JSON.stringify({home:ah.rows,recent:or}));
 const lb=await p.evaluate(()=>{ openLibrary('songs'); const r={names:[...document.querySelectorAll('#libList .lib-name b')].map(x=>x.textContent),ren:document.querySelectorAll('#libList [data-lren]').length,file:!!document.querySelector('#libList [data-lfile]')}; return r; });
 ok(lb.names.join()===ah.rows.join()&&lb.ren===0&&lb.file,'the Library\'s Songs are the same files (Open, no browser-only Rename/Delete), with Open a file… '+JSON.stringify(lb));
 await p.evaluate(()=>{ document.querySelector('#libList [data-lopen]').click(); }); await p.waitForTimeout(150);
 ok(await p.evaluate(p=>{ const o=__nlog.filter(x=>x[0]==='st_song_open').pop(); return !!o&&o[1].path===p&&$('#libModal').hidden; },F('Night drive')),'Open in the Library opens that file');
 // a new save: the Library and Home show it at once, even if the app's reply has no list
 await p.evaluate(()=>{ NATIVE.recent=[]; NATIVE.songFile=''; }); /* a first run: nothing saved yet */
 const e0=await p.evaluate(()=>{ openLibrary('songs'); return $('#libList').textContent; });
 await p.evaluate(f=>{ S.project={id:null,name:'Fresh tune'}; NATIVE.pendingSave=songStateJSON(); __fire('st_song_saved',{ok:true,path:f,name:'Fresh tune'}); },F('Fresh tune')); await p.waitForTimeout(200);
 const e1=await p.evaluate(()=>({lib:[...document.querySelectorAll('#libList .lib-name b')].map(x=>x.textContent),recent:actRecent().map(x=>x[0])}));
 ok(/No saved songs yet\. Use File › Save\./.test(e0)&&e1.lib.join()==='Fresh tune'&&e1.recent.join()==='Fresh tune','the Library was empty ("Use File › Save") and lists the song once it is saved '+JSON.stringify({e0:e0.slice(0,60),e1}));
 await p.evaluate(()=>{ closeModals(); homeShow(); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>{ const r=document.querySelector('#stSongs .st-rec'); return !!r&&r.getAttribute('aria-current')==='true'&&/open now/.test(r.textContent); }),'Home marks the file you have open');
 await p.close();
 ok(!errs.length,'no page errors '+errs.join(' | '));
 console.log(fails.length?fails.length+' failed':'all passed'); await b.close(); process.exit(fails.length?1:0); })();
