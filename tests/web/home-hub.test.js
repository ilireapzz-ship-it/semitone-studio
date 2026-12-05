// 5 Dec (menus phase 3): Home is only for your songs. The area cards it used to have (Song, Orchestral, Mix, Words, Record, the five
// Classroom rooms, Pitch pack, Review, Degree, a game, Export) are gone, and each of those areas opens in one go from the menu bar instead.
// Home keeps Back to your song, New song, Your songs, Kept for you and one Keep learning card, and fits every window size and theme.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 await p.evaluate(()=>{ S.demo=false; });
 const sig=()=>p.evaluate(()=>JSON.stringify([S.song.sections.map(x=>[x.name,x.bars]),S.bpm,S.key,S.style.id]));
 const s0=await sig();
 await p.click('#hdLogo'); await p.waitForTimeout(300);
 const h=await p.evaluate(()=>{ const v=$('#startView'), kids=[...v.children].map(x=>x.className.split(' ')[0]); return {open:!v.hidden,back:($('#stKeep')||{}).textContent,nw:!!$('#hmNew'),save:!!$('#hmSave'),songs:[...v.querySelectorAll('.label')].some(x=>x.textContent==='Your songs'),order:kids,cards:v.querySelectorAll('[data-area]').length,learn:v.querySelectorAll('.st-learn').length}; });
 ok(h.open&&/^Back to /.test(h.back)&&h.nw&&!h.save&&h.songs,'Home has Back to your song, New song and Your songs (no Save) '+JSON.stringify({back:h.back,songs:h.songs}));
 ok(h.cards===0&&h.order.join()==='st-top,st-hero,st-cols'&&h.learn===1,'no area cards: the hero, then your songs and one Keep learning card '+JSON.stringify(h.order));
 const views=['compose','learn','time','read','play','orch','ear'];
 const shown=()=>p.evaluate(v=>v.filter(k=>!$('#view-'+k).hidden),views);
 const pane=id=>p.evaluate(id=>{ const x=document.querySelector(`.dock-pane[data-pane="${id}"]`); return !!x&&!x.hidden&&x.offsetParent!==null; },id);
 const shut=()=>p.evaluate(()=>{ ['pitchView','reviewView','degreeView','recipePop','dxModal','exModal'].forEach(i=>{ const x=$('#'+i); if(x) x.hidden=true; }); });
 // where each old card went: the menu bar item that opens the same area
 const MENU={song:'Write',orch:'Orchestral',mix:'Mix',words:'Words',record:'Record an audio take',learn:'Learn the maths',time:'Time & rhythm',read:'Read music',play:'Play along',ear:'Ear training',pitch:'Pitch pack',review:'Review the song',degree:'Your degree',game:'Play a game',export:'Export…'};
 const CHECK={
  song:async()=>(await shown()).join()==='compose'&&await p.evaluate(()=>HEAD.lens==='write'),
  orch:async()=>(await shown()).join()==='orch'&&await p.evaluate(()=>location.hash==='#orch'),
  mix:async()=>(await shown()).join()==='compose'&&await p.evaluate(()=>HEAD.lens==='mix'),
  words:async()=>(await shown()).join()==='compose'&&await pane('lyrics'),
  record:async()=>(await shown()).join()==='compose'&&await pane('record'),
  pitch:()=>p.evaluate(()=>!$('#pitchView').hidden),
  review:()=>p.evaluate(()=>!$('#reviewView').hidden),
  degree:()=>p.evaluate(()=>!$('#degreeView').hidden),
  game:()=>p.evaluate(()=>!$('#recipePop').hidden&&!!document.querySelector('#recipePop [data-game]')),
  export:()=>p.evaluate(()=>!$('#exModal').hidden&&XW.tab==='audio') };
 for(const a of ['learn','time','read','play','ear']) CHECK[a]=async()=>{ const v=await shown(); return v.join()===a&&await p.evaluate(()=>!$('#classNav').hidden); };
 for(const a of [...Object.keys(MENU),'song']){ await shut(); await p.evaluate(()=>homeShow()); await p.waitForTimeout(120); await p.evaluate(l=>{ startClose(); actRun(l); },MENU[a]); await p.waitForTimeout(350); const r=await CHECK[a]();
  ok(r,`"${a}" (Home's old card) opens from the menu bar: ${MENU[a]} (${(await shown()).join()}${a==='mix'||a==='song'?' lens '+await p.evaluate(()=>HEAD.lens):''})`); }
 await shut(); await p.evaluate(()=>{ location.hash='#compose'; lensShow('write'); }); await p.waitForTimeout(200);
 ok(await sig()===s0,'opening Home and the areas changes nothing in the song');
 // the new-song start page: recipe, Start the song, Start blank, Surprise me, Or start from (no game), no cards
 await p.evaluate(()=>{ homeShow(); }); await p.waitForTimeout(100); await p.click('#hmNew'); await p.waitForTimeout(300);
 const st=await p.evaluate(()=>({open:!$('#startView').hidden,home:!!document.querySelector('.st-home'),cards:document.querySelectorAll('#startView [data-area]').length,go:['stKeep','stBlank','stSurprise'].every(i=>!!$('#'+i)),from:[...document.querySelectorAll('.st-from [data-st]')].map(x=>x.dataset.st),songs:!!$('#stSongs')}));
 ok(st.open&&!st.home&&!st.cards&&st.go&&st.from.join()==='hum,keys,lyric,bring,loop'&&st.songs,'the new-song start page: Start the song, Start blank, Surprise me, Or start from, and your songs '+JSON.stringify(st));
 await p.evaluate(()=>{ startClose(); histUndo(); }); await p.waitForTimeout(200);
 // window sizes from space.test.js, a phone, and every theme: nothing wider than the window
 const fit=async(w,hh)=>{ await p.setViewportSize({width:w,height:hh}); await p.evaluate(()=>homeShow()); await p.waitForTimeout(150); return p.evaluate(w=>{ const v=$('#startView'), els=[...v.querySelectorAll('.st-rec,.st-learn,#stKeep,#hmNew,.pg-back')].map(x=>x.getBoundingClientRect()); return {inside:els.every(c=>c.left>=0&&c.right<=w+.5),scroll:v.scrollWidth<=v.clientWidth+1,n:els.length}; },w); };
 for(const [w,hh] of [[1440,900],[1280,800],[1024,680],[900,600],[390,800]]){ const f=await fit(w,hh); ok(f.inside&&f.scroll&&f.n>=4,`${w}×${hh}: Home fits the window ${JSON.stringify(f)}`); }
 await p.setViewportSize({width:1440,height:900});
 const themes=await p.evaluate(()=>[...new Set(($('#stThemes').textContent.match(/data-theme="([^"]+)"/g)||[]).map(x=>x.slice(12,-1)))]);
 for(const t of themes){ const c=await p.evaluate(t=>{ themeUse(t,false); homeShow(); const x=document.querySelector('#startView .st-learn'), bg=getComputedStyle(x).backgroundColor, fg=getComputedStyle(x.querySelector('h4')).color, tab=getComputedStyle(document.querySelector('[data-sttab][aria-selected="true"]')); return {bg,fg,tab:[tab.color,tab.backgroundColor]}; },t).catch(e=>({err:e.message}));
  ok(!c.err&&c.fg!==c.bg&&c.tab[0]!==c.tab[1],`theme ${t}: Home takes its colours ${JSON.stringify(c)}`); }
 await p.evaluate(()=>startClose());
 ok(!errs.length,'no page errors '+errs.join(' | '));
 console.log(fails.length?fails.length+' failed':'all passed'); await b.close(); process.exit(fails.length?1:0); })();
