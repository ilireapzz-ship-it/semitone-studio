// Teacher detectors (asset C9, stage K; plan 4.6, 4.7; G1 1.2): schema-recognised and section-ending.
// What is checked: an ordinary song gets nothing; an empty block gives null from both; 50 hand-built blocks (true cases, near-misses,
// and blocks where home is not clear) each give the answer written beside them; every notice follows the voice guide (what I noticed,
// why it matters, what you could try; length limits; no banned word; a layer label; a lesson and a tool that exist in stage K); the
// same block gives the same answer twice and uses no randomness; measuring changes nothing in the song, the undo list or the record;
// the coach's own weighing can quiet a rule per style; the pop-up shows for a named progression and not for a plain description of
// an ending; and the golden gate over every catalogue song (data/progressions.json): no wrong naming at all, and no rule raises a
// pop-up that is not a correct naming on more than the coach's own threshold (25%) of a style's songs.
const {chromium}=require('playwright'), fs=require('fs'), path=require('path'); const HTML=process.env.SEMITONE_HTML||path.resolve(__dirname,'../../web/semitone-studio.html'), url='file://'+HTML;
// catalogue numerals -> chord codes, relative to the section's own key and mode (the same reading tools/build_style_matrices.py uses)
function catSide(){ const SCALE={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],phrygian:[0,1,3,5,7,8,10],lydian:[0,2,4,6,7,9,11]}, DEG={i:0,ii:1,iii:2,iv:3,v:4,vi:5,vii:6}, MAJ=SCALE.major;
  const modeOf=(label,key)=>{ const m=/\(([^)]*)\)/.exec(label), k=String(m?m[1]:String(key||'').split('/')[0]).toLowerCase(); return /dorian/.test(k)?'dorian':/mixolydian/.test(k)?'mixolydian':/phrygian/.test(k)?'phrygian':/lydian/.test(k)?'lydian':/minor|aeolian|harmonic/.test(k)?'minor':'major'; };
  const code=(tok,mode)=>{ const m=/^(b|#)?(vii|vi|iv|v|iii|ii|i)$/i.exec(tok); if(!m) return null; const d=DEG[m[2].toLowerCase()], sc=SCALE[mode], up=m[2]===m[2].toUpperCase(); let off, q;
    if(m[1]==='b') off=(MAJ[d]+11)%12; else if(m[1]==='#') off=(sc[d]+1)%12; else off=sc[d];
    if(up) q='maj'; else if(m[1]==='#') q='dim'; else if(!m[1]){ const th=(sc[(d+2)%7]-sc[d]+12)%12, fi=(sc[(d+4)%7]-sc[d]+12)%12; q=th===3&&fi===6?'dim':'min'; } else q='min';
    return off+':'+q; };
  const block=codes=>{ const n=codes.length, reps=n>=5?2:Math.max(2,Math.round(8/n)), out=[]; for(let r=0;r<reps;r++) codes.forEach(c=>out.push(c)); return out; };   /* every loop comes round at least twice: the kindest case for recognition */
  return {modeOf,code,block}; }
