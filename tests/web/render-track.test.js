// 6 Dec: right-click a track and render it to audio, like FL Studio's Consolidate. "Render <part> to an audio track" puts the part, as it
// sounds in the mix, on a new audio track lined up to the beats, mutes the part (M) and is one undo step; the audio stays with the song.
// "Export <part> as WAV / MP3" renders it alone over the whole song (like a stem) through the Export window's One part. MP3 is LAME (lamejs).
// In the app a plug-in part goes through the app's engine (st_bounce take:true / back:true); an older app says what it can't do yet.
const {chromium}=require('playwright'); const fs=require('fs'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async init=>{ const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}); p.on('pageerror',e=>errs.push(e.message+' '+String(e.stack||'').split('\n').slice(1,3).join(' | ')));
   await p.addInitScript(n=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} if(n){ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); window.__JUCE__={backend:{addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);},emitEvent:(id,v)=>{ if(id!=='st_audio_clip'&&id!=='st_timeline') __nlog.push([id,v]); if(id==='st_host_busy') setTimeout(()=>__fire('st_host_busyis',{loading:0,notes:false,clips:0}),20); }}}; } },init);
   await p.goto(url); await p.waitForTimeout(1300); if(init) await p.evaluate(n=>__fire('st_init',{plugin:false,host:'',project:'',recent:[],...n}),init); await p.waitForTimeout(300);
   await p.evaluate(()=>{ try{ startClose(); }catch(e){} ensureAudio(); try{ ac.suspend(); }catch(e){} }); return p; };
 const struct=(p,v)=>p.evaluate(async v=>{ const e=$('#structSel'); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,300)); S.demo=false; histCheck(true); },v);
 const menuOf=(p,sel)=>p.evaluate(async sel=>{ const el=document.querySelector(sel); if(!el) return null; const r=el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5})); await new Promise(q=>setTimeout(q,60)); const m=$('#ctxMenu'); return m&&!m.hidden?[...m.querySelectorAll('button,.ctx-h')].map(x=>x.textContent.trim()):null; },sel);
 const pick=(p,label)=>p.evaluate(l=>{ const bt=[...document.querySelectorAll('#ctxMenu button')].find(x=>x.textContent.trim().startsWith(l)); if(bt) bt.click(); return !!bt; },label);
 const idle=p=>p.waitForFunction(()=>!CONS.job&&!XW.busy&&!XW.engine,null,{timeout:240000});
 let r;

 // ---- the plain web page ----
 let p=null; if(!process.env.APP_ONLY){ p=await open(null); await struct(p,'radio');
 await p.evaluate(()=>{ xAdd('pad'); arrRender(); });
 const xid=await p.evaluate(()=>xList().slice(-1)[0].id);
 let m=await menuOf(p,'#arrRows .arr-row.track[data-track="bass"] .arr-name');
 ok(m&&m.includes('Render Bass to an audio track')&&m.includes('Export Bass as WAV')&&m.includes('Export Bass as MP3')&&m.some(x=>/Consolidate/.test(x)),'a track header’s right-click menu has Render to an audio track, Export as WAV and as MP3, and says it is FL’s Consolidate '+JSON.stringify(m));
 await p.evaluate(()=>ctxClose());
 m=await menuOf(p,`#arrRows .arr-row.track[data-track="${xid}"] .arr-name`); const xnm=await p.evaluate(id=>trName(id),xid);
 ok(m&&m.includes(`Render ${xnm} to an audio track`)&&m.includes(`Export ${xnm} as MP3`),'an added part has them too '+xnm);
 await p.evaluate(()=>ctxClose());
 r=await p.evaluate(()=>{ lensShow('mix'); renderStrips('song'); const st=document.querySelector('.strip[data-ch="bass"]'); if(!st) return null; return ctxFor(st.querySelector('.st-name,.st-n,b')||st).map(x=>Array.isArray(x)?x[0]:x); });
 ok(r&&r.includes('Render Bass to an audio track')&&r.includes('Export Bass as WAV'),'so does the Bass mixer strip '+JSON.stringify(r));
 r=await p.evaluate(()=>{ const c=document.querySelector('#arr [data-arrpart="bass"][data-arrsec="0"]'); return c?ctxFor(c).map(x=>Array.isArray(x)?x[0]:x):null; });
 ok(r&&r.some(x=>/^Render Bass in .+ to audio$/.test(x)),'a Bass clip offers to render just that section '+JSON.stringify(r&&r.filter(x=>/Render/.test(x))));
 await p.evaluate(()=>lensShow('write'));

 // Render Bass to an audio track
 // compare two renders in 4-second windows, sample by sample: the level of each and how far below it the difference is
 await p.evaluate(()=>{ window.__cmp=(A,T)=>{ const W=4*A.sampleRate, out=[], n=Math.min(A.length,T.length), db=x=>x<1e-12?-200:10*Math.log10(x); for(let i=0;i<n;i+=W){ let sa=0,st=0,sd=0; const m=Math.min(W,n-i); for(let c=0;c<2;c++){ const x=A.getChannelData(c), y=T.getChannelData(c); for(let k=i;k<i+m;k++){ sa+=x[k]*x[k]; st+=y[k]*y[k]; const q=x[k]-y[k]; sd+=q*q; } } out.push({t:Math.round(i/A.sampleRate),a:+db(sa/m/2).toFixed(1),b:+db(st/m/2).toFixed(1),d:sa>1e-12?+(db(sd)-db(sa)).toFixed(1):-200}); } return out; };
   window.__add=(X,Y)=>({sampleRate:X.sampleRate,length:Math.min(X.length,Y.length),getChannelData:c=>{ const x=X.getChannelData(c), y=Y.getChannelData(c), z=new Float32Array(Math.min(x.length,y.length)); for(let i=0;i<z.length;i++) z[i]=x[i]+y[i]; return z; }}); });
 const d0=await p.evaluate(async()=>{ window.__beforeBuf=await renderSpan({only:'bass',tail:0}); return JSON.parse(JSON.stringify(projectData())); });
 await menuOf(p,'#arrRows .arr-row.track[data-track="bass"] .arr-name'); await pick(p,'Render Bass to an audio track');
 await p.waitForTimeout(200); const prog=await p.evaluate(()=>{ const e=$('#consProg'); return e&&!e.hidden?e.textContent:''; }); await idle(p);
 r=await p.evaluate(()=>{ const a=auList().find(x=>x.cons==='bass'), tk=a?TAKES.filter(t=>t.tr===a.id):[], B=METERS[S.meter].B, secs=S.song.sections, dur=secs.reduce((s,sc,si)=>{ const v=viewCached(si); for(let b=0;b<sc.bars;b++) s+=barTiming({si,b,ch:(v.chords||[])[b]}).dur; return s; },0), buf=tk[0]&&tk[0].buf; let pk=0; if(buf) for(let c=0;c<buf.numberOfChannels;c++){ const d=buf.getChannelData(c); for(let i=0;i<d.length;i+=11) pk=Math.max(pk,Math.abs(d[i])); }
   const st=a&&S.mix[a.id]; let acc=0; const offs=secs.map((sc,si)=>{ const o=acc; const v=viewCached(si); for(let b=0;b<sc.bars;b++) acc+=barTiming({si,b,ch:(v.chords||[])[b]}).dur; return o; }), lined=tk.every(t=>t.beat0===0&&Math.abs(t.off-offs[t.si])<1e-3)&&new Set(tk.map(t=>t.si)).size===secs.length; return {lined,ring:tk.map(t=>t.ring?1:0).join(''),name:a&&a.name,input:a&&a.input,n:tk.length,secs:secs.length,first:tk[0]&&{si:tk[0].si,beat0:tk[0].beat0,off:tk[0].off},aud:tk.every(t=>t.aud&&!t.file),dur:buf&&buf.duration,want:dur,pk,bassOn:S.parts.bass.on,label:(H.past[H.past.length-1]||{}).label,flat:st&&st.pan===0&&!st.fx.some(Boolean)&&st.route&&st.route.out==='master'&&!Object.keys(st.route.sends).length,arm:AU.arm===(a&&a.id),toast:$('#toast').textContent}; });
 console.log(JSON.stringify(r));
 ok(/Rendering Bass… \d+%/.test(prog),'a progress line with Cancel shows while it renders '+prog);
 ok(r.name==='Bass (audio)'&&r.input==='stereo'&&r.n===r.secs&&r.first&&r.first.si===0&&r.first.beat0===0&&r.first.off===0&&r.aud&&r.lined,'a new stereo audio track “Bass (audio)”, one piece per section from the first beat, its audio kept like an imported take '+JSON.stringify({n:r.n,secs:r.secs,first:r.first}));
 ok(r.dur>=r.want-.05&&r.dur<r.want+12&&r.pk>.01,'the audio is the whole song long (plus what rings on after it) and not silent '+r.dur+' vs '+r.want);
 ok(r.ring===('0'.repeat(r.n-1)+'1'),'only the last piece plays its tail on past the section end '+r.ring);
 ok(r.bassOn===false&&r.label==='Render Bass to audio'&&r.flat&&!r.arm,'Bass is muted (not deleted), one undo step “Render Bass to audio”, the new strip is flat and straight to the master, and nothing is armed');
 ok(/Bass is now audio on “Bass \(audio\)”/.test(r.toast)&&/muted \(M\), not deleted/.test(r.toast)&&/won’t follow/.test(r.toast)&&/Put it back/.test(r.toast),'the toast says what happened, that it won’t follow later changes, and offers to put it back '+r.toast);
 r=await p.evaluate(async()=>{ const a=auList().find(x=>x.cons==='bass'), b=await renderSpan({only:'au:'+a.id,tail:0}); return __cmp(__beforeBuf,b); });
 { const bad=r.filter(w=>w.a>-90&&(w.d>-45||Math.abs(w.a-w.b)>.25)); ok(r.length>25&&!bad.length,'the audio track sounds as Bass did, the whole song through (Outro fade once, no dips at section joins, no dulling): every 4 s window within 0.25 dB and the difference 45 dB down '+JSON.stringify(bad.length?bad:r.slice(-4))); }
 r=await p.evaluate(async()=>{ const id=auList().find(x=>x.cons==='bass').id; histUndo(); await new Promise(q=>setTimeout(q,200)); const u={track:auList().some(x=>x.cons==='bass'),takes:TAKES.filter(t=>t.tr===id).length,bassOn:S.parts.bass.on}; histRedo(); await new Promise(q=>setTimeout(q,400)); const a=auList().find(x=>x.cons==='bass'); return {u,r:{track:!!a,takes:a?TAKES.filter(t=>t.tr===a.id&&t.buf).length:0,bassOn:S.parts.bass.on}}; });
 ok(!r.u.track&&r.u.takes===0&&r.u.bassOn===true,'one Undo takes the track and its audio away and turns Bass back on '+JSON.stringify(r.u));
 ok(r.r.track&&r.r.takes>0&&r.r.bassOn===false,'Redo brings it all back, audio included '+JSON.stringify(r.r));
 r=await p.evaluate(async d0=>{ const d1=JSON.parse(JSON.stringify(projectData())), a=auList().find(x=>x.cons==='bass'), aud=TAKES.find(t=>t.tr===a.id).aud; applyProject(d0); await new Promise(q=>setTimeout(q,300)); const other={track:auList().some(x=>x.cons==='bass'),takes:TAKES.filter(t=>t.aud===aud).length}; delete TKA.buf[aud]; applyProject(d1); await new Promise(q=>setTimeout(q,800)); return {other,saved:d1.takes.filter(t=>t.aud===aud).length,back:TAKES.filter(t=>t.aud===aud&&t.buf).length,track:auList().some(x=>x.cons==='bass')}; },d0);
 ok(!r.other.track&&r.other.takes===0,'another song doesn’t get the rendered audio '+JSON.stringify(r.other));
 ok(r.saved>0&&r.back===r.saved&&r.track,'saving and reopening the song keeps the track and its audio '+JSON.stringify(r));
 // Put it back from the toast
 r=await p.evaluate(async()=>{ const a=auList().find(x=>x.cons==='bass'); consBack('nothing on top',a.id,'bass',null,TAKES.filter(t=>t.tr===a.id),true); await new Promise(q=>setTimeout(q,100)); return {track:auList().some(x=>x.cons==='bass'),on:S.parts.bass.on,label:(H.past[H.past.length-1]||{}).label}; });
 ok(!r.track&&r.on&&r.label==='Put Bass back','Put it back, after other changes, removes the track and unmutes Bass as its own step '+JSON.stringify(r));
 // one section of Bass with an echo: it sounds as before, its echo ringing on into the next section; then Undo
 r=await p.evaluate(async()=>{ const keep=JSON.parse(JSON.stringify(strip('song','bass').fx)); strip('song','bass').fx=[{type:'echo',on:true,p:{style:'Digital',time:'1/4',fb:.6,tone:6000,wob:0,send:1,mix:.5}}];
   const B=METERS[S.meter].B, secs=S.song.sections, from=0, to=(secs[0].bars+secs[1].bars+secs[2].bars)*B, A=await renderSpan({only:'bass',from,to,tail:0}); consRender('bass',{si:1}); await new Promise(q=>{ const t=setInterval(()=>{ if(!CONS.job){ clearInterval(t); q(); } },50); });
   const a=auList().find(x=>x.cons==='bass'), tk=a?TAKES.filter(t=>t.tr===a.id):[], T=__add(await renderSpan({only:'bass',from,to,tail:0}),await renderSpan({only:'au:'+a.id,from,to,tail:0}));
   const out={n:tk.length,ring:tk[0]&&tk[0].ring,len:tk[0]&&+tk[0].buf.duration.toFixed(2),span:+secs.slice(1,2).reduce((s,sc)=>s+sc.bars*B*60/S.bpm,0).toFixed(2),cmp:__cmp(A,T)}; histUndo(); await new Promise(q=>setTimeout(q,200)); strip('song','bass').fx=keep; out.undone=!auList().some(x=>x.cons==='bass')&&!(S.secMute&&S.secMute.bass&&S.secMute.bass[1]); return out; });
 /* where the echo of one section overlaps the notes of the next, the strip's compressor and saturation act on them apart instead of together (as in FL), so allow 35 dB */
 { const bad=r.cmp.filter(w=>w.a>-90&&(w.d>-35||Math.abs(w.a-w.b)>.25)); ok(r.n===1&&r.ring&&r.len>r.span+.1&&!bad.length&&r.undone,'Bass in one section rendered with its echo: one piece whose echo rings on into the next section, sounding as before there and in that section, and Undo takes it away '+JSON.stringify({n:r.n,len:r.len,span:r.span,bad,undone:r.undone})); }
 // one section from a clip
 r=await p.evaluate(async()=>{ const si=S.song.sections.findIndex((_,i)=>clipRead('lead',i).length), nm=S.song.sections[si].name; consRender('lead',{si}); await new Promise(q=>{ const t=setInterval(()=>{ if(!CONS.job){ clearInterval(t); q(); } },50); }); const a=auList().find(x=>x.cons==='lead'), tk=a?TAKES.filter(t=>t.tr===a.id):[]; return {want:si,n:tk.length,si:tk[0]&&tk[0].si,leadOn:S.parts.lead.on,out:!!(S.secMute&&S.secMute.lead&&S.secMute.lead[si]),label:(H.past[H.past.length-1]||{}).label,nm}; });
 ok(r.n===1&&r.si===r.want&&r.leadOn===true&&r.out&&r.label===`Render Melody in ${r.nm} to audio`,'a clip renders just its section: one piece, Melody left out of that section only '+JSON.stringify(r));
 // rendering a rendered track again doesn't stack "(audio)" in its name
 r=await p.evaluate(async()=>{ const a=auList().find(x=>x.cons==='lead'); consRender(a.id); await new Promise(q=>{ const t=setInterval(()=>{ if(!CONS.job){ clearInterval(t); q(); } },50); }); const b=auList().find(x=>x.cons===a.id); return {from:a.name,name:b&&b.name}; });
 ok(r.from==='Melody (audio)'&&r.name==='Melody (audio) 2','rendering “Melody (audio)” again makes “Melody (audio) 2”, not “(audio) (audio)” '+JSON.stringify(r));
 // silent and muted parts say so
 r=await p.evaluate(async()=>{ const n0=auList().length; S.parts.chords.on=false; consRender('chords'); const t1=$('#toast').textContent; S.parts.chords.on=true; S.secMute={...(S.secMute||{}),drums:Object.fromEntries(S.song.sections.map((_,i)=>[i,true]))}; consRender('drums'); await new Promise(q=>{ const t=setInterval(()=>{ if(!CONS.job){ clearInterval(t); q(); } },50); }); const t2=$('#toast').textContent; delete S.secMute.drums; return {t1,t2,same:auList().length===n0}; });
 ok(/Chords is muted/.test(r.t1)&&/Drums has nothing playing/.test(r.t2)&&r.same,'a muted part and a part with nothing playing say so and make no empty track '+JSON.stringify(r));
 // Export as WAV and MP3 (downloads)
 const beats=await p.evaluate(()=>({beats:S.song.totalBars*METERS[S.meter].B,bpm:S.bpm,tail:exOpt().tail}));
 await menuOf(p,'#arrRows .arr-row.track[data-track="bass"] .arr-name');
 let [dl]=await Promise.all([p.waitForEvent('download',{timeout:240000}),pick(p,'Export Bass as WAV')]); let fp=await dl.path(), u=fs.readFileSync(fp);
 const frames=u.readUInt32LE(40)/4, want=Math.round((beats.beats*60/beats.bpm+beats.tail)*44100);
 ok(/ - Bass\.wav$/.test(dl.suggestedFilename())&&u.toString('latin1',0,4)==='RIFF'&&Math.abs(frames-want)<=2,'Export Bass as WAV downloads a WAV as long as a stem '+dl.suggestedFilename()+' '+frames+'/'+want);
 r=await p.evaluate(()=>({what:XW.what,part:XW.part,open:!$('#exModal').hidden,t:$('#exProg').textContent,radios:[...document.querySelectorAll('#exAudio [name="exWhat"]')].map(x=>x.value)})); await idle(p);
 ok(r.what==='part'&&r.part==='bass'&&r.open&&r.radios.join()==='song,stems,part,sec,range','it runs in the Export window as One part: Bass, with its progress and Cancel '+JSON.stringify(r));
 await p.evaluate(()=>exClose()); await menuOf(p,'#arrRows .arr-row.track[data-track="bass"] .arr-name');
 const t0=Date.now(); [dl]=await Promise.all([p.waitForEvent('download',{timeout:240000}),pick(p,'Export Bass as MP3')]); fp=await dl.path(); u=fs.readFileSync(fp); const took=Date.now()-t0;
 const sync=(u[0]===0xFF&&(u[1]&0xE0)===0xE0)||u.toString('latin1',0,3)==='ID3', secs=beats.beats*60/beats.bpm+beats.tail, kb=u.length*8/1000/secs;
 r=await p.evaluate(async b64=>{ const s=atob(b64), a=new Uint8Array(s.length); for(let i=0;i<s.length;i++) a[i]=s.charCodeAt(i); const c=new OfflineAudioContext(2,1,44100); const bf=await c.decodeAudioData(a.buffer); return {dur:bf.duration,fmt:exFmt(),saved:exOpt().fmt}; },u.toString('base64'));
 console.log('mp3',u.length,'bytes',kb.toFixed(0),'kbps',took,'ms');
 ok(/ - Bass\.mp3$/.test(dl.suggestedFilename())&&sync&&kb>150&&kb<240&&Math.abs(r.dur-secs)<.2,'Export Bass as MP3 downloads a real 192 kbps MP3 of the same length '+JSON.stringify({n:dl.suggestedFilename(),kb:kb.toFixed(0),dur:r.dur,secs}));
 ok(r.fmt==='mp3'&&r.saved==='wav','the right-click picks MP3 for that export only; the window’s saved choice stays WAV '+JSON.stringify(r));
 await idle(p);
 r=await p.evaluate(()=>{ exportOpen('audio'); const o={fmt:$('#exFmt').value,bits:!!$('#exBits')}; $('#exFmt').value='mp3'; $('#exFmt').dispatchEvent(new Event('change',{bubbles:true})); o.kbps=!!$('#exKbps')&&$('#exKbps').value; o.credit=/LAME \(lame\.sourceforge\.net\), through lamejs, LGPL/.test($('#exAudio').textContent); o.label=$('#exAudio .pt-h .label').textContent; o.saved=exOpt().fmt; $('#exFmt').value='wav'; $('#exFmt').dispatchEvent(new Event('change',{bubbles:true})); exClose(); return o; });
 ok(r.fmt==='wav'&&r.bits&&r.kbps==='192'&&r.credit&&r.label==='MP3 files'&&r.saved==='mp3','the Export window has a File type choice (WAV by default, MP3 at 192 or 320 kbps) and credits LAME '+JSON.stringify(r));
 r=await p.evaluate(()=>{ const a=actSearch('consolidate').map(x=>x.a.label), b=actSearch('mp3').map(x=>x.a.label); actRun('About this build'); const about=$('#toast').textContent; const was=SHELL.part; SHELL.part='loops'; actRun('Render the selected track to audio'); const loops=$('#toast').textContent; SHELL.part=was; return {a,b,about,loops}; });
 ok(r.a[0]==='Render the selected track to audio'&&r.b.includes('Export the selected track…')&&/MP3 files are made with LAME \(lame\.sourceforge\.net\), through lamejs, LGPL licence/.test(r.about)&&/Loops can’t become an audio track, but you can export them/.test(r.loops)&&!/Pick a track first/.test(r.loops),'Ctrl+K finds “consolidate” and “mp3”, and About credits LAME '+JSON.stringify(r));
 r=await p.evaluate(()=>{ SHELL.part='bass'; actRun('Export the selected track…'); const o={what:XW.what,part:XW.part,open:!$('#exModal').hidden}; exClose(); return o; });
 ok(r.what==='part'&&r.part==='bass'&&r.open,'Mix › Export the selected track… opens the window on that part '+JSON.stringify(r));
 r=await p.evaluate(async()=>{ const pg=mbItems?mbItems('Mix').map(x=>x.label||x[0]):[]; return pg; });
 ok(r.includes('Render the selected track to audio'),'Mix has Render the selected track to audio');
 await p.close(); }

 // ---- the app: a plug-in on Chords renders through the engine ----
 p=await open({bounce2:true,bounceBack:true,convert:true}); await struct(p,'loop');
 r=await p.evaluate(()=>{ BOOT.ready=true; HOSTS.bad=new Set(); S.parts.chords.sound='h:VST3-P-1'; try{ hostSync(); }catch(e){} __nlog.length=0; window.__tb={}; window.auBuf=f=>{ const bf=ac.createBuffer(2,Math.round(44100*S.song.totalBars*METERS[S.meter].B*60/S.bpm),44100); const d=bf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=.2*Math.sin(i/20); __tb[f]=1; return Promise.resolve(bf); }; return {own:engineOwns(),ch:hostCh('chords'),beats:S.song.totalBars*METERS[S.meter].B}; });
 ok(r.own,'a plug-in on Chords: the app plays the song');
 const ch=r.ch, beats2=r.beats;
 await menuOf(p,'#arrRows .arr-row.track[data-track="chords"] .arr-name'); await pick(p,'Render Chords to an audio track');
 await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_bounce'),null,{timeout:30000});
 r=await p.evaluate(()=>(__nlog.find(x=>x[0]==='st_bounce')||[])[1]);
 ok(r.take===true&&r.dry===true&&r.pre===true&&r.tail===-1&&r.from===0&&r.to===beats2&&Array.isArray(r.solo)&&r.solo.includes(ch)&&/^Render_Chords_/.test(r.name),'the plug-in part is rendered by the app alone (solo its channels), without the master chain, its tail kept until it is quiet, into the Takes folder '+JSON.stringify(r));
 await p.evaluate(()=>__fire('st_bounce_progress',{i:0,n:1,frac:.5,pct:50})); await p.waitForTimeout(60);
 r=await p.evaluate(()=>$('#consProg').textContent); ok(/Rendering Chords with your plug-ins… 50%/.test(r)&&/Cancel/.test(r),'the progress follows the app '+r);
 await p.evaluate(()=>__fire('st_bounce_done',{ok:true,file:'Render_Chords_x.wav',path:'C:/x/Render_Chords_x.wav',i:0,n:1})); await idle(p); await p.waitForTimeout(100);
 r=await p.evaluate(()=>{ const a=auList().find(x=>x.cons==='chords'), tk=a?TAKES.filter(t=>t.tr===a.id):[]; return {a:!!a,n:tk.length,file:tk.every(t=>t.file==='Render_Chords_x.wav'&&!t.aud),loaded:!!__tb['Render_Chords_x.wav'],on:S.parts.chords.on,saved:projectData().takes.filter(t=>t.file==='Render_Chords_x.wav').length}; });
 ok(r.a&&r.n>0&&r.file&&r.loaded&&r.on===false&&r.saved===r.n,'the app’s file becomes a take of the new track, like a recording, and Chords is muted '+JSON.stringify(r));
 // Cancel
 await p.evaluate(()=>{ __nlog.length=0; S.parts.bass.sound='h:VST3-P-1'; try{ hostSync(); }catch(e){} }); const n0=await p.evaluate(()=>auList().length);
 await p.evaluate(()=>{ consRender('bass'); }); await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_bounce'),null,{timeout:30000});
 await p.click('#consStop'); r={cancel:await p.evaluate(()=>__nlog.some(x=>x[0]==='st_bounce_cancel'))}; await p.evaluate(()=>__fire('st_bounce_done',{ok:false,cancelled:true,i:0,n:1})); await idle(p);
 r={...r,...await p.evaluate(n0=>({same:auList().length===n0,t:$('#toast').textContent,on:S.parts.bass.on,hid:$('#consProg').hidden,ren:S.rendering}),n0)};
 ok(r.cancel&&r.same&&/Stopped/.test(r.t)&&r.on&&r.hid&&!r.ren,'Cancel asks the app to stop and changes nothing '+JSON.stringify(r));
 // Export as MP3 through the engine: the WAV comes back to the page (st_bounce_data), the page makes the MP3
 const wavB64=(()=>{ const n=44100, buf=Buffer.alloc(44+n*4); buf.write('RIFF',0); buf.writeUInt32LE(36+n*4,4); buf.write('WAVE',8); buf.write('fmt ',12); buf.writeUInt32LE(16,16); buf.writeUInt16LE(1,20); buf.writeUInt16LE(2,22); buf.writeUInt32LE(44100,24); buf.writeUInt32LE(44100*4,28); buf.writeUInt16LE(4,32); buf.writeUInt16LE(16,34); buf.write('data',36); buf.writeUInt32LE(n*4,40); for(let i=0;i<n;i++){ const v=Math.round(8000*Math.sin(2*Math.PI*440*i/44100)); buf.writeInt16LE(v,44+i*4); buf.writeInt16LE(v,46+i*4); } return buf.toString('base64'); })();
 await p.evaluate(()=>{ __nlog.length=0; consExport('bass','mp3'); }); await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_bounce'),null,{timeout:30000});
 r=await p.evaluate(()=>(__nlog.find(x=>x[0]==='st_bounce')||[])[1]);
 ok(r.back===true&&!!r.id&&!r.take&&Array.isArray(r.solo)&&/ - Bass$/.test(r.name),'MP3 through the plug-ins asks the app for the WAV back '+JSON.stringify({back:r.back,id:r.id,name:r.name}));
 await p.evaluate(([id,b64])=>{ __fire('st_bounce_data',{id,name:'x.wav',i:0,n:1,b64}); __fire('st_bounce_done',{ok:true,i:0,n:1}); },[r.id,wavB64]);
 await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_pack_show'),null,{timeout:60000});
 r=await p.evaluate(()=>{ const f=__nlog.filter(x=>x[0]==='st_pack_file').map(x=>x[1]); const s=atob(f[0].b64); return {names:[...new Set(f.map(x=>x.name))],head:[s.charCodeAt(0),s.charCodeAt(1)],folder:f[0].folder}; });
 ok(r.names.length===1&&/ - Bass\.mp3$/.test(r.names[0])&&r.head[0]===255&&(r.head[1]&0xE0)===0xE0,'the page encodes it and saves the MP3 in its own Exports folder '+JSON.stringify(r));
 r=await p.evaluate(f=>{ __fire('st_pack_done',{folder:f,files:1}); return $('#exProg').textContent; },r.folder); ok(/Saved 1 MP3 file with your plug-ins in Documents\/Semitone Studio\/Exports\//.test(r),'and says where '+r);
 await idle(p); await p.evaluate(()=>exClose()); await p.close();

 // ---- an older app (no bounceBack): a plug-in part can't come back as audio yet ----
 p=await open({bounce2:true,convert:true}); await struct(p,'loop');
 r=await p.evaluate(()=>{ BOOT.ready=true; HOSTS.bad=new Set(); S.parts.chords.sound='h:VST3-P-1'; try{ hostSync(); }catch(e){} __nlog.length=0; const n0=auList().length; consRender('chords'); return {t:$('#toast').textContent,sent:__nlog.some(x=>x[0]==='st_bounce'),same:auList().length===n0,btn:[...document.querySelectorAll('#toast button')].map(x=>x.textContent)}; });
 ok(/needs its next update/.test(r.t)&&!r.sent&&r.same&&r.btn.includes('Export Chords as WAV'),'an older app says rendering a plug-in into a track needs the next update and offers Export as WAV '+JSON.stringify(r));
 r=await p.evaluate(()=>{ __nlog.length=0; exportOpen('audio',{what:'part',part:'chords',fmt:'mp3'}); exportRun(); return {t:$('#exProg').textContent,sent:__nlog.some(x=>x[0]==='st_bounce')}; });
 ok(/MP3 with your plug-ins needs the next app update/.test(r.t)&&!r.sent,'and MP3 through the plug-ins says the same '+JSON.stringify(r));
 await p.evaluate(()=>{ exClose(); __nlog.length=0; consExport('bass','mp3'); }); await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_pack_show'),null,{timeout:120000});
 r=await p.evaluate(()=>({snd:XW.snd,bounce:__nlog.some(x=>x[0]==='st_bounce'),names:[...new Set(__nlog.filter(x=>x[0]==='st_pack_file').map(x=>x[1].name))]}));
 ok(r.snd==='own'&&!r.bounce&&r.names.length===1&&/ - Bass.mp3$/.test(r.names[0]),'a part with no plug-in still exports as MP3 there: Semitone makes it '+JSON.stringify(r));
 await p.close();

 ok(!errs.length,'no page errors '+errs.slice(0,3).join(' || '));
 await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall passed'); process.exit(fails.length?1:0); })().catch(e=>{ console.error(e); process.exit(1); });
