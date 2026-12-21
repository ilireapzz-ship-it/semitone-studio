// 21 Dec (Jamie: "add a new space ... Write, Record, Produce, Mix ... practically Keeper ... click Verse 1, that is what I'm recording in ... keep
// looping takes, then compile a vocal from them"). Made-up sung takes stand in for a microphone: take 2 is sharp in the first half, take 3 comes in late.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m,x)=>{ console.log((c?'ok   ':'FAIL ')+m+(c||x===undefined?'':' '+JSON.stringify(x))); if(!c) fails.push(m); };
 const p=await b.newPage({viewport:{width:1600,height:950}}); p.on('pageerror',e=>errs.push(String(e.stack).slice(0,300))); await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 const J=(f,a)=>p.evaluate(f,a), wait=n=>p.waitForTimeout(n);
 let r=await J(()=>[...document.querySelectorAll('.lens [data-lens]')].map(x=>x.textContent)); ok(r.join()==='Write,Record,Produce,Mix','the tabs are Write, Record, Produce, Mix',r);
 await J(()=>{ if(!$('#startView').hidden) startClose(); S.demo=false; const rb=$('#restoreBar'); if(rb) rb.hidden=true; ensureAudio(); ac.suspend(); lensShow('write'); selectSection(1); histCheck(true); });
 await p.click('.lens [data-lens="record"]'); await wait(400);
 r=await J(()=>({view:!$('#krView').hidden&&$('#krView').getBoundingClientRect().width,arr:$('#arr').offsetParent!==null,roll:!!document.querySelector('.song-left')&&document.querySelector('.song-left').offsetParent!==null,secs:[...document.querySelectorAll('.kr-sec b')].map(x=>x.textContent),on:$('.kr-sec.on b').textContent,rec:$('#krRec').textContent,side:[...document.querySelectorAll('#krSide h4')].map(x=>x.textContent)}));
 ok(r.view>1500&&!r.arr&&!r.roll,'Record replaces the timeline and the editor with its own screen, full width',r);
 ok(r.secs.join()==='Intro,Verse 1,Chorus 1,Verse 2,Chorus 2,Outro'&&r.on==='Verse 1'&&/Record Verse 1/.test(r.rec),'the song’s sections are the navigation; the picked one is what you record in',r);
 ok(r.side.join()==='RECORDING,COUNT-IN,INPUT,TAKES,SESSION,MIXER','the side panel (on the right): recording settings, Session, then the mixer',r.side);
 r=await J(()=>({mix:!!document.querySelector('#krMixBox #cMix .strip'),arm:document.querySelectorAll('#krMixBox [data-starm]').length,head:$('#recOpen')&&$('#recOpen').textContent.trim(),right:$('#krSide').getBoundingClientRect().left>$('.kr-lanes').getBoundingClientRect().left}));
 ok(r.mix&&r.arm>0&&r.right,'the real mixer, with its arm buttons, sits in the Record panel',r);
 ok(r.head==='Record','the top bar’s button just says Record',r.head);
 await p.click('[data-krsec="2"]'); await wait(200); r=await J(()=>[S.sel,$('#krRec').textContent]); ok(r[0]===2&&/Chorus 1/.test(r[1]),'clicking a section picks it',r); await p.click('[data-krsec="1"]'); await wait(200);
 await J(()=>{ const a=auAdd('lead',{quiet:true}); KR.tr=a.id; const si=1, sr=44100, L=krLen(si), mel=sectionView(si).melody, mk=(sharpTill,lateBy,seed)=>{ const n=Math.ceil(L*sr), bf=ac.createBuffer(1,n,sr), d=bf.getChannelData(0); let q=seed; const rnd=()=>{ q=(q*16807)%2147483647; return q/2147483647; };
    mel.forEach(nt=>{ const s0=krBeatSec(si,nt.start)+(nt.start<8?lateBy:0), s1=krBeatSec(si,nt.start+nt.dur)-.04, f=440*Math.pow(2,(nt.m-12-69+(nt.start<sharpTill?.45:0))/12); let ph=0; for(let i=Math.floor(s0*sr);i<Math.min(n,s1*sr);i++){ const t=(i-s0*sr)/sr, env=Math.min(1,t/.03)*Math.min(1,(s1-i/sr)/.03); ph+=2*Math.PI*f*(1+.003*Math.sin(t*30))/sr; d[i]+=.3*env*(Math.sin(ph)+.4*Math.sin(2*ph)+.2*Math.sin(3*ph))+.002*(rnd()-.5); } }); return bf; };
   [[0,0,1],[8,0,2],[0,.12,3]].forEach((x,i)=>TAKES.push({id:'tk'+i,name:'Verse 1 take '+(i+1),si,key:takeKey(si),beat0:0,off:0,buf:mk(...x),on:true,tr:a.id,proj:'unsaved'})); renderTakes(); });
 await p.waitForFunction(()=>KR.res[KR.key]&&KR.res[KR.key].ids.length===3,null,{timeout:60000}); await wait(300);
 r=await J(()=>{ const q=KR.res[KR.key], early=q.cols.filter(c=>c.voiced&&krFS(c.f1)<krBeatSec(1,8)); return {n:q.cols.length,avg:q.takeAvg.map(Math.round),early:early.map(c=>[c.pick,Math.round(c.score[1].pitch),Math.round(c.score[2].timing)]),seg:(S.takeSeg||{})[KR.key],lab:H.past[H.past.length-1].label,lanes:KR.geo.rows.length}; });
 ok(r.n>=8&&r.lanes===3,'the takes are cut into slices (columns), one lane per take',r);
 ok(r.early.length&&r.early.every(e=>e[0]===0)&&r.early.every(e=>e[1]<60),'where take 2 is sharp, its pitch scores low and the comp uses another take',r.early);
 ok(r.early.some(e=>e[2]<90),'take 3 coming in late loses timing points',r.early);
 ok(r.seg&&r.seg.ids.length===3&&r.seg.segs.length>0&&/^Comp Verse 1$/.test(r.lab),'the comp is saved with the song, one undo step',r.lab);
 // click a slice of take 2
 const at=await J(()=>{ const G=KR.geo,q=KR.res[KR.key],ci=q.cols.findIndex(c=>c.voiced&&c.pick!==1&&krFS(c.f0)>krBeatSec(1,9)), c=q.cols[ci], cv=$('#krCv').getBoundingClientRect(), row=G.rows[1]; window.__ci=ci; return {x:cv.left+G.x0+((krFS(c.f0)+krFS(c.f1))/2)/G.L*G.w,y:cv.top+row.y+row.h/2}; });
 await p.mouse.click(at.x,at.y); await p.waitForFunction(()=>KR.res[KR.key]&&KR.res[KR.key].cols[window.__ci].pick===1,null,{timeout:30000});
 r=await J(()=>({lab:H.past[H.past.length-1].label,force:S.takeSeg[KR.key].force.length,seg:S.takeSeg[KR.key].segs.some(g=>g.t==='tk1'),auto:!$('#krAuto').disabled}));
 ok(/^Use take 2 for /.test(r.lab)&&r.force===1&&r.seg&&r.auto,'clicking a slice in take 2 puts take 2 there (one undo step); Back to automatic picks lights up',r);
 // what plays: the vocal track in Verse 1, slice by slice
 r=await J(()=>{ const B=METERS[S.meter].B, q=KR.res[KR.key], c=q.cols[window.__ci], got=[]; KR.goTest=(tk,tr,startIn,when,len,fi,fo,g)=>got.push({id:tk.id,startIn,when,len,fi,fo,g}); for(let b=0;b<S.song.sections[1].bars;b++){ S.firstBar=b===0; krPlays(KR.tr,1,{si:1,b},100+krBeatSec(1,b*B),60/S.bpm,0); } S.firstBar=false; KR.goTest=null; window.__got=got;
   const mid=(krFS(c.f0)+krFS(c.f1))/2, hit=got.find(g=>g.when-100<=mid&&g.when-100+g.len>=mid); return {n:got.length,segs:S.takeSeg[KR.key].segs.length,hit,lined:hit?Math.abs((hit.when-100)-hit.startIn):1}; });
 ok(r.n===r.segs,'every piece of the comp is played, each once',r);
 ok(r.hit&&r.hit.id==='tk1'&&r.lined<1e-6,'the slice picked from take 2 plays take 2’s audio, lined up to the beat',r.hit);
 r=await J(()=>{ const g=window.__got; return g.slice(1).map((x,i)=>[+(x.fi*1000).toFixed(1),+((g[i].when+g[i].len)-x.when).toFixed(4)]); });
 ok(r.length&&r.every(([fi,ov])=>fi>=8&&fi<=30&&Math.abs(ov-fi/1000)<2e-3),'each join crossfades over 8 to 30 ms (the pieces overlap by the fade)',r);
 r=await J(async()=>{ const B=METERS[S.meter].B, from=S.song.sections[1].startBar*B, buf=await renderSpan({only:KR.tr,from,to:from+S.song.sections[1].bars*B,sr:44100,tail:0}), d=buf.getChannelData(0); let e=0; for(let i=0;i<d.length;i++) e+=d[i]*d[i]; return Math.sqrt(e/d.length); });
 ok(r>.02,'the comp is heard in the song',r);
 // native: the app engine gets the comp as pieces
 r=await J(()=>{ TAKES.forEach(t=>t.file=t.id+'.wav'); const o=nativeTakes().filter(x=>/^tk/.test(x.file)); TAKES.forEach(t=>t.file=null); return {n:o.length,segs:S.takeSeg[KR.key].segs.length,files:[...new Set(o.map(x=>x.file))],fades:o.slice(1).every(x=>x.fi>0)&&o.every(x=>x.fo>0&&x.g>0)}; });
 ok(r.n===r.segs&&r.fades&&r.files.includes('tk1.wav'),'the app’s engine gets the same comp, piece by piece',r);
 // undo the pick
 await J(()=>histUndo()); await p.waitForFunction(()=>KR.res[KR.key]&&KR.res[KR.key].cols[window.__ci].pick!==1,null,{timeout:30000}).catch(()=>{});
 r=await J(()=>({force:(S.takeSeg[KR.key].force||[]).length,pick:KR.res[KR.key].cols[window.__ci].pick})); ok(r.force===0&&r.pick!==1,'undo puts the automatic pick back',r);
 // a take recorded elsewhere: the comp waits for Record to redo it
 r=await J(()=>{ const t=TAKES.find(x=>x.id==='tk2'); TAKES.push({...t,id:'tk3',name:'Verse 1 take 4'}); return krSegs(1,KR.tr)===null; }); ok(r,'a new take means the old comp no longer plays until it is comped again');
 await J(()=>renderTakes()); await p.waitForFunction(()=>KR.res[KR.key]&&KR.res[KR.key].ids.length===4,null,{timeout:60000}); r=await J(()=>!!krSegs(1,KR.tr)); ok(r,'in Record the new take is comped straight away');
 // playback: Play comp loops the section; a take's own play button plays just it
 r=await J(()=>{ ac.resume(); krPlay(null); const a={playing:S.playing,loop:S.loopOn,mode:S.playMode}; krStop(); krPlay('tk1'); const b2={aud:KR.aud&&KR.aud.id,playing:S.playing}; krStop(); return {a,b2,loopAfter:S.loopOn}; });
 ok(r.a.playing&&r.a.loop&&r.a.mode==='section'&&r.b2.aud==='tk1','Play comp loops the section; a take’s ▶ plays that take',r);
 // Record button
 r=await J(()=>{ let got=null; const o=window.startTakeRec; window.startTakeRec=x=>{ got=x; }; recPress(); window.startTakeRec=o; return {got,loop:S.loopOn,from:S.playFrom}; });
 ok(r.got&&r.got.tr===await J(()=>KR.tr)&&r.loop===true&&r.from===0,'Record (top bar or Record Verse 1) records a looping take on the vocal track',r);
 await J(()=>{ KR.loopWas=null; });
 // saved and reopened
 r=await J(()=>{ const d=JSON.parse(JSON.stringify(projectData())); return !!(d.takeSeg&&d.takeSeg[KR.key]&&d.takeSeg[KR.key].segs.length); }); ok(r,'the comp is in the saved song');
 await p.click('.lens [data-lens="write"]'); await wait(300); r=await J(()=>({kr:$('#krView').hidden,arr:$('#arr').offsetParent!==null})); ok(r.kr&&r.arr,'Write brings the timeline back',r);
 r=await J(()=>!document.querySelector('#krMixBox #cMix')&&!!$('#cMix').closest('.dock-pane')); ok(r,'the mixer goes back to its own place',r);
 ok(!errs.length,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close(); console.log(fails.length?fails.length+' failed':'record-space ok'); process.exit(fails.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
