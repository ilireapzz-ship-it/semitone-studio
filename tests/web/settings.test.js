// 5 Dec (menus phase 2): ⚙ opens one Settings window (Audio & MIDI, Recording, In your DAW, Plug-ins, Editing, Look) instead of a
// second menu. App-only things stay in place, greyed, with the reason; the In your DAW tab is the plug-in's only. The status dot beside
// ⚙ shows the app or plug-in is connected and opens Audio & MIDI (app) or In your DAW (plug-in). ⛶, ◐ and the old logo menu are gone.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
const WIN='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const fake=()=>{ window.__nlog=[]; const L={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); };
 const page=async(init,st)=>{ const ctx=await b.newContext({viewport:{width:1440,height:900},userAgent:WIN}); const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ window.__noStart=1; }); if(init) await p.addInitScript(init); await p.goto(url); await p.waitForTimeout(1400);
   if(st){ await p.evaluate(d=>__fire('st_init',d),st); await p.waitForTimeout(500); await p.evaluate(()=>{ const r=$('#boot'); if(r) r.remove(); startClose&&!$('#startView').hidden&&startClose(); }); }
   await p.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; }); return p; };
 const tabs=p=>p.evaluate(()=>[...document.querySelectorAll('#setModal [data-settab]')].map(t=>t.textContent));
 const tab=async(p,k)=>{ await p.click(`#setModal [data-settab="${k}"]`); await p.waitForTimeout(60); };
 const row=(p,name)=>p.evaluate(n=>{ const r=[...document.querySelectorAll('#setModal .set-pane:not([hidden]) .set-row')].find(x=>x.querySelector('.set-l b')&&x.querySelector('.set-l b').textContent===n); if(!r) return null; const btn=r.querySelector('.set-c button'); return {txt:r.querySelector('.set-c').textContent,off:!!(btn&&btn.disabled),why:(r.querySelector('.set-why')||{}).textContent||''}; },name);

 // ---- the plain web page
 const p=await page();
 ok(await p.evaluate(()=>!$('#hdMenu')&&!$('#themeBtn')&&!$('#fsBtn')&&!$('#nbPop')),'the old logo menu, ⛶ and ◐ have left the top bar');
 ok(await p.evaluate(()=>$('#stDot')&&$('#stDot').hidden),'no status dot on the web page');
 await p.click('#setBtn'); await p.waitForTimeout(80);
 ok(await p.evaluate(()=>!$('#setModal').hidden&&$('#ctxMenu')?$('#ctxMenu').hidden:true),'⚙ opens the Settings window, not a menu');
 ok((await tabs(p)).join()==='Audio & MIDI,Recording,Plug-ins,Editing,Look','tabs on the web: '+(await tabs(p)).join(', '));
 let r=await row(p,'Audio device'); ok(r&&r.off&&/Needs the Semitone Studio app/.test(r.why),'Audio device… is greyed with its reason on the web '+JSON.stringify(r));
 r=await row(p,'MIDI output'); ok(r&&!r.off&&/Send the parts as MIDI/.test(r.txt),'MIDI output on the web opens the MIDI-out card '+JSON.stringify(r));
 r=await row(p,'Input'); ok(r&&/Check level/.test(r.txt)&&await p.evaluate(()=>!!$('#setLvl')),'the input has Check level and a meter');
 r=await row(p,'MIDI keyboard'); ok(r&&/Connect MIDI keyboard/.test(r.txt),'MIDI keyboard connects on the web');
 await tab(p,'plug'); r=await row(p,'Find my plug-ins'); ok(r&&r.off&&/Needs the Semitone Studio app/.test(r.why),'Find my plug-ins is greyed with its reason on the web');
 await tab(p,'rec'); await p.click('#setModal [data-setcount="2"]'); await p.waitForTimeout(40);
 ok(await p.evaluate(()=>CLK.count===2&&LIVE.countIn&&document.querySelector('#setModal [data-setcount="2"]').getAttribute('aria-pressed')==='true'),'Recording › Count-in 2 bars sets the count-in');
 await p.click('#setModal [data-setcount="0"]'); await p.waitForTimeout(40); ok(await p.evaluate(()=>!LIVE.countIn),'Count-in Off');
 await p.click('#setModal [data-setclk="always"]'); await p.waitForTimeout(40); ok(await p.evaluate(()=>CLK.when==='always'),'Click: Always'); await p.click('#setModal [data-setclk="rec"]');
 r=await row(p,'Takes folder'); ok(r&&/browser/.test(r.txt),'the takes folder says where takes go');
 await tab(p,'edit'); const sn=await p.evaluate(()=>!!S.snap); await p.click('#setModal [data-setsnap]'); await p.waitForTimeout(40); ok(await p.evaluate(s=>!!S.snap===!s,sn),'Editing › Snap switches snap'); await p.click('#setModal [data-setsnap]');
 ok((await p.evaluate(()=>[...document.querySelectorAll('#setModal [data-setbar]')].length))===4,'Editing lists the four toolbars to customise');
 await p.click('#setModal [data-setdo="pool"]'); await p.waitForTimeout(120); ok(await p.evaluate(()=>!$('#toolPool').hidden&&$('#setModal').hidden),'Editing › Tool Pool… opens the Tool Pool'); await p.evaluate(()=>{ $('#toolPool').hidden=true; });
 ok(await p.evaluate(()=>ACTS.filter(a=>/Tool Pool/.test(a.label)).length===1&&ACTS.filter(a=>/Timeline grid/.test(a.label)).length===1),'Tool Pool and Timeline grid are each one action');
 // Look: the theme
 await p.evaluate(()=>actRun('Theme…')); await p.waitForTimeout(80); ok(await p.evaluate(()=>!$('#setModal').hidden&&SETW.tab==='look'&&document.querySelectorAll('#setModal .th-tile').length===5),'Theme… opens Settings › Look with the five themes');
 await p.click('#setModal [data-theme-id="daylight"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.documentElement.getAttribute('data-theme')==='daylight'&&localStorage.getItem('ss_theme')==='daylight'&&document.querySelector('#setModal [data-theme-id="daylight"]').getAttribute('aria-pressed')==='true'),'picking a theme applies and saves it');
 await p.keyboard.press('Escape'); await p.waitForTimeout(60); ok(await p.evaluate(()=>$('#setModal').hidden),'Esc closes Settings');
 await p.evaluate(()=>themeUse('studio-black',true));
 await p.keyboard.press('Control+,'); await p.waitForTimeout(80); ok(await p.evaluate(()=>!$('#setModal').hidden),'Ctrl+, opens Settings'); await p.click('#setModal [data-setx]'); await p.waitForTimeout(40); ok(await p.evaluate(()=>$('#setModal').hidden),'Close closes it');
 await p.click('#setBtn'); await p.waitForTimeout(60); await p.mouse.click(8,890); await p.waitForTimeout(60); ok(await p.evaluate(()=>$('#setModal').hidden),'a click outside closes it');
 const fs=await p.evaluate(()=>{ const L=mbItems('View').filter(Array.isArray).map(i=>i[0]); return L.includes('Full screen')&&!L.some(x=>/App and DAW panel/.test(x)); }); ok(fs,'View has Full screen and no App and DAW panel');
 ok(await p.evaluate(()=>actFind('App and DAW panel…')&&actFind('App and DAW panel…').label==='Settings…'),'the old App and DAW panel name lands on Settings…');
 const fo=await p.evaluate(async()=>{ const esc=el=>{ el.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); return new Promise(f=>setTimeout(f,30)); }, on=()=>document.body.classList.contains('focus-on'); focusToggle(); const r={on:on()};
   const box=[...document.querySelectorAll('#wordsPane textarea, #wordsPane input, #wordsPane [contenteditable="true"], textarea')].find(x=>x.offsetParent); r.boxFound=!!box; if(box){ box.focus(); await esc(box); r.box=on()&&document.activeElement!==box; }
   recipePop(); const P=$('#recipePop'); P.hidden=false; await esc(document); r.pop=on()&&P.hidden;
   await esc(document); r.left=!on(); return r; });
 ok(fo.on&&fo.boxFound&&fo.box&&fo.pop&&fo.left,'Esc leaves Focus mode, but first leaves the words box or shuts a pop-over '+JSON.stringify(fo));
 const mk=await p.evaluate(async()=>{ const was=navigator.requestMIDIAccess; navigator.requestMIDIAccess=()=>Promise.reject(new Error('blocked')); setOpen('audio'); setDo('midikb'); await new Promise(f=>setTimeout(f,120)); navigator.requestMIDIAccess=was; const t=document.querySelector('#setModal .set-pane:not([hidden])').textContent; setClose(); return t; });
 ok(/blocked the MIDI keyboard/.test(mk)&&!/artifact|frame/.test(mk),'a blocked MIDI keyboard is explained in plain words');
 await p.context().close();

 // ---- the desktop app
 const a=await page(fake,{plugin:false,standalone:true,project:'',recent:[]});
 ok(await a.evaluate(()=>!$('#stDot').hidden&&/connected/i.test($('#stDot').title)),'the app shows the status dot: '+await a.evaluate(()=>$('#stDot').title));
 await a.click('#stDot'); await a.waitForTimeout(80); ok(await a.evaluate(()=>!$('#setModal').hidden&&SETW.tab==='audio'),'the dot opens Audio & MIDI in the app');
 ok((await tabs(a)).join()==='Audio & MIDI,Recording,Plug-ins,Editing,Look','no In your DAW tab in the app');
 r=await row(a,'MIDI output'); ok(r&&!r.off&&/Audio device/.test(r.txt)&&/MIDI Output/.test(await a.evaluate(()=>document.querySelector('#setModal .set-pane:not([hidden])').textContent)),'the app’s MIDI output points to the MIDI Output picker under Audio device… '+JSON.stringify(r));
 r=await row(a,'Audio device'); ok(r&&!r.off,'Audio device… is live in the app');
 await a.click('#setModal [data-setdo="audio"]'); await a.waitForTimeout(40); ok(await a.evaluate(()=>{ const e=__nlog.filter(x=>x[0]==='st_options').pop(); return e&&e[1].do==='audio'; }),'Audio device… asks the app for its audio settings (st_options)');
 r=await row(a,'Input'); ok(r&&/inputs 1 and 2/.test(await a.evaluate(()=>document.querySelector('#setModal .set-pane:not([hidden])').textContent))&&/while you record/.test(r.txt),'the app’s input row explains inputs 1 and 2, the meter moves while recording');
 await tab(a,'plug'); r=await row(a,'Find my plug-ins'); ok(r&&!r.off,'Find my plug-ins is live in the app');
 await a.click('#setModal [data-setdo="scan"]'); await a.waitForTimeout(40); ok(await a.evaluate(()=>__nlog.some(x=>x[0]==='st_host_scan')),'it starts the plug-in search');
 await tab(a,'rec'); r=await row(a,'Takes folder'); ok(r&&/Takes/.test(r.txt)&&/Documents/.test(r.txt),'the app’s takes folder is named');
 await tab(a,'look'); await a.click('#setModal [data-theme-id="console"]'); await a.waitForTimeout(80); ok(await a.evaluate(()=>{ const e=__nlog.filter(x=>x[0]==='st_pref').pop(); return e&&e[1].key==='theme'&&e[1].value==='console'; }),'the theme switch still writes st_pref');
 await a.keyboard.press('Escape'); await a.waitForTimeout(40); ok(await a.evaluate(()=>$('#setModal').hidden),'Esc closes it in the app');
 await a.context().close();

 // ---- the plug-in in FL Studio
 const q=await page(fake,{plugin:true,host:'FL Studio (64 bit)',project:'',recent:[],soundMode:0});
 await q.evaluate(()=>__fire('st_host',{playing:false,ppq:0,bpm:S.bpm})); await q.waitForTimeout(50);
 ok(await q.evaluate(()=>!$('#stDot').hidden&&/FL Studio/.test($('#stDot').title)),'the plug-in shows the status dot: '+await q.evaluate(()=>$('#stDot').title));
 await q.click('#stDot'); await q.waitForTimeout(80);
 ok(await q.evaluate(()=>!$('#setModal').hidden&&SETW.tab==='daw'),'the dot opens In your DAW in the plug-in');
 ok((await tabs(q)).includes('In your DAW'),'the plug-in has the In your DAW tab');
 const dv=await q.evaluate(()=>{ const P=document.querySelector('#setModal [data-setpane="daw"]'); const vis=el=>!!(el&&el.offsetParent); return {txt:P.textContent,scope:vis($('#nbScope')),follow:vis($('#nbFollow')),sound:vis($('#nbSound')),setup:vis($('#nbSetup'))}; });
 ok(dv.scope&&dv.follow&&dv.sound&&dv.setup&&/FL Studio plays/.test(dv.txt)&&/Follow the playhead/.test(dv.txt),'In your DAW has FL Studio plays, Follow the playhead, the sound mode and MIDI channels '+JSON.stringify({...dv,txt:dv.txt.slice(0,80)}));
 await q.selectOption('#nbSound','2'); await q.waitForTimeout(80); ok(await q.evaluate(()=>{ const e=__nlog.filter(x=>x[0]==='st_soundmode').pop(); return e&&e[1].mode===2; }),'changing the sound mode sends st_soundmode');
 await q.selectOption('#nbScope','sec'); await q.waitForTimeout(80); ok(await q.evaluate(()=>NATIVE.secOnly===true),'FL Studio plays: the selected section');
 await q.click('#nbFollow'); ok(await q.evaluate(()=>NATIVE.follow===false),'Follow the playhead can be switched off'); await q.click('#nbFollow');
 await tab(q,'rec'); r=await row(q,'Takes folder'); const pr=await row(q,'Pre-roll'); ok(r&&/Semitone Studio app/.test(r.txt)&&!/Documents/.test(r.txt)&&pr&&/FL Studio/.test(pr.why)&&!/starts recording straight away/.test(pr.why),'the plug-in’s Recording tab says audio takes are recorded in FL Studio or the app '+JSON.stringify([r,pr]));
 await tab(q,'audio'); r=await row(q,'Audio device'); ok(r&&r.off&&/FL Studio handles audio devices/.test(r.why),'in the plug-in, Audio device… says FL Studio handles it');
 ok(await q.evaluate(()=>$('.topbar').getBoundingClientRect().top===0),'the header stays put with Settings open');
 await q.keyboard.press('Escape'); await q.waitForTimeout(40); ok(await q.evaluate(()=>$('#setModal').hidden),'Esc closes it in the plug-in');
 await q.evaluate(()=>setOpen('daw')); await q.click('#nbSetup'); await q.waitForTimeout(200); ok(await q.evaluate(()=>{ const m=document.querySelector('.mout-box[data-scope="song"]'); return $('#setModal').hidden&&!!(m&&m.offsetParent)&&/MIDI channels/.test(m.textContent); }),'MIDI channels & setup… shows the channel list (it did nothing before)');
 await q.evaluate(()=>__fire('st_host',{playing:false,ppq:0,bpm:S.bpm+20})); await q.waitForTimeout(40); await q.evaluate(()=>setDot());
 ok(await q.evaluate(()=>$('#stDot').classList.contains('warn')&&/BPM/.test($('#stDot').title)),'the dot turns amber when FL Studio’s tempo differs from the song');
 await q.context().close();

 console.log(fails.length?fails.length+' FAILED':'all passed'); console.log(errs.slice(0,6)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
