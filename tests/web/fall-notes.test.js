// 27 Dec (Jamie): the piano roll's Falling notes button (after Articulations on the roll's tool bar): a keyboard along the bottom, the notes
// falling into it, left and right hand in their own colours (below middle C is the left hand, middle C and up the right), each hand's
// chord big in its corner, and the button turns it off again. Also the sound picker: Company is the default, A–Z / Z–A only sort it,
// Most used puts favourites first, and the company folders stay open or closed as you left them.
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
const fails=[], errs=[]; const ok=(c,m,x)=>{ if(!c) fails.push(m); console.log((c?'ok  ':'FAIL')+' '+m+(c||x===undefined?'':' '+JSON.stringify(x))); };
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(1300);
 let r=await p.evaluate(async()=>{ try{ startClose(); }catch(e){} S.demo=false; xAdd('piano'); const R=xList().find(x=>x.role==='pianoR'); SHELL.part=R.id; S.editLayer='part'; arrRender(); shellDock('xroll'); await new Promise(q=>setTimeout(q,300));
   const btn=$('#fallBtn'), f=$('#drFill'); return {btn:!!btn&&btn.offsetParent!==null,after:btn&&btn.nextElementSibling===$('#pracBtn')&&$('#pracBtn').nextElementSibling===f?'marks':'',pressed:btn&&btn.getAttribute('aria-pressed'),rail:!$('#rollRail [data-tool="fall"]')&&!$('#fallRailBtn')}; });
 ok(r.btn&&r.after==='marks'&&r.pressed==='false'&&r.rail,'the Falling notes button sits in the bar above, just left of Practice and Fill in, off (and no longer on the tool bar)',r);
 await p.click('#fallBtn'); await p.waitForTimeout(300);
 r=await p.evaluate(()=>{ fallLoad(true); const n=FALL.notes, o=$('#fallView'), box=$('#roll').closest('.roll-box').getBoundingClientRect(), ob=o.getBoundingClientRect(); return {on:!o.hidden&&$('#fallBtn').getAttribute('aria-pressed')==='true',cover:Math.abs(ob.width-box.width)<2&&Math.abs(ob.height-box.height)<2,n:n.length,L:n.filter(q=>q.h==='L').length,R:n.filter(q=>q.h==='R').length,agree:n.filter(q=>q.t===q.h).length/n.length,lowL:n.filter(q=>q.h==='L').reduce((a,q)=>a+q.m,0)/Math.max(1,n.filter(q=>q.h==='L').length)<n.filter(q=>q.h==='R').reduce((a,q)=>a+q.m,0)/Math.max(1,n.filter(q=>q.h==='R').length)}; });
 ok(r.on&&r.cover,'clicked, the falling view covers the roll and the button is lit',r);
 ok(r.n>20&&r.L>0&&r.R>0&&r.agree>.85&&r.lowL,'a two-hand piano part: the hands follow its own left / right tracks where a hand can play them, the left lower',r);
 r=await p.evaluate(async()=>{ const n=FALL.notes, chord=n.find((q,i)=>n.filter(z=>z.h===q.h&&Math.abs(z.b-q.b)<.06).length>=3), one=n.find(q=>q.h==='L'); FALL.view=chord.b+.02; const a=fallLabel(chord.h,FALL.view); FALL.view=one.b+.01; const c=fallLabel('L',FALL.view); await new Promise(q=>setTimeout(q,120)); const cv=$('#fallView canvas'), g=cv.getContext('2d'), d=g.getImageData(0,0,cv.width,cv.height).data; let lit=0; for(let i=0;i<d.length;i+=4*97) if(d[i]+d[i+1]+d[i+2]>200) lit++; return {chord:a,one:c,lit}; });
 ok(r.chord&&r.chord.small==='chord'&&r.chord.big.length>0,'three notes together in a hand read as a chord name',r.chord);
 ok(r.one&&/^[A-G][♯♭#b]?-?\d$/.test(r.one.big),'one note on its own reads as the note',r.one);
 ok(r.lit>50,'it draws',r.lit);
 r=await p.evaluate(()=>{ SHELL.part='lead'; S.editLayer='melody'; shellDock('roll'); fallSync(); fallLoad(true); const n=FALL.notes; const arp=[{m:60,b:0,d:.2,h:'R'},{m:64,b:.25,d:.2,h:'R'},{m:67,b:.5,d:.2,h:'R'},{m:72,b:.75,d:.2,h:'R'}]; const keep=FALL.notes; FALL.notes=arp; const a=fallLabel('R',.8); FALL.notes=keep; return {n:n.length,hands:[...new Set(n.map(q=>q.h))],arp:a}; });
 ok(r.n>0&&r.hands.length===1,'a melody is one line, so it stays in one hand',r);
 ok(r.arp&&r.arp.big==='C'&&r.arp.small==='arpeggio','a broken C chord reads as C, arpeggio',r.arp);
 r=await p.evaluate(()=>{ const T=[]; [36,43,48,55,60,64,67].forEach(m=>T.push({m,b:0,d:2})); [36,43,48,52,55,48,43].forEach((m,i)=>T.push({m,b:4+i*.5,d:.5})); [72,74,76,77,79,77,76].forEach((m,i)=>T.push({m,b:4+i*.5,d:.5}));
   const H=fallHands(T.map(x=>({...x}))), w=H.filter(n=>n.b===0); return {big:w.map(n=>n.h+n.r).join(' '),arp:[...new Set(H.filter(n=>n.b>=4&&n.m<60).map(n=>n.h+n.r))],tune:[...new Set(H.filter(n=>n.b>=4&&n.m>=72).map(n=>n.h+n.r))]}; });
 ok(r.big==='Lc Lc Lc Rc Rc Rc Rc','a seven-note chord splits three in the left hand and four in the right, both marked as chords',r.big);
 ok(r.arp.join()==='La'&&r.tune.join()==='Rm','a left-hand broken chord under a right-hand tune: each gets its hand and its own colour',r);
 // Play along: click the keys, computer keys, MIDI
 await p.click('#fallPlay'); await p.waitForTimeout(150);
 r=await p.evaluate(()=>({on:FALL.play&&$('#fallPlay').getAttribute('aria-pressed')==='true',keys:!!LIVE.keys}));
 ok(r.on&&r.keys,'Play along switches on, and the computer keys play',r);
 r=await p.evaluate(()=>{ const kb=FALL.kb, k=kb.K[64], cv=$('#fallView canvas'), b=cv.getBoundingClientRect(); return {x:b.left+k.x+k.w/2,y:b.top+kb.top+(cv.clientHeight-kb.top)*.85}; });
 await p.mouse.move(r.x,r.y); await p.mouse.down(); await p.waitForTimeout(120); const held=await p.evaluate(()=>Object.keys(LIVE.held).map(Number)); await p.mouse.up(); await p.waitForTimeout(80);
 ok(held.includes(64)&&await p.evaluate(()=>!LIVE.held[64]),'clicking the E key plays E and lets go',held);
 await p.evaluate(()=>{ document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); }); await p.keyboard.down('a'); await p.waitForTimeout(100); const ha=await p.evaluate(()=>Object.keys(LIVE.held).map(Number)); await p.keyboard.up('a');
 ok(ha.length===1,'a computer key plays a note',ha);
 await p.evaluate(()=>onMidi({data:[0x90,67,100],target:{}})); const hm=await p.evaluate(()=>!!LIVE.held[67]); await p.evaluate(()=>onMidi({data:[0x80,67,0],target:{}}));
 ok(hm,'a MIDI keyboard note plays and lights');
 await p.click('#fallPlay'); await p.waitForTimeout(100); ok(await p.evaluate(()=>!FALL.play&&!LIVE.keys),'Play along off gives the computer keys back');
 await p.click('#fallBtn'); await p.waitForTimeout(200); ok(await p.evaluate(()=>$('#fallView').hidden&&$('#fallBtn').getAttribute('aria-pressed')==='false'),'clicked again, the normal roll is back');
 // the sound picker
 const st=()=>p.evaluate(()=>{ const L=$('#spList'); return {mode:SPORDER.mode,folders:[...L.querySelectorAll('details.sp-folder')].map(d=>d.querySelector('summary').textContent.replace(/\s+\d+$/,'').trim()+(d.open?'*':'')),first:[...L.querySelectorAll('[data-sv] b')].slice(0,2).map(x=>x.textContent)}; });
 const pop=async()=>{ await p.evaluate(async()=>{ document.querySelector('[data-partpop="chords"] small').click(); await new Promise(q=>setTimeout(q,300)); }); };
 await pop(); r=await st(); ok(r.mode==='company'&&r.folders.length>=1,'the sound picker opens on Company',r);
 await p.click('[data-sporder="alpha"]'); await p.waitForTimeout(150); const az=await st(); await p.click('[data-sporder="alpha"]'); await p.waitForTimeout(150); const za=await st();
 ok(az.mode==='asc'&&az.folders.length===r.folders.length&&za.mode==='desc'&&za.folders.join()===[...az.folders].reverse().join(),'A–Z and Z–A keep the companies and only sort them',{az,za});
 await p.click('[data-sporder="alpha"]'); await p.waitForTimeout(150); ok((await st()).mode==='company','a third click is back to Company');
 await p.evaluate(()=>{ localStorage.setItem('ss_fav_names',JSON.stringify(['inst:i:harp'])); SPORDER.counts.set('i:accordion',9); }); await p.click('[data-sporder="used"]'); await p.waitForTimeout(150); r=await st();
 ok(r.first[0]==='Concert harp (plucked model)'&&r.first[1]==='Accordion (reeds)','Most used: favourites first, then the most picked',r.first);
 await p.click('[data-sporder="company"]'); await p.waitForTimeout(150); await p.evaluate(()=>{ const d=[...document.querySelectorAll('#spList details.sp-folder')].find(d=>/^Semitone/.test(d.querySelector('summary').textContent)); d.querySelector('summary').click(); }); await p.waitForTimeout(150);
 await p.reload(); await p.waitForTimeout(1300); await p.evaluate(()=>{ try{ startClose(); }catch(e){} }); await pop(); r=await st();
 ok(r.mode==='company'&&r.folders.some(f=>/^Semitone\*$/.test(f)),'a folder you opened is still open next time (and Company stays the view)',r);
 ok(!errs.length,'no page errors',errs); await b.close(); console.log(fails.length?`\n${fails.length} FAILED`:'\nall good'); process.exit(fails.length?1:0); })();
