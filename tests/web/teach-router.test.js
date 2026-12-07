// Teacher router (asset C11, plan 4.5): "Show me" opens the right tool on the right block and changes nothing in the song.
// route.go and route.back are registered actions that are not accepts: the saved song, the undo list and the record stay as they
// were. A tool nobody has built yet says so and does nothing. A tool's owner can register its own landing. Off in a Render song.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:800}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 const snap=()=>p.evaluate(()=>{ const d=projectData(); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; });
 const r0=await p.evaluate(()=>{ S.demo=false; blankSong(); return {on:teachOn(), go:teachAct('route.go',{tool:'chords',si:0})}; });
 ok(r0.on===false&&r0.go===false,'in an ordinary song the router does nothing');
 const reg=await p.evaluate(()=>['route.go','route.back'].map(id=>{ const e=TEACH_ACTS.find(x=>x.id===id); return !!e&&e.accept===false&&typeof e.run==='function'&&typeof e.demo==='function'; }));
 ok(reg.every(Boolean),'route.go and route.back are registered, with a demo, and are not accepts');
 const pre=await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); const r=teachAct('route.go',{tool:'structure',si:0}), open=!document.getElementById('tchPlan').hidden; teachPlanClose(); return {r,open}; });
 ok(pre.r===true&&pre.open,'before a layout is chosen, the structure route opens the planner');
 await p.evaluate(()=>{ teachAct('planner.commit',{form:'one-block'}); selectSection(0); const N=laneRegions().D.slice(); ['0:min','10:maj','8:maj','10:maj'].forEach((c,i)=>N[i]=c); setBlockChords(N,'x'); H.quietUntil=0; histCheck(true); shellDock('roll'); setLayer('melody'); });
 const s0=await snap();
 const a=await p.evaluate(()=>{ const r=teachAct('route.go',{tool:'chords',si:0}); return {r,layer:S.editLayer,pulse:document.querySelectorAll('.tf-rt-pulse').length===1 /* the chord lane, or the chord tool's own landing once that module (C5) has registered it */,toast:!document.getElementById('toast').hidden&&!!document.querySelector('#toast .toast-act')}; });
 ok(a.r===true&&a.layer==='chords','Show me for chords opens the chord lane on the block');
 ok(a.pulse,'the place is ringed for a moment'); ok(a.toast,'"Back to where I was" is offered');
 ok(await snap()===s0,'the route changed nothing: same song, same undo list, same record');
 const bk=await p.evaluate(()=>{ const r=teachAct('route.back',{}); return {r,layer:S.editLayer,again:teachAct('route.back',{})}; });
 ok(bk.r===true&&bk.layer==='melody'&&bk.again===false,'Back returns to where the player was, once'); ok(await snap()===s0,'going back changed nothing either');
 const st=await p.evaluate(()=>{ const r=teachAct('route.go',{tool:'structure',si:0}); return {r,plan:document.getElementById('tchPlan').hidden,pulse:!!document.querySelector('#timeline .tf-rt-pulse')||document.getElementById('timeline').classList.contains('tf-rt-pulse')}; });
 ok(st.r===true&&st.plan&&st.pulse,'once a layout is chosen, the structure route points at the block on the timeline');
 const un=await p.evaluate(()=>({pack:teachAct('route.go',{tool:'pack',si:0}),none:teachAct('route.go',{}),far:teachAct('route.go',{tool:'chords',si:99})&&S.sel===0}));
 ok(un.pack===false&&un.none===false,'a tool that is not built yet, or no tool, routes nowhere'); ok(un.far===true,'a block that does not exist falls back to the selected one');
 const cu=await p.evaluate(()=>{ let got=null; tfRouteReg('zz',(si,focus,rest)=>{ got=[si,focus&&focus.a,rest]; return document.getElementById('cLane'); }); const r=teachAct('route.go',{tool:'zz:abc',si:0,focus:{a:1}}); delete TF_ROUTE.map.zz; return {r,got}; });
 ok(cu.r===true&&JSON.stringify(cu.got)==='[0,1,"abc"]','a tool\'s owner can register its own landing, and gets the block, the focus and the rest of the key');
 const busy=await p.evaluate(()=>{ LIVE.rec=true; const r=teachAct('route.go',{tool:'chords',si:0}); LIVE.rec=false; return r; }); ok(busy===false,'no route while recording');
 ok(await snap()===s0,'after every route in this test the song, the undo list and the record are as they were');
 const src=await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C11'), j=t.indexOf('TEACH:END C11'); return i>0&&j>i?t.slice(i,j):''; });
 ok(src.length>500&&!/Math\.random|prand\(|teachCommit\(/.test(src),'the router block calls no chance and no commit');
 ok(errs.length===0,'no page errors: '+JSON.stringify(errs.slice(0,3))); await b.close(); process.exit(fails.length||errs.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
