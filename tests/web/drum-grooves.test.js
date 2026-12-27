// Drum MIDI into beats (27 Dec): a 16-bar drum file (groove A ×4, a fill, groove B ×7, a breakdown ×4) is found as those blocks, shown over the song's sections,
// and written as sections with their own beats (fill in place, breakdown sparse), in one undo step; the same groove again shares its beat; a part holding drum notes
// offers it on right-click and is muted afterwards; the MIDI import window offers it for long drum tracks; File › Import lists it.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
function midiOf(tracks){ const div=480, vl=n=>{ const b=[n&0x7f]; while(n>>=7) b.unshift((n&0x7f)|0x80); return b; };
  const tr=tracks.map(([name,ns],k)=>{ const ev=k?[]:[[0,0,[0xFF,0x51,3,0x07,0xA1,0x20]],[0,0,[0xFF,0x58,4,4,2,24,8]]]; ns.forEach(([ch,m,b,len,v])=>{ ev.push([Math.round(b*div),1,[0x90|ch,m,v||90]]); ev.push([Math.round((b+len)*div),0,[0x80|ch,m,0]]); }); ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]); let t=0; const d=[0,0xFF,0x03,name.length,...Buffer.from(name)]; ev.forEach(([at,,bytes])=>{ d.push(...vl(at-t),...bytes); t=at; }); d.push(0,0xFF,0x2F,0); return [...Buffer.from('MTrk'),(d.length>>>24)&255,(d.length>>>16)&255,(d.length>>>8)&255,d.length&255,...d]; });
  return Buffer.from([...Buffer.from('MThd'),0,0,0,6,0,1,0,tr.length,(div>>8)&255,div&255,...tr.flat()]).toString('base64'); }
