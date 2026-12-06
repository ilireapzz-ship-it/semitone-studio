// 7 Dec: right-click a track, a clip or a section → "Drag MIDI to another DAW…" opens a pop-up of big handles. In the app and plug-in, pressing a handle starts
// the app's file drag at once (st_drag, while the button is still held, which Windows needs); st_dragdone shows on the handle. Section files start at the
// section's first bar, one-part files put drums on channel 10. On the web page a handle is a drag with DownloadURL and there is a Download button.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
// a small independent MIDI reader: header, tracks, notes (time in beats, channel), tempo metas
function smf(u){ const s=(p,n)=>String.fromCharCode(...u.slice(p,p+n)); if(s(0,4)!=='MThd') return null; const q=(u[12]<<8)|u[13], ntr=(u[10]<<8)|u[11]; let p=14; const tracks=[];
  for(let k=0;k<ntr;k++){ if(s(p,4)!=='MTrk') return null; const len=(u[p+4]<<24)|(u[p+5]<<16)|(u[p+6]<<8)|u[p+7]; p+=8; const end=p+len; let t=0, rs=0; const tr={notes:[],tempo:0,ts:0};
    const vlq=()=>{ let v=0,b; do{ b=u[p++]; v=(v<<7)|(b&127); }while(b&128); return v; };
    while(p<end){ t+=vlq(); let st=u[p]; if(st&128) p++; else st=rs; if(st===0xFF){ const ty=u[p++], l=vlq(); if(ty===0x51) tr.tempo++; if(ty===0x58) tr.ts++; p+=l; continue; } if(st===0xF0||st===0xF7){ p+=vlq(); continue; } rs=st; const ty=st&0xF0, a=u[p++], b=(ty===0xC0||ty===0xD0)?0:u[p++]; if(ty===0x90&&b>0) tr.notes.push({t:t/q,ch:st&15,m:a}); }
    p=end; tracks.push(tr); }
  return {q,tracks,notes:tracks.flatMap(t=>t.notes).sort((a,b)=>a.t-b.t),tempo:tracks.reduce((a,t)=>a+t.tempo,0),ts:tracks.reduce((a,t)=>a+t.ts,0)}; }
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async nat=>{ const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}); p.on('pageerror',e=>errs.push(e.message));
   await p.addInitScript(n=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} if(n){ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); window.__JUCE__={backend:{addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);},emitEvent:(id,v)=>{ if(id!=='st_audio_clip'&&id!=='st_timeline') __nlog.push([id,v]); }}}; } },nat);
   await p.goto(url); await p.waitForTimeout(1300); if(nat) await p.evaluate(()=>__fire('st_init',{plugin:false,host:'',project:'',recent:[]})); await p.waitForTimeout(300);
   await p.evaluate(()=>{ try{ startClose(); }catch(e){} ensureAudio(); try{ ac.suspend(); }catch(e){} }); return p; };
 const menuOf=(p,sel)=>p.evaluate(async sel=>{ const el=document.querySelector(sel); if(!el) return null; const r=el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5})); await new Promise(q=>setTimeout(q,60)); const m=$('#ctxMenu'); return m&&!m.hidden?[...m.querySelectorAll('button')].map(x=>x.textContent.trim()):null; },sel);
 const pick=(p,label)=>p.evaluate(l=>{ const bt=[...document.querySelectorAll('#ctxMenu button')].find(x=>x.textContent.trim().startsWith(l)); if(bt) bt.click(); return !!bt; },label);
 const L='Drag MIDI to another DAW…';
 const handles=p=>p.evaluate(()=>$('#mdgModal')&&!$('#mdgModal').hidden?[...document.querySelectorAll('#mdgList .mdg-h')].map(h=>({name:h.querySelector('b').textContent,cover:h.querySelector('small').textContent,st:h.querySelector('.mdg-st').textContent,drag:h.getAttribute('draggable'),file:h.title})):null);
 const box=(p,i)=>p.evaluate(i=>{ const r=document.querySelector(`#mdgList .mdg-h[data-mdg="${i}"]`).getBoundingClientRect(); return {x:r.left+40,y:r.top+r.height/2}; },i);
 const drags=p=>p.evaluate(()=>__nlog.filter(x=>x[0]==='st_drag').map(x=>x[1]));
 const bytes=b64=>new Uint8Array(Buffer.from(b64,'base64'));

 // ---- in the app (the bridge is there) ----
 const p=await open(true);
 const si=await p.evaluate(()=>{ const i=S.song.sections.findIndex((s,k)=>k>0&&s.type==='chorus'); return i<0?1:i; });
 const info=await p.evaluate(si=>{ S.extra=[]; S.secMute={...(S.secMute||{}),lead:{...((S.secMute||{}).lead||{}),[si]:true}}; arrRender(); let a=1; for(let i=0;i<si;i++) a+=S.song.sections[i].bars; return {name:S.song.sections[si].name,bar:a,bars:S.song.sections[si].bars,B:METERS[S.meter].B,base:fileBase()}; },si);
 // the item is in all three menus
 let m=await menuOf(p,'#arrRows .arr-row.track[data-track="bass"] .arr-name'); ok(m&&m.includes(L),'a track header’s menu has '+L); await p.evaluate(()=>ctxClose());
 m=await menuOf(p,`#arr [data-arrpart="bass"][data-arrsec="${si}"]`); ok(m&&m.filter(x=>x===L).length===1,'a clip’s menu has it once '+JSON.stringify(m)); await p.evaluate(()=>ctxClose());
 m=await menuOf(p,`#timeline .sec[data-i="${si}"]`); ok(m&&m.includes(L),'a section block’s menu has it '+JSON.stringify(m));
 // the section: one handle per part with notes (Melody is left out there) + All parts
 await pick(p,L); await p.waitForTimeout(150);
 let h=await handles(p); ok(h&&h.length===4&&h.map(x=>x.name).join()==='Chords,Bass,Drums,All parts','a section with three parts playing gives three handles and All parts '+JSON.stringify(h&&h.map(x=>x.name)));
 ok(h&&h[1].cover===`Bass · ${info.name}${/ \d+$/.test(h[1].cover.split(' · ')[1])?h[1].cover.split(' · ')[1].slice(info.name.length):''} · bars ${info.bar}–${info.bar+info.bars-1}`,'each handle says what it covers '+(h&&h[1].cover));
 ok(h&&h.every(x=>x.drag==='false'),'in the app the handles are not web drags');
 ok(await p.evaluate(()=>/Channel Rack/.test($('#mdgModal').textContent)&&/Drag me into your DAW/.test($('#mdgList').textContent)),'it says where FL takes it, and “Drag me into your DAW”');
 // pressing the Bass handle sends the file at once, before the button comes up
 let c=await box(p,1); await p.mouse.move(c.x,c.y); await p.mouse.down(); let d=await drags(p); await p.mouse.up();
 ok(d.length===1,'mouse down on a handle sends st_drag straight away');
 const bassSec=d[0]&&smf(bytes(d[0].b64)); ok(bassSec&&bassSec.tempo>=1&&bassSec.ts>=1,'the file is a real MIDI file with tempo and time signature');
 ok(d[0]&&d[0].name===`${info.base} - Bass - ${h[1].cover.split(' · ')[1]}.mid`,'named song - part - section '+(d[0]&&d[0].name));
 const whole=await p.evaluate(()=>u8b64(mdgMidi('bass',null))), bassAll=smf(bytes(whole)), off=(info.bar-1)*info.B, inSec=bassAll.notes.filter(n=>n.t>=off-1e-6&&n.t<off+info.bars*info.B-1e-6);
 ok(bassSec&&bassSec.notes.length===inSec.length&&inSec.length>0,`it holds the section’s bass notes (${bassSec&&bassSec.notes.length} / ${inSec.length})`);
 ok(bassSec&&Math.abs(bassSec.notes[0].t-(inSec[0].t-off))<1e-6,'and its bar 1 is the section’s first bar '+(bassSec&&bassSec.notes[0].t)+' '+(inSec[0]&&inSec[0].t-off));
 ok(bassSec&&bassSec.notes.every(n=>n.ch===0),'one part plays on channel 1');
 // the result shows on the handle
 await p.evaluate(()=>__fire('st_dragdone',{ok:true,why:''})); h=await handles(p); ok(/^On its way/.test(h[1].st)&&/Channel Rack/.test(h[1].st)&&!/Dropped/.test(h[1].st),'a started drag never claims “Dropped” (Windows answers before the drop): '+h[1].st);
 c=await box(p,2); await p.mouse.move(c.x,c.y); await p.mouse.down(); await p.mouse.up(); d=await drags(p);
 const drum=d[1]&&smf(bytes(d[1].b64)); ok(drum&&drum.notes.length>0&&drum.notes.every(n=>n.ch===9),'drums are on channel 10');
 await p.evaluate(()=>{ $('#toast').hidden=true; __fire('st_dragdone',{ok:false,why:'released'}); }); h=await handles(p);
 ok(/Hold the mouse button down while you drag/.test(h[2].st),'a let-go drag gives plain advice: '+h[2].st);
 ok(await p.evaluate(()=>$('#toast').hidden||!/Keep holding/.test($('#toast').textContent)),'and no second word about it from the old drag chips');
 c=await box(p,3); await p.mouse.move(c.x,c.y); await p.mouse.down(); await p.mouse.up(); d=await drags(p); await p.evaluate(()=>__fire('st_dragdone',{ok:true}));
 const all=d[2]&&smf(bytes(d[2].b64)), allN=await p.evaluate(si=>readMidi(sectionMidi(si)).tracks.reduce((a,t)=>a+t.notes.length,0),si);
 ok(all&&all.notes.length===allN&&all.tracks.length>=4&&d[2].name===`${info.base} - ${h[1].cover.split(' · ')[1]}.mid`,'All parts is the whole section, one track per part '+(d[2]&&d[2].name));
 // Save a copy waits for the app's answer and says where the file went
 await p.click('#mdgList .mdg-h[data-mdg="1"] .mdg-dl'); await p.waitForTimeout(60); h=await handles(p);
 ok(await p.evaluate(()=>__nlog.some(x=>x[0]==='st_save'&&/\.mid$/.test(x[1].name)))&&!/Saved/.test(h[1].st),'Save a copy asks the app and doesn’t say Saved yet: '+h[1].st);
 await p.evaluate(()=>__fire('st_saved',{ok:true,path:'C:/Users/x/Documents/Semitone Studio/Exports/a.mid'})); h=await handles(p);
 ok(/^Saved to .+Exports.+a\.mid$/.test(h[1].st),'then shows where it went: '+h[1].st);
 await p.click('#mdgList .mdg-h[data-mdg="1"] .mdg-dl'); await p.evaluate(()=>__fire('st_saved',{ok:false})); h=await handles(p); ok(h[1].st==='Not saved','a cancelled save says Not saved');
 // at the plug-in's 1000x650 the section with four parts + All parts fits without scrolling
 await p.setViewportSize({width:1000,height:650}); await p.waitForTimeout(80);
 const fit=await p.evaluate(si=>{ const keep=S.secMute; S.secMute={}; mdgOpen({si}); const r=$('#mdgModal .modal-box').getBoundingClientRect(), n=MDG.list.length; S.secMute=keep; mdgOpen({si}); return {n,b:r.bottom}; },si);
 ok(fit.n===5&&fit.b<=650,'five handles fit in a 1000x650 plug-in window '+JSON.stringify(fit));
 await p.setViewportSize({width:1440,height:900});
 // Esc closes it
 await p.keyboard.press('Escape'); await p.waitForTimeout(80); ok(await p.evaluate(()=>$('#mdgModal').hidden),'Esc closes it');
 // the whole track: starts at bar 1 of the song
 await menuOf(p,'#arrRows .arr-row.track[data-track="bass"] .arr-name'); await pick(p,L); await p.waitForTimeout(120); h=await handles(p);
 ok(h&&h.length===1&&h[0].cover==='Bass · whole song','a track gives one handle for the whole song '+JSON.stringify(h));
 c=await box(p,0); await p.mouse.move(c.x,c.y); await p.mouse.down(); await p.mouse.up(); d=await drags(p); await p.evaluate(()=>__fire('st_dragdone',{ok:true}));
 const tr=d[3]&&smf(bytes(d[3].b64)); ok(tr&&tr.notes.length===bassAll.notes.length&&Math.abs(tr.notes[0].t-bassAll.notes[0].t)<1e-6&&d[3].name===`${info.base} - Bass.mid`,'the whole-track file is the whole song from bar 1 '+(d[3]&&d[3].name));
 await p.mouse.click(5,450); await p.waitForTimeout(80); ok(await p.evaluate(()=>$('#mdgModal').hidden),'a click outside closes it');
 // a clip: that part in that section, and the whole track
 await menuOf(p,`#arr [data-arrpart="chords"][data-arrsec="${si}"]`); await pick(p,L); await p.waitForTimeout(120); h=await handles(p);
 ok(h&&h.length===2&&/^Chords · .+ · bars /.test(h[0].cover)&&h[1].cover==='Chords · whole song','a clip gives that section and the whole track '+JSON.stringify(h&&h.map(x=>x.cover)));
 await p.keyboard.press('Escape');
 // the menu bar action follows what is picked
 await p.evaluate(si=>{ TLP.pick={k:'sec',si}; actRun('Drag MIDI to another DAW…'); },si); await p.waitForTimeout(100); h=await handles(p);
 ok(h&&h.length===4,'File › Drag MIDI to another DAW… opens it for the picked section'); await p.keyboard.press('Escape');
 ok(await p.evaluate(()=>ACTS.some(a=>a.label==='Drag MIDI to another DAW…'&&/ableton/.test(a.words))),'it is found by search words');
 // a part with no notes in that section is skipped; a deleted one never shows
 await p.evaluate(si=>{ S.secMute.bass={[si]:true}; mdgOpen({si}); },si); h=await handles(p); ok(h&&h.map(x=>x.name).join()==='Chords,Drums,All parts','an empty part has no handle '+JSON.stringify(h&&h.map(x=>x.name))); await p.keyboard.press('Escape');

 // ---- the plain web page ----
 const w=await open(false);
 await menuOf(w,'#timeline .sec[data-i="1"]'); await pick(w,L); await w.waitForTimeout(150); h=await handles(w);
 ok(h&&h.length>=2&&h.every(x=>x.drag==='true'),'on the web page the handles are drags');
 ok(await w.evaluate(()=>[...document.querySelectorAll('#mdgList .mdg-dl')].every(b=>b.textContent==='Download')),'with a Download button each');
 const dl=w.waitForEvent('download',{timeout:5000}).catch(()=>null); await w.click('#mdgList .mdg-h[data-mdg="0"] .mdg-dl'); const got=await dl;
 ok(got&&/\.mid$/.test(got.suggestedFilename()),'Download saves the .mid '+(got&&got.suggestedFilename()));
 const du=await w.evaluate(()=>{ const h=document.querySelector('#mdgList .mdg-h[data-mdg="0"]'), dt=new DataTransfer(); h.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:dt})); return dt.getData('DownloadURL'); });
 ok(/^audio\/midi:.+\.mid:blob:/.test(du),'dragging carries the file for Chrome to drop (DownloadURL) '+du.slice(0,60));
 const after=await w.evaluate(()=>{ const h=document.querySelector('#mdgList .mdg-h[data-mdg="0"]'), dt=new DataTransfer(); dt.dropEffect='none'; h.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:dt})); const s=h.querySelector('.mdg-st'); return {t:s.textContent,k:s.dataset.k||''}; });
 ok(after.k!=='bad'&&!/Not dropped/.test(after.t)&&/Download/.test(after.t),'a drag Chrome reports as not dropped isn’t called a failure: '+after.t);
 ok(await w.evaluate(()=>{ return !window.__nlog; }),'no bridge on the web page');
 await w.keyboard.press('Escape'); ok(await w.evaluate(()=>$('#mdgModal').hidden),'Esc closes it on the web page too');

 ok(!errs.length,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close(); console.log(fails.length?`${fails.length} FAILED`:'all passed'); process.exit(fails.length?1:0); })();
