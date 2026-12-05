// 5 Dec (batch 4 of the audit): exports through your own plug-ins in the desktop app, and Convert to WAV.
// With a plug-in on a part (engineOwns), Stems sends one st_bounce per stem with the channels it plays (solo) and the beats (from/to);
// stems only the page can play (loops) are rendered by the page into the same folder. The bar follows st_bounce_progress, Cancel sends
// st_bounce_cancel; a stem the app finds silent ({silent:true}) has no file. Through the plug-ins the sample rate starts as the app's own.
// An older app (no bounce2 in st_init) keeps the whole-song-only export the old way (st_bounce {beats}, saved by the app in Exports). Convert to WAV uses st_convert in an app that
// has it, and otherwise a file input: the WAV keeps the file's own sample rate and channels.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const open=async init=>{ const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}); p.on('pageerror',e=>errs.push(e.message+' '+String(e.stack||'').split('\n').slice(1,3).join(' | '))); await p.addInitScript(n=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} if(n){ window.__nlog=[]; const L={}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); window.__JUCE__={backend:{addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);},emitEvent:(id,v)=>{ __nlog.push([id,v]); if(id==='st_host_busy') setTimeout(()=>__fire('st_host_busyis',{loading:0,notes:false,clips:0}),5); }}}; } },!!init); await p.goto(url); await p.waitForTimeout(1300); if(init) await p.evaluate(i=>__fire('st_init',{plugin:false,host:'',project:'',recent:[],...i}),init); await p.waitForTimeout(300); await p.evaluate(()=>{ try{ startClose(); }catch(e){} ensureAudio(); try{ ac.suspend(); }catch(e){} }); return p; };
 const struct=(p,v)=>p.evaluate(async v=>{ const e=$('#structSel'); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,300)); S.demo=false; },v);
 const plugOn=p=>p.evaluate(()=>{ BOOT.ready=true; HOSTS.bad=new Set(); S.parts.chords.sound='h:VST3-P-1'; try{ hostSync(); }catch(e){} return engineOwns(); });
 const bounces=p=>p.evaluate(()=>__nlog.filter(x=>x[0]==='st_bounce').map(x=>x[1]));
 const waitBounce=(p,n)=>p.waitForFunction(n=>__nlog.filter(x=>x[0]==='st_bounce').length>=n,n,{timeout:60000});
 let r;
 const wav=(sr,ch,n)=>{ const by=2, buf=Buffer.alloc(44+n*ch*by); buf.write('RIFF',0); buf.writeUInt32LE(36+n*ch*by,4); buf.write('WAVE',8); buf.write('fmt ',12); buf.writeUInt32LE(16,16); buf.writeUInt16LE(1,20); buf.writeUInt16LE(ch,22); buf.writeUInt32LE(sr,24); buf.writeUInt32LE(sr*ch*by,28); buf.writeUInt16LE(ch*by,32); buf.writeUInt16LE(16,34); buf.write('data',36); buf.writeUInt32LE(n*ch*by,40); for(let i=0;i<n;i++) for(let c=0;c<ch;c++) buf.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*440*i/sr)),44+(i*ch+c)*by); return buf; };

 // ---- the app (this build): stems with a plug-in on Chords, a take and a loop ----
 let p=await open({bounce2:true,convert:true}); await struct(p,'loop');
 r=await p.evaluate(()=>{ const rate=44100, mk=(n,f)=>{ const bf=ac.createBuffer(2,rate*n,rate); for(let c=0;c<2;c++){ const d=bf.getChannelData(c); for(let i=0;i<d.length;i++) d[i]=f(i/rate,c); } return bf; };
   TAKES.length=0; TAKES.push({id:'tk1',name:'take',si:0,key:takeKey(0),beat0:0,off:0,buf:mk(30,t=>.3*Math.sin(2*Math.PI*220*t)),on:true});
   S.loops=[{id:'lp1',name:'beat.wav',secs:[0],bars:4,srcBpm:S.bpm,fitT:false,fitK:false}]; LOOP.raw.lp1=mk(4*METERS[S.meter].B*60/S.bpm,(t,c)=>c?0:.25*Math.sin(2*Math.PI*440*t)); return true; });
 ok(await plugOn(p),'a plug-in on Chords: the app plays the song (engineOwns)');
 r=await p.evaluate(()=>{ const D=engTracks('song'), st=stemParts(), o={}; st.forEach(s=>{ o[s.name]=stemChans(s.id,D); }); return {o,ch:hostCh('chords'),au:auTracks().map(a=>a.ch),beats:S.song.totalBars*METERS[S.meter].B}; });
 ok(r.o.Chords&&r.o.Chords.solo.includes(r.ch)&&r.o.Drums&&r.o.Drums.solo.length===1&&r.o.Loops===null&&r.o.Transitions&&r.o.Transitions.trans&&r.o.Vocals&&r.o.Vocals.solo[0]===r.au[0],'each stem knows its channels in the app; the loops stem is the page’s own '+JSON.stringify(r));
 const beats=r.beats;
 await p.evaluate(()=>exportOpen('audio')); await p.check('#exAudio [name="exWhat"][value="stems"]'); await p.waitForTimeout(100);
 r=await p.evaluate(()=>({snd:XW.snd,plug:!$('#exAudio [name="exSnd"][value="plug"]').disabled,dry:!!$('#exDry'),txt:$('#exAudio').textContent}));
 ok(r.snd==='plug'&&r.plug&&r.dry&&/each part alone through your plug-ins/.test(r.txt),'Stems can go through your plug-ins, with a choice to leave out the master chain '+JSON.stringify({snd:r.snd,plug:r.plug,dry:r.dry}));
 r=await p.evaluate(()=>({v:$('#exSr').value,o:[...$('#exSr').options].map(x=>x.textContent)}));
 ok(r.v==='0'&&/^Same as the app/.test(r.o[0]),'through the plug-ins the sample rate starts as the app’s own, with no conversion '+JSON.stringify(r));
 await p.check('#exDry'); await p.selectOption('#exBits','24'); await p.selectOption('#exSr','48000');
 const n=await p.evaluate(()=>stemParts().filter(s=>stemChans(s.id)!==null).length);
 await p.click('#exGo'); await waitBounce(p,1);
 await p.evaluate(()=>__fire('st_bounce_progress',{i:0,n:7,frac:.5,pct:50})); await p.waitForTimeout(80);
 r=await p.evaluate(()=>({w:parseFloat($('#exFill').style.width),bar:!$('#exBar').hidden,stop:!$('#exStop').hidden,t:$('#exProg').textContent}));
 ok(r.bar&&r.stop&&r.w>0&&r.w<20&&/Rendering 1 of 7: Melody with your plug-ins… 50%/.test(r.t),'the bar and the words follow the app’s progress '+JSON.stringify(r));
 for(let k=1;k<=n;k++){ await waitBounce(p,k); await p.evaluate(k=>__fire('st_bounce_done',{ok:true,path:'C:/x/'+k+'.wav',i:k-1,n:7,...(k===2?{silent:true}:{})}),k); }
 await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_pack_show'),null,{timeout:120000});
 const B=await bounces(p), packs=await p.evaluate(()=>[...new Set(__nlog.filter(x=>x[0]==='st_pack_file').map(x=>x[1].folder+'|'+x[1].name))]);
 console.log(B.map(x=>x.name+' solo='+JSON.stringify(x.solo)+(x.trans?' +trans':'')).join(' | '),'| page:',packs.join(', '));
 ok(B.length===n&&B.every((x,i)=>(i===0||x.i>B[i-1].i)&&x.n===n+1&&x.from===0&&x.to===beats&&Array.isArray(x.solo)&&x.dry===true&&x.bits===24&&x.sr===48000&&x.tail===2&&x.norm===false&&x.folder===B[0].folder),'one st_bounce per stem, each with its channels, the whole song, the master chain left out and the chosen format '+B.length+'/'+n);
 ok(B.some(x=>/ - Chords$/.test(x.name))&&B.some(x=>/ - Transitions$/.test(x.name)&&x.trans)&&packs.length===1&&/\|.* - Loops\.wav$/.test(packs[0])&&packs[0].startsWith(B[0].folder+'|'),'the plug-in part goes through the app; the loops stem is rendered by the page into the same folder');
 r=await p.evaluate(()=>{ const f=(__nlog.find(x=>x[0]==='st_pack_show')||[])[1]; __fire('st_pack_done',{folder:f.folder,files:7}); return {t:$('#exProg').textContent,eng:XW.engine,ren:S.rendering,go:!$('#exGo').disabled}; });
 ok(/Saved 6 WAV files with your plug-ins in Documents\/Semitone Studio\/Exports\//.test(r.t)&&/has nothing playing, so it has no file/.test(r.t)&&!r.eng&&!r.ren&&r.go,'the folder is counted and opened, a silent stem has no file, and Export is ready again '+JSON.stringify(r));
 // Cancel on the second stem: the app is asked to stop, nothing more is sent
 await p.evaluate(()=>{ __nlog.length=0; }); await p.click('#exGo'); await waitBounce(p,1); await p.evaluate(()=>__fire('st_bounce_done',{ok:true,i:0,n:7})); await waitBounce(p,2);
 await p.click('#exStop'); r={cancel:await p.evaluate(()=>__nlog.some(x=>x[0]==='st_bounce_cancel'))}; await p.evaluate(()=>__fire('st_bounce_done',{ok:false,cancelled:true,i:1,n:7})); await p.waitForFunction(()=>!XW.busy,null,{timeout:30000});
 r={...r,...await p.evaluate(()=>({t:$('#exProg').textContent,n:__nlog.filter(x=>x[0]==='st_bounce').length,show:__nlog.some(x=>x[0]==='st_pack_show'),go:!$('#exGo').disabled}))};
 ok(r.cancel&&r.n===2&&!r.show&&/Stopped\. 1 file was already saved/.test(r.t)&&r.go,'Cancel asks the app to stop, sends no more stems and says what was already saved '+JSON.stringify(r));
 // a section, through the plug-ins
 r=await p.evaluate(()=>{ __nlog.length=0; const B=METERS[S.meter].B; S.song.sections[0].bars; exportOpen('audio'); return {B}; });
 await p.check('#exAudio [name="exWhat"][value="range"]'); await p.selectOption('#exRa','2'); await p.selectOption('#exRb','3'); await p.waitForTimeout(80);
 r={...r,snd:await p.evaluate(()=>XW.snd)}; await p.click('#exGo'); await waitBounce(p,1); r.b=(await bounces(p))[0]; await p.evaluate(()=>__fire('st_bounce_done',{ok:true,i:0,n:1})); await p.waitForFunction(()=>!XW.busy,null,{timeout:30000});
 ok(r.snd==='plug'&&r.b.from===r.B&&r.b.to===3*r.B&&!r.b.solo&&/ - bars 2-3$/.test(r.b.name),'some bars go through your plug-ins too, as just those beats '+JSON.stringify(r));
 // the master chain left out: no master effects or Polish in the page's own render either
 r=await p.evaluate(()=>{ window.MASTER_DRY=true; const g=newMaster('song'); window.MASTER_DRY=false; const h=newMaster('song'); return {dry:!g.polishOut,wet:!!h.polishOut}; });
 ok(r.dry&&r.wet,'the page leaves out Polish when asked (stems without the master chain) '+JSON.stringify(r));
 // Convert to WAV in the app: the app's own file picker
 await p.evaluate(()=>{ __nlog.length=0; exportOpen('convert'); }); await p.click('#exConvGo');
 r=await p.evaluate(()=>({sent:__nlog.some(x=>x[0]==='st_convert'),tab:XW.tab,where:$('#exConvWhere').textContent,busy:$('#exConvGo').disabled}));
 await p.evaluate(()=>{ __fire('st_convert_started',{n:2}); __fire('st_convert_progress',{i:1,n:2,name:'b.mp3'}); }); r.mid=await p.evaluate(()=>$('#exConvProg').textContent);
 await p.evaluate(()=>__fire('st_convert_done',{ok:true,files:['C:/x/a.wav'],failed:['b.mp3'],folder:'C:/x'})); r.end=await p.evaluate(()=>({t:$('#exConvProg').textContent,go:!$('#exConvGo').disabled}));
 ok(r.sent&&r.tab==='convert'&&/Converted to WAV/.test(r.where)&&r.busy&&/2 of 2: b\.mp3/.test(r.mid)&&/Saved 1 WAV file/.test(r.end.t)&&/Couldn’t read b\.mp3/.test(r.end.t)&&r.end.go,'Convert to WAV asks the app, which picks and writes the files '+JSON.stringify(r));
 // a file the app can't open (M4A on Windows) comes back to the page, which converts it into the same folder
 await p.evaluate(b64=>{ __nlog.length=0; $('#exConvGo').click(); __fire('st_convert_started',{n:2}); __fire('st_convert_data',{id:'conv0',name:'phone memo.m4a',i:0,n:1,b64}); __fire('st_convert_done',{ok:true,files:['C:/x/a.wav'],failed:[],folder:'C:/x',page:[{id:'conv0',name:'phone memo.m4a'}]}); },wav(32000,1,4000).toString('base64'));
 await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_pack_show'),null,{timeout:30000});
 r=await p.evaluate(()=>{ const f=__nlog.filter(x=>x[0]==='st_pack_file').map(x=>x[1].folder+'|'+x[1].name), show=__nlog.find(x=>x[0]==='st_pack_show')[1]; __fire('st_pack_done',{folder:show.folder,files:2}); return {f:[...new Set(f)],t:$('#exConvProg').textContent,go:!$('#exConvGo').disabled}; });
 ok(r.f.length===1&&r.f[0]==='Converted to WAV|phone memo.wav'&&/Saved 2 WAV files in Documents\/Semitone Studio\/Exports\/Converted to WAV/.test(r.t)&&r.go,'a file the app can’t read is converted by the page into the same folder '+JSON.stringify(r));
 await p.close();

 // ---- an older app build: stems stay in Semitone's sounds, the whole song still uses the plug-ins ----
 p=await open({}); await struct(p,'loop'); await plugOn(p); await p.evaluate(()=>exportOpen('audio'));
 r=await p.evaluate(()=>({song:XW.snd})); await p.check('#exAudio [name="exWhat"][value="stems"]'); await p.waitForTimeout(80);
 r={...r,...await p.evaluate(()=>({stems:XW.snd,dis:$('#exAudio [name="exSnd"][value="plug"]').disabled,t:$('#exAudio').textContent}))};
 ok(r.song==='plug'&&r.stems==='own'&&r.dis&&/Coming with the next app build/.test(r.t),'an app without stems through plug-ins says so and renders them in Semitone’s sounds '+JSON.stringify({song:r.song,stems:r.stems,dis:r.dis}));
 // the whole song through the plug-ins in that app: the old message (beats, no folder), and the app's own path at the end
 await p.check('#exAudio [name="exWhat"][value="song"]'); await p.waitForTimeout(80); await p.evaluate(()=>{ __nlog.length=0; });
 r={snd:await p.evaluate(()=>XW.snd)}; await p.click('#exGo'); await waitBounce(p,1); r.b=(await bounces(p))[0];
 await p.evaluate(()=>__fire('st_bounce_progress',{pct:40})); r.mid=await p.evaluate(()=>({t:$('#exProg').textContent,w:parseFloat($('#exFill').style.width)}));
 await p.evaluate(()=>__fire('st_bounce_done',{ok:true,path:'C:/x/Exports/Demo song.wav'})); await p.waitForTimeout(150);
 r.end=await p.evaluate(()=>({t:$('#exProg').textContent,show:__nlog.some(x=>x[0]==='st_pack_show'),eng:XW.engine,ren:S.rendering,go:!$('#exGo').disabled}));
 ok(r.snd==='plug'&&r.b.beats>0&&r.b.folder==null&&r.b.from==null&&/40%/.test(r.mid.t)&&r.mid.w===40&&/Saved as C:\/x\/Exports\/Demo song\.wav/.test(r.end.t)&&!r.end.show&&!r.end.eng&&!r.end.ren&&r.end.go,'an older app still exports the whole song with your plug-ins, the old way '+JSON.stringify({...r,b:{beats:r.b.beats,folder:r.b.folder}}));
 // Convert in that app: the page reads the file and the app writes it to Exports/Converted to WAV
 await p.evaluate(()=>{ __nlog.length=0; exportOpen('convert'); });
 await p.setInputFiles('#exConvIn',{name:'my take.wav',mimeType:'audio/wav',buffer:wav(32000,2,8000)}); await p.waitForFunction(()=>__nlog.some(x=>x[0]==='st_pack_show'),null,{timeout:30000});
 r=await p.evaluate(()=>{ const f=__nlog.filter(x=>x[0]==='st_pack_file').map(x=>x[1]); const show=__nlog.find(x=>x[0]==='st_pack_show')[1]; __fire('st_pack_done',{folder:show.folder,files:1}); return {f:f.map(x=>x.folder+'|'+x.name),conv:__nlog.some(x=>x[0]==='st_convert'),t:$('#exConvProg').textContent}; });
 ok(!r.conv&&r.f.length===1&&r.f[0]==='Converted to WAV|my take.wav'&&/Saved 1 WAV file in Documents\/Semitone Studio\/Exports\/Converted to WAV/.test(r.t),'without the app’s converter the page converts and the app writes Exports/Converted to WAV '+JSON.stringify(r));
 await p.close();

 // ---- the plain web page: Convert to WAV downloads a WAV at the file's own rate ----
 p=await open(null); await p.evaluate(()=>exportOpen('convert'));
 r=await p.evaluate(()=>({tab:!$('#exConvert').hidden,where:$('#exConvWhere').textContent})); ok(r.tab&&/Downloads/.test(r.where),'the Convert tab is there on the web '+JSON.stringify(r));
 const dl=p.waitForEvent('download',{timeout:30000}); await p.setInputFiles('#exConvIn',{name:'tone.wav',mimeType:'audio/wav',buffer:wav(22050,1,11025)}); const d=await dl;
 const fs=require('fs'), path=await d.path(), u=fs.readFileSync(path);
 r={name:d.suggestedFilename(),riff:u.toString('latin1',0,4),wave:u.toString('latin1',8,12),fmt:u.readUInt16LE(20),ch:u.readUInt16LE(22),sr:u.readUInt32LE(24),bits:u.readUInt16LE(34),frames:u.readUInt32LE(40)/(u.readUInt16LE(22)*3)};
 let pk=0; for(let i=44;i+2<u.length;i+=3){ let v=u[i]|(u[i+1]<<8)|(u[i+2]<<16); if(v&0x800000) v-=0x1000000; pk=Math.max(pk,Math.abs(v)); } r.peak=+(pk/8388608).toFixed(3);
 await p.waitForTimeout(100); r.t=await p.evaluate(()=>$('#exConvProg').textContent);
 ok(r.name==='tone.wav'&&r.riff==='RIFF'&&r.wave==='WAVE'&&r.fmt===1&&r.ch===1&&r.sr===22050&&r.bits===24&&Math.abs(r.frames-11025)<=1&&Math.abs(r.peak-8000/32768)<.01&&/Downloads/.test(r.t),'a 22 kHz mono file comes out as a 22 kHz mono 24-bit WAV with the same sound '+JSON.stringify(r));
 const bad=p.waitForTimeout(1500); await p.setInputFiles('#exConvIn',{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('hello, not audio')}); await bad;
 r=await p.evaluate(()=>({t:$('#exConvProg').textContent,bad:$('#exConvProg').classList.contains('bad'),go:!$('#exConvGo').disabled}));
 ok(/Couldn’t read notes\.txt/.test(r.t)&&r.bad&&r.go,'a file that isn’t audio says so '+JSON.stringify(r));
 // the sample rate read from other kinds of file
 r=await p.evaluate(()=>{ const U=a=>new Uint8Array(a), str=s=>[...s].map(c=>c.charCodeAt(0)), pad=(a,n)=>a.concat(Array(Math.max(0,n-a.length)).fill(0));
   const mp3=U([...str('ID3'),4,0,0,0,0,0,2,...Array(2).fill(0),0xFF,0xFB,0x90,0x64,...Array(40).fill(0)]), mp3b=U([0xFF,0xF3,0x80,0x64,...Array(40).fill(0)]);
   const fl=U(pad([...str('fLaC'),0,0,0,34,0,16,0,16,0,0,0,0,0,0,0x0B,0xB8,0x00,0x70],60)); // 48000 = 0xBB80 -> bytes 18..20
   const ogg=U(pad([...str('OggS'),...Array(24).fill(0),1,...str('vorbis'),0,0,0,0,2,0x44,0xAC,0,0],80));
   const m4a=U(pad([...[0,0,0,24],...str('ftypM4A '),...Array(8).fill(0),...str('mp4a'),...Array(24).fill(0),0xAC,0x44,0,0],80));
   const aif=U(pad([...str('FORM'),0,0,0,60,...str('AIFF'),...str('COMM'),0,0,0,18,0,2,0,0,0,100,0,16,0x40,0x0E,0xAC,0x44,0,0,0,0,0,0],60)); // 44100 as an 80-bit number
   const aif2=U(pad([...str('FORM'),0,0,0,60,...str('AIFF'),...str('COMM'),0,0,0,18,0,1,0,0,0,100,0,24,0x40,0x0E,0xBB,0x80,0,0,0,0,0,0],60)); // 48000
   const adts=U([0xFF,0xF1,0x4C,0x80,...Array(40).fill(0)]); // sampling index 3 = 48000
   return {mp3:convRate(mp3),mp3b:convRate(mp3b),flac:convRate(fl),ogg:convRate(ogg),m4a:convRate(m4a),aif:convRate(aif),aif2:convRate(aif2),aac:convRate(adts),none:convRate(U(Array(40).fill(7)))}; });
 ok(r.mp3===44100&&r.mp3b===22050&&r.flac===48000&&r.ogg===44100&&r.m4a===44100&&r.aif===44100&&r.aif2===48000&&r.aac===48000&&r.none===0,'the file’s own sample rate is read from MP3, FLAC, OGG, M4A, AIFF and AAC headers '+JSON.stringify(r));
 await p.close();

 console.log(fails.length?fails.length+' FAILED':'all passed'); console.log(JSON.stringify(errs.slice(0,6))); await b.close(); process.exit(fails.length||errs.length?1:0); })();
