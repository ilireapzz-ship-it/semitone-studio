// 6 Dec: "Listen on" is now Speaker check, a built-in plug-in on the master bus (like FL's master-bus plug-ins). Its window has big
// speaker buttons (the current one lit), Bypass and Remove. Monitoring only: exports, stems and Render to audio never hear it.
// It saves with the song and a song that opens with it on says so; the master strip shows a lit chip. Ctrl+K finds it.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async app=>{ const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}); p.on('pageerror',e=>errs.push(e.message));
   await p.addInitScript(app=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} if(app){ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); window.__JUCE__={backend:{addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);},emitEvent:(id,v)=>{ if(id!=='st_audio_clip'&&id!=='st_timeline') __nlog.push([id,v]); }}}; } },app);
   await p.goto(url); await p.waitForTimeout(1300); if(app) await p.evaluate(()=>__fire('st_init',{plugin:false,host:'',project:'',recent:[]})); await p.waitForTimeout(200);
   await p.evaluate(()=>{ try{ startClose(); }catch(e){} S.demo=false; ensureAudio(); }); return p; };
 let p=await open(false), r;
 await p.evaluate(()=>{ lensShow('mix'); shellDock('mix'); }); await p.waitForTimeout(300);

 // the old row of Listen on buttons is gone; one shortcut opens the plug-in
 r=await p.evaluate(()=>({old:document.querySelectorAll('[data-listen]').length,btn:!!document.querySelector('#mixListen [data-lsopen]'),chip:!!document.querySelector('#cMix .strip[data-ch="master"] .ls-chip'),listen:S.listen}));
 ok(r.old===0&&r.btn&&!r.chip&&!r.listen,'no Listen on button row any more, a Speaker check shortcut instead, and nothing on the master yet '+JSON.stringify(r));

 // part strips don't offer it; the master's slot picker does
 r=await p.evaluate(()=>{ FXED.song={ch:'bass',i:0}; renderStrips('song'); const o=[...document.querySelectorAll('#cMix [data-fxtype] option')].find(x=>/Speaker check/.test(x.textContent)); const part=o?{t:o.textContent,dis:o.disabled}:null; FXED.song={ch:'master',i:0}; renderStrips('song'); const m=[...document.querySelectorAll('#cMix [data-fxtype] option')].find(x=>x.value==='ls:check'); return {part,master:m&&!m.disabled&&m.textContent}; });
 ok(r.part&&r.part.dis&&/master bus only/.test(r.part.t)&&/Speaker check/.test(r.master||''),'a part strip says Speaker check is for the master bus only; the master offers it '+JSON.stringify(r));
 const fx0=await p.evaluate(()=>strip('song','master').fx.filter(Boolean).length);
 await p.selectOption('#cMix [data-fxtype]','ls:check'); await p.waitForTimeout(150);
 r=await p.evaluate(()=>{ const P=$('#lsPop'); return {open:!!P&&!P.hidden,btns:[...P.querySelectorAll('[data-lsmode]')].map(x=>x.querySelector('b').textContent),lit:[...P.querySelectorAll('[data-lsmode][aria-pressed="true"]')].map(x=>x.dataset.lsmode),note:P.querySelector('.ls-note').textContent,by:!!P.querySelector('[data-lsby]'),listen:S.listen,fx:strip('song','master').fx.filter(Boolean).length,chip:!!document.querySelector('#cMix .strip[data-ch="master"] .ls-chip'),label:(H.past[H.past.length-1]||{}).label}; });
 ok(r.open&&r.btns.join()==='Studio,Phone,Laptop,Earbuds,Car'&&r.lit.join()==='studio'&&r.by&&/Only what you hear — exports skip it/.test(r.note),'picking it opens its window: big speaker buttons (Studio lit), Bypass, and “Only what you hear — exports skip it” '+JSON.stringify(r));
 ok(r.listen&&r.listen.mode==='studio'&&r.fx===fx0&&r.chip&&r.label==='Add Speaker check to the master','it sits on the master as its own chip, not one of the effect slots (so nothing sends it to the engine’s mix), one undo step '+JSON.stringify({l:r.listen,fx:r.fx,label:r.label}));

 // pick a speaker: the page's filter follows, the chip lights
 const filters=()=>p.evaluate(()=>{ const g=ac.createGain(), o=ac.createBiquadFilter.bind(ac); let n=[]; ac.createBiquadFilter=()=>{ const f=o(); n.push(f); return f; }; try{ listenInto(g); }finally{ delete ac.createBiquadFilter; } g.disconnect(); return n.map(f=>f.type+':'+Math.round(f.frequency.value)); });
 ok((await filters()).length===0,'Studio leaves the sound alone');
 await p.click('#lsPop [data-lsmode="phone"]'); await p.waitForTimeout(100);
 r=await p.evaluate(()=>({mode:LISTEN.mode,lit:[...document.querySelectorAll('#lsPop [data-lsmode][aria-pressed="true"]')].map(x=>x.dataset.lsmode),chip:(document.querySelector('#cMix .strip[data-ch="master"] .ls-chip')||{}).className,card:[...document.querySelectorAll('#mixSide .mcc-row')].map(x=>x.textContent).find(x=>/Speaker check/.test(x)),label:(H.past[H.past.length-1]||{}).label}));
 const f1=await filters();
 ok(r.mode==='phone'&&r.lit.join()==='phone'&&/ls-lit/.test(r.chip||'')&&/Speaker check: Phone/.test(r.card||'')&&r.label==='Speaker check: Phone','Phone lights up, the master strip’s chip lights, the master card says so '+JSON.stringify(r));
 ok(f1.join()==='highpass:350,lowpass:7000','what you hear goes through the phone filter '+f1.join());
 // the lit chip shows inside the master's small Inserts box at normal screen sizes, and the top bar says so in every lens
 const seen=(sel)=>p.evaluate(s=>{ const el=document.querySelector(s); if(!el||el.closest('[hidden]')) return false; const r=el.getBoundingClientRect(); if(!(r.width&&r.height)||r.top<0||r.bottom>innerHeight) return false; for(let q=el.parentElement;q&&q!==document.body;q=q.parentElement){ const c=getComputedStyle(q); if(c.display==='none'||c.visibility==='hidden') return false; if(/(auto|scroll|hidden)/.test(c.overflowY)){ const b=q.getBoundingClientRect(); if(r.bottom>b.bottom+1||r.top<b.top-1) return false; } } return true; },sel);
 for(const [w,h] of [[1440,900],[1280,800]]){ await p.setViewportSize({width:w,height:h}); await p.evaluate(()=>{ lsClose(); renderStrips('song'); }); await p.waitForTimeout(150);
   ok(await seen('#cMix .strip[data-ch="master"] .ls-chip.ls-lit'),`at ${w}x${h} the lit Speaker chip is in view in the master's Inserts, without scrolling`); }
 for(const [w,h] of [[1440,900],[1000,650],[1024,680]]) for(const lens of ['mix','write','produce']){ await p.setViewportSize({width:w,height:h}); await p.evaluate(l=>{ lensShow(l); },lens); await p.waitForTimeout(150);
   ok(await seen('#lsBadge'),`at ${w}x${h} in ${lens} the top bar shows the lit “Phone speakers” badge`); }
 r=await p.evaluate(()=>{ lensShow('mix'); const t=document.querySelector('.mix-side-tab'); return {tab:t&&t.textContent,badge:$('#lsBadge').textContent}; });
 ok(/Speaker: Phone/.test(r.tab||'')&&/Phone speakers/.test(r.badge),'the folded Master tab and the badge name the speaker '+JSON.stringify(r));
 await p.click('#lsBadge'); await p.waitForTimeout(100);
 r=await p.evaluate(()=>{ const P=$('#lsPop').getBoundingClientRect(), B=$('#lsBadge').getBoundingClientRect(); return {open:!$('#lsPop').hidden,near:Math.abs(P.top-(B.bottom+6))<3}; });
 ok(r.open&&r.near,'the badge opens Speaker check right under it '+JSON.stringify(r));
 await p.evaluate(()=>lsClose()); await p.setViewportSize({width:1440,height:900}); await p.evaluate(()=>{ lensShow('mix'); shellDock('mix'); }); await p.waitForTimeout(200);
 // opened from Ctrl+K it sits by the master's chip, not in the middle of the screen
 r=await p.evaluate(()=>{ actRun('Speaker check on the master…'); const P=$('#lsPop').getBoundingClientRect(), C=document.querySelector('#cMix .mstrip .ls-chip').getBoundingClientRect(); return {dx:Math.round(Math.abs(P.left-Math.min(C.left,innerWidth-P.width-8))),dy:Math.round(Math.min(Math.abs(P.top-(C.bottom+6)),Math.abs(P.bottom-(C.top-6))))}; });
 ok(r.dx<3&&r.dy<3,'opened from Ctrl+K, the window sits next to the master’s chip '+JSON.stringify(r));
 await p.click('#lsPop [data-lsmode="phone"]').catch(()=>{});
 // bypass
 await p.click('#lsPop [data-lsby]'); await p.waitForTimeout(100);
 r=await p.evaluate(()=>({mode:LISTEN.mode,by:S.listen.by,chip:(document.querySelector('#cMix .strip[data-ch="master"] .ls-chip')||{}).className}));
 ok(r.mode==='studio'&&r.by&&!/ls-lit/.test(r.chip)&&/off/.test(r.chip)&&(await filters()).length===0,'Bypass: you hear the mix as it is, the chip goes dark '+JSON.stringify(r));
 await p.click('#lsPop [data-lsby]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>LISTEN.mode==='phone'),'Bypass again turns it back on');
 // Esc closes its window; the chip opens it again
 await p.keyboard.press('Escape'); await p.waitForTimeout(80);
 r=await p.evaluate(()=>({pop:$('#lsPop').hidden,mix:!document.querySelector('.dock-pane[data-pane="mix"]').hidden}));
 ok(r.pop&&r.mix,'Esc closes its window and nothing behind it '+JSON.stringify(r));
 await p.click('#cMix .strip[data-ch="master"] .ls-chip .fx-n'); await p.waitForTimeout(80);
 ok(await p.evaluate(()=>!$('#lsPop').hidden),'clicking the master’s chip opens it again');
 // undo
 await p.evaluate(()=>{ actRun('Undo'); }); await p.waitForTimeout(250);
 r=await p.evaluate(()=>({l:S.listen,m:LISTEN.mode}));
 ok(r.l&&r.l.by&&r.m==='studio','Undo goes back a step (to bypassed) and what you hear follows '+JSON.stringify(r));
 await p.evaluate(()=>{ actRun('Redo'); }); await p.waitForTimeout(250);

 // exports and Render to audio sound the same with it on and off
 await p.evaluate(()=>{ window.__seed=()=>{ let s=12345; Math.random=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; };
   window.__diff=(A,B)=>{ let sa=0, sd=0, n=Math.min(A.length,B.length); for(let c=0;c<2;c++){ const x=A.getChannelData(c), y=B.getChannelData(c); for(let i=0;i<n;i++){ sa+=x[i]*x[i]; const q=x[i]-y[i]; sd+=q*q; } } return {d:+(10*Math.log10(Math.max(1e-30,sd)/Math.max(1e-30,sa))).toFixed(1),la:A.length,lb:B.length}; }; });
 // renders aren't bit-identical from one to the next (the first one fills caches; tiny timing jitter after), so: warm up, then the difference must be far below the music (a phone filter would be within a few dB)
 r=await p.evaluate(async()=>{ const B=METERS[S.meter].B; await renderSpan({from:0,to:B*8,tail:0}); __seed(); const on=await renderSpan({from:0,to:B*8,tail:0}); const was=S.listen; S.listen=null; listenSync({play:false}); __seed(); const off=await renderSpan({from:0,to:B*8,tail:0}); S.listen=was; listenSync({play:false}); let pk=0; const d=on.getChannelData(0); for(let i=0;i<d.length;i+=7) pk=Math.max(pk,Math.abs(d[i])); return {...__diff(on,off),pk,mode:LISTEN.mode}; });
 ok(r.d<-50&&r.la===r.lb&&r.pk>.01&&r.mode==='phone','a render of the song is the same (difference over 50 dB down) with Speaker check on Phone and with it off '+JSON.stringify(r));
 const dlBytes=async()=>{ await p.evaluate(()=>{ __seed(); S.loopSel={a:0,b:2}; exportOpen('audio'); }); await p.check('#exAudio [name="exWhat"][value="range"]'); await p.selectOption('#exTail','0'); const dl=p.waitForEvent('download',{timeout:120000}); await p.click('#exGo'); const d=await dl; await p.waitForFunction(()=>!XW.busy,null,{timeout:120000}); const buf=require('fs').readFileSync(await d.path()); await p.evaluate(()=>exClose()); return buf; };
 const wOn=await dlBytes(); await p.evaluate(()=>{ S.listen=null; listenSync({play:false}); }); const wOff=await dlBytes(); await p.evaluate(()=>{ S.listen={mode:'phone',by:false}; listenSync({play:false}); });
 const wavCmp=(A,B)=>{ const pcm=w=>{ let i=12; while(i<w.length-8){ const id=w.toString('ascii',i,i+4), n=w.readUInt32LE(i+4); if(id==='data') return w.subarray(i+8,i+8+n); i+=8+n+(n&1); } return null; }; const bits=A.readUInt16LE(34), a=pcm(A), b=pcm(B), k=bits/8, rd=(x,i)=>bits===16?x.readInt16LE(i)/32768:bits===24?x.readIntLE(i,3)/8388608:x.readFloatLE(i); let sa=0, sd=0; for(let i=0;i+k<=Math.min(a.length,b.length);i+=k){ const x=rd(a,i), y=rd(b,i); sa+=x*x; sd+=(x-y)*(x-y); } return {bits,len:a.length===b.length,d:+(10*Math.log10(Math.max(1e-30,sd)/Math.max(1e-30,sa))).toFixed(1)}; };
 { const c=wavCmp(wOn,wOff); ok(wOn.length>1000&&c.len&&c.d<-50,'Export audio: the WAV file is the same with it on and off (difference over 50 dB down) '+JSON.stringify(c)); }
 r=await p.evaluate(async()=>{ __seed(); const A=await renderSpan({only:'bass',tail:0}); consRender('bass'); await new Promise(q=>{ const t=setInterval(()=>{ if(!CONS.job){ clearInterval(t); q(); } },100); }); const a=auList().find(x=>x.cons==='bass'); __seed(); const T=await renderSpan({only:'au:'+a.id,tail:0}); let worst=-200; const W=4*A.sampleRate, n=Math.min(A.length,T.length); for(let i=0;i<n;i+=W){ let sa=0,sd=0; for(let c=0;c<2;c++){ const x=A.getChannelData(c), y=T.getChannelData(c); for(let k=i;k<Math.min(n,i+W);k++){ sa+=x[k]*x[k]; const q=x[k]-y[k]; sd+=q*q; } } if(sa>1e-9) worst=Math.max(worst,10*Math.log10(sd/sa)); } return {worst,mode:LISTEN.mode}; });
 ok(r.worst<-45&&r.mode==='phone','Render Bass to audio with Speaker check on Phone: the audio track sounds as Bass did (no phone filter in it) '+JSON.stringify(r));
 await p.evaluate(()=>{ actRun('Undo'); }); await p.waitForTimeout(250);

 // save and reopen: it comes back on, lit, and says so
 r=await p.evaluate(async()=>{ const d=JSON.parse(JSON.stringify(projectData())); lsRemove(); const gone=!S.listen&&!document.querySelector('#cMix .ls-chip'); applyProject(d); await new Promise(q=>setTimeout(q,300)); return {saved:d.listen,gone,l:S.listen,m:LISTEN.mode,chip:(document.querySelector('#cMix .strip[data-ch="master"] .ls-chip')||{}).className,toast:$('#toast').textContent}; });
 ok(r.saved&&r.saved.mode==='phone'&&r.gone,'it is saved with the song; Remove takes it off the master '+JSON.stringify(r.saved));
 ok(r.l&&r.l.mode==='phone'&&r.m==='phone'&&/ls-lit/.test(r.chip||'')&&/Speaker check is on the master/.test(r.toast)&&/Exports skip it/.test(r.toast),'a song reopened with it on plays through it, the master chip is lit and a message says so '+JSON.stringify({chip:r.chip,toast:r.toast}));
 r=await p.evaluate(()=>{ const d=JSON.parse(JSON.stringify(projectData())); delete d.listen; applyProject(d); return {l:S.listen,m:LISTEN.mode}; });
 ok(!r.l&&r.m==='studio','a song saved without it opens with nothing on the master '+JSON.stringify(r));

 // Ctrl+K and the Mix menu
 const top=async q=>{ await p.evaluate(()=>{ closeModals&&closeModals(); }); await p.keyboard.press('Control+k'); await p.waitForTimeout(60); await p.fill('#cmdIn',q); await p.waitForTimeout(80); const L=await p.evaluate(()=>[...document.querySelectorAll('#cmdRows [data-cmd]')].slice(0,4).map(b=>b.textContent)); await p.keyboard.press('Escape'); return L; };
 for(const q of ['speaker','phone','car','earbuds','listen','reference']){ const L=await top(q); ok(L.some(x=>/Speaker check|Listen (on|in)/.test(x)),`Ctrl+K “${q}” finds it: ${L.join(' | ')}`); }
 r=await p.evaluate(()=>{ actRun('Listen in a car'); return {l:S.listen,pop:!$('#lsPop').hidden,menu:mbItems('Mix').filter(x=>Array.isArray(x)||typeof x==='object').map(x=>x[0]||x.label).filter(x=>/Speaker/.test(String(x)))}; });
 ok(r.l&&r.l.mode==='car'&&r.pop,'“Listen in a car” puts it on the master on Car and opens it '+JSON.stringify(r));
 await p.close();

 // inside the app: the engine's own listening filter gets st_listen, and only that
 p=await open(true); await p.evaluate(()=>{ lensShow('mix'); shellDock('mix'); __nlog.length=0; }); await p.waitForTimeout(200);
 r=await p.evaluate(()=>{ lsOpen(); lsPick('phone'); const a=__nlog.filter(x=>x[0]==='st_listen').map(x=>x[1]); lsBypass(true); const b=__nlog.filter(x=>x[0]==='st_listen').map(x=>x[1]).slice(-1)[0]; const tl=nativeTimeline&&JSON.stringify(nativeSoundInfo?nativeSoundInfo():{}); return {a,b,inInfo:/listen|lsMode|phone/i.test(tl||'')}; });
 ok(r.a.length&&r.a[r.a.length-1].lo===350&&r.a[r.a.length-1].hi===7000&&r.b.lo===0&&r.b.hi===0,'the app gets st_listen for Phone and a flat one on Bypass '+JSON.stringify(r));
 ok(!r.inInfo,'the sound settings sent for the engine’s mix don’t carry it');
 r=await p.evaluate(()=>{ lsBypass(false); __nlog.length=0; __fire('st_init',{plugin:false,host:'',project:'',recent:[],again:false}); return new Promise(q=>setTimeout(()=>q(__nlog.filter(x=>x[0]==='st_listen').map(x=>x[1])),50)); });
 ok(r.length&&r[r.length-1].hi===7000,'when the app starts the page again it tells the engine the speaker again '+JSON.stringify(r));
 await p.close();

 // inside a DAW plug-in nothing can filter what you hear (the DAW's export would record it), so it never claims to be on
 p=await open(false); await p.evaluate(()=>{ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); NATIVE.on=true; NATIVE.inited=true; NATIVE.plugin=true; window.nEmit=(id,v)=>__nlog.push([id,v]); lensShow('mix'); shellDock('mix'); }); await p.waitForTimeout(200);
 r=await p.evaluate(()=>{ lsOpen(); lsPick('phone'); const chip=document.querySelector('#cMix .strip[data-ch="master"] .ls-chip'); return {lit:lsLit(),mode:LISTEN.mode,sent:__nlog.filter(x=>x[0]==='st_listen').length,chip:chip&&chip.className,chipT:chip&&chip.textContent,badge:$('#lsBadge')?$('#lsBadge').hidden:true,say:$('#lsPop .ls-say').textContent,card:[...document.querySelectorAll('#mixSide .mcc-row')].map(x=>x.querySelector('i')&&x.querySelector('i').className+'|'+x.textContent).find(x=>/Speaker check/.test(x)),saved:S.listen}; });
 ok(!r.lit&&r.mode==='studio'&&!r.sent&&!/ls-lit/.test(r.chip||'')&&/app only/.test(r.chipT||'')&&r.badge&&!/^warn/.test(r.card||'')&&/Not inside your DAW/.test(r.say)&&r.saved.mode==='phone','in the plug-in: nothing lit, nothing sent, the chip says “app only” and the window explains; the pick is kept '+JSON.stringify(r));
 await p.close();

 await b.close(); console.log(errs.length?'page errors: '+errs.join(' | '):'no page errors');
 console.log(fails.length?`${fails.length} FAILED`:'all passed'); process.exit(fails.length||errs.length?1:0); })();