// one bar of each kind, at bar b, channel ch (9 = drums)
const A=(b,ch)=>[[ch,36,b*4,.25,110],[ch,36,b*4+2,.25,110],[ch,38,b*4+1,.25,100],[ch,38,b*4+3,.25,100],...Array.from({length:8},(_,i)=>[ch,42,b*4+i*.5,.2,70])];
const Bb=(b,ch)=>[[ch,36,b*4,.25,110],[ch,36,b*4+1.5,.25,100],[ch,36,b*4+2.5,.25,100],[ch,38,b*4+1,.25,105],[ch,38,b*4+3,.25,105],...Array.from({length:16},(_,i)=>[ch,42,b*4+i*.25,.1,i%2?50:80])];
const F=(b,ch)=>[[ch,36,b*4,.25,110],[ch,49,b*4,.5,100],...Array.from({length:8},(_,i)=>[ch,38,b*4+2+i*.25,.1,60+i*8]),[ch,50,b*4+1,.25,100],[ch,47,b*4+1.25,.25,100],[ch,43,b*4+1.5,.25,100],[ch,43,b*4+1.75,.25,100]];
const D=(b,ch)=>Array.from({length:4},(_,i)=>[ch,42,b*4+i,.2,60]);
const song16=ch=>[...[0,1,2,3].flatMap(b=>A(b,ch)),...F(4,ch),...[5,6,7,8,9,10,11].flatMap(b=>Bb(b,ch)),...[12,13,14,15].flatMap(b=>D(b,ch))];
(async()=>{ const b=await chromium.launch(), p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1800);
 const file=midiOf([['Drums',song16(9)]]), again=midiOf([['Drums',[...[0,1,2,3].flatMap(b=>A(b,9)),...F(4,9),...[5,6,7,8].flatMap(b=>A(b,9))]]]), two=midiOf([['Lead',[[0,60,0,4]]],['Drums',song16(9)]]);
 await p.evaluate(()=>{ window.__f=(b64,name)=>new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],name,{type:'audio/midi'});
   window.__canon=()=>{ const c=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(q=>[q,v[q]])):v), d=projectData(); return c({sections:d.sections,beats:d.beats,beatVel:d.beatVel,beatOff:d.beatOff,mats:d.mats,fill:d.fill,lyrics:d.lyrics}); };
   /* a plain song of 24 bars: Intro 4, Verse 8, Chorus 8, Outro 4 */
   const L=S.song.sections; window.__bars=L.reduce((a,s)=>a+s.bars,0); window.__secs=L.map(s=>s.name+':'+s.bars).join(' '); });
 console.log(await p.evaluate(()=>__secs));
 ok(await p.evaluate(()=>__bars>=16),'the song is at least 16 bars long');

 // 1. what it finds
 const f1=await p.evaluate(async b64=>{ const n0=(histCheck(true),H.quietUntil=0,H.past.length); await dmbFile(__f(b64,'grooves.mid'),{at:0}); const m=$('#dmbModal'); return {open:!m.hidden,n0,blocks:DMB.blocks.map(b=>[b.kind,b.letter||'',b.start,b.len,b.p]),list:[...m.querySelectorAll('#dmbList li')].map(x=>x.textContent),strip:[...m.querySelectorAll('#dmbBlocks .dmb-blk')].map(x=>x.textContent),secs:[...m.querySelectorAll('.dmb-sec')].map(x=>x.textContent),sum:$('#dmbSum').textContent}; },file);
 console.log(JSON.stringify(f1,null,1));
 ok(f1.open,'a drum file opens the Turn drum MIDI into beats window');
 ok(JSON.stringify(f1.blocks)===JSON.stringify([['groove','A',0,4,1],['fill','1',4,1,1],['groove','B',5,7,1],['breakdown','1',12,4,1]]),'it finds groove A ×4, a fill, groove B ×7 and a breakdown ×4');
 ok(/16 bars of drums · 2 grooves · 1 fill · 1 breakdown/.test(f1.sum),'the summary says so in words');
 ok(/Bars 1–4: Groove A, a 1-bar beat played 4 times/.test(f1.list[0])&&/Bar 5: a fill .*leading into Groove B/.test(f1.list[1])&&/Bars 6–12: Groove B, a 1-bar beat played 7 times/.test(f1.list[2])&&/Bars 13–16: breakdown/.test(f1.list[3]),'each block is described: how long, what it is, how often it repeats');
 ok(f1.strip.length===4&&f1.secs.length>=1,'the strip shows the blocks under the song’s sections');

 // 2. Make the beats
 const w=await p.evaluate(()=>{ const before=__canon(); S.fill=true; histCheck(true); H.quietUntil=0; const n0=H.past.length, before2=__canon(); $('#dmbGo').click(); const L=S.song.sections, n=stepsFor(S.meter);
   const at=bar=>{ const si=L.findIndex(s=>bar>=s.startBar&&bar<s.startBar+s.bars), sc=L[si], t=bkOf(sc), d=drumBar(t,bar-sc.startBar).pat, row=r=>(d[r]||[]).map(v=>v?1:0).join(''); return {si,t,kick:row('kick'),snare:row('snare'),hat:row('hat'),tom:['tomH','tomM','tomL'].some(r=>(d[r]||[]).some(Boolean)),crash:row('crash')}; };
   const bars=Array.from({length:16},(_,i)=>at(i)), starts=L.map(s=>s.startBar), vel=JSON.stringify(S.beatVel&&S.beatVel[bars[5].t]&&S.beatVel[bars[5].t].hat||{});
   const steps=H.past.length-n0, label=(H.past[H.past.length-1]||{}).label, fill=S.fill, hidden=$('#dmbModal').hidden; histUndo(); const back=__canon()===before2; histRedo(); const fwd=__canon()!==before2;
   return {bars:bars.map(x=>x.t),k0:bars[0].kick,s0:bars[0].snare,h0:bars[0].hat,f4:bars[4],k7:bars[7].kick,h7:bars[7].hat,k13:bars[13].kick,h13:bars[13].hat,starts,steps,label,fill,hidden,back,fwd,vel,toast:$('#toast').textContent,secs:L.map(s=>s.name+':'+s.bars+':'+bkOf(s)).join(' ')}; });
 console.log(JSON.stringify(w,null,1));
 ok(w.hidden,'the window closes');
 ok(w.starts.includes(4)&&w.starts.includes(5)&&w.starts.includes(12)&&w.starts.includes(16),'sections are split where the beat changes (bars 5, 6, 13 and after 16)');
 ok(new Set(w.bars.slice(0,4)).size===1&&new Set(w.bars.slice(5,12)).size===1&&new Set(w.bars.slice(12,16)).size===1,'each stretch plays one beat');
 ok(w.bars[0]!==w.bars[4]&&w.bars[4]!==w.bars[5]&&w.bars[5]!==w.bars[12]&&w.bars[0]!==w.bars[5],'groove A, the fill, groove B and the breakdown are four different beats');
 ok(w.k0==='1000000010000000'&&w.s0==='0000100000001000'&&w.h0==='1010101010101010','groove A is kick on 1 and 3, snare on 2 and 4, eighth hats');
 ok(w.f4.tom&&w.f4.snare==='0000000011111111'&&w.f4.crash.startsWith('1'),'the fill is in place: toms, a snare roll and the crash');
 ok(w.k7==='1000001000100000'&&w.h7==='1111111111111111','groove B is its own kick pattern with sixteenth hats');
 ok(w.k13==='0000000000000000'&&w.h13==='1000100010001000','the breakdown is the sparse hats with no kick');
 ok(w.vel.length>2,'hit velocities are kept (the soft off-beat hats in groove B)');
 ok(w.fill===false,'Semitone’s own fills are switched off');
 ok(w.steps===1&&/grooves\.mid/.test(w.label||''),'one undo step, named after the file');
 ok(w.back&&w.fwd,'Undo puts the song back exactly; Redo brings the beats again');

 // 3. the same groove again shares its beat
 const ag=await p.evaluate(async b64=>{ histUndo(); await dmbFile(__f(b64,'again.mid'),{at:0}); const bl=DMB.blocks.map(b=>[b.kind,b.letter||'',b.again?1:0]); $('#dmbGo').click(); const L=S.song.sections, at=bar=>bkOf(L.find(s=>bar>=s.startBar&&bar<s.startBar+s.bars)); const r={bl,a:at(0),f:at(4),a2:at(5),a3:at(8),txt:''}; histUndo(); return r; },again);
 console.log(JSON.stringify(ag)); ok(JSON.stringify(ag.bl)==='[["groove","A",0],["fill","1",0],["groove","A",1]]','groove A, a fill and groove A again is found as the same groove');
 ok(ag.a===ag.a2&&ag.a2===ag.a3&&ag.f!==ag.a,'the repeat shares groove A’s beat (only the fill is different)');

 // 4. drum notes in a part: right-click offers it, and the part is muted afterwards
 const pt=await p.evaluate(async b64=>{ await midiImport(__f(b64,'parts.mid'),{si:0,plan:['new']}); const x=xList()[xList().length-1], can=dmbPartCan(x.id), lead=dmbPartCan('lead'), menu=ctxTrack(x.id,null,0,0).filter(i=>Array.isArray(i)).map(i=>i[0]); histCheck(true); H.quietUntil=0; const n0=H.past.length;
   dmbOpen({fromPart:x.id}); const bl=DMB.blocks.map(b=>b.kind+(b.letter||'')).join(','), file=!!$('#dmbModal [data-dmbfile]'); $('#dmbGo').click(); const L=S.song.sections, at=bar=>bkOf(L.find(s=>bar>=s.startBar&&bar<s.startBar+s.bars)); return {id:x.id,can,lead,menu:menu.filter(t=>/drum notes into beats/.test(t)),bl,file,on:S.parts[x.id].on,drums:S.parts.drums.on,steps:H.past.length-n0,diff:at(0)!==at(5)}; },file);
 console.log(JSON.stringify(pt)); ok(pt.can&&!pt.lead,'a part holding General MIDI drum notes is recognised (the melody isn’t)'); ok(pt.menu.length===1,'its right-click menu has Turn these drum notes into beats…');
 ok(pt.bl==='grooveA,fill1,grooveB,breakdown1'&&pt.file,'the window finds the same blocks from the part, and offers a file instead');
 ok(pt.on===false&&pt.drums&&pt.steps===1&&pt.diff,'the beats are written, Drums plays them and the part is muted, in one undo step');
 await p.evaluate(()=>histUndo());

 // 5. the MIDI import window: a long drum track defaults to "split into grooves and fills", the other tracks import as usual, then this window opens
 const mi=await p.evaluate(async b64=>{ await midiImport(__f(b64,'two.mid'),{si:0}); const m=$('#midiModal'), sels=[...m.querySelectorAll('[data-mito]')].map(s=>[s.value,[...s.options].map(o=>o.value).join('/')]); $('#miGo').click(); await new Promise(r=>setTimeout(r,100)); return {sels,dmb:!$('#dmbModal').hidden,mel:sectionView(0).melody.map(n=>n.m).join(','),bl:DMB.blocks.length}; },two);
 console.log(JSON.stringify(mi)); ok(mi.sels[1][0]==='grooves'&&mi.sels[1][1]==='drums/grooves/skip','a 16-bar drum track defaults to Drums, split into grooves and fills…'); ok(mi.dmb&&mi.bl===4&&/^60/.test(mi.mel),'the melody imports and the drums window opens');
 await p.evaluate(()=>{ document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); }); ok(await p.evaluate(()=>$('#dmbModal').hidden),'Esc closes it');

 // 6. File › Import lists it; with no drum part it asks for a file
 const ac=await p.evaluate(()=>{ const a=ACTS.find(x=>x.label==='Turn drum MIDI into beats…'); let how=''; const i=impInput(), c=i.click; i.click=()=>{ how=i.dataset.how; }; SHELL.part='lead'; xList().forEach(x=>{ x.notes={}; }); a.run(); i.click=c; return {a:!!a,path:a&&a.path,how}; });
 ok(ac.a&&ac.path==='Import'&&ac.how==='drumbeats','File › Import › Turn drum MIDI into beats… picks a MIDI file when no part holds drum notes');
 console.log(JSON.stringify(errs)); ok(!errs.length,'no page errors');
 await b.close(); if(fails.length){ console.log('FAILED: '+fails.length); process.exit(1); } console.log('all good'); })();
