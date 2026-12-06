// data/schemas.json as embedded in the page (id "schemas"): every chord code reads through the app's own chordOf with a real quality
// (an unknown quality would silently play as a major chord), the bass of every slash code is where the record says it is,
// builder-ready records hold one chord per bar, half-bar records hold none, and no record carries melody notes outside ghost.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message));
 const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const r=await p.evaluate(()=>{ const d=libJSON('schemas'); if(!d) return {missing:true};
  const bad=[], seen=new Set(); let n=0, slash=0, bars=0;
  const chk=(code,where)=>{ n++; const m=/^(\d|1[01]):([A-Za-z0-9]+)(?:\/(\d|1[01]))?$/.exec(code); if(!m||!QUAL[m[2]]){ bad.push(where+' '+code+' (unknown quality or shape)'); return; }
   const c=chordOf(code); if(c.code!==code||!c.pcs||!c.pcs.length||!c.sym){ bad.push(where+' '+code+' (chordOf gave '+JSON.stringify(c)+')'); return; }
   if(m[3]!==undefined){ slash++; if(!/\//.test(c.sym)) bad.push(where+' '+code+' slash bass not shown: '+c.sym); } };
  d.schemas.forEach(s=>{ if(seen.has(s.id)) bad.push('duplicate '+s.id); seen.add(s.id); bars+=s.bars;
   if(s.needsHalfBar){ if(s.prog.length) bad.push(s.id+': half-bar record has prog'); (s.halfBarProg||[]).forEach((bar,i)=>bar.forEach(c=>chk(c,s.id+' bar '+(i+1)))); }
   else { if(s.prog.length!==s.bars) bad.push(s.id+': prog length != bars'); s.prog.forEach((c,i)=>chk(c,s.id+' bar '+(i+1))); }
   (s.variants||[]).forEach(v=>{ if(v.id.indexOf(s.id+'.')!==0) bad.push('variant id '+v.id); v.prog.forEach((c,i)=>chk(c,v.id+' '+(i+1))); });
   if(s.minorReading) s.minorReading.forEach((c,i)=>chk(c,s.id+' minor '+(i+1)));
   ['line','ghost'].forEach(k=>{ if(s[k]&&s[k].length!==s.bars) bad.push(s.id+': '+k+' length'); });
   Object.keys(s).forEach(k=>{ if(/melody|notes|degrees/.test(k)) bad.push(s.id+': key '+k+' (melody degrees belong in ghost)'); }); });
  return {n, slash, count:d.schemas.length, halfBar:d.schemas.filter(s=>s.needsHalfBar).map(s=>s.id), bad, bars}; });
 ok(!r.missing,'the page embeds a block with id "schemas" (tools/embed_data.py, entry "schemas": "schemas.json")');
 if(!r.missing){
  ok(r.count===49,'49 records: 26 pop and jazz, 23 galant ('+r.count+')');
  ok(r.bad.length===0,'every one of '+r.n+' chord codes reads through chordOf with a real quality ('+r.slash+' slash codes show their bass)'+(r.bad.length?': '+r.bad.slice(0,5).join(' | '):''));
  ok(JSON.stringify(r.halfBar)==='["blues-jazz"]','only blues-jazz needs half bars, so only it is kept out of the builder: '+JSON.stringify(r.halfBar));
 }
 ok(!errs.length,'no page errors '+errs.join(' | '));
 await b.close(); process.exit(fails.length||errs.length?1:0); })();
