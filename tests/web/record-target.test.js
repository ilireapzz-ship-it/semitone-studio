// 5 Dec (audit: "the Record button does different things depending on what's open, and never shows Stop while notes record"):
// the transport Record button says what it will record (recTarget), records exactly that, reads ■ Stop while anything records,
// and an audio track opens Sound › Record (takes and comping) instead of the melody piano roll. In the app the Input card greys
// the controls the native recorder doesn't use, with the reason.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const wav=`(()=>{ const sr=48000,n=sr*2,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0))); w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i*.05)*12000,true);return b; })()`;
(async()=>{ const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1]));
 await p.addInitScript(`window.__noStart=1; try{ localStorage.clear(); }catch(e){} window.__nlog=[];const L={};window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}};window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o));const _f=window.fetch;window.fetch=(u,o)=>String(u).startsWith('/takes/')?Promise.resolve({ok:true,status:200,arrayBuffer:async()=>${wav}}):_f(u,o);`);
 await p.goto(url); await p.waitForTimeout(1200); await p.evaluate(()=>__fire('st_init',{plugin:false,host:'',project:'',recent:[]})); await p.waitForTimeout(800);
 await p.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; nEmit('st_master',{v:0}); LIVE.countIn=false; const e=$('#structSel'); e.value='pop'; e.dispatchEvent(new Event('change',{bubbles:true})); selectSection(1); });
 const btn=()=>p.evaluate(()=>({t:$('#recOpen').textContent,on:$('#recOpen').classList.contains('on'),kind:$('#recOpen').dataset.rect}));
 const tap=async ks=>{ for(const k of ks){ await p.keyboard.down(k); await p.waitForTimeout(140); await p.keyboard.up(k); await p.waitForTimeout(70); } };

 // 1. Melody: the label says notes → Melody; Record records notes (LIVE.rec), reads ■ Stop, then comes back; one undo step
 await p.click('[data-partpop="lead"].tr-n b'); await p.waitForTimeout(150);
 const m0=await btn(); const n0=await p.evaluate(()=>H.past.length);
 await p.click('#recOpen'); await p.waitForTimeout(250);
 const m1=await p.evaluate(()=>({rec:LIVE.rec,into:LIVE.recInto,take:!!LIVE.take,sent:__nlog.some(x=>x[0]==='st_take_start'),t:$('#recOpen').textContent,on:$('#recOpen').classList.contains('on')}));
 await tap(['a','s','d','f']); await p.click('#recOpen'); await p.waitForTimeout(500);
 const m2=await p.evaluate(n0=>({rec:LIVE.rec,t:$('#recOpen').textContent,on:$('#recOpen').classList.contains('on'),steps:H.past.length-n0,mel:matOf(S.song.sections[1]).melody.length}),n0);
 ok(m0.t==='Record notes → Melody'&&m0.kind==='notes','with Melody picked, the button reads “Record notes → Melody” '+JSON.stringify(m0));
 ok(m1.rec&&m1.into==='lead'&&!m1.take&&!m1.sent&&m1.t==='■ Stop'&&m1.on,'Record records notes into Melody and the button turns into ■ Stop '+JSON.stringify(m1));
 ok(!m2.rec&&m2.t==='Record notes → Melody'&&!m2.on&&m2.steps===1&&m2.mel>=4,'Stop keeps the notes as one undo step and the label comes back '+JSON.stringify(m2));

 // 2. Drums with the step grid open: the label names the section; Record plays drums into the grid
 await p.evaluate(()=>{ const i=S.song.sections.findIndex(x=>x.type==='outro'); selectSection(i); S.beats.outro={}; }); await p.click('[data-partpop="drums"].tr-n b'); await p.waitForTimeout(200);
 const d0=await p.evaluate(()=>({t:$('#recOpen').textContent,grid:beatPaneOpen()})); const dn=await p.evaluate(()=>{ histCheck(true); H.quietUntil=0; return H.past.length; });
 await p.click('#recOpen'); await p.waitForTimeout(250); const d1=await p.evaluate(()=>({rec:LIVE.rec,into:LIVE.recInto,t:$('#recOpen').textContent}));
 await tap(['a','s','d']); await p.click('#recOpen'); await p.waitForTimeout(500);
 const d2=await p.evaluate(dn=>{ const B=S.beats.outro||{}; return {kick:(B.kick||[]).filter(Boolean).length,snare:(B.snare||[]).filter(Boolean).length,t:$('#recOpen').textContent,rec:LIVE.rec,steps:H.past.length-dn}; },dn);
 ok(d0.grid&&d0.t==='Record drums → Outro','with Drums picked the grid opens and the button reads “Record drums → Outro” '+JSON.stringify(d0));
 ok(d1.rec&&d1.into==='drums'&&d1.t==='■ Stop','Record plays drums into the grid and reads ■ Stop '+JSON.stringify(d1));
 ok(!d2.rec&&d2.kick>=1&&d2.snare>=1&&d2.t==='Record drums → Outro'&&d2.steps===1,'Stop commits the beat in one undo step, label back '+JSON.stringify(d2));

 // 3. a Vocals track: Record sends st_take_start to the app, reads ■ Stop, Stop sends st_take_stop, the take lands, label back
 await p.evaluate(()=>{ $('#addPartBtn').click(); document.querySelector('[data-xau="lead"]').click(); }); await p.waitForTimeout(200);
 const v0=await p.evaluate(()=>({t:$('#recOpen').textContent,rec:!document.querySelector('#ss_dock .dock-pane[data-pane="record"]').hidden,roll:!document.querySelector('#ss_dock .dock-pane[data-pane="roll"]').hidden}));
 const v1=await p.evaluate(async()=>{ __nlog.length=0; S.playFrom=0; $('#recOpen').click(); const sent=__nlog.find(x=>x[0]==='st_take_start'); const t1=$('#recOpen').textContent; __fire('st_take_started',{ok:true,inputs:2,chans:1}); await new Promise(f=>setTimeout(f,350)); for(let i=0;i<5;i++){ __fire('st_peak',{l:0,r:0,ch:[],in:.25}); await new Promise(f=>setTimeout(f,40)); } const says=($('#rinSays')||{}).textContent||''; const t2=$('#recOpen').textContent; $('#recOpen').click(); await new Promise(f=>setTimeout(f,80)); const stop=__nlog.some(x=>x[0]==='st_take_stop'); __fire('st_take_done',{file:'Take T.wav',frames:96000,dropped:0,inLat:0}); await new Promise(f=>setTimeout(f,400)); return {sent:!!sent,rec:LIVE.rec,t1,t2,says,stop,take:!!LIVE.take,t3:$('#recOpen').textContent,n:TAKES.filter(t=>t.file==='Take T.wav'&&t.tr==='vox').length}; });
 ok(v0.t==='Record audio → Vocals'&&v0.rec&&!v0.roll,'adding Vocals opens Sound › Record (not the piano roll) and the button reads “Record audio → Vocals” '+JSON.stringify(v0));
 ok(v1.sent&&!v1.rec&&v1.t1==='■ Stop'&&v1.t2==='■ Stop','Record sends an audio take to the app and reads ■ Stop while it records '+JSON.stringify(v1));
 ok(v1.stop&&!v1.take&&v1.n>=1&&v1.t3==='Record audio → Vocals','Stop keeps the take on Vocals and the label comes back '+JSON.stringify(v1));
 ok(/dB peak/.test(v1.says)&&!/−∞/.test(v1.says),'in the app the level meter shows the interface’s input level while a take records '+JSON.stringify(v1.says));

 // 4. picking tracks moves the target: Melody opens its roll, Vocals opens Record, never the melody roll
 await p.click('[data-partpop="lead"].tr-n b'); await p.waitForTimeout(150); const s1=await p.evaluate(()=>({t:$('#recOpen').textContent,roll:rollPaneOpen()}));
 await p.click('[data-partpop="vox"].tr-n b'); await p.waitForTimeout(150); const s2=await p.evaluate(()=>({t:$('#recOpen').textContent,roll:rollPaneOpen(),rec:!document.querySelector('#ss_dock .dock-pane[data-pane="record"]').hidden,pop:!$('#recipePop').hidden,arm:AU.arm}));
 await p.click('[data-partpop="bass"].tr-n b'); await p.waitForTimeout(150); const s3=await btn();
 ok(s1.t==='Record notes → Melody'&&s1.roll,'clicking Melody shows its roll and the label follows '+JSON.stringify(s1));
 ok(s2.t==='Record audio → Vocals'&&!s2.roll&&s2.rec&&s2.arm==='vox','clicking Vocals opens Sound › Record with its takes, not the melody roll '+JSON.stringify(s2));
 ok(s3.t==='Record notes → Bass','clicking Bass: “Record notes → Bass” '+JSON.stringify(s3));
 await p.click('[data-partpop="vox"].tr-n b'); await p.waitForTimeout(150); await p.click('[data-partpop="vox"].tr-n b'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!$('#recipePop').hidden&&!!$('#auName')),'clicking the picked Vocals name again opens its input, name and placement');
 await p.keyboard.press('Escape');

 // 4b. the selected track decides, not the open pane: Melody picked, then the mixer opened, still records notes into Melody
 await p.click('[data-partpop="lead"].tr-n b'); await p.waitForTimeout(150);
 const x1=await p.evaluate(()=>{ shellDock('mix'); return {t:$('#recOpen').textContent,arm:AU.arm,roll:rollPaneOpen()}; });
 ok(x1.t==='Record notes → Melody'&&!x1.roll,'with Melody picked, opening the mixer keeps “Record notes → Melody” even though Vocals is armed '+JSON.stringify(x1));
 // drums in a section type that repeats: the label says the beat is shared by every one of them
 const x2=await p.evaluate(()=>{ const i=S.song.sections.findIndex(x=>x.type==='verse'); selectSection(i); trSelectPart('drums'); return {t:$('#recOpen').textContent,n:S.song.sections.filter(x=>x.type==='verse').length}; });
 ok(x2.n>1&&x2.t==='Record drums → every Verse','drums in a Verse: “Record drums → every Verse”, since every Verse shares the beat '+JSON.stringify(x2));
 // Undo of adding an audio track lets go of it: no stale pick, no Record pane for a track that isn't there
 const x3=await p.evaluate(async()=>{ histCheck(true); H.quietUntil=0; const a=auAdd('guitar',{quiet:true}); await new Promise(f=>setTimeout(f,100)); histCheck(true); H.quietUntil=0; const was=SHELL.part===a.id; histUndo(); await new Promise(f=>setTimeout(f,150)); return {id:a.id,was,gone:!auGet(a.id),part:SHELL.part,arm:AU.arm,rec:!document.querySelector('#ss_dock .dock-pane[data-pane="record"]').hidden,t:$('#recOpen').textContent}; });
 ok(x3.was&&x3.gone&&x3.part!==x3.id&&x3.arm!==x3.id&&!x3.rec&&/^Record notes → /.test(x3.t),'Undo of adding a track lets go of it and closes its Record pane '+JSON.stringify(x3));

 // 4c. disarming the picked audio track lets go of it: Record goes back to notes, and the arm button and label agree
 await p.click('[data-partpop="vox"].tr-n b'); await p.waitForTimeout(150); await p.click('[data-auarm="vox"]'); await p.waitForTimeout(150);
 const y1=await p.evaluate(()=>({arm:AU.arm,part:SHELL.part,t:$('#recOpen').textContent,pressed:document.querySelector('[data-auarm="vox"]').getAttribute('aria-pressed')}));
 ok(y1.arm===null&&y1.part==='lead'&&y1.pressed==='false'&&y1.t==='Record notes → Melody','turning off Vocals’ arm button: Record reads “Record notes → Melody” '+JSON.stringify(y1));
 const y2=await p.evaluate(async()=>{ __nlog.length=0; $('#recOpen').click(); await new Promise(f=>setTimeout(f,200)); const r={rec:LIVE.rec,into:LIVE.recInto,take:!!LIVE.take,sent:__nlog.some(x=>x[0]==='st_take_start'),arm:AU.arm}; $('#recOpen').click(); await new Promise(f=>setTimeout(f,300)); return r; });
 ok(y2.rec&&y2.into==='lead'&&!y2.take&&!y2.sent&&y2.arm===null,'then Record records notes, never a take on the disarmed track '+JSON.stringify(y2));
 // the mixer's arm button: disarming says where Record goes now, and the label agrees
 await p.click('[data-partpop="vox"].tr-n b'); await p.waitForTimeout(150);
 const y3=await p.evaluate(async()=>{ shellDock('mix'); await new Promise(f=>setTimeout(f,150)); const a=[...document.querySelectorAll('[data-starm]')].find(x=>x.getAttribute('aria-label')==='Record-arm Vocals'&&x.getClientRects().length); if(!a) return {found:false}; const was=AU.arm; a.click(); await new Promise(f=>setTimeout(f,150)); const toastT=[...document.querySelectorAll('.toast,#toast')].map(x=>x.textContent).join(' '); return {found:true,was,arm:AU.arm,part:SHELL.part,t:$('#recOpen').textContent,toast:toastT}; });
 ok(y3.found&&y3.was==='vox'&&y3.arm===null&&y3.part==='lead'&&y3.t==='Record notes → Melody'&&!/Nothing armed/.test(y3.toast),'disarming Vocals in the mixer: Record reads notes → Melody and the message agrees '+JSON.stringify(y3));
 // deleting the picked audio track closes its Record pane; another song without it lets go too
 await p.click('[data-partpop="vox"].tr-n b'); await p.waitForTimeout(150);
 const y4=await p.evaluate(async()=>{ const pane=()=>!document.querySelector('#ss_dock .dock-pane[data-pane="record"]').hidden; const before=pane(); auRemove('vox'); await new Promise(f=>setTimeout(f,150)); return {before,rec:pane(),part:SHELL.part,arm:AU.arm,t:$('#recOpen').textContent}; });
 ok(y4.before&&!y4.rec&&y4.part==='lead'&&y4.arm===null&&y4.t==='Record notes → Melody','deleting the picked Vocals closes its Record pane and Record goes to notes '+JSON.stringify(y4));
 const y5=await p.evaluate(async()=>{ histUndo(); await new Promise(f=>setTimeout(f,150)); const g=auAdd('guitar',{quiet:true}); await new Promise(f=>setTimeout(f,100)); trPick(g.id); await new Promise(f=>setTimeout(f,100)); const pane=()=>!document.querySelector('#ss_dock .dock-pane[data-pane="record"]').hidden; const was={part:SHELL.part,id:g.id,rec:pane()}; const d=JSON.parse(JSON.stringify(projectData())); d.audio=(d.audio||[]).filter(x=>x.id!==g.id); applyProject(d); await new Promise(f=>setTimeout(f,150)); return {was,part:SHELL.part,arm:AU.arm,rec:pane(),t:$('#recOpen').textContent}; });
 ok(y5.was.part===y5.was.id&&y5.was.rec&&y5.part!==y5.was.id&&y5.arm===null&&!y5.rec&&/^Record notes → /.test(y5.t),'opening a song without the picked Vocals lets go of it and closes the Record pane '+JSON.stringify(y5));
 // Stop during the count-in cancels it: nothing starts playing afterwards
 const y6=await p.evaluate(async()=>{ trSelectPart('lead'); LIVE.countIn=true; $('#recOpen').click(); await new Promise(f=>setTimeout(f,100)); const cnt=LIVE.recCount; $('#recOpen').click(); await new Promise(f=>setTimeout(f,Math.round(5*60/S.bpm*1000)+300)); const r={cnt,after:LIVE.recCount,rec:LIVE.rec,playing:S.playing,t:$('#recOpen').textContent}; LIVE.countIn=false; if(S.playing) stopPlay(); return r; });
 ok(y6.cnt===true&&y6.after===false&&!y6.rec&&!y6.playing&&y6.t==='Record notes → Melody','Stop during the count-in cancels it: nothing plays afterwards '+JSON.stringify(y6));
 // a narrow window keeps the word Record and drops the kind: "● Record Melody"
 await p.setViewportSize({width:900,height:800}); await p.waitForTimeout(150);
 const y7=await p.evaluate(()=>{ const b=$('#recOpen'); return {seen:b.innerText.replace(/\s+/g,' ').trim(),t:b.textContent}; });
 ok(/^Record\s*Melody$/.test(y7.seen)&&y7.t==='Record notes → Melody','under 1000px the button reads “Record Melody” '+JSON.stringify(y7));
 await p.setViewportSize({width:1440,height:900}); await p.waitForTimeout(150);

 // 5. Input card in the app: browser-only controls are greyed with the reason, the gain knob doesn't move
 const ic=await p.evaluate(()=>{ shellDock('record'); rinRender(); const box=$('#recIn'), ins=[...box.querySelectorAll('[data-rin]')], k=box.querySelector('[data-rinknob]'); const g0=RIN.gain; const r=k.getBoundingClientRect(); k.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.x+5,clientY:r.y+5})); document.dispatchEvent(new PointerEvent('pointermove',{clientX:r.x+5,clientY:r.y-60})); document.dispatchEvent(new PointerEvent('pointerup',{})); return {dis:ins.map(i=>i.disabled),knob:k.getAttribute('aria-disabled'),moved:RIN.gain!==g0,note:($('#rinNat')||{}).textContent||'',lat:box.querySelector('.rc-lat').textContent}; });
 ok(ic.dis.length===4&&ic.dis.every(Boolean)&&ic.knob==='true'&&!ic.moved,'in the app Hear myself, Low-cut, Mono, Pre-roll and the gain knob are greyed and do nothing '+JSON.stringify(ic));
 ok(/audio interface/.test(ic.note)&&/only work in the web version/.test(ic.note)&&/measured by the app/.test(ic.lat),'the card says why, in plain words '+JSON.stringify(ic.note));

 // 6. the plain web page: same labels, Input card fully working
 const w=await b.newPage({viewport:{width:1440,height:900}}); w.on('pageerror',e=>errs.push('web: '+e.message)); await w.addInitScript(()=>{ window.__noStart=1; }); await w.goto(url); await w.waitForTimeout(1500);
 const wr=await w.evaluate(()=>{ S.demo=false; trSelectPart('chords'); const t=$('#recOpen').textContent; shellDock('record'); rinRender(); const ins=[...document.querySelectorAll('#recIn [data-rin]')]; return {t,dis:ins.some(i=>i.disabled),note:!!$('#rinNat'),knob:document.querySelector('#recIn [data-rinknob]').getAttribute('aria-disabled')}; });
 ok(wr.t==='Record notes → Chords'&&!wr.dis&&!wr.note&&wr.knob==null,'the plain web page: label works, Input card controls stay live '+JSON.stringify(wr));

 ok(!errs.length,'no page errors '+errs.join(' | '));
 console.log(fails.length?`${fails.length} failed`:'all passed'); await b.close(); process.exit(fails.length?1:0); })();
