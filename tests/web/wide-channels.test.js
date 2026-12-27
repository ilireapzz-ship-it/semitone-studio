// 27 Dec (Jamie: "I can't duplicate tracks or add a new track because all channels are in use"): added parts can use channels 25-40 too
// when the app's engine says so (st_init.wideCh; the plain web page has no limit), MIDI files fold those back into MIDI's 16 channels
// without landing on the drum channel, and the engine's timeline keeps each part's own channel.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(), p=await b.newPage({viewport:{width:1600,height:950}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(2000);
 const r=await p.evaluate(()=>{ const before=xList().length; let n=0; for(let i=0;i<24;i++){ const x=xAdd(['pad','arp','counter'][i%3]); if(!x) break; n++; }
   const chs=xList().map(x=>x.ch), hi=xList().filter(x=>x.ch>=25);
   const R=readMidi(buildMidi()), fileChs=R.tracks.slice(1).filter(t=>t.notes.length).map(t=>({name:t.name,ch:t.ch}));
   const D=engTracks('song'), eng=hi.map(x=>{ const t=D.tracks.find(q=>q.id===x.id); return t?t.ch:null; });
   const TL=nativeTimeline(), tlChs=new Set(); for(let i=2;i<TL.notes.length;i+=5) tlChs.add(TL.notes[i]);
   return {before,n,chs,uniq:new Set(chs).size===chs.length,bad:chs.filter(c=>c>=16&&c<=24||c>40||c===9),hiN:hi.length,hiChs:hi.map(x=>x.ch),fileChs,eng,tlHi:[...tlChs].filter(c=>c>=25).length,
     hiWithNotes:hi.filter(x=>Object.values(x.notes||{}).some(a=>a&&a.length)).length}; });
 console.log(JSON.stringify(r));
 ok(r.n>=20,'twenty more parts fit (was eleven)'); ok(r.uniq,'every part has its own channel'); ok(!r.bad.length,'none on the master, the buses or the drum channel');
 ok(r.fileChs.every(t=>t.ch>=0&&t.ch<=15),'the MIDI file uses only MIDI’s 16 channels'); ok(r.fileChs.filter(t=>t.ch===9).length<=1,'only the drums are on MIDI channel 10 in the file');
 ok(r.eng.every((c,i)=>c===r.hiChs[i]),'the engine’s timeline keeps channels 25-40'); ok(r.hiWithNotes===0||r.tlHi>0,'notes on the new channels reach the engine');
 // an app without the wider engine keeps the old eleven
 const old=await p.evaluate(()=>{ window.__JUCE__={}; NATIVE.wideCh=false; const a=xChans().length; NATIVE.wideCh=true; const b2=xChans().length; delete window.__JUCE__; return [a,b2]; });
 ok(old[0]===11&&old[1]===27,'an older app keeps eleven channels, a new one gets twenty-seven');
 console.log(JSON.stringify(errs)); ok(!errs.length,'no page errors');
 await b.close(); if(fails.length){ console.log('FAILED: '+fails.length); process.exit(1); } console.log('all good'); })();
