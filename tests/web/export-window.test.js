// 5 Dec (batch 3 of the audit): one Export window that writes real WAV files. Whole song, stems (one WAV per part, takes, loops and
// transitions included), a section or the loop range; in the app each file goes to Exports/<title>/ through st_pack_file (never a zip),
// on the plain web page the browser downloads it. Mono check never reaches a file, and Cancel stops before anything is saved.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async native=>{ const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}); p.on('pageerror',e=>errs.push(e.message+' '+String(e.stack||'').split('\n').slice(1,3).join(' | '))); await p.addInitScript(n=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} if(n){ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); window.__JUCE__={backend:{addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);},emitEvent:(id,v)=>__nlog.push([id,v])}}; } },native); await p.goto(url); await p.waitForTimeout(1300); if(native) await p.evaluate(()=>__fire('st_init',{plugin:false,host:'',project:'',recent:[]})); await p.waitForTimeout(300); await p.evaluate(()=>{ try{ startClose(); }catch(e){} ensureAudio(); try{ ac.suspend(); }catch(e){} }); return p; };
 const struct=(p,v)=>p.evaluate(async v=>{ const e=$('#structSel'); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,300)); S.demo=false; },v);
 const idle=p=>p.waitForFunction(()=>!XW.busy,null,{timeout:240000});
 // the files the app was sent: joined chunks, the WAV header, and how different left and right are
 const sentFiles=p=>p.evaluate(()=>{ const F={}; __nlog.filter(x=>x[0]==='st_pack_file').forEach(([,v])=>{ const k=v.folder+'|'+v.name; (F[k]=F[k]||{folder:v.folder,name:v.name,n:v.n,c:[]}).c[v.i]=v.b64; });
   return Object.values(F).map(f=>{ const parts=f.c.map(s=>{ const t=atob(s), u=new Uint8Array(t.length); for(let i=0;i<t.length;i++) u[i]=t.charCodeAt(i); return u; }), len=parts.reduce((a,u)=>a+u.length,0), u=new Uint8Array(len); let o=0; parts.forEach(x=>{ u.set(x,o); o+=x.length; }); const dv=new DataView(u.buffer), tag=i=>String.fromCharCode(...u.subarray(i,i+4)), ch=dv.getUint16(22,true), bits=dv.getUint16(34,true), data=dv.getUint32(40,true), frames=data/(ch*bits/8);
     let d=0,s=0,peak=0; if(bits===16&&ch===2) for(let i=44;i+3<u.length;i+=4){ const l=dv.getInt16(i,true), r=dv.getInt16(i+2,true); d+=Math.abs(l-r); s+=Math.abs(l)+Math.abs(r); peak=Math.max(peak,Math.abs(l),Math.abs(r)); }
     return {folder:f.folder,name:f.name,whole:f.c.filter(Boolean).length===f.n,riff:tag(0)==='RIFF'&&tag(8)==='WAVE'&&tag(36)==='data',sr:dv.getUint32(24,true),ch,bits,frames,bytes:len,lr:s?d/s:0,peak}; }); });

 // ---- the desktop app: stems of an 8-bar song, with a take, a loop and Mono check on ----
 let p=await open(true); await struct(p,'loop');
 let r=await p.evaluate(()=>{ const rate=44100, mk=(n,f)=>{ const bf=ac.createBuffer(2,rate*n,rate); for(let c=0;c<2;c++){ const d=bf.getChannelData(c); for(let i=0;i<d.length;i++) d[i]=f(i/rate,c); } return bf; };
   TAKES.length=0; TAKES.push({id:'tk1',name:'take',si:0,key:takeKey(0),beat0:0,off:0,buf:mk(30,(t,c)=>.3*Math.sin(2*Math.PI*220*t)),on:true});
   S.loops=[{id:'lp1',name:'beat.wav',secs:[0],bars:4,srcBpm:S.bpm,fitT:false,fitK:false}]; LOOP.raw.lp1=mk(4*METERS[S.meter].B*60/S.bpm,(t,c)=>c?0:.25*Math.sin(2*Math.PI*440*t));
   strip('song','chords').pan=-1; mixMonoToggle();
   return {bars:S.song.totalBars,stems:stemParts().map(s=>s.name),mono:!!AU.monoCheck,beats:S.song.totalBars*METERS[S.meter].B,bpm:S.bpm}; });
 ok(r.bars===8&&r.mono&&r.stems.includes('Vocals')&&r.stems.includes('Loops')&&r.stems.includes('Transitions'),'stemParts lists every part, the take’s track, the loop and the transitions '+JSON.stringify(r));
 await p.evaluate(()=>$('#shareBtn').click()); await p.waitForTimeout(200);
 let ui=await p.evaluate(()=>({open:!$('#exModal').hidden,tab:XW.tab,radios:[...document.querySelectorAll('#exAudio [name="exWhat"]')].map(x=>x.value),plug:!!$('#exAudio [name="exSnd"][value="plug"]'),aliases:['audioBtn','dxOpen','ppOpen'].every(i=>$('#'+i).hidden),midi:!!$('#exMidi #midiBtn')}));
 ok(ui.open&&ui.tab==='audio'&&ui.radios.join()==='song,stems,part,sec,range'&&ui.plug&&ui.aliases&&ui.midi,'Share opens the Export window on Audio: whole song, stems, one part, section, loop range; the old buttons are hidden aliases '+JSON.stringify(ui));
 await p.check('#exAudio [name="exWhat"][value="stems"]'); await p.waitForTimeout(100);
 const t0=Date.now(); await p.click('#exGo'); await p.waitForTimeout(400); const mid=await p.evaluate(()=>({bar:!$('#exBar').hidden,stop:!$('#exStop').hidden,txt:$('#exProg').textContent})); await idle(p);
 ok(mid.bar&&mid.stop&&/Rendering 1 of \d+/.test(mid.txt),'a progress bar, a Cancel button and which stem it is on '+JSON.stringify(mid));
 let files=await sentFiles(p); const exp=Math.round((r.beats*60/r.bpm+2)*44100), nlog=await p.evaluate(()=>__nlog.map(x=>x[0]+':'+((x[1]&&x[1].name)||'')));
 console.log('stems took',Date.now()-t0,'ms', files.map(f=>f.name+' '+f.frames+' lr='+f.lr.toFixed(3)+' peak='+f.peak).join(' | '));
 const quiet=r.stems.filter(n=>!files.some(f=>f.name.endsWith(' - '+n+'.wav')));
 ok(quiet.join()==='Transitions'&&files.length===r.stems.length-1&&files.every(f=>f.whole&&f.riff&&f.sr===44100&&f.ch===2&&f.bits===16&&/\.wav$/.test(f.name)),'one complete stereo 44.1 kHz 16-bit WAV per stem; Transitions, silent in a one-section song, gets none '+files.length+'/'+r.stems.length+' '+quiet);
 ok(files.every(f=>Math.abs(f.frames-exp)<=2),'every stem is the song plus a 2 second tail, so they line up '+files.map(f=>f.frames).join()+' want '+exp);
 ok(['Vocals','Loops','Melody'].every(n=>files.some(f=>f.name.endsWith(' - '+n+'.wav'))),'the take and the loop have their own files');
 ok(files.filter(f=>/Vocals|Loops|Drums|Chords/.test(f.name)).every(f=>f.peak>200),'the take, loop, drums and chords are not silent');
 ok(!nlog.some(x=>/\.zip/.test(x))&&!nlog.some(x=>x.startsWith('st_save')),'no zip and no Save dialog');
 const ch=files.find(f=>/ - Chords\.wav$/.test(f.name)); ok(ch&&ch.lr>.3,'with Mono check on, the hard-left chords stem is still stereo (L≠R) '+(ch&&ch.lr));
 ok(await p.evaluate(()=>__nlog.some(x=>x[0]==='st_pack_show')&&/Writing/.test($('#exProg').textContent)),'it asks the app to open the folder');
 let msg=await p.evaluate(n=>{ const f=__nlog.find(x=>x[0]==='st_pack_file')[1].folder; __fire('st_pack_done',{folder:f,files:n}); return {t:$('#exProg').textContent,f}; },files.length);
 ok(/Saved \d+ WAV files in Documents\/Semitone Studio\/Exports\//.test(msg.t)&&/Transitions has nothing playing/.test(msg.t)&&!/pitch/i.test(msg.f),'the app’s count of written files is what it reports '+msg.t);
 // the pitch pack and the DAW export use the same list
 r=await p.evaluate(()=>{ ppEstimate&&$('#ppStems')&&($('#ppStems').checked=true); ppEstimate(); return {pp:$('#ppSize').textContent, want:2+stemParts().length}; }); ok(new RegExp(`${r.want} WAV files`).test(r.pp),'the pitch pack counts the same stems '+r.pp);
 await p.evaluate(()=>{ AU.monoCheck=false; });
 // Cancel: nothing sent
 await p.evaluate(()=>{ __nlog.length=0; exportOpen('audio'); }); await p.check('#exAudio [name="exWhat"][value="stems"]'); await p.click('#exGo'); await p.waitForFunction(()=>/Rendering 1 of/.test($('#exProg').textContent)); await p.click('#exStop'); await idle(p);
 r=await p.evaluate(()=>({sent:__nlog.filter(x=>x[0]==='st_pack_file'||x[0]==='st_pack_show'||x[0]==='st_save').length,t:$('#exProg').textContent,go:!$('#exGo').disabled}));
 ok(r.sent===0&&/Nothing was saved/.test(r.t)&&r.go,'Cancel stops with no file sent '+JSON.stringify(r));
 // a soloed part doesn't cut the others out of an export, and the solo is still there afterwards
 r=await p.evaluate(async()=>{ stripMS('drums','s'); const st=stemParts().map(s=>s.name), B=METERS[S.meter].B, b=await renderSpan({only:'lead',from:0,to:B*4,tail:0}); let pk=0; for(let c=0;c<2;c++){ const d=b.getChannelData(c); for(let i=0;i<d.length;i++) pk=Math.max(pk,Math.abs(d[i])); } const o={st,pk,solo:S.solo,leadOn:S.parts.lead.on}; soloBack(); return o; });
 ok(['Melody','Chords','Bass','Drums'].every(n=>r.st.includes(n))&&r.pk>.001&&r.solo==='drums'&&r.leadOn===false,'with Drums soloed, every part is still exported and the solo stays '+JSON.stringify(r));
 r=await p.evaluate(()=>{ const a=exFolder('Song'), b=exFolder('Song'); return {a,b}; }); ok(r.a!==r.b&&/^Song \d+ \w{3} \d\d\.\d\d/.test(r.a),'each export in the app writes its own folder, so nothing is overwritten or counted twice '+JSON.stringify(r));
 // To your DAW: a folder in Exports, not one huge zip, with the same stems
 await p.evaluate(()=>{ __nlog.length=0; $('#dxOpen').click(); $('#dxStems').checked=true; }); await p.click('#dxGo'); await p.waitForFunction(()=>!DX.busy,null,{timeout:240000});
 files=await sentFiles(p); r=await p.evaluate(()=>({save:__nlog.some(x=>x[0]==='st_save'),show:(__nlog.find(x=>x[0]==='st_pack_show')||[])[1],tab:XW.tab}));
 ok(!r.save&&r.show&&/DAW export$/.test(r.show.folder)&&r.tab==='daw'&&files.some(f=>/^stems\/.* Vocals\.wav$/.test(f.name))&&files.some(f=>/^stems\/.* Loops\.wav$/.test(f.name))&&files.some(f=>/\.rpp$/.test(f.name))&&files.filter(f=>/\.wav$/.test(f.name)).every(f=>f.riff&&f.whole),'To your DAW writes a folder with the take and loop stems too '+JSON.stringify({r,n:files.map(f=>f.name)}));
 await p.close();

 // ---- a section, and the window's tabs ----
 p=await open(true); await struct(p,'radio');
 r=await p.evaluate(()=>{ const si=S.song.sections.findIndex((s,i)=>i>0&&s.bars>0); selectSection(0); __nlog.length=0; exportOpen('audio'); return {si,bars:S.song.sections[si].bars,name:S.song.sections[si].name,B:METERS[S.meter].B,bpm:S.bpm,tempo:anyTempo()}; });
 await p.selectOption('#exSec',String(r.si)); ok(await p.evaluate(()=>XW.what==='sec'&&$('#exAudio [value="sec"]').checked&&!/timeline|ruler/i.test($('#exAudio').textContent)),'the section is picked inside the window, which never sends you to the timeline');
 await p.selectOption('#exTail','0'); await p.click('#exGo'); await idle(p);
 files=await sentFiles(p); const want=Math.round(r.bars*r.B*60/r.bpm*44100);
 ok(files.length===1&&files[0].name.endsWith(' - '+r.name+'.wav')&&Math.abs(files[0].frames-want)<=2&&!r.tempo,'a section export is exactly that section’s bars long '+JSON.stringify({f:files.map(f=>[f.name,f.frames]),want}));
 await p.selectOption('#exBits','24'); await p.check('#exAudio [name="exWhat"][value="song"]'); await p.check('#exNorm'); r=await p.evaluate(()=>exOpt()); ok(r.bits===24&&r.tail===0&&r.norm===true,'format choices are kept '+JSON.stringify(r));
 r=await p.evaluate(()=>{ const buf={numberOfChannels:2,sampleRate:48000,length:4,getChannelData:c=>new Float32Array([0,.25,-.5,c?.1:.2])}, u=wavEncode(buf,{bits:24,norm:true}), dv=new DataView(u.buffer); const s=i=>{ const v=u[i]|(u[i+1]<<8)|(u[i+2]<<16); return v&0x800000?v-0x1000000:v; }; return {bits:dv.getUint16(34,true),sr:dv.getUint32(24,true),len:u.length,low:s(44+2*6*1)}; });
 ok(r.bits===24&&r.sr===48000&&r.len===44+4*2*3&&Math.abs(r.low/8388608+Math.pow(10,-.3/20))<1e-3,'24-bit and normalise write what they say '+JSON.stringify(r));
 r=await p.evaluate(async()=>{ const o={}; for(const t of ['midi','daw','pitch']){ document.querySelector(`[data-extab="${t}"]`).click(); await new Promise(q=>setTimeout(q,120)); o[t]=[...document.querySelectorAll('.ex-pane')].filter(x=>!x.hidden).map(x=>x.dataset.expane).join(); } o.dx=!!$('#exDaw #dxGo')&&!!$('#exDaw #dxStems'); o.pv=!$('#pitchView').hidden&&!!$('#exPitch #ptMake'); $('#ptBack').click(); o.closed=$('#exModal').hidden&&$('#pitchView').hidden; return o; });
 ok(r.midi==='midi'&&r.daw==='daw'&&r.pitch==='pitch'&&r.dx&&r.pv&&r.closed,'MIDI, To your DAW and Pitch pack are tabs of the same window, and ← Song closes it '+JSON.stringify(r));
 r=await p.evaluate(async()=>{ location.hash='#orch'; await new Promise(q=>setTimeout(q,400)); $('#oAudio').click(); const o={vis:!$('#oAudio').hidden,orch:(document.querySelector('#exAudio [name="exWhat"]:checked')||{}).value}; exClose(); location.hash=''; await new Promise(q=>setTimeout(q,300)); exportOpen('audio'); o.song=(document.querySelector('#exAudio [name="exWhat"]:checked')||{}).value; o.noOrch=!document.querySelector('#exAudio [value="orch"]'); exClose(); return o; });
 ok(r.vis&&r.orch==='orch'&&r.song==='song'&&r.noOrch,'the Orchestral page’s Export audio opens the same window on the cue '+JSON.stringify(r));
 await p.evaluate(()=>{ window.engineOwns=()=>true; NATIVE.bounce2=true; __nlog.length=0; exportOpen('audio'); });
 r=await p.evaluate(()=>({snd:XW.snd,fmt:[...document.querySelectorAll('#exAudio .ex-fmt select,#exAudio .ex-fmt input')].every(x=>!x.disabled),note:/sets the format/.test($('#exAudio').textContent)}));
 ok(r.snd==='plug'&&r.fmt&&!r.note,'With your plug-ins: sample rate, bit depth, ending and normalise are yours to pick (the app writes what you pick) '+JSON.stringify(r));
 await p.click('#exGo'); await p.waitForTimeout(300); r=await p.evaluate(()=>({stop:!$('#exStop').hidden})); await p.click('#exStop'); await p.waitForTimeout(2500);
 r={...r,...await p.evaluate(()=>({t:$('#exProg').textContent,eng:XW.engine,ren:S.rendering,go:!$('#exGo').disabled,sent:__nlog.some(x=>x[0]==='st_bounce')}))};
 ok(r.stop&&/Nothing was saved/.test(r.t)&&!r.eng&&!r.ren&&r.go&&!r.sent,'Cancel works while the plug-ins get ready, and the app is never asked to render '+JSON.stringify(r));
 r=await p.evaluate(()=>{ S.rendering=true; $('#exGo').click(); const o={eng:XW.engine,go:!$('#exGo').disabled,t:$('#exProg').textContent}; S.rendering=false; return o; });
 ok(!r.eng&&r.go&&/still running/.test(r.t),'a second plug-in export while one runs says so and leaves Export usable '+JSON.stringify(r));
 await p.click('#exGo'); await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_bounce'),null,{timeout:30000}); r=await p.evaluate(()=>({stop:!$('#exStop').hidden,t:$('#exProg').textContent,b:(__nlog.find(x=>x[0]==='st_bounce')||[])[1]}));
 await p.click('#exStop'); r.cancel=await p.evaluate(()=>__nlog.some(x=>x[0]==='st_bounce_cancel')); await p.evaluate(()=>__fire('st_bounce_done',{ok:false,cancelled:true,i:0,n:1})); await p.waitForTimeout(100); r={...r,...await p.evaluate(()=>({eng:XW.engine,go:!$('#exGo').disabled,t2:$('#exProg').textContent,show:__nlog.some(x=>x[0]==='st_pack_show')}))};
 ok(r.stop&&r.cancel&&/with your plug-ins/.test(r.t)&&r.b&&r.b.from===0&&r.b.to>0&&r.b.tail===0&&r.b.bits===24&&!r.b.solo&&!r.eng&&r.go&&/Nothing was saved/.test(r.t2)&&!r.show,'while the app renders, Cancel stays and asks the app to stop; nothing is reported saved '+JSON.stringify(r));
 await p.click('#exGo'); await p.waitForFunction(()=>__nlog.filter(x=>x[0]==='st_bounce').length>1,null,{timeout:30000}); await p.evaluate(()=>__fire('st_bounce_done',{ok:true,path:'C:/x/Song.wav',i:0,n:1})); await p.waitForTimeout(100); r=await p.evaluate(()=>{ const f=(__nlog.filter(x=>x[0]==='st_pack_show').pop()||[])[1]; if(f) __fire('st_pack_done',{folder:f.folder,files:1}); return {t:$('#exProg').textContent,eng:XW.engine,f}; });
 ok(r.f&&/Saved 1 WAV file with your plug-ins/.test(r.t)&&!r.eng,'a finished render is counted in its folder and the folder opens '+JSON.stringify(r));
 // an older app (no bounce2): the whole song still goes the old way, and once the app renders it runs to the end
 await p.evaluate(()=>{ NATIVE.bounce2=false; __nlog.length=0; XW.what='song'; exportOpen('audio',{what:'song'}); });
 await p.click('#exGo'); await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_bounce'),null,{timeout:30000}); r=await p.evaluate(()=>({stop:!$('#exStop').hidden,t:$('#exProg').textContent,b:(__nlog.find(x=>x[0]==='st_bounce')||[])[1]}));
 await p.evaluate(()=>__fire('st_bounce_done',{ok:true,path:'C:/x/Song.wav'})); r={...r,...await p.evaluate(()=>({eng:XW.engine,go:!$('#exGo').disabled,t2:$('#exProg').textContent}))};
 ok(!r.stop&&/can’t be stopped/.test(r.t)&&r.b.beats>0&&r.b.folder==null&&!r.eng&&r.go&&/Saved as C:\/x\/Song\.wav/.test(r.t2),'an older app: the whole song as before, and once the app renders, Cancel goes and the window says it runs to the end '+JSON.stringify({...r,b:{beats:r.b.beats}}));
 await p.close();

 // ---- the plain web page: the window opens and the browser downloads a .wav ----
 p=await open(false); await struct(p,'loop');
 r=await p.evaluate(()=>({cap:!!downloadsCap&&!!downloadsCap.web,juce:!!window.__JUCE__,midi:!$('#midiBtn').hidden})); ok(r.cap&&!r.juce&&r.midi,'with no app, files still save (a browser download) '+JSON.stringify(r));
 await p.evaluate(()=>$('#shareBtn').click()); await p.waitForTimeout(150); ok(await p.evaluate(()=>!$('#exModal').hidden&&!$('#exAudio [name="exSnd"]')),'the window opens on the web, without the app-only sound choice');
 await p.evaluate(()=>{ S.loopSel={a:0,b:2}; exportOpen('audio'); }); await p.check('#exAudio [name="exWhat"][value="range"]'); await p.selectOption('#exTail','0');
 const dl=p.waitForEvent('download',{timeout:120000}); await p.click('#exGo'); const d=await dl; const nm=d.suggestedFilename(); await idle(p);
 ok(/ - bars 1-2\.wav$/.test(nm)&&/Downloads/.test(await p.evaluate(()=>$('#exProg').textContent)),'the loop range downloads as a .wav: '+nm);
 const mdl=p.waitForEvent('download',{timeout:20000}); await p.evaluate(()=>exportMidi()); const md=await mdl; ok(/\.mid$/.test(md.suggestedFilename()),'Song MIDI downloads as a .mid, not a zip: '+md.suggestedFilename());
 await p.close();

 console.log(fails.length?fails.length+' FAILED':'all passed'); console.log(JSON.stringify(errs.slice(0,6))); await b.close(); process.exit(fails.length||errs.length?1:0); })();
