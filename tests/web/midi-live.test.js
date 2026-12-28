// 28 Dec (Jamie: MIDI input sometimes misses notes or is a little laggy). Notes from the app come in batches: every note of a chord reaches
// Capture and a key lesson; a tap whose release came with its press still sounds. In an app that says `live`, the page tells it which part the
// keys play (st_live) and, once that sound is ready, stops playing those keys itself; computer keys and drums stay with the page.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 let r=await p.evaluate(async()=>{ try{ startClose(); }catch(e){} const sp={n:0}; const ks=keysSound; window.keysSound=(...a)=>{ sp.n++; return ks(...a); }; window.__sp=sp;
   CAP.down.clear(); nativeMidiIn({m:[0x90,60,90,0x90,64,90,0x90,67,90,0x90,71,90]}); const capped=CAP.down.size, held=Object.keys(LIVE.held).length, sounded=sp.n;
   nativeMidiIn({m:[0x80,60,0,0x80,64,0,0x80,67,0,0x80,71,0]}); const after=CAP.ev.length;
   // a tap: press and release in one batch
   const t0=ac.currentTime; nativeMidiIn({m:[0x90,62,100,0x80,62,0]}); return {capped,held,sounded,after,left:Object.keys(LIVE.held).length}; });
 ok(r.capped===4&&r.held===4&&r.sounded===4&&r.after>=4,'a chord in one batch: all four notes sound and reach Capture',r);
 ok(r.left===0,'a tap with its release in the same batch is handled',r);
 // the app plays the keys itself
 r=await p.evaluate(()=>{ const sent=[]; window.__JUCE__={backend:{emitEvent(n,d){ sent.push([n,d]); },addEventListener(){}}}; const ne=nEmit; NATIVE.live=true; LIVEN.sent=''; LIVEN.eng=null; liveNSync(); const first=sent.filter(x=>x[0]==='st_live').map(x=>x[1]);
   const sp=window.__sp; sp.n=0; nativeMidiIn({m:[0x90,60,90]}); nativeMidiIn({m:[0x80,60,0]}); const before=sp.n; LIVEN.ready=0; sp.n=0; nativeMidiIn({m:[0x90,60,90]}); nativeMidiIn({m:[0x80,60,0]}); const ready=sp.n;
   LIVE.keys=true; sp.n=0; liveOn(62,.8); liveOff(62); const comp=sp.n;
   shellDock('roll'); try{ trSelectPart('bass'); }catch(e){} liveNSync(); const bass=sent.filter(x=>x[0]==='st_live').map(x=>x[1]).slice(-1)[0];
   location.hash='#learn'; liveNSync(); const learn=sent.filter(x=>x[0]==='st_live').map(x=>x[1]).slice(-1)[0]; location.hash='#compose';
   NATIVE.live=false; LIVEN.sent=''; sp.n=0; nativeMidiIn({m:[0x90,64,90]}); nativeMidiIn({m:[0x80,64,0]}); const old=sp.n; delete window.__JUCE__;
   return {first,before,ready,comp,bass,learn,old}; });
 ok(r.first.length===1&&r.first[0].ch===0&&r.first[0].kind===1,'the page tells the app the keys play the melody’s built-in sound',r.first);
 ok(r.before===1&&r.ready===0,'the page plays them until the app says the sound is ready, then leaves them to the app',r);
 ok(r.comp===1,'computer keys still play in the page',r.comp);
 ok(r.bass&&r.bass.ch===2&&r.bass.kind===1,'picking Bass in the roll moves the keys to the bass',r.bass);
 ok(r.learn&&r.learn.kind===0,'the learning pages keep the keys in the page',r.learn);
 ok(r.old===1,'an app without this plays them in the page as before',r.old);
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
