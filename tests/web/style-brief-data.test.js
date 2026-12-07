// data/style-briefs.json as embedded in the page (id "styleBriefs"), stage K: the one card "hazy-slow".
// Data half of the plan's `style-brief` test (the briefBuild half waits for C3): codes read through the app's own chordOf, progressions
// are D3 ids that build one chord per bar, every chord in a listed progression is in the pool, every number and chord line carries a hint mark,
// no stored statistic, no song title or artist name from the app's own data, no banned word, and "ways to break the style" are text only.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message));
 const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const r=await p.evaluate(()=>{
  const d=libJSON('styleBriefs'); if(!d) return {missing:true};
  const sch=libJSON('schemas'), lib=libJSON('styleLibrary'), cat=libJSON('styleCatalog'), prog=libJSON('styleProgressions');
  const out={cards:d.cards.map(c=>c.id), bad:[], notes:[]}; const bad=out.bad;
  const c=d.cards.find(x=>x.id==='hazy-slow'); out.has=!!c; if(!c) return out;
  const S={}; (sch&&sch.schemas||[]).forEach(s=>S[s.id]=s);
  const code=(x,w)=>{ const m=/^(\d|1[01]):([A-Za-z0-9]+)(?:\/(\d|1[01]))?$/.exec(x); if(!m||!QUAL[m[2]]){ bad.push(w+' '+x+' (unknown quality or shape)'); return false; } const ch=chordOf(x); if(ch.code!==x||!ch.pcs||!ch.pcs.length){ bad.push(w+' '+x+' chordOf gave '+JSON.stringify(ch)); return false; } return true; };
  const pool=[].concat(c.pool.core,c.pool.colour,c.pool.rare); pool.forEach((x,i)=>code(x,'pool'+i));
  if(new Set(pool).size!==pool.length) bad.push('a chord is listed twice in the pool');
  // progressions: D3 ids, builder-ready, every chord in the pool
  c.progressions.forEach(pr=>{ const s=S[pr.id]; if(!s){ bad.push('progression '+pr.id+' is not in schemas'); return; }
   if(s.needsHalfBar) bad.push(pr.id+' needs half bars'); if(s.prog.length!==s.bars) bad.push(pr.id+' prog length != bars');
   s.prog.forEach(x=>{ if(pool.indexOf(x)<0) bad.push(pr.id+' uses '+x+' which is not in the pool'); }); });
  out.nProg=c.progressions.length;
  // modes are MODES ids, colour offsets are 0-11
  c.modes.forEach(m=>{ if(!MODES[m.mode]) bad.push('mode '+m.mode); m.colour.forEach(o=>{ if(!(o>=0&&o<12)) bad.push('colour offset '+o); }); });
  // hint marks: every numeric or chord line is INFERENCE or VERIFY and graded low
  const hintBlocks=[['feel',c.feel],['pool',c.pool],['harmonicRhythm',c.harmonicRhythm],['layers',c.layers],['melodyHabits',c.melodyHabits]].concat(c.modes.map(m=>['mode '+m.mode,m]),c.progressions.map(x=>['prog '+x.id,x]),c.forms.map(f=>['form '+f.name,f]));
  hintBlocks.forEach(([n,o])=>{ if(['INFERENCE','VERIFY'].indexOf(o.prov)<0||o.c!=='low') bad.push(n+' is not marked as a hint (prov '+o.prov+', c '+o.c+')'); });
  // felt and grid stored apart; grid unknown stays null
  if(!(c.feel.felt.length===2&&c.feel.felt[0]<c.feel.felt[1])) bad.push('felt range'); if(c.feel.grid!==null) bad.push('grid must stay null until a grid tempo is known');
  // no stored statistics: no counting keys, and no digit inside any sentence
  const walk=(o,fn,path)=>{ if(Array.isArray(o)) o.forEach((v,i)=>walk(v,fn,path+'['+i+']')); else if(o&&typeof o==='object') Object.keys(o).forEach(k=>{ fn(k,o[k],path+'.'+k); walk(o[k],fn,path+'.'+k); }); };
  walk(c,(k,v,pa)=>{ if(/^(n|count|songs|songsAnalysed|share|modeShare|mMajor|mMinor|stats|bpmRange)$/.test(k)) bad.push('stored statistic key '+pa); if(/^(say|change|effect)$/.test(k)&&typeof v==='string'&&/\d/.test(v)) bad.push('digit in sentence '+pa); });
  c.evidence.forEach((e,i)=>{ if(/\d/.test(e.say)) bad.push('digit in evidence '+i); });
  // break-the-style entries are text only
  c.breakIt.forEach(x=>{ const ks=Object.keys(x).sort().join(','); if(ks!=='change,effect,id') bad.push('breakIt keys '+ks); if(x.id.indexOf('hazy-slow.')!==0) bad.push('breakIt id '+x.id); });
  out.nBreak=c.breakIt.length;
  // profile mapping as G1 says, and byProfile only names cards that exist
  if(JSON.stringify(c.profiles)!=='["lana-uv","lana-honeymoon"]') bad.push('profiles '+JSON.stringify(c.profiles));
  if(JSON.stringify(c.builtIn)!=='["sadcore"]') bad.push('builtIn '+JSON.stringify(c.builtIn));
  if(JSON.stringify(c.records)!=='["dream_pop","sadcore_slowcore"]') bad.push('records '+JSON.stringify(c.records));
  Object.keys(d.byProfile).forEach(k=>{ if((c.profiles.indexOf(k)<0&&c.builtIn.indexOf(k)<0)) bad.push('byProfile key '+k); d.byProfile[k].forEach(id=>{ if(!out.cards.includes(id)) bad.push('byProfile '+k+' names a card that is not in this file: '+id); }); if(d.byProfile[k][0]!=='hazy-slow') bad.push('byProfile '+k+' primary card'); });
  [].concat(c.profiles,c.builtIn).forEach(k=>{ if(!d.byProfile[k]) bad.push('byProfile lacks '+k); });
  // sources named by evidence and production all exist
  const srcIds=[]; c.production.concat(c.evidence).forEach(x=>x.src.forEach(s=>{ srcIds.push(s); if(!d.sources[s]) bad.push('source '+s+' missing'); }));
  // text: banned words, song titles, album titles and artist names from the app's own data (ids, sources and urls are not prose)
  const prose=[]; walk(c,(k,v)=>{ if(typeof v==='string'&&!/^(id|prov|c|stage|kind|mode|weight|likelihood|src|records|profiles|builtIn|grooves|checks)$/.test(k)&&!/^[a-z0-9]+(-[a-z0-9.]+)*$/.test(v)&&!/^\d:/.test(v)) prose.push(v); },'');
  prose.push(d.about);
  const bannedRe=/\b(wrong|error|mistake|should)\b/i; prose.forEach(s=>{ if(bannedRe.test(s)) bad.push('banned word in: '+s.slice(0,50)); });
  const titles=new Set(), artists=new Set();
  ((lib&&lib.profiles)||[]).forEach(pf=>{ (pf.tags||[]).forEach(t=>artists.add(t)); (pf.songsAnalysed||[]).forEach(s=>{ titles.add(s.song); if(s.album) titles.add(s.album); }); });
  if(cat){ Object.keys(cat.artists||{}).forEach(a=>{ artists.add(a); (cat.artists[a].albums||[]).forEach(al=>{ titles.add(al.album); (al.songs||[]).forEach(s=>titles.add(s.title)); }); }); }
  if(prog){ Object.values(prog.profiles||{}).forEach(a=>a.forEach(s=>titles.add(s.song))); Object.values(prog.existingStyles||{}).forEach(a=>a.forEach(s=>{ titles.add(s.song); if(s.artist) artists.add(s.artist); })); }
  const low=prose.join('\n').toLowerCase(); const hits=[];
  titles.forEach(t=>{ if(!t||t.length<9&&t.indexOf(' ')<0) return; if(t.trim().split(/\s+/).length<2&&t.length<9) return; const re=new RegExp('(^|[^a-z])'+t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z]|$)'); if(re.test(low)) hits.push(t); });
  artists.forEach(a=>{ if(a&&a.length>=5){ const re=new RegExp('(^|[^a-z])'+a.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z]|$)'); if(re.test(low)) hits.push('artist: '+a); } });
  if(hits.length) bad.push('titles or artist names in the prose: '+hits.slice(0,5).join(' | '));
  out.nTitles=titles.size; out.nArtists=artists.size; out.nProse=prose.length;
  return out; });
 ok(!r.missing,'the page embeds a block with id "styleBriefs" (tools/embed_data.py, entry "styleBriefs": "style-briefs.json")');
 if(!r.missing){
  ok(JSON.stringify(r.cards)==='["hazy-slow"]','stage K ships exactly one card, hazy-slow: '+JSON.stringify(r.cards));
  ok(r.bad.length===0,'card checks: codes read through chordOf, '+r.nProg+' progressions are D3 ids built one chord per bar and sit inside the pool, hint marks on every number and chord line, no stored statistic, '+r.nBreak+' break-the-style entries are text only, profile mapping as G1, no banned word, none of '+r.nTitles+' song and album titles or '+r.nArtists+' artist names in '+r.nProse+' prose strings'+(r.bad.length?': '+r.bad.slice(0,6).join(' | '):''));
 }
 ok(!errs.length,'no page errors '+errs.join(' | '));
 await b.close(); process.exit(fails.length||errs.length?1:0); })();
