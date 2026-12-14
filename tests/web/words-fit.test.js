// Lyric-first writing (user test 14 Dec, "Rosa", a beginner who writes words first):
//  1. the Lyrics box keeps the cursor after Enter, so the next line types into it (not into the app's shortcuts);
//  2. ✦ Fit the melody to these words (Words pane, Song menu): one note per syllable, a phrase per line, one undo step;
//  3. Song › Rewrite the melody (new take) changes only the melody (sections, chords and words stay) and fits the words again;
//  4. Why it works on the Session card opens plain lines per chord, and Song doctor no longer calls in-key chords "outside the key".
const {chromium}=require('playwright'); const url='file://'+require('path').resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1])); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; }); await p.goto(url); await p.waitForTimeout(2200);
 await p.evaluate(()=>{ const e=$('#structSel'); e.value='pop'; e.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(1900);
 const secs=await p.evaluate(()=>S.song.sections.map((s,i)=>({i,name:s.name,type:s.type,bars:s.bars,k:matKey(s)})));
 const ch=secs.filter(s=>s.type==='chorus'); ok(ch.length>=2,'the pop shape has two choruses '+JSON.stringify(secs.map(s=>s.name)));
 const c1=ch[0].i, c2=ch[1].i;

 // 1. typing lines into the Lyrics box
 await p.evaluate(si=>{ selectSection(si); shellDock('lyrics'); },c1); await p.waitForTimeout(500);
 await p.locator('#wlNew').click(); await p.keyboard.type('Paper lanterns on the river'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
 await p.keyboard.type('Drifting where we used to stand'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
 const typed=await p.evaluate(si=>({lines:wordsLines(si),focus:document.activeElement&&document.activeElement.id,playing:!!(typeof isPlaying==='function'?isPlaying():window.CLK&&CLK.playing)}),c1);
 ok(typed.lines.join('|')==='Paper lanterns on the river|Drifting where we used to stand','both typed lines land in the section '+JSON.stringify(typed.lines));
 ok(typed.focus==='wlNew','the cursor stays in the box after Enter ('+typed.focus+')'); ok(!typed.playing,'typing a space never starts playback');

 // 2. fit the melody to the words
 const LYR='So I let the paper burn, I let the river take it home\nEvery summer has to turn, but I am not alone\nAnd I can feel the morning coming through the window glass\nMaybe this is how we learn to let the good things pass';
 await p.evaluate(([si,t,c2])=>{ S.lyrics[si]=t; S.lyrics[c2]=''; histCheck(true); wordsRender(); },[c1,LYR,c2]); await p.waitForTimeout(300);
 const before=await p.evaluate(si=>({mel:JSON.stringify(matOf(S.song.sections[si]).melody),chords:sectionView(si).chords.map(c=>c&&c.sym).join(),past:H.past.length}),c1);
 ok(await p.locator('#wlFitBtn').isVisible(),'the Words pane offers ✦ Fit the melody to these words');
 await p.locator('#wlFitBtn').click(); await p.waitForTimeout(900);
 const fit=await p.evaluate(([si,c2])=>{ const R=lyricMap(si); return {notes:R.notes,syl:R.syl,lines:R.lines.map((l,li)=>{ const f=lineFit(R.lines,R.mel,li); return {n:l.syl.length,got:lineNotes(R.lines,R.notes,li),cross:!!f.cross,mid:!!f.mid}; }),
   label:(H.past[H.past.length-1]||{}).label,past:H.past.length,chords:sectionView(si).chords.map(c=>c&&c.sym).join(),same:matKey(S.song.sections[si])===matKey(S.song.sections[c2])&&sectionView(c2).melody.length===R.notes,
   toast:$('#toast').textContent,issues:(prosodyReport(si).issues||[]).length,steps:sectionView(si).melody.every((n,i,a)=>!i||Math.abs(n.m-a[i-1].m)<=9)}; },[c1,c2]);
 console.log(JSON.stringify(fit));
 ok(fit.notes===fit.syl&&fit.syl>40,'one note per syllable ('+fit.notes+' notes, '+fit.syl+' syllables)');
 ok(fit.lines.every(l=>l.got===l.n&&!l.cross&&!l.mid),'each line is its own phrase: it neither runs into the next nor starts inside one');
 ok(fit.label==='Fit the melody to the words in '+ch[0].name&&fit.past===before.past+1,'one undo step, named for the section ('+fit.label+')');
 ok(fit.chords===before.chords,'the chords are untouched'); ok(fit.same,'the other chorus (no words of its own) shares the new melody'); ok(/share/.test(fit.toast),'the message says which sections share it');
 ok(fit.steps,'the tune moves in steps and small leaps (nothing over 9 semitones)');
 await p.evaluate(()=>histUndo()); await p.waitForTimeout(500);
 ok(await p.evaluate(([si,m])=>JSON.stringify(matOf(S.song.sections[si]).melody)===m,[c1,before.mel]),'Undo brings the old melody back');
 // a chorus that sings other words gets its own melody instead of changing the first one
 await p.evaluate(([si,c2])=>{ S.lyrics[c2]='Short words here\nAnd here'; histCheck(true); selectSection(si); wordsRender(); },[c1,c2]); await p.waitForTimeout(300);
 await p.locator('#wlFitBtn').click(); await p.waitForTimeout(800);
 const own=await p.evaluate(([si,c2])=>({k1:matKey(S.song.sections[si]),k2:matKey(S.song.sections[c2]),n2:sectionView(c2).melody.length,toast:$('#toast').textContent}),[c1,c2]);
 ok(own.k1!==own.k2&&own.n2>0,'a chorus singing different words keeps its own tune '+JSON.stringify(own));
 ok(await p.evaluate(()=>!!actFind('Fit the melody to the words')&&mbItems('Song').some(x=>/Fit the melody to the words/.test(x.label||x))),'Song › Fit the melody to the words is in the menu');

 // 3. Rewrite the melody (new take) keeps the song
 const keep=await p.evaluate(()=>JSON.stringify({s:S.song.sections.map(s=>s.name+':'+s.bars),c:S.song.sections.map((s,i)=>sectionView(i).chords.map(c=>c&&c.sym).join()),l:S.lyrics}));
 const mel0=await p.evaluate(()=>JSON.stringify(S.song.sections.map((s,i)=>sectionView(i).melody.map(n=>n.m))));
 const n0=await p.evaluate(()=>H.past.length);
 await p.evaluate(()=>actRun('Rewrite the melody (new take)')); await p.waitForTimeout(1500);
 const tk=await p.evaluate(([si])=>({keep:JSON.stringify({s:S.song.sections.map(s=>s.name+':'+s.bars),c:S.song.sections.map((s,i)=>sectionView(i).chords.map(c=>c&&c.sym).join()),l:S.lyrics}),mel:JSON.stringify(S.song.sections.map((s,i)=>sectionView(i).melody.map(n=>n.m))),steps:H.past.length,label:(H.past[H.past.length-1]||{}).label,fit:(()=>{ const R=lyricMap(si); return R.notes===R.syl; })()}),[c1]);
 ok(tk.keep===keep,'a new take keeps every section, chord and word');
 ok(tk.mel!==mel0,'and the melody is new'); ok(tk.steps===n0+1&&/melody/i.test(tk.label),'as one undo step ('+tk.label+')'); ok(tk.fit,'the new melody still sings one note per syllable');

 // 4. Why it works, in plain words
 await p.evaluate(si=>{ selectSection(si); if(!$('#ssOpen').hidden&&$('#ssOpen').offsetParent) $('#ssOpen').click(); },c1); await p.waitForTimeout(700);
 await p.locator('[data-whytoggle]').first().click(); await p.waitForTimeout(500);
 const why=await p.evaluate(()=>{ const c=document.querySelector('.why-plain'); return {shown:!!c&&!c.hidden,rows:c?c.querySelectorAll('li').length:0,text:c?c.innerText:'',head:$('#ssSel').innerText}; });
 ok(why.shown&&why.rows>=2,'Why it works opens a line for each chord ('+why.rows+')'); ok(!/ionian/i.test(why.head),'the key is said in plain words ("G major", not "ionian")');
 ok(/home/i.test(why.text),'it says which chord is home');
 await p.evaluate(si=>{ selectSection(si); setBlockChords(['0:maj','5:min','0:maj','7:maj'].map(c=>c),'test'); histCheck(true); drawerCards(); },c1); await p.waitForTimeout(500);
 const bor=await p.evaluate(si=>({t:(document.querySelector('.why-plain')||{}).innerText||'',doc:docWhy(si).filter(x=>/\(/.test(x.t)).map(x=>x.t+' '+x.text)}),c1);
 console.log(JSON.stringify(bor));
 ok(/outside/i.test(bor.t),'a borrowed chord is named as coming from outside the key');
 const inKey=bor.doc.filter(x=>!/outside/.test(x)), outKey=bor.doc.filter(x=>/outside/.test(x));
 ok(inKey.length>=2&&outKey.length===1,'Song doctor: in-key chords are "in the key", only the borrowed one steps outside ('+outKey.join()+')');
 await p.screenshot({path:process.env.SHOT||'words-fit.png'});
 console.log(fails.length?fails.length+' FAILED':'all passed'); console.log(errs.slice(0,6)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
