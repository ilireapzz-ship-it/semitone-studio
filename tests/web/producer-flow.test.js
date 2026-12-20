// 14 Dec user test (a beat-maker from FL Studio): left-drag along a drum row paints steps on, right-drag erases them (no step menu), one undo step each,
// while up/down on a lit step still sets its strength; the compressor's power button really turns a fresh compressor on (it said "on" and stayed
// bypassed); Ctrl+K and the Learn menu understand producer words (sidechain, limiter, riser, filter sweep, hi-hat roll, 808, the key of a sample);
// the top bar shows the song's real name after starting from the first-launch demo, saving and opening (it said "Demo song").
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1500);
 await p.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; selectSection(S.song.sections.findIndex(x=>x.type==='chorus')); shellDock('beat'); }); await p.waitForTimeout(300);

 // ---- paint steps by dragging along a row
 const t=await p.evaluate(()=>S.beatSel);
 await p.evaluate(t=>{ S.beats[t].rim=S.beats[t].rim.map(()=>0); histCheck(true); },t); await p.waitForTimeout(1300);
 await p.evaluate(()=>renderSeq());
 const box=async(r,i)=>p.locator(`#seq .step[data-r="${r}"][data-i="${i}"]`).first().boundingBox();
 const row=r=>p.evaluate(([t,r])=>S.beats[t][r].join(''),[t,r]);
 const drag=async(r,a,z,dy=0,button='left')=>{ const A=await box(r,a), Z=await box(r,z); await p.mouse.move(A.x+A.width/2,A.y+A.height/2); await p.mouse.down({button}); await p.mouse.move(Z.x+Z.width/2,Z.y+Z.height/2+dy,{steps:16}); await p.mouse.up({button}); await p.waitForTimeout(1300); };
 const n0=await p.evaluate(()=>H.past.length);
 await drag('rim',2,7);
 const r1=await row('rim'), l1=await p.evaluate(()=>({n:H.past.length,label:H.past[H.past.length-1].label}));
 ok(r1.slice(0,8)==='00111111'&&!/1/.test(r1.slice(8)),'dragging from an empty step paints every step it passes ('+r1+')');
 ok(l1.n===n0+1&&/^Painted 6 Rim/.test(l1.label),'painting is one undo step: '+l1.label);
 // a drift up or down while painting doesn't change rows or strengths
 await drag('rim',9,12,6); const r2=await row('rim');
 ok(r2.slice(9,13)==='1111','a little drift up or down while painting stays on the row ('+r2+')');
 await p.evaluate(t=>{ S.beats[t].rim[14]=2; renderSeq(); },t); await p.waitForTimeout(1300);
 await drag('rim',14,15); const r2b=await row('rim');
 ok(r2b.slice(14,16)==='21','a left-drag that starts on a lit step still paints on, and keeps that hit’s accent ('+r2b+')');
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(1300);
 await drag('rim',12,5,0,'right'); const r3=await row('rim'), l3=await p.evaluate(()=>H.past[H.past.length-1].label), menu=await p.evaluate(()=>!!$('#stepPop')&&!$('#stepPop').hidden);
 ok(r3.slice(5,13)==='00000000'&&r3.slice(2,5)==='111'&&/^Erased 7 Rim/.test(l3),'a right-drag erases what it passes ('+r3+') '+l3);
 ok(!menu,'and opens no step menu');
 const R=await box('rim',3); await p.mouse.click(R.x+R.width/2,R.y+R.height/2,{button:'right'}); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!$('#stepPop')&&!$('#stepPop').hidden&&/Roll/.test($('#stepPop').textContent)),'a right-click without dragging still opens the step menu (roll, flam)'); await p.evaluate(()=>stepMenuClose());
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(400); ok((await row('rim'))===r2,'one Undo brings the erased steps back');
 // a plain click still cycles one step, and up/down on a lit step still sets its strength
 const c0=await row('rim'); const B=await box('rim',0); await p.mouse.click(B.x+B.width/2,B.y+B.height/2); await p.waitForTimeout(100);
 ok((await row('rim'))[0]==='1'&&(await row('rim')).slice(1)===c0.slice(1),'a click (no drag) still turns one step on');
 const c1=await row('rim'); const V=await box('rim',2); await p.mouse.move(V.x+V.width/2,V.y+V.height/2); await p.mouse.down(); await p.mouse.move(V.x+V.width/2,V.y+V.height/2-40,{steps:8}); await p.mouse.up(); await p.waitForTimeout(1300);
 const vel=await p.evaluate(t=>(((S.beatVel||{})[t]||{}).rim||{})[2],t), r4=await row('rim'), lv=await p.evaluate(()=>H.past[H.past.length-1].label);
 ok(vel>.65&&r4===c1&&lv==='Change a drum hit’s velocity','dragging a lit step up still sets its strength (velocity '+vel+') and paints nothing');

 // ---- the compressor's power button
 await p.evaluate(()=>{ lensShow('mix'); shellDock('mix'); }); await p.waitForTimeout(500);
 const pc=await p.evaluate(()=>{ const st=strip('song','bass'); delete st.comp; histCheck(true); return pcOf('bass'); });
 ok(!pc.on&&!pc.amt,'a fresh bass compressor is off (amount 0)');
 await p.click('#cMix [data-pcopen="bass"]'); await p.waitForTimeout(300);
 await p.locator('#pcWin [data-pcw="on"]').first().click(); await p.waitForTimeout(200);
 const on=await p.evaluate(()=>({q:pcOf('bass'),label:H.past[H.past.length-1].label,win:$('#pcWin').innerText.split('\n')[0],chip:document.querySelector('#cMix [data-pcopen="bass"]').textContent}));
 ok(on.q.on&&on.q.amt>0&&Math.abs(on.q.amt-on.q.smart.amt)<.011,'⏻ turns it on at the smart amount '+JSON.stringify({amt:on.q.amt,smart:on.q.smart.amt}));
 ok(/compressor on$/.test(on.label)&&!/Bypassed/.test(on.win)&&!/off/.test(on.chip),'the label, the window and the strip all say on: '+on.label+' | '+on.win+' | '+on.chip);
 await p.locator('#pcWin [data-pcw="on"]').first().click(); await p.waitForTimeout(200);
 const off=await p.evaluate(()=>({q:pcOf('bass'),label:H.past[H.past.length-1].label}));
 ok(!off.q.on&&off.q.amt===on.q.amt&&/bypassed$/.test(off.label),'pressing it again bypasses and keeps the amount: '+off.label);
 await p.locator('#pcWin [data-pcw="on"]').first().click(); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>pcOf('bass').on&&pcOf('bass').amt>0),'and back on again');
 await p.evaluate(()=>pcClose()); await p.waitForTimeout(100);

 // ---- producer words in Ctrl+K and the Learn menu
 const find=async q=>{ await p.evaluate(()=>{ document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); }); await p.keyboard.press('Control+k'); await p.waitForTimeout(150); await p.keyboard.type(q); await p.waitForTimeout(150); const L=await p.evaluate(()=>[...document.querySelectorAll('#cmdRows [data-cmd]')].map(b=>b.innerText.split('\n')[0])); await p.keyboard.press('Escape'); await p.waitForTimeout(80); return L; };
 const want={sidechain:'Sidechain parts to the kick…',limiter:'Limiter and loudness target',lufs:'Limiter and loudness target',riser:'Transition into this section…','kick out':'Transition into this section…','filter sweep':'Filter sweep (automation)','hi-hat roll':'Hi-hat rolls and flams',flam:'Hi-hat rolls and flams','808':'Change the bass sound…','key of my sample':'Key trainer: find a sample’s key',camelot:'Key trainer: find a sample’s key','channel rack':'Beat: the step grid',saturation:'Mixer'};
 for(const [q,lab] of Object.entries(want)){ const L=await find(q); ok(L.slice(0,4).some(x=>x.startsWith(lab)),`Ctrl+K "${q}" finds ${lab} (${L.slice(0,4).join(' | ')})`); }
 await p.click('#menuBar [data-mb="studio"]'); await p.waitForTimeout(80); await p.click('#stuPop [data-stugrp="Learn"]'); await p.waitForTimeout(60); const learn=await p.evaluate(()=>[...document.querySelectorAll('#stuPop .stu-it > span')].map(s=>s.firstChild.textContent.trim())); await p.keyboard.press('Escape');
 ok(learn.includes('Key trainer: find a sample’s key'),'Learn menu lists the Key trainer: '+learn.join(', '));
 // each one goes to the real control and changes nothing in the song
 const sig=()=>p.evaluate(()=>JSON.stringify(projectData()).length);
 const s0=await sig(), h0=await p.evaluate(()=>H.past.length);
 await p.evaluate(()=>actRun('Sidechain parts to the kick…')); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>!$('#recipePop').hidden&&/Sidechain from the drums/.test($('#recipePop').textContent)),'Sidechain… opens the drums sidechain card in the mixer'); await p.keyboard.press('Escape'); await p.evaluate(()=>recipePop());
 await p.evaluate(()=>actRun('Limiter and loudness target')); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>{ const c=document.querySelector('.mc-card'); return !!c&&!!c.offsetParent&&/Limiter/.test(c.textContent); }),'Limiter… shows the master card with the limiter and For');
 await p.evaluate(()=>{ lensShow('write'); selectSection(1); }); await p.waitForTimeout(200);
 await p.evaluate(()=>actRun('Transition into this section…')); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.offsetParent&&/^Into /.test(e.textContent)&&/Riser/.test(e.parentElement.textContent)&&/Kick out/.test(e.parentElement.textContent))),'Transition… opens the riser / impact / kick-out choices for the selected section');
 await p.keyboard.press('Escape'); await p.mouse.click(5,890); await p.waitForTimeout(100);
 await p.evaluate(()=>actRun('Filter sweep (automation)')); await p.waitForTimeout(300);
 const fs=await p.evaluate(()=>({open:!!$('#autAddPop')&&!$('#autAddPop').hidden,for:$('#autAddFor')&&$('#autAddFor').value,hit:(document.querySelector('#autAddPop [data-aadd].hit')||{}).dataset}));
 ok(fs.open&&fs.for==='master'&&fs.hit&&fs.hit.aadd==='filter.cutoff','Filter sweep… opens Add a lane for the Master with Brightness lit '+JSON.stringify(fs));
 await p.fill('#autAddQ','filter'); await p.waitForTimeout(100); const hw=await p.evaluate(()=>(document.querySelector('#autAddPop [data-aadd].hit')||{}).dataset);
 ok(hw&&hw.aadd==='filter.cutoff','typing "filter" in Add a lane lights Brightness'); await p.evaluate(()=>{ $('#autAddPop').hidden=true; });
 await p.evaluate(()=>actRun('Key trainer: find a sample’s key')); await p.waitForTimeout(400);
 ok(await p.evaluate(()=>location.hash==='#learn'&&(r=>r.top<innerHeight&&r.bottom>0)($('#ktBox').getBoundingClientRect())),'Key trainer opens Learn the maths scrolled to the Key trainer for producers');
 await p.evaluate(()=>{ location.hash='#compose'; }); await p.waitForTimeout(300);
 ok((await sig())===s0&&(await p.evaluate(()=>H.past.length))===h0,'none of them changed the song or added an undo step');
 // ---- the song's name in the top bar (first launch of the app shows the demo; it was still "Demo song" after starting, opening or saving)
 const q=await b.newPage({viewport:{width:1440,height:900}}); q.on('pageerror',e=>errs.push(e.message));
 await q.addInitScript(()=>{ window.__nlog=[]; const L={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); });
 await q.goto(url); await q.waitForTimeout(1500); await q.evaluate(()=>__fire('st_init',{plugin:false,host:'',project:'',recent:[],songFile:''})); await q.waitForTimeout(1300);
 const d0=await q.evaluate(()=>({name:S.project.name,demo:S.demo,start:!$('#startView').hidden,h:H.past.length}));
 ok(d0.name==='Demo song'&&d0.demo&&d0.start,'first launch: the demo song and the start page '+JSON.stringify(d0));
 await q.click('#stKeep'); await q.waitForTimeout(1300);
 const d1=await q.evaluate(()=>({name:S.project.name,demo:S.demo,top:$('#topSong').textContent,h:H.past.length}));
 ok(d1.name==='Untitled song'&&!d1.demo&&d1.top==='Untitled song','Start the song: the song is no longer called Demo song '+JSON.stringify(d1));
 await q.keyboard.press('Control+s'); await q.waitForTimeout(200); const sv=await q.evaluate(()=>{ const x=__nlog.filter(y=>y[0]==='st_song_save').pop(); return x&&x[1]; });
 ok(sv&&sv.name==='Untitled song'&&sv.saveAs===true,'Save asks where, offering Untitled song, not Demo song: '+(sv&&sv.name));
 await q.evaluate(()=>__fire('st_song_saved',{ok:true,path:'C:/Songs/Night Drive.semitone',name:'Night Drive',recent:[]})); await q.waitForTimeout(1300);
 ok(await q.evaluate(()=>$('#topSong').textContent==='Night Drive'),'after saving, the top bar shows the saved name');
 const json=await q.evaluate(()=>songStateJSON()); await q.evaluate(()=>homeShow()); await q.waitForTimeout(200); await q.click('#stOpen');
 await q.evaluate(j=>__fire('st_song_opened',{ok:true,jsonB64:btoa(unescape(encodeURIComponent(j))),path:'C:/Songs/Older one.semitone',name:'Older one',recent:[]}),json); await q.waitForTimeout(1300);
 ok(await q.evaluate(()=>$('#topSong').textContent==='Older one'&&!S.demo),'after opening a file, the top bar shows its name');
 await q.close();
 ok(!errs.length,'no page errors '+errs.join(' | ')); await b.close(); console.log(errs); if(fails.length) process.exit(1); })();
