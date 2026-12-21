// 10 Dec: play a part on an outside synth (Jamie's JN-80), like FL Studio's MIDI Out channel plus an audio input. Right-click a part ›
// Play on my synth… picks the MIDI output, channel and the audio input the synth comes back on (st_ext_list / st_ext_devices, st_ext).
// While it's on, the engine plays the song (the page goes quiet), the part's own patch leaves the engine and its strip takes the synth
// (hostMix). Print records it in real time (st_take_start print) and lays it on "<part> (JN-80)", the part muted, one undo step.
// Exports can't play hardware, so they ask you to print first. Greyed in a DAW plug-in, in an older app and on the plain web page.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async init=>{ const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message+' '+String(e.stack||'').split('\n').slice(1,3).join(' | ')));
   await p.addInitScript(n=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} if(n){ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); window.__JUCE__={backend:{addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);},emitEvent:(id,v)=>{ if(id!=='st_audio_clip') __nlog.push([id,v]); if(id==='st_host_busy') setTimeout(()=>__fire('st_host_busyis',{loading:0,notes:false,clips:0}),20); }}}; } },init);
   await p.goto(url); await p.waitForTimeout(1300); if(init) await p.evaluate(n=>__fire('st_init',{plugin:false,standalone:true,host:'',project:'',recent:[],...n}),init); await p.waitForTimeout(300);
   await p.evaluate(()=>{ const r=$('#boot'); if(r) r.remove(); try{ startClose(); }catch(e){} ensureAudio(); try{ ac.suspend(); }catch(e){} S.demo=false; histCheck(true); }); return p; };
 const menuOf=(p,sel)=>p.evaluate(async sel=>{ const el=document.querySelector(sel); if(!el) return null; const r=el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5})); await new Promise(q=>setTimeout(q,60)); const m=$('#ctxMenu'); return m&&!m.hidden?[...m.querySelectorAll('button')].map(x=>({t:x.textContent.trim(),off:x.classList.contains('off'),why:x.title||''})):null; },sel);
 const pick=(p,label)=>p.evaluate(l=>{ const bt=[...document.querySelectorAll('#ctxMenu button')].find(x=>x.textContent.trim().startsWith(l)); if(bt) bt.click(); return !!bt; },label);
 const bassHead='#arrRows .arr-row.track[data-track="bass"] .arr-name';
 const sent=(p,id)=>p.evaluate(id=>__nlog.filter(x=>x[0]===id).map(x=>x[1]),id);
 const toast=p=>p.evaluate(()=>($('#toast')||{}).textContent||'');
 const act=(p,label)=>p.evaluate(l=>{ const a=ACTS.find(x=>x.label===l); return a?{on:!a.when||!!a.when(),why:typeof a.why==='function'?a.why():a.why||''}:null; },label);
 let r;

 // ---- the app (st_init extSynth) ----
 let p=await open({extSynth:true});
 let m=await menuOf(p,bassHead); const it=m&&m.find(x=>x.t.startsWith('Play on my synth'));
 ok(it&&!it.off,'right-click Bass: "Play on my synth…" is there and on');
 ok(!(await menuOf(p,'#arrRows .arr-row.track[data-track="drums"] .arr-name')||[]).some(x=>/synth/.test(x.t)),'Drums don’t offer it (they use the kit)');
 await menuOf(p,bassHead); await pick(p,'Play on my synth'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>!$('#extModal').hidden),'the pop-up opens');
 ok((await sent(p,'st_ext_list')).length===1,'it asks the app for the MIDI outputs (st_ext_list)');
 await p.evaluate(()=>__fire('st_ext_devices',{outs:['Microsoft GS Wavetable Synth','JN-80'],defaultOut:'',inputs:2,inMs:11.6,outMs:10,inputDevice:'Focusrite USB'})); await p.waitForTimeout(80);
 r=await p.evaluate(()=>({dev:$('#extDev').value,ch:$('#extCh').value,inp:$('#extIn').value,lat:$('#extLat').textContent,print:$('#extPrint').hidden}));
 ok(r.dev==='JN-80'&&r.ch==='1'&&r.inp==='in2','defaults: the JN-80, channel 1, input 2: '+JSON.stringify(r));
 ok(/12 ms/.test(r.lat)&&/Focusrite/.test(r.lat),'it says the device’s input delay is lined up: '+r.lat);
 ok(r.print,'no Print button before it is on');
 const h0=await p.evaluate(()=>H.past.length);
 await p.evaluate(()=>{ $('#extOff').value='-4'; $('#extGo').click(); }); await p.waitForTimeout(200);
 r=await p.evaluate(()=>({ext:S.ext,label:(H.past[H.past.length-1]||{}).label,n:H.past.length,own:engineOwns(),si:nativeSoundInfo(),ch:hostCh('bass'),lab:($('#arrRows .arr-row.track[data-track="bass"]')||{}).textContent||''}));
 ok(r.ext&&r.ext.bass&&r.ext.bass.dev==='JN-80'&&r.ext.bass.ch===1&&r.ext.bass.in==='in2'&&r.ext.bass.off===-4,'saved on the song: '+JSON.stringify(r.ext));
 ok(r.n===h0+1&&/Play Bass on JN-80/.test(r.label),'one undo step: '+r.label);
 ok(r.own,'the engine plays the song now (one clock with the synth)');
 ok(r.si.hostMix.some(x=>x.ch===r.ch)&&!r.si.parts.some(x=>x.ch===r.ch),'Bass’s own patch leaves the engine and its strip takes the synth (hostMix)');
 ok(/→ JN-80/.test(r.lab),'the track says where it plays: → JN-80');
 let ex=await sent(p,'st_ext'); r=ex[ex.length-1];
 ok(r&&r.list.length===1&&r.list[0].dev==='JN-80'&&r.list[0].mch===0&&r.list[0].input==='in2'&&r.list[0].off===-4&&r.list[0].ch===await p.evaluate(()=>hostCh('bass')),'st_ext tells the app: '+JSON.stringify(r));
 await p.evaluate(()=>__fire('st_ext_state',{list:[{ch:hostCh('bass'),ok:true}],inputs:2,inputDevice:'Focusrite USB'})); await p.waitForTimeout(80);
 ok(await p.evaluate(()=>extOn('bass')&&!$('#extPrint').hidden),'the synth answered: on, and the pop-up offers Print');
 ok(await p.evaluate(()=>keysSound('bass',60,.8)===null),'playing Bass in from the synth’s keys doesn’t also sound Semitone’s patch');
 await p.evaluate(()=>{ __nlog.length=0; partHear('bass',48,.8,.3); });
 r=await sent(p,'st_host_note'); ok(r.length===1&&r[0].ch===await p.evaluate(()=>hostCh('bass')),'a note placed on the roll is heard on the synth (st_host_note)');
 await p.evaluate(()=>extClose());

 // undo / redo, saving and reopening
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!extCfg('bass')&&!engineOwns()),'Undo takes it off');
 await p.evaluate(()=>histRedo()); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>extCfg('bass')&&extCfg('bass').dev==='JN-80'),'Redo puts it back');
 r=await p.evaluate(()=>{ const d=JSON.parse(JSON.stringify(projectData())); S.ext={}; applyProject(d); return {d:d.ext,now:S.ext}; });
 ok(r.d&&r.d.bass.dev==='JN-80'&&r.now.bass&&r.now.bass.ch===1,'the setting saves with the song and comes back on reopening');

 // the synth isn't plugged in: Semitone's own sound, said plainly
 await p.evaluate(()=>{ __nlog.length=0; __fire('st_ext_state',{list:[{ch:hostCh('bass'),ok:false,why:'nodevice'}]}); }); await p.waitForTimeout(150);
 r=await p.evaluate(()=>({on:extOn('bass'),si:nativeSoundInfo(),ch:hostCh('bass'),own:engineOwns(),row:($('#arrRows .arr-row.track[data-track="bass"] .tr-out')||{}).textContent||''}));
 ok(!r.on&&r.si.parts.some(x=>x.ch===r.ch)&&!r.si.hostMix.some(x=>x.ch===r.ch),'not connected: Bass plays Semitone’s own sound');
 ok(/JN-80 isn’t connected/.test(await toast(p)),'and says so: '+await toast(p));
 ok(/JN-80 isn’t connected/.test(r.row)&&/Try again/.test(r.row),'the track shows it with Try again: '+r.row);
 await p.evaluate(()=>{ __nlog.length=0; $('#arrRows .arr-row.track[data-track="bass"] [data-trout][data-k="ext"]').click(); }); await p.waitForTimeout(100);
 ok((await sent(p,'st_ext')).length===1,'Try again asks the app again');
 await p.evaluate(()=>__fire('st_ext_state',{list:[{ch:hostCh('bass'),ok:true}],inputs:2})); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>extOn('bass')),'plugged in again: back on the synth');

 // exports: a synth can't play faster than real time, so print first
 await p.evaluate(async()=>{ exportOpen('audio'); await new Promise(q=>setTimeout(q,100)); await exportRun(); }); await p.waitForTimeout(150);
 r=await p.evaluate(()=>({msg:XW.msg,busy:XW.busy||XW.engine,t:($('#toast')||{}).textContent||'',btn:[...document.querySelectorAll('#toast button')].map(x=>x.textContent)}));
 ok(/Bass plays on JN-80/.test(r.msg)&&/Print Bass first, then export/.test(r.msg)&&!r.busy,'Export says to print Bass first: '+r.msg);
 ok(r.btn.includes('Print Bass'),'with a Print Bass button');
 r=await p.evaluate(async()=>{ XW.msg=''; exportOpen('audio',{what:'part',part:'drums'}); await new Promise(q=>setTimeout(q,60)); return extBlock([{only:'drums'}],'part'); });
 ok(r===null,'a stem of another part isn’t blocked');
 await p.evaluate(()=>{ try{ exClose(); }catch(e){} });
 m=await menuOf(p,bassHead); ok(m.some(x=>x.t==='Print Bass from JN-80 to an audio track'),'the track menu offers Print instead of Render');

 // Print one section: records in real time, then a track "Bass (JN-80)", Bass left out of that section, one undo step
 const pr=await p.evaluate(async()=>{ __nlog.length=0; const pn=performance.now.bind(performance), z=pn(); performance.now=()=>z+(pn()-z)*40; /* the test runs it 40x faster */
   const si=S.song.sections.findIndex((_,i)=>clipRead('bass',i).length), B=METERS[S.meter].B, secs=S.song.sections, from=secs.slice(0,si).reduce((a,x)=>a+x.bars*B,0), to=from+secs[si].bars*B;
   auBuf=async f=>{ const sr=44100, n=sr*40, a=new AudioBuffer({length:n,numberOfChannels:1,sampleRate:sr}), d=a.getChannelData(0); for(let i=0;i<n;i++) d[i]=Math.sin(i*.05)*.3; a.__f=f; return a; };
   const run=extPrint('bass',{si}); await new Promise(q=>setTimeout(q,80));
   const start=__nlog.filter(x=>x[0]==='st_take_start').map(x=>x[1]);
   __fire('st_take_started',{ok:true,print:true,inputs:2,chans:1}); await new Promise(q=>setTimeout(q,80));
   const tr=__nlog.filter(x=>x[0]==='st_transport'&&x[1].play).map(x=>x[1]);
   const prog=($('#consProg .cp-t')||{}).textContent||'';
   await new Promise(q=>{ const t=setInterval(()=>{ if(__nlog.some(x=>x[0]==='st_take_stop')){ clearInterval(t); q(); } },30); });
   __fire('st_take_done',{print:true,file:'Take_2026-12-10_101010.wav',frames:44100*20,dropped:0,inLat:.012,playAt:.5}); await run; performance.now=pn;
   const l=(S.loops||[]).find(q=>q.print&&q.print.p==='bass'); /* 21 Dec: a print is a loop on its own loop track */
   return {si,from,to,start,tr,prog,name:l&&ltName(l.tr),n:l?l.clips.length:0,off:l&&l.clips[0].off*60/S.bpm,tsi:l&&l.print.si,audio:!!(l&&LOOP.raw[l.id]),out:!!(S.secMute&&S.secMute.bass&&S.secMute.bass[si]),label:(H.past[H.past.length-1]||{}).label,nm:secs[si].name,t:($('#toast')||{}).textContent||'',job:!!CONS.job}; });
 ok(pr.start.length===1&&pr.start[0].print===true&&pr.start[0].input==='in2','Print starts a take on input 2 marked print: '+JSON.stringify(pr.start));
 ok(pr.tr.length>=1&&Math.abs(pr.tr[0].beat-pr.from)<1e-6&&pr.tr[0].once===true&&Math.abs(pr.tr[0].end-pr.to)<1e-6,'the song plays that section once (st_transport beat/once/end): '+JSON.stringify(pr.tr[0]));
 ok(/Printing Bass in .* from JN-80/.test(pr.prog),'progress with Cancel: '+pr.prog);
 ok(pr.name==='Bass (JN-80)'&&pr.n===1&&pr.tsi===pr.si&&pr.audio,'a new print track "Bass (JN-80)" with the recording in that section: '+JSON.stringify({name:pr.name,n:pr.n,si:pr.tsi}));
 ok(Math.abs(pr.off-(.5+.012-.004))<1e-6,'lined up: where the song started in the file + input delay + your nudge (0.508 s): '+pr.off);
 ok(pr.out,'Bass is left out of that section');
 ok(/Print Bass in .* from JN-80/.test(pr.label),'one undo step: '+pr.label);
 ok(/is now audio on “Bass \(JN-80\)”/.test(pr.t)&&!/discarded/i.test(pr.t),'it says what happened (no "Take discarded"): '+pr.t);
 ok(!pr.job,'the job is finished');
 r=await p.evaluate(()=>{ const a={id:(S.loops||[]).find(q=>q.print&&q.print.p==='bass').tr}, st=strip('song',a.id), sb=strip('song','bass'); return {vol:st.vol===sb.vol,pan:st.pan===sb.pan,fx:JSON.stringify(st.fx)===JSON.stringify(sb.fx)}; });
 ok(r.vol&&r.pan&&r.fx,'the new track takes Bass’s fader, pan and effects (the print is the synth before the strip)');
 r=await p.evaluate(()=>{ const bt=[...document.querySelectorAll('#toast button')].find(x=>/Put it back/.test(x.textContent)); if(bt) bt.click(); return {bt:!!bt,a:(S.loops||[]).some(q=>q.print&&q.print.p==='bass'),out:!!(S.secMute&&S.secMute.bass&&Object.values(S.secMute.bass).some(Boolean))}; });
 ok(r.bt&&!r.a&&!r.out,'Put it back removes the track and lets Bass play again');

 // cancel while printing: nothing placed
 r=await p.evaluate(async()=>{ __nlog.length=0; const n0=(S.loops||[]).length; const run=extPrint('bass'); await new Promise(q=>setTimeout(q,60)); __fire('st_take_started',{ok:true,print:true,inputs:2}); await new Promise(q=>setTimeout(q,60)); consCancel(); await new Promise(q=>setTimeout(q,200));
   const stop=__nlog.some(x=>x[0]==='st_take_stop'); __fire('st_take_done',{print:true,file:'x.wav',frames:100,playAt:.1,inLat:0}); await run; return {stop,same:(S.loops||[]).length===n0,t:($('#toast')||{}).textContent}; });
 ok(r.stop&&r.same&&/wasn’t printed/.test(r.t),'Cancel stops the recording and places nothing: '+r.t);

 // nothing came in on the input
 r=await p.evaluate(async()=>{ __nlog.length=0; const pn=performance.now.bind(performance), z=pn(); performance.now=()=>z+(pn()-z)*200; auBuf=async()=>new AudioBuffer({length:44100*5,numberOfChannels:1,sampleRate:44100}); const n0=(S.loops||[]).length;
   const si=S.song.sections.findIndex((_,i)=>clipRead('bass',i).length), run=extPrint('bass',{si}); await new Promise(q=>setTimeout(q,60)); __fire('st_take_started',{ok:true,print:true,inputs:2});
   await new Promise(q=>{ const t=setInterval(()=>{ if(__nlog.some(x=>x[0]==='st_take_stop')){ clearInterval(t); q(); } },30); }); __fire('st_take_done',{print:true,file:'y.wav',frames:44100*5,playAt:.1,inLat:0}); await run; performance.now=pn; return {same:(S.loops||[]).length===n0,t:($('#toast')||{}).textContent}; });
 ok(r.same&&/Nothing came in from JN-80 on Input 2/.test(r.t),'a silent recording says to check the cable: '+r.t);
 ok(!(await act(p,'Play a part on my synth…')||{}).why||(await act(p,'Play a part on my synth…')).on,'the menu action is on in the app');
 await p.close();

 // ---- an app without the outside-synth update ----
 p=await open({});
 m=await menuOf(p,bassHead); let o=m&&m.find(x=>x.t.startsWith('Play on my synth'));
 ok(o&&o.off&&/next app update/.test(o.why),'an older app greys it: '+(o&&o.why));
 r=await act(p,'Play a part on my synth…'); ok(r&&!r.on&&/next app update/.test(r.why),'and the menu action too');
 await p.close();

 // ---- inside FL Studio (the plug-in) ----
 p=await open({plugin:true,standalone:false,host:'FL Studio',extSynth:true});
 m=await menuOf(p,bassHead); o=m&&m.find(x=>x.t.startsWith('Play on my synth'));
 ok(o&&o.off&&o.why==='In FL Studio, use a MIDI Out channel','the plug-in greys it: '+(o&&o.why));
 r=await act(p,'Play a part on my synth…'); ok(r&&!r.on&&r.why==='In FL Studio, use a MIDI Out channel','and the menu action says why');
 r=await p.evaluate(()=>{ S.ext={bass:{dev:'JN-80',ch:1,in:'in2',off:0}}; return {on:extOn('bass'),own:engineOwns(),si:nativeSoundInfo().hostMix.length}; });
 ok(!r.on&&!r.own&&r.si===0,'a song with a synth part opened in the plug-in plays Semitone’s own sound');
 await p.close();

 // ---- the plain web page ----
 p=await open(null);
 m=await menuOf(p,bassHead); o=m&&m.find(x=>x.t.startsWith('Play on my synth'));
 ok(o&&o.off&&/Semitone Studio app/.test(o.why),'the web page greys it: '+(o&&o.why));
 r=await p.evaluate(()=>{ S.ext={bass:{dev:'JN-80',ch:1,in:'in2',off:0}}; return {on:extOn('bass'),d:projectData().ext}; });
 ok(!r.on&&r.d&&r.d.bass.dev==='JN-80','the web page keeps the setting in the song but plays its own sound');
 await p.close();

 ok(!errs.length,'no page errors '+errs.join(' | '));
 console.log(fails.length?'\n'+fails.length+' failed':'\nall passed'); await b.close(); process.exit(fails.length?1:0); })();