// ---- the hand-built blocks. Key C unless said. s: the progression expected (false = measured, none; null = cannot measure). e: the ending expected (null = stays silent).
const x4=(a,b)=>[a,b,a,b,a,b,a,b], AEO=['0:min','10:maj','8:maj','10:maj'];
const BLOCKS=[
 // true cases
 {n:'P1 Aeolian shuttle, twice',c:[...AEO,...AEO],s:'aeolian-shuttle',e:'open'},
 {n:'P0 the same shuttle before the player has chosen a key',noKey:true,c:[...AEO,...AEO],s:null,sw:'key-not-chosen',e:null,ew:'key-not-chosen'},
 {n:'P2 Dorian shuttle (Cm F)',c:x4('0:min','5:maj'),s:'dorian-shuttle',e:'open'},
 {n:'P3 subtonic shuttle (C B♭)',c:x4('0:maj','10:maj'),s:'subtonic-shuttle',e:'open'},
 {n:'P4 plagal vamp (C F)',c:x4('0:maj','5:maj'),s:'plagal-vamp',e:'open'},
 {n:'P5 Lydian shuttle (C D)',c:x4('0:maj','2:maj'),s:'lydian-shuttle',e:'open'},
 {n:'P6 subtonic shuttle with a minor home chord (Cm B♭)',c:x4('0:min','10:maj'),s:'subtonic-shuttle',v:'subtonic-shuttle.minor',e:'open'},
 {n:'P7 Dorian shuttle, expanded (Cm F Cm7 F)',c:['0:min','5:maj','0:m7','5:maj','0:min','5:maj','0:m7','5:maj'],s:'dorian-shuttle',v:'dorian-shuttle.expanded',e:'open'},
 {n:'P8 Aeolian shuttle with sevenths that stay in one scale (Cm7 B♭ A♭maj7 B♭)',c:['0:m7','10:maj','8:maj7','10:maj','0:m7','10:maj','8:maj7','10:maj'],s:'aeolian-shuttle',exact:false,e:'open'},
 {n:'P9 Aeolian shuttle stated once in a 4-bar block',c:AEO,s:'aeolian-shuttle',reps:1,e:'open'},
 {n:'P10 plagal vamp in a 4-bar block',c:['0:maj','5:maj','0:maj','5:maj'],s:'plagal-vamp',e:'open'},
 {n:'P11 Aeolian shuttle in A minor (Am G F G)',key:9,mode:'aeolian',c:[...AEO,...AEO],s:'aeolian-shuttle',e:'open',chords:'Am, G, F, G'},
 {n:'P12 plagal vamp stored as scale steps (I IV)',steps:[0,3,0,3,0,3,0,3],s:'plagal-vamp',e:'open'},
 {n:'P13 Dorian shuttle over 12 bars',c:[...x4('0:min','5:maj'),'0:min','5:maj','0:min','5:maj'],s:'dorian-shuttle',e:'open'},
 {n:'P14 Dorian shuttle with sevenths in one scale (Cm7 F7)',c:x4('0:m7','5:7'),s:'dorian-shuttle',exact:false,e:'open'},
 // near-misses: the name must not be given
 {n:'N1 Aeolian shuttle with the last bar changed (… A♭ G)',c:[...AEO,'0:min','10:maj','8:maj','7:maj'],s:false,e:'open'},
 {n:'N2 the shuttle rotated to start off home (B♭ A♭ B♭ Cm)',c:['10:maj','8:maj','10:maj','0:min','10:maj','8:maj','10:maj','0:min'],s:false,e:'closed'},
 {n:'N3 plagal vamp rotated (F C)',c:x4('5:maj','0:maj'),s:false,e:'closed'},
 {n:'N4 Aeolian shuttle, then four empty bars',c:[...AEO,'x','x','x','x'],s:null,sw:'partly-filled',e:null,ew:'last-bar-empty'},
 {n:'N5 one empty bar in the middle (the last chord then fills over half the sounding bars)',c:['0:min','10:maj','x','10:maj',...AEO],s:null,sw:'partly-filled',e:'open'},
 {n:'N6 a two-chord loop stated once (2 bars, C F)',c:['0:maj','5:maj'],s:false,e:'open'},
 {n:'N7 subtonic root, minor chord (C B♭m)',c:x4('0:maj','10:min'),s:false,e:'open'},
 {n:'N8 minor four chord (Cm Fm): neither Dorian nor plagal',c:x4('0:min','5:min'),s:false,e:'open'},
 {n:'N9 a sus chord on home (Csus4 F)',c:x4('0:sus4','5:maj'),s:false,e:'open'},
 {n:'N10 power chords (C5 F5)',c:x4('0:5','5:5'),s:false,e:'open'},
 {n:'N11 the four chord over a home bass (C F/C)',c:x4('0:maj','5:maj/0'),s:false,e:null,ew:'another-chord-over-home-bass'},
 {n:'N12 a seventh from outside the scale (Cm Fmaj7)',c:x4('0:min','5:maj7'),s:false,e:'open'},
 {n:'N13 blues sevenths (C7 F7): two thirds, so not one scale',c:x4('0:7','5:7'),s:false,e:'open'},
 {n:'N14 three chords (C F G F)',c:['0:maj','5:maj','7:maj','5:maj','0:maj','5:maj','7:maj','5:maj'],s:false,e:'open'},
 {n:'N15 the lament (Cm B♭ A♭ G): a stage 1 name, silent in stage K',c:['0:min','10:maj','8:maj','7:maj','0:min','10:maj','8:maj','7:maj'],s:false,e:'open'},
 {n:'N16 six bars: one and a half statements',c:[...AEO,'0:min','10:maj'],s:false,e:'open'},
 {n:'N17 major home chord under the Aeolian shuttle\'s other chords (C B♭ A♭ B♭)',c:['0:maj','10:maj','8:maj','10:maj','0:maj','10:maj','8:maj','10:maj'],s:false,e:'open'},
 {n:'N18 a shuttle centred on D in a song whose key is still C (Dm C B♭ C)',noKey:true,c:['2:min','0:maj','10:maj','0:maj','2:min','0:maj','10:maj','0:maj'],s:null,sw:'key-not-chosen',e:null,ew:'key-not-chosen'},
 {n:'N19 the same once the player has chosen the key',c:['2:min','0:maj','10:maj','0:maj','2:min','0:maj','10:maj','0:maj'],s:false,e:'closed'},
 {n:'N20 one chord throughout',c:x4('0:maj','0:maj'),s:false,e:null,ew:'one-chord-only'},
 {n:'N21 plagal vamp with a turnaround in the last bar (… C G)',c:['0:maj','5:maj','0:maj','5:maj','0:maj','5:maj','0:maj','7:maj'],s:false,e:'open'},
 {n:'N22 a flat-six seventh from outside the scale (Cm B♭ A♭7 B♭)',c:['0:min','10:maj','8:7','10:maj','0:min','10:maj','8:7','10:maj'],s:false,e:'open'},
 {n:'N23 an empty block',c:['x','x','x','x','x','x','x','x'],s:null,sw:'empty',e:null,ew:'empty'},
 {n:'N24 a slash chord inside the shuttle (Cm B♭/D A♭ B♭)',c:['0:min','10:maj/2','8:maj','10:maj','0:min','10:maj/2','8:maj','10:maj'],s:false,e:'open'},
 // endings
 {n:'E1 opens and ends on home (C F G C)',c:['0:maj','5:maj','7:maj','0:maj','0:maj','5:maj','7:maj','0:maj'],s:false,e:'closed'},
 {n:'E2 minor, opens and ends on home (Cm Fm G Cm)',c:['0:min','5:min','7:maj','0:min'],s:false,e:'closed'},
 {n:'E3 home reached from its dominant (F G C)',c:['5:maj','7:maj','0:maj','5:maj','7:maj','0:maj'],s:false,e:'closed'},
 {n:'E4 opens on the dominant (G C G C): could be home and its four chord',c:x4('7:maj','0:maj'),s:false,e:'closed'},
 {n:'E5 Am F C G with no key chosen and no block opening on home',noKey:true,c:['9:min','5:maj','0:maj','7:maj','9:min','5:maj','0:maj','7:maj'],s:null,sw:'key-not-chosen',e:null,ew:'key-not-chosen'},
 {n:'E6 the same once the player has chosen the key',c:['9:min','5:maj','0:maj','7:maj','9:min','5:maj','0:maj','7:maj'],s:false,e:'open'},
 {n:'E7 C G Am F',c:['0:maj','7:maj','9:min','5:maj','0:maj','7:maj','9:min','5:maj'],s:false,e:'open'},
 {n:'E8 ends on the relative key\'s home chord (C F G Am)',c:['0:maj','5:maj','7:maj','9:min','0:maj','5:maj','7:maj','9:min'],s:false,e:'open'},
 {n:'E9 the last chord fills most of the block (C G G G)',c:['0:maj','7:maj','7:maj','7:maj','0:maj','7:maj','7:maj','7:maj'],s:false,e:'open'},
 {n:'E10 opens on the relative key\'s home chord (Am F G C)',c:['9:min','5:maj','7:maj','0:maj','9:min','5:maj','7:maj','0:maj'],s:false,e:'closed'},
 {n:'E11 home chord on another bass note at the end (C F G C/E)',c:['0:maj','5:maj','7:maj','0:maj/4'],s:false,e:null,ew:'home-chord-on-another-bass'},
 {n:'E12 a dominant seventh on home at the end (C F G C7)',c:['0:maj','5:maj','7:maj','0:7'],s:false,e:null,ew:'seventh-on-home'},
 {n:'E13 last bar empty (C F G –)',c:['0:maj','5:maj','7:maj','x'],s:null,sw:'partly-filled',e:null,ew:'last-bar-empty'},
 {n:'E14 reached from the dominant, but the relative key\'s home chord is in the block (F Am G C)',c:['5:maj','9:min','7:maj','0:maj','5:maj','9:min','7:maj','0:maj'],s:false,e:'closed'},
 {n:'E15 a seventh or sixth on home that does not lean on (C F G Cmaj7)',c:['0:maj','5:maj','7:maj','0:maj7'],s:false,e:'closed'},
 {n:'E16 minor, ends on the five chord (Cm A♭ Fm G)',c:['0:min','8:maj','5:min','7:maj','0:min','8:maj','5:min','7:maj'],s:false,e:'open'},
];
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} window.__rnd=0; const R0=Math.random; Math.random=function(){ window.__rnd++; return R0(); }; }); await p.goto(url); await p.waitForTimeout(1800);
 // ---- the block is in the page, and it is quiet in an ordinary song
 const src=fs.readFileSync(HTML,'utf8'), m=/\/\* TEACH:BEGIN C9 \*\/([\s\S]*?)\/\* TEACH:END C9 \*\//.exec(src), code=m?m[1].replace(/\/\*[\s\S]*?\*\//g,''):'';
 ok(!!m,'the detector block is in the page'); ok(!/Math\.random|prand\(|Date\.now|new Date|crypto\.|teachCommit\(|setBlockChords\(|pushUndo\(|histCheck\(/.test(code),'the block uses no randomness, no clock, and calls nothing that writes to the song');
 const plain=await p.evaluate(()=>{ S.demo=false; blankSong(); const M=coachMeasure(); return {n:c9Notices(0).length,keys:('schema-recognised' in M)||('section-ending' in M),on:teachOn()}; });
 ok(!plain.on&&plain.n===0&&!plain.keys,'an ordinary song gets no teacher notice, and its coach measure is as before');
 // ---- a Teacher song, one empty block
 await p.evaluate('window.__cat=('+catSide.toString()+')()');
 await p.evaluate(()=>{ teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'});
   window.__put=(si,codes,steps)=>{ const sec=S.song.sections[si], mat=matOf(sec), n=(steps||codes).length; sec.bars=n; mat.blockBars=n; mat.chords=steps?steps.map(d=>makeChord(d)):codes.map(c=>c==='x'?restChord():chordOf(c)); invalidateViews(); S.piece=sectionView(S.sel); };
   window.__snap=()=>{ const d=projectData(); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; }; });
 await p.waitForTimeout(1200); await p.evaluate(()=>{ if(typeof TF_POP!=='undefined'){ if(TF_POP.cur) tfPopClose('test'); TF_POP.q=[]; } });
 const e0=await p.evaluate(()=>{ const M=coachMeasure(); return {on:teachOn(),s:c9Schema(0),e:c9Ending(0),n:c9Notices(0).length,why:c9Why(0),ms:M['schema-recognised'],me:M['section-ending'],pop:!document.getElementById('tfPop')||document.getElementById('tfPop').hidden}; });
 ok(e0.on&&e0.s===null&&e0.e===null&&e0.n===0&&e0.why.schema==='key-not-chosen','a new Teacher song has no key chosen: both detectors return null');
 { const e1=await p.evaluate(()=>{ S.teach.chosen.key=true; return {s:c9Schema(0),e:c9Ending(0),n:c9Notices(0).length,why:c9Why(0)}; }); ok(e1.s===null&&e1.e===null&&e1.n===0&&e1.why.schema==='empty'&&e1.why.ending==='empty','with the key chosen, an empty block still gives null from both and no notice'); }
 ok(e0.ms&&e0.ms.score===null&&e0.ms.measured===false&&e0.me.score===null&&e0.me.measured===false&&e0.pop,'nothing unmeasured gets a score, and no pop-up shows');
 ok(await p.evaluate(()=>c9Schema(7)===null&&c9Ending(7)===null&&c9Notices(7).length===0),'a block that does not exist gives null');
 // ---- the hand-built blocks
 const res=await p.evaluate(B=>B.map(k=>{ const was={key:S.key,mode:S.mode,ch:S.teach.chosen.key}; if(k.key!=null) S.key=k.key; if(k.mode) S.mode=k.mode; S.teach.chosen.key=!k.noKey; window.__put(0,k.c,k.steps);
     const r0=window.__rnd, a=c9Schema(0), e=c9Ending(0), w=c9Why(0), n=c9Notices(0), again=JSON.stringify([c9Schema(0),c9Ending(0),c9Notices(0)]), same=again===JSON.stringify([a,e,n]), rnd=window.__rnd-r0;
     S.key=was.key; S.mode=was.mode; S.teach.chosen.key=was.ch; return {a,e,w,n,same,rnd}; }),BLOCKS);
 let bad=0, det=true, rnd=0; const notes=[], falsePos=[], missed=[];
 res.forEach((r,i)=>{ const k=BLOCKS[i], gotS=r.a===null?null:r.a.found?r.a.id:false, gotE=r.e?r.e.state:null; let good=gotS===k.s&&gotE===k.e;
   if(good&&k.v&&r.a.variant!==k.v) good=false; if(good&&k.exact===false&&r.a.exact!==false) good=false; if(good&&k.reps&&r.a.reps!==k.reps) good=false; if(good&&k.sw&&r.w.schema!==k.sw) good=false; if(good&&k.ew&&r.w.ending!==k.ew) good=false;
   if(good&&k.chords&&r.a.chords.join(', ')!==k.chords) good=false;
   const sn=r.n.filter(x=>x.rule==='schema-recognised'), en=r.n.filter(x=>x.rule==='section-ending'); if(good&&((sn.length===1)!==(typeof k.s==='string')||(en.length===1)!==(k.e!==null))) good=false;
   if(!good){ bad++; console.log('     block differs: '+k.n+' -> named '+JSON.stringify(gotS)+(r.a&&r.a.variant?' ('+r.a.variant+')':'')+', ending '+JSON.stringify(gotE)+' '+JSON.stringify(r.w)); }
   if(typeof gotS==='string'&&gotS!==k.s) falsePos.push(k.n); if(typeof k.s==='string'&&gotS!==k.s) missed.push(k.n); if(!r.same) det=false; rnd+=r.rnd; r.n.forEach(x=>notes.push({...x,from:k.n})); });
 ok(BLOCKS.length>=20&&bad===0,BLOCKS.length+' hand-built blocks each give the answer written beside them ('+BLOCKS.filter(k=>typeof k.s==='string').length+' named, '+BLOCKS.filter(k=>k.s===false).length+' measured with no name, '+BLOCKS.filter(k=>k.s===null).length+' not measurable; endings: '+BLOCKS.filter(k=>k.e).length+' said, '+BLOCKS.filter(k=>!k.e).length+' silent)');
 ok(falsePos.length===0,'no near-miss is given a name'+(falsePos.length?': '+falsePos.join('; '):'')); ok(missed.length===0,'no true case is missed'+(missed.length?': '+missed.join('; '):''));
 ok(det,'the same block gives the same answer twice'); ok(rnd===0,'no call to Math.random while measuring');
 // ---- the words
 const NEVER=/\b(wrong|errors?|mistakes?|should(n't)?)\b/i, AVOID=/\b(must|need to|have to|supposed to|fix(ed|es)?|correct|incorrect|proper(ly)?|problems?|issues?|bad|fail\w*|rules?|always|never|just|simply|obviously|better|best|great|perfect|tonic|cadence|diatonic|schema|detector|brain|commit|proof|guaranteed|AI)\b|!/i;
 const words=t=>(t.match(/[A-Za-z0-9’'♭♯°ø+\/]+/g)||[]), sents=t=>t.split(/(?<=[.?!])\s+/).filter(x=>x.trim());
 const TOOLS=['brief','structure','chords','builder','roll'], LAYERS=['classical','style','craft','you'], lessons=await p.evaluate(()=>typeof tfLessonData==='function'?Object.keys(tfLessonData()):null);
 const wbad=[]; notes.forEach(n=>{ const t=n.title+' '+n.body, S3=sents(n.body); if(NEVER.test(t)) wbad.push('banned word: '+t); if(AVOID.test(t)) wbad.push('word to avoid: '+(AVOID.exec(t)||[''])[0]+' in '+t);
   if(n.title.length>48) wbad.push('title over 48 characters: '+n.title); if(words(n.body).length>45) wbad.push('body over 45 words: '+n.body); if(S3.length<2||S3.length>3) wbad.push('body is not two or three sentences: '+n.body); S3.forEach(x=>{ if(words(x).length>22) wbad.push('sentence over 22 words: '+x); });
   if(!/^(Your|This) /.test(n.title)) wbad.push('title does not start from the player\'s song: '+n.title); if(!/You could /.test(S3[S3.length-1])||!/\bkeep\b/.test(S3[S3.length-1])) wbad.push('the last sentence does not offer a choice that includes keeping it: '+n.body);
   if(!LAYERS.includes(n.layer)) wbad.push('no layer: '+n.title); if(!TOOLS.includes(n.tool)) wbad.push('tool is not a stage K tool: '+n.tool); if(!n.lesson||(lessons&&!lessons.includes(n.lesson))) wbad.push('lesson is not in the page: '+n.lesson); if(/\{|\}|undefined|null/.test(t)) wbad.push('unfilled text: '+t); });
 wbad.slice(0,8).forEach(x=>console.log('     '+x));
 ok(notes.length>=40&&wbad.length===0,notes.length+' notices follow the voice guide: what I noticed, why it matters, what you could try; limits kept; no banned word; a layer, a stage K tool and a lesson that is in the page');
 const ex=notes.find(n=>n.rule==='schema-recognised'&&n.from.indexOf('P1 ')===0), ex2=notes.find(n=>n.rule==='section-ending'&&n.from.indexOf('P1 ')===0), once=notes.find(n=>n.rule==='schema-recognised'&&n.from.indexOf('P9 ')===0), cl=notes.find(n=>n.rule==='section-ending'&&n.from.indexOf('E1 ')===0);
 console.log('     e.g. '+ex.title+' | '+ex.body); console.log('     e.g. '+ex2.title+' | '+ex2.body); console.log('     e.g. '+cl.title+' | '+cl.body);
 ok(ex.title==='Your loop has a name: the Aeolian shuttle.'&&/^Cm, B♭, A♭, B♭ is i ♭VII ♭VI ♭VII\./.test(ex.body)&&ex.lesson==='modal-colours'&&ex.tool==='builder'&&ex.layer==='craft'&&ex.pop===true,'the named-progression notice reads as the wireframe does, with chords, numerals, the lesson and the builder');
 ok(/^Your chords have a name/.test(once.title),'a progression stated once is not called a loop');
 ok(ex2.title==='Your verse ends away from home.'&&ex2.lesson==='endings'&&ex2.tool==='chords'&&ex2.pop===false&&/B♭ \(♭VII\)/.test(ex2.body)&&/Cm/.test(ex2.body)&&/ends at home/.test(cl.title),'the ending notice names the last chord and the home chord, and is a note, not a pop-up');
 // ---- two blocks: home established by another block; and the answer to "how does this block end?"
 const two=await p.evaluate(()=>{ secInsert(1,'chorus'); const out={n:S.song.sections.length,empty:c9Ending(1)===null&&c9Schema(1)===null}; window.__put(0,['0:maj','5:maj','7:maj','0:maj']); window.__put(1,['5:maj','0:maj','5:maj','0:maj']); out.a=c9Ending(1); window.__put(1,['5:maj','7:maj','5:maj','7:maj']); out.b=c9Ending(1);
   window.__put(0,['9:min','5:maj','0:maj','7:maj']); out.c=c9Why(1).ending||null; const M=(window.__put(0,['0:maj','5:maj','0:maj','5:maj']),coachMeasure()); out.m=[M['schema-recognised'],M['section-ending']]; return out; });
 ok(two.n===2&&two.empty,'a block added later arrives empty and gives null'); ok(two.a&&two.a.state==='closed'&&two.b&&two.b.state==='open','with the key chosen, F C F C ends at home and F G F G away from it');
 ok(two.c===null,'(the second block is read by the chosen key alone, whatever the first block holds)'); ok(two.m[0].measured&&two.m[0].score===null&&two.m[0].secs.length===1&&two.m[0].secs[0].id==='plagal-vamp'&&two.m[1].measured&&two.m[1].secs.length===2&&two.m[1].score===null,'the coach\'s measure carries both findings for the whole song, with no score');
 const want=await p.evaluate(()=>{ window.__put(0,['0:min','10:maj','8:maj','10:maj','0:min','10:maj','8:maj','10:maj']); const key=typeof tfSecKey==='function'?tfSecKey(0):'verse1', was=S.teach.endings, get=()=>c9Notices(0).find(n=>n.rule==='section-ending'), out={};
   S.teach.endings={[key]:'closed'}; out.diff=get(); S.teach.endings={[key]:'open'}; out.same=get(); S.teach.endings={[key]:'skip'}; out.skip=get(); S.teach.endings=was; out.none=get(); return out; });
 ok(want.diff.pop===true&&/you chose closed/.test(want.diff.title)&&/You chose a closed ending/.test(want.diff.body)&&want.same.pop===false&&want.skip.pop===false&&want.none.pop===false,'an ending becomes a pop-up only when it differs from the ending the player said they wanted');
 { const t=want.diff.title+' '+want.diff.body; ok(!NEVER.test(t)&&!AVOID.test(t)&&want.diff.title.length<=48&&words(want.diff.body).length<=45&&sents(want.diff.body).every(x=>words(x).length<=22),'that pop-up keeps the voice guide too: '+t); }
 // ---- the coach's own weighing governs both rules; measuring writes nothing
 const wt=await p.evaluate(()=>{ const r=coachRule('schema-recognised'), s0=coachStrength('schema-recognised'), was=r.loose, a=c9Notices(0).length; r.loose={'hazy-slow':.5}; const s1=coachStrength('schema-recognised'), b=c9Notices(0).map(n=>n.rule); if(was===undefined) delete r.loose; else r.loose=was; coachYou('section-ending',-1); coachYou('section-ending',-1); coachYou('section-ending',-1); const s2=coachStrength('section-ending'), c=c9Notices(0).map(n=>n.rule); localStorage.removeItem('ss_coach_you'); return {s0,s1,s2,a,b,c,d:c9Notices(0).length}; });
 ok(wt.s0>=.35&&wt.a===2&&wt.s1<.35&&wt.b.join()==='section-ending'&&wt.s2<.35&&wt.c.join()==='schema-recognised'&&wt.d===2,'a rule made looser for the song\'s style card, or dismissed three times, falls under the coach\'s 0.35 line and goes quiet');
 const own=await p.evaluate(()=>{ const a=window.__snap(); for(let i=0;i<3;i++){ c9Notices(0); c9Notices(1); c9Schema(0); c9Ending(1); coachMeasure(); } return a===window.__snap(); }); ok(own,'measuring changes nothing in the song, the undo list or the record');
 // ---- the pop-up: through the real edit path, on the starting block
 const popped=await p.evaluate(()=>new Promise(res=>{ if(typeof tfPopOffer!=='function'){ res(null); return; } teachAct('start.begin',{pick:['artist:Lana Del Rey','lana:lana-uv'],choices:{},quiet:true}); teachAct('planner.commit',{form:'one-block'});
   setTimeout(()=>{ if(TF_POP.cur) tfPopClose('test'); TF_POP.q=[]; S.teach.chosen.key=true; H.quietUntil=0; histCheck(true); selectSection(0); const N=laneRegions().D.slice(); ['0:min','10:maj','8:maj','10:maj','0:min','10:maj','8:maj','10:maj'].forEach((c,i)=>N[i]=c); setBlockChords(N,'x'); H.quietUntil=0; histCheck(true);
     setTimeout(()=>{ const el=document.getElementById('tfPop'), open=!el.hidden&&!!el.querySelector('.tf-pop'), txt=open?el.textContent:''; if(open) tfPopClose('test');
       const feed=SESS.items.filter(x=>x.kind==='teach').map(x=>x.t); const N2=laneRegions().D.slice(); N2[7]='7:maj'; setBlockChords(N2,'y'); H.quietUntil=0; histCheck(true);
       setTimeout(()=>{ const el2=document.getElementById('tfPop'); res({open,txt,feed,after:!el2.hidden&&!!el2.querySelector('.tf-pop'),feed2:SESS.items.filter(x=>x.kind==='teach').map(x=>x.t),n2:c9Notices(0).map(n=>n.rule)}); },1500); },1500); },1400); }));
 if(popped===null) console.log('     (the pop-up module is not in this tree: pop-up checks skipped)');
 else { ok(popped.open&&/Your loop has a name: the Aeolian shuttle\./.test(popped.txt)&&/Songwriting habit/i.test(popped.txt)&&!/ends away from home/.test(popped.txt),'after the chords settle, one pop-up names the progression, with its layer label');
   ok(popped.feed.some(t=>/Aeolian shuttle/.test(t))&&popped.feed.some(t=>/ends away from home/.test(t)),'both notes sit in the Teacher tab');
   ok(!popped.after&&popped.n2.join()==='section-ending'&&popped.feed2.length===1,'change the last chord: the name is withdrawn, and the ending note alone does not pop up'); }
 // ---- the golden gate: every catalogue song, each section as a block in its own key (the coach's own test data and threshold)
 const G=await p.evaluate(()=>{ const P=JSON.parse($('#styleProgressions').textContent), T=CO.d.golden.threshold, C=window.__cat, lists={...P.existingStyles}; Object.entries(P.profiles||{}).forEach(([k,v])=>{ if(Array.isArray(v)) lists[k]=v; else if(v&&v.songs) lists[k]=v.songs; });
   const D=libJSON('schemas').schemas, progOf=(id,v)=>{ const s=D.find(x=>x.id===id); return v?s.variants.find(x=>x.id===v).prog:s.prog; };
   S.teach.chosen.key=true; const out={T,styles:0,songs:0,secs:0,unread:0,named:0,wrongName:0,wrongEnd:0,endSaid:0,endSilent:0,rows:[],over:{},popOver:{}};
   Object.entries(lists).forEach(([st,songs])=>{ if(!Array.isArray(songs)||songs.length<3) return; out.styles++; const flag={'schema-recognised':0,'section-ending':0}, pops={'schema-recognised':0,'section-ending':0};
     songs.forEach(s=>{ out.songs++; const f={}, q={}; Object.entries(s.sections||{}).forEach(([lab,str])=>{ const toks=str.split(/\s+/).filter(Boolean), mode=C.modeOf(lab,s.key), codes=toks.map(t=>C.code(t,mode)); if(!codes.length||codes.some(x=>!x)){ out.unread++; return; } out.secs++; const blk=C.block(codes); window.__put(0,blk);
         const a=c9Schema(0), e=c9Ending(0), N=c9Notices(0);
         /* the oracle: a name is right only if the catalogue's own numerals, read literally, are that progression from the first chord on */
         if(a&&a.found){ out.named++; const pr=progOf(a.id,a.variant), right=codes.length%pr.length===0&&codes.every((c,i)=>c===pr[i%pr.length]); if(!right){ out.wrongName++; f['schema-recognised']=1; } }
         if(e){ out.endSaid++; const home=/^0:(maj|min)$/.test(codes[codes.length-1]); if((e.state==='closed')!==home){ out.wrongEnd++; f['section-ending']=1; } } else out.endSilent++;
         N.forEach(n=>{ if(n.pop) q[n.rule]=1; }); });
       Object.keys(f).forEach(k=>flag[k]++); Object.keys(q).forEach(k=>pops[k]++); });
     Object.entries(flag).forEach(([k,n])=>{ if(n/songs.length>T) out.over[st+'/'+k]=+(n/songs.length).toFixed(2); }); Object.entries(pops).forEach(([k,n])=>{ if(n/songs.length>T) out.popOver[st+'/'+k]=n+' of '+songs.length; });
     out.rows.push([st,songs.length,pops['schema-recognised'],pops['section-ending']]); }); return out; });
 console.log('     golden: '+G.styles+' styles, '+G.songs+' songs, '+G.secs+' sections read ('+G.unread+' unreadable). Named: '+G.named+' sections, wrong names: '+G.wrongName+'. Endings said: '+G.endSaid+', silent: '+G.endSilent+', said the other way round: '+G.wrongEnd+'.');
 console.log('     songs with a naming pop-up, by style: '+G.rows.filter(r=>r[2]).sort((a,b)=>b[2]/b[1]-a[2]/a[1]).map(r=>r[0]+' '+r[2]+'/'+r[1]).join(', '));
 console.log('     styles where more than '+Math.round(G.T*100)+'% of songs would get a naming pop-up (every one a right name): '+(JSON.stringify(G.popOver)));
 ok(G.songs>300&&G.secs>600&&G.unread===0,'the golden run read every catalogue section');
 ok(G.wrongName===0&&G.wrongEnd===0,'no catalogue section is given a name it does not have, or an ending the other way round');
 ok(Object.keys(G.over).length===0,'no rule raises a false alarm on more than '+Math.round(G.T*100)+'% of a style\'s songs '+JSON.stringify(G.over));
 ok(G.rows.every(r=>r[3]===0),'the ending rule raises no pop-up on any catalogue song (it only describes until the player states an intention)');
 // ---- the same songs before a key is chosen: the teacher says nothing about home
 const K=await p.evaluate(()=>{ const P=JSON.parse($('#styleProgressions').textContent), C=window.__cat; let n=0, said=0; S.teach.chosen.key=false; Object.values({...P.existingStyles,...P.profiles}).forEach(songs=>Array.isArray(songs)&&songs.forEach(s=>Object.entries(s.sections||{}).forEach(([lab,str])=>{ const mode=C.modeOf(lab,s.key), codes=str.split(/\s+/).filter(Boolean).map(x=>C.code(x,mode)); if(!codes.length||codes.some(x=>!x)) return; n++; window.__put(0,C.block(codes)); if(c9Schema(0)||c9Ending(0)||c9Notices(0).length) said++; }))); return {n,said}; });
 ok(K.n>600&&K.said===0,'with no key chosen, none of the '+K.n+' catalogue sections gets a name or an ending note');
 console.log(fails.length?fails.length+' FAILED':'all passed'); if(errs.length) console.log(errs.slice(0,6)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
