// Teacher mode and the coach's own pages (asset C1; role 8's return of 7 Dec 2026; lead's rulings 13 and 14).
// In a Teacher song an artist, an album or a producer is only ever the player's own tag. The coach's lead label and the Review
// page credit advice to one of the four layers, never to a name; there is no producer voice, no "change the producer" panel,
// no line about catalogue norms and no "fix first" heading; the "Review the whole song" card stays out of the feed until the
// flow reaches the review step. An ordinary song made from the same tags reads exactly as it did before.
// Every name this test looks for is read from the page's own data; none is typed here.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:800}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1800);
 // the tags and the names, from the tag library
 const T=await p.evaluate(()=>{ const E=TL.d.artistEras, artist=Object.keys(E).find(k=>k!=='about'&&JSON.stringify(E[k]).indexOf('lana-uv')>=0), prod=TL.d.producers[0].tags[0];
   const names=new Set(); Object.keys(E).forEach(k=>{ if(k!=='about') names.add(k); }); TL.d.profiles.forEach(x=>(x.tags||[]).forEach(t=>names.add(t))); TL.d.producers.forEach(x=>(x.tags||[]).forEach(t=>names.add(t)));
   window.__names=[...names].filter(n=>n&&n.length>=4); window.__pick=['artist:'+artist,'lana:lana-uv','producer:'+prod];
   window.__texts=()=>{ const out={lead:CO.d.rules.map(R=>coachLead(R.id)), base:CO.d.rules.map(R=>TEACH.base.coachLead(R.id)), review:{}, cards:sessGather().map(c=>String(c.t)), acts:sessGather().map(c=>String(c.act||''))};
     ['teacher','cowriter','critic','producer'].forEach(v=>{ reviewShow(v); const el=document.getElementById('reviewView'); out.review[v]={text:el.innerText, voice:CO.voice, head:(el.querySelector('.rv-top .label')||{}).textContent, prodBtn:el.querySelectorAll('[data-rvv="producer"]').length, prodPanel:el.querySelectorAll('.rv-pr').length, note:(el.querySelector('.rv-note')||{}).textContent, rows:[...el.querySelectorAll('.rv-w')].map(r=>r.innerText.replace(/\s+/g,' ').trim())}; });
     document.getElementById('reviewView').hidden=true; CO.voice='teacher'; return out; };
   window.__write=()=>{ selectSection(0); const N=laneRegions().D.slice(); ['0:min','10:maj','8:maj','10:maj'].forEach((c,i)=>{ if(i<N.length) N[i]=c; }); setBlockChords(N,'typed'); const m=matOfSel(); m.melody=[{start:0,m:60,dur:1,vel:.9},{start:1,m:63,dur:1,vel:.9},{start:2,m:67,dur:2,vel:.9}]; S.lyrics[0]='one plain line for the test\nand a second plain line'; invalidateViews(); H.quietUntil=0; histCheck(true); };
   return {artist:!!artist, prod:!!prod, n:window.__names.length}; });
 ok(T.artist&&T.prod&&T.n>20,'the tag library gives an artist with eras, a producer and '+T.n+' names to look for');
 const hasName=`(s=>window.__names.filter(n=>String(s).indexOf(n)>=0))`;
 // an ordinary song from the same tags: the old words, exactly
 const R=await p.evaluate(`(()=>{ const names=${hasName}; S.demo=false; const r=tagResolve(__pick,{}); S.seed=99; S.structure='radio'; loadStyle(r.st,false); S.tags=__pick.slice(); const t=__texts(); return {same:JSON.stringify(t.lead)===JSON.stringify(t.base), named:t.lead.filter(x=>names(x).length).length, head:t.review.teacher.head, panel:t.review.teacher.prodPanel, btn:t.review.teacher.prodBtn, voice:t.review.producer.voice, cat:/norms from the catalog/.test(t.review.teacher.text), note:/not that something is wrong/.test(t.review.teacher.note||''), card:t.acts.includes('Review'), style:S.style.name}; })()`);
 ok(R.same&&R.named>0,'ordinary song: the lead label is the app\'s own, and '+R.named+' rules are credited by name, as before');
 ok(/fix first/i.test(R.head||'')&&R.panel===3&&R.btn===1&&R.cat&&R.note,'ordinary song: the Review page keeps its heading, the three-producer panel, the producer voice and its footnote');
 ok(R.card,'ordinary song: the "Review the whole song" card is in the feed');
 // a Teacher song from the same tags
 const check=async(label,pick)=>{ const t=await p.evaluate(`(pk=>{ const names=${hasName}; const pick=pk||__pick; teachAct('start.begin',{pick,choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'}); __write(); const n=H.past.length, l=TEACH.rec.log.length, s0=JSON.stringify(projectData()); const t=__texts(); H.quietUntil=0; histCheck(true);
     const allowed=['classical','style','craft','you'].map(teachLayerText), all=[...t.lead,...t.cards,...Object.values(t.review).map(v=>v.text)].join('\\n');
     return {on:teachOn(), style:S.style.name, card:S.teach.cards[0], allowed, leadOk:t.lead.every(x=>allowed.includes(x)), leads:[...new Set(t.lead)], baseNamed:t.base.filter(x=>names(x).length).length, found:names(all), styleName:all.indexOf(S.style.name)>=0&&names(S.style.name).length>0,
       heads:Object.values(t.review).map(v=>v.head), voices:Object.values(t.review).map(v=>v.voice), btn:Object.values(t.review).reduce((a,v)=>a+v.prodBtn,0), panel:Object.values(t.review).reduce((a,v)=>a+v.prodPanel,0),
       fix:/fix first/i.test(all), cat:/catalog/i.test(all), banned:(all.match(/\\b(wrong|error|mistake|should)\\b/gi)||[]), rows:t.review.teacher.rows, hasCard:t.acts.includes('Review')||t.cards.some(c=>/review the whole song/i.test(c)), ready:teachReviewReady(),
       steps:H.past.length-n, lines:TEACH.rec.log.length-l, same:s0===JSON.stringify(projectData())}; })(${pick?JSON.stringify(pick):'null'})`);
   ok(t.on&&t.leadOk,label+': every rule\'s lead label is one of the four layers: '+JSON.stringify(t.leads));
   ok(t.found.length===0&&!t.styleName,label+': no artist, album or producer name in any lead label, feed card or Review voice'+(t.found.length?' (found '+t.found.length+')':''));
   ok(t.heads.every(h=>h==='One thing worth a look first')&&!t.fix&&!t.cat&&t.banned.length===0,label+': the Review page uses the teacher\'s words: no "fix first", no catalogue line, none of the four banned words '+JSON.stringify(t.banned));
   ok(t.voices.every(v=>v!=='producer')&&t.btn===0&&t.panel===0,label+': there is no producer voice and no "change the producer" panel');
   ok(t.rows.some(r=>r.indexOf(t.allowed[1])>=0),label+': the style layer of the weighing is credited to the card: '+JSON.stringify(t.rows.map(r=>r.slice(0,60))));
   ok(!t.hasCard&&t.ready===false,label+': the "Review the whole song" card is not in the feed before the review step');
   ok(t.steps===0&&t.lines===0&&t.same,label+': opening the Review page changes nothing in the song, the undo list or the record');
   return t; };
 const t1=await check('artist, era and producer tags');
 ok(t1.baseNamed>0,'(the same song would have named its tags in '+t1.baseNamed+' lead labels without the Teacher wording, so the check above is a real one)');
 await check('genre tag only',['genre:sadcore']);
 // leaving for an ordinary song puts the old words back
 const back=await p.evaluate(()=>{ blankSong(); H.quietUntil=0; histCheck(true); reviewShow('teacher'); const el=document.getElementById('reviewView'), r={on:teachOn(), head:(el.querySelector('.rv-top .label')||{}).textContent, panel:el.querySelectorAll('.rv-pr').length}; el.hidden=true; return r; });
 ok(!back.on&&/fix first/i.test(back.head||'')&&back.panel===3,'after leaving for an ordinary song the Review page reads as before');
 ok(!errs.length,'no page errors '+errs.join(' | ')); await b.close(); console.log(fails.length?fails.length+' failed':'all passed'); process.exit(fails.length||errs.length?1:0); })();
