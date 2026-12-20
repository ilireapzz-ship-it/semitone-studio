// The drum piano roll shows one drum: left to right is the step, height is the pitch. Every drum has its own, opened from the beat machine.
const path=require('path'), {chromium}=require('playwright');
let fails=0; const ok=(c,m,x)=>{ if(!c){ fails++; console.log('FAIL',m,x===undefined?'':JSON.stringify(x)); } };
(async()=>{ const b=await chromium.launch(), p=await b.newPage({viewport:{width:1440,height:900}}), errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto('file://'+path.join(__dirname,'..','..','web','semitone-studio.html')); await p.waitForTimeout(1200);
 const J=(f,a)=>p.evaluate(f,a), wait=t=>p.waitForTimeout(t), undo=async()=>{ await p.keyboard.press('Control+z'); await wait(350); };
 await J(()=>{ spPut({big:false}); S.parts.drums.on=true; S.key=4; S.kit='acoustic'; arrRender(); }); await wait(300);
 await p.click('[data-arrpart="drums"][data-arrsec="1"]'); await wait(250);
 ok(await J(()=>!document.querySelector('.dock-pane[data-pane="beat"]').hidden),'a drum clip still opens the step grid');
 await J(()=>{ const z=()=>Array(16).fill(0); ROWS.forEach(r=>S.beats.verse[r]=z()); S.beats.verse.kick[0]=2; S.beats.verse.kick[6]=1; S.beats.verse.snare[4]=2; S.beats.verse.hat[8]=1; S.beatX=undefined; S.beatVel=undefined; S.beatOff=undefined; S.rowSet=undefined; histCheck(true); renderSeq(); });
 // from the drum's own pop-up
 await p.click('[data-rowsel="kick"]'); await wait(150); ok(await J(()=>/Re-pitch in piano roll/.test($('#rowPop').textContent)),'the drum’s pop-up offers Re-pitch in piano roll');
 await p.click('#rowPop [data-rowdo="roll"]'); await wait(350);
 const a=await J(()=>({part:rollPart(),rects:S.rects.length,ms:rollArr().map(n=>n.m),row:$('#d1Row').value,say:$('.d1-say').textContent,who:$('.d1-who').textContent,own:(document.querySelector('[data-d1="own"]')||{}).textContent,pop:$('#rowPop').hidden,opts:document.querySelectorAll('#d1Row option').length,n:ROWS.length}));
 ok(a.part==='drums'&&a.rects===2&&a.ms.join()==='60,60'&&a.row==='kick'&&a.pop&&a.opts===a.n,'it shows only the kick, at its original pitch',a);
 ok(/settles near G/.test(a.say)&&/E, the song’s home note, and B/.test(a.say),'it says what the kick settles on and what the lit keys are',a.say);
 ok(/all 2 Verse/.test(a.who)&&a.own==='Only Verse 1','it says which sections change, with Only Verse 1',a);
 ok(await J(()=>[...drumLit('kick')].map(m=>m-60).sort((x,y)=>x-y).join())==='-8,-3,4,9','the home note and its fifth are lit, nothing else');
 const cell=(i,k)=>J(([i,k])=>{ const R=$('#roll').getBoundingClientRect(), L=S.rl; return {x:R.left+(i+.5)*.25/L.TB*L.W,y:R.top+L.top+(L.hi-(60+k)+.5)*L.rh}; },[i,k]);
 const drag=async(f,t)=>{ await p.mouse.move(f.x,f.y); await p.mouse.down(); await p.mouse.move((f.x+t.x)/2,(f.y+t.y)/2,{steps:3}); await p.mouse.move(t.x,t.y,{steps:3}); await p.mouse.up(); await wait(200); };
 // drag a hit: its pitch changes, its step and the other drums don't
 const others=await J(()=>JSON.stringify([S.beats.verse.snare,S.beats.verse.hat]));
 await J(()=>{ window.__h=[]; const d0=drumHit; drumHit=function(k,t,v,o){ __h.push([k,(o||{}).tune||0]); return d0.apply(this,arguments); }; });
 await drag(await cell(6,0),await cell(6,-3));
 const d=await J(()=>({x:S.beatX,k:S.beats.verse.kick.map((v,i)=>v?i:-1).filter(i=>i>=0).join(),h:__h,ev:drumPerf(barList('song').find(q=>q.si===S.sel)).filter(e=>e.r==='kick').map(e=>e.tune)}));
 ok(JSON.stringify(d.x)==='{"verse":{"kick":{"6":{"t":-3}}}}'&&d.k==='0,6','dragging down 3 sets that hit’s pitch and nothing else',d);
 ok(d.h.some(h=>h[0]==='kick'&&h[1]===-3),'you hear the new pitch while you drag',d.h); ok(d.ev.includes(-3)&&d.ev.includes(0),'the song plays it at that pitch',d.ev);
 ok(await J(()=>JSON.stringify([S.beats.verse.snare,S.beats.verse.hat]))===others,'the other drums are untouched');
 await undo(); ok(await J(()=>!S.beatX),'one undo puts the pitch back'); await p.keyboard.press('Control+Shift+z'); await wait(350); ok(await J(()=>S.beatX&&S.beatX.verse.kick[6].t===-3),'redo');
 // Move all hits = the drum's own Tune
 await p.check('#d1All'); await wait(150); ok(/fills too/.test(await J(()=>$('.d1-who').textContent)),'Move all hits says it reaches the fills');
 await drag(await cell(0,0),await cell(0,2)); const al=await J(()=>({rs:S.rowSet,ms:rollArr().map(n=>n.m-60).join(),x:S.beatX.verse.kick[6].t,l:$('#d1All').parentNode.textContent}));
 ok(al.rs.kick.tune===2&&al.ms==='2,-1'&&al.x===-3&&/\+2 st/.test(al.l),'Move all hits moves the drum’s Tune and keeps each hit’s own pitch',al);
 await undo(); ok(await J(()=>!S.rowSet),'undo puts the drum’s tune back'); await p.uncheck('#d1All');
 // add, strength, delete, flam
 let c=await cell(10,4); await p.mouse.dblclick(c.x,c.y); await wait(200); ok(await J(()=>S.beats.verse.kick[10]===1&&S.beatX.verse.kick[10].t===4),'double-click adds a hit at that pitch');
 const v=await J(()=>{ const q=S.selNote, R=$('#rollLaneC').getBoundingClientRect(); return {x:R.left+VEL.X(q.start),y:R.bottom-10}; }); await p.mouse.move(v.x,v.y); await p.mouse.down(); await p.mouse.up(); await wait(150);
 ok(await J(()=>S.beatVel.verse.kick[10]<.4),'the strength lane still works');
 c=await cell(10,4); await p.mouse.click(c.x,c.y); await p.keyboard.press('Delete'); await wait(200); ok(await J(()=>!S.beats.verse.kick[10]&&!((S.beatX.verse.kick||{})[10])),'Delete removes it');
 await J(()=>{ S.selSet=new Set([rollArr()[0]]); S.selNote=rollArr()[0]; }); await p.keyboard.press('ArrowUp'); await wait(150); ok(await J(()=>S.beatX.verse.kick[0].t===1),'the up arrow is one semitone'); await undo();
 await J(()=>{ S.selSet=new Set([rollArr()[0]]); S.selNote=rollArr()[0]; for(let i=0;i<20;i++) songNudge(0,1); }); ok(await J(()=>S.beatX.verse.kick[0].t===12),'it stops an octave up'); await J(()=>{ hitXSet('verse','kick',0,null); drumRollSync(); histCheck(true); });
 // every drum has its own, unpitched ones light nothing
 for(const r of ['hat','snare','clap']){ await p.selectOption('#d1Row',r); await wait(150); const q=await J(()=>({n:S.rects.length,lit:drumLit(BEATUI.row).size,say:$('.d1-say').textContent})); ok(q.lit===0&&/Go by ear/.test(q.say)&&q.n===(r==='clap'?0:1),r+' has its own roll with nothing lit',q); }
 // samples: a clear low tone is recognised, noise isn't
 const sm=await J(()=>{ ensureAudio(); const mk=f=>{ const b=ac.createBuffer(1,33075,44100), d=b.getChannelData(0); for(let i=0;i<33075;i++) d[i]=(f?Math.sin(2*Math.PI*f*i/44100):Math.random()*2-1)*Math.exp(-i/12000); return b; }; DS.buf.t1=mk(55); DS.buf.t2=mk(0); S.drumSmp={snare:{id:'t1',name:'Tone'},hat:{id:'t2',name:'Noise'}}; const o=[drumNote('snare'),drumNote('hat')]; S.drumSmp={}; return o; });
 ok(sm[0]&&Math.abs(sm[0].m-33)<.2&&sm[1]===null,'a sample tuned to A is heard as A; noise lights nothing',sm);
 // a drum a plug-in plays says so
 ok(await J(()=>{ const f=isPlug; isPlug=x=>x==='drums'||f(x); const s=drumSay('kick'), n=drumLit('kick').size; isPlug=f; return /aren’t heard/.test(s)&&!n; }),'with plug-in drums it says the pitch isn’t heard');
 // longer beats: bar 2 stays bar 2
 await p.selectOption('#d1Row','kick'); await J(()=>{ S.beatSel='verse'; setPatBars(4); }); await wait(250);
 c=await cell(22,0); await p.mouse.dblclick(c.x,c.y); await wait(200); ok(await J(()=>S.beats.verse.kick[22]===1&&!S.beats.verse.kick[6+32+1]&&S.beats.verse.kick.length===64),'a hit added in bar 2 stays in bar 2',await J(()=>S.beats.verse.kick.map((v,i)=>v?i:-1).filter(i=>i>=0)));
 c=await cell(37,1); await p.mouse.dblclick(c.x,c.y); await wait(250); await drag(await cell(37,1),await cell(61,1)); ok(await J(()=>S.beats.verse.kick[61]&&!S.beats.verse.kick[37]&&S.beatX.verse.kick[61].t===1),'a hit drags from bar 3 to bar 4');
 // Only this one
 await J(()=>{ DSH=null; histCheck(true); }); const before=await J(()=>JSON.stringify(drumSnap('verse'))); await drag(await cell(0,0),await cell(0,4)); await p.click('[data-d1="own"]'); await wait(400);
 const o=await J(()=>({k:S.song.sections.map(bkOf).join(),v:JSON.stringify(drumSnap('verse')),t:S.beatX['verse~2'].kick[0].t,tab:[...document.querySelectorAll('#beatTabs button')].map(x=>x.textContent).join(),p1:drumPerf({si:1,b:0,type:'verse'}).find(e=>e.r==='kick').tune,p3:drumPerf({si:3,b:0,type:'verse'}).find(e=>e.r==='kick').tune,own:!!document.querySelector('[data-d1="own"]')}));
 ok(/^intro,verse~2,chorus,verse/.test(o.k)&&o.v===before&&o.t===4&&o.p1===4&&o.p3===0&&!o.own,'Only Verse 1 keeps the change there; Verse 2 goes back',o); ok(/Verse 1/.test(o.tab),'the beat machine has a tab for it',o.tab);
 const rt=await J(()=>{ const t=JSON.stringify(projectData()); applyProject(JSON.parse(t)); return {same:JSON.stringify(projectData().sections)===JSON.stringify(JSON.parse(t).sections),k:bkOf(S.song.sections[1])}; }); ok(rt.same&&rt.k==='verse~2','it is saved with the song',rt);
 ok(await J(()=>{ secMove(1,S.song.sections.length); const L=S.song.sections; return bkOf(L[L.length-1])==='verse~2'&&L.filter(s=>bkOf(s)==='verse~2').length===1; }),'and follows the section when it moves');
 await undo();
 // with the bass
 await J(()=>{ selectSection(1); drumRollOpen('kick'); window.__b=0; const p0=playPart0; playPart0=function(q){ if(q==='bass') __b++; return p0.apply(this,arguments); }; __h=[]; }); await wait(300); await p.click('[data-d1="bass"]'); await wait(150);
 ok(await J(()=>__b>0&&__h.length>0&&__h.every(h=>h[0]==='kick')&&/Stop/.test(document.querySelector('[data-d1="bass"]').textContent)),'With the bass plays only this drum and the bass'); await p.click('[data-d1="bass"]'); await wait(100); ok(await J(()=>!DWB.t),'and stops');
 // back
 await p.click('[data-d1="back"]'); await wait(200); ok(await J(()=>beatPaneOpen()),'← Beat goes back to the grid');
 await J(()=>setLayer('melody')); await J(()=>shellDock('roll')); await wait(200); ok(await J(()=>SHELL.part==='lead'&&!rollPart()&&S.rects.length>0&&getComputedStyle($('#drumRollBar')).display==='none'),'back to Melody, the drum bar is gone');
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails?fails+' failed':'drum-roll ok'); process.exit(fails?1:0); })();
