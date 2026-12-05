// 5 Dec first-session fixes for songwriters: a typed chord line fills the section, a lyric line keeps together and marks
// the syllables that have no note, the Loops pane has an Add a loop file… button, and the Start page's 'a loop' asks for the file first.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
// a 2-bar loop at 100 BPM (the name says the tempo and the key)
function wav(){ const sr=22050, bpm=100, n=Math.round(sr*8*60/bpm), hd=44, buf=Buffer.alloc(hd+n*2); buf.write('RIFF',0); buf.writeUInt32LE(36+n*2,4); buf.write('WAVEfmt ',8); buf.writeUInt32LE(16,16); buf.writeUInt16LE(1,20); buf.writeUInt16LE(1,22); buf.writeUInt32LE(sr,24); buf.writeUInt32LE(sr*2,28); buf.writeUInt16LE(2,32); buf.writeUInt16LE(16,34); buf.write('data',36); buf.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++){ const t=i/sr, bt=(t*bpm/60)%1, e=Math.exp(-bt*6), s=e*(.5*Math.sin(2*Math.PI*220*t)+.3*Math.sin(2*Math.PI*261.63*t)+.3*Math.sin(2*Math.PI*329.63*t)); buf.writeInt16LE(Math.round(s*14000),hd+i*2); } return buf; }
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1])); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; try{ localStorage.clear(); }catch(e){} }); await p.goto(url); await p.waitForTimeout(1600);
 await p.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; S.key=0; S.mode='ionian'; S.sevenths=false; S.extra=[]; xSync(); syncControls(); structTo('pop',true); blankSong(); window.chs=i=>sectionView(i).chords.map(c=>c.rest?'-':c.sym).join(' '); SHELL.part='chords'; TSEL.p=null; selectSection(1); setLayer('chords'); shellDock('roll'); arrRender(); renderRoll(); });
 await p.waitForTimeout(300);

 // --- typed chords fill the section
 const bl=await p.evaluate(()=>matOfSel().blockBars); ok(bl===8,'the verse is 8 bars '+bl);
 const h0=await p.evaluate(()=>{ histCheck(true); H.quietUntil=0; return H.past.length; });
 await p.evaluate(()=>chordPick(0,{at:[400,400]})); await p.waitForTimeout(150); await p.click('#clType'); await p.keyboard.type('C G Am F'); const say=await p.evaluate(()=>$('#clSay').textContent); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
 ok(/repeated to fill 8 bars/.test(say),'the hint says the line will repeat '+say);
 const c1=await p.evaluate(()=>{ histCheck(true); return {v:chs(1),t:$('#toast').textContent,btn:[...document.querySelectorAll('#toast .toast-act')].map(b=>b.textContent).join('|'),menu:!!document.querySelector('.cl-pick')}; });
 ok(c1.v==='C G Am F C G Am F','four typed chords fill all 8 bars '+c1.v);
 const shared=await p.evaluate(()=>secMates(1).length);
 ok(/repeated to fill 8 bars/.test(c1.t)&&(shared?c1.btn==='Only these bars|Only Verse 1'&&/changed too/.test(c1.t):c1.btn==='Only these bars'),'the toast says so and offers Only these bars; a shared verse also keeps its Only Verse 1 button '+JSON.stringify(c1));
 const steps=await p.evaluate(h0=>H.past.length-h0,h0); ok(steps===1,'one undo step '+steps);
 const un=await p.evaluate(()=>{ histUndo(); const a=chs(1); histRedo(); return {a,b:chs(1)}; }); ok(un.a==='- - - - - - - -'&&un.b==='C G Am F C G Am F','Undo takes all 8 bars back at once, Redo puts them back '+JSON.stringify(un));
 // a shared verse: both buttons work (Only these bars keeps the typed bars in both verses; Only Verse 1 gives Verse 1 its own chords)
 if(shared){ const sv=await p.evaluate(()=>{ const v2=S.song.sections.findIndex((s,i)=>i!==1&&secMates(1).includes(i)); const btns=()=>[...document.querySelectorAll('#toast .toast-act')]; histUndo(); histCheck(true); chordPick(0,{at:[400,400]}); let i=$('#clType'); i.value='C G Am F'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); closeCMenu(); histCheck(true); btns().find(b=>b.textContent==='Only these bars').click(); histCheck(true); const a=[chs(1),chs(v2)]; histUndo(); histUndo(); histCheck(true); chordPick(0,{at:[400,400]}); i=$('#clType'); i.value='C G Am F'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); closeCMenu(); histCheck(true); btns().find(b=>/^Only Verse/.test(b.textContent)).click(); histCheck(true); return {a,b:[chs(1),chs(v2)]}; });
  ok(sv.a.join()==='C G Am F - - - -,C G Am F - - - -'&&sv.b.join()==='C G Am F C G Am F,- - - - - - - -','in a shared verse, Only these bars and Only Verse 1 both work '+JSON.stringify(sv)); }
 // Only these bars (a verse of its own, empty)
 const ot=await p.evaluate(()=>{ blankSong(); selectSection(1); secOwn(1); setLayer('chords'); renderRoll(); chordPick(0,{at:[400,400]}); const i0=$('#clType'); i0.value='C G Am F'; i0.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); closeCMenu(); const bt=($('#toast .toast-act')||{}).textContent; histCheck(true); const D=matOfSel().chords.slice(); for(let b=2;b<8;b++) D[b]=chordOf('x'); setBlockChords(D,''); histCheck(true); chordPick(0,{at:[400,400]}); const i=$('#clType'); i.value='Dm G'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); histCheck(true); const a=chs(1); $('#toast .toast-act').click(); histCheck(true); return {bt,a,b:chs(1)}; });
 ok(ot.bt==='Only these bars','a verse of its own offers Only these bars '+ot.bt);
 ok(ot.a==='Dm G Dm G Dm G Dm G'&&ot.b==='Dm G - - - - - -','Only these bars keeps the two typed bars and empties the repeats again '+JSON.stringify(ot));
 // a line never repeats over chords already written, and an empty bar in the line doesn't repeat
 const ow=await p.evaluate(()=>{ blankSong(); selectSection(1); setLayer('chords'); renderRoll(); const typ=(b,v)=>{ chordPick(b,{at:[400,400]}); const i=$('#clType'); i.value=v; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); closeCMenu(); }; typ(0,'Em D Em D Em D Em D'); const a=chs(1); typ(2,'C G'); const b=chs(1); blankSong(); selectSection(1); setLayer('chords'); renderRoll(); typ(0,'C x'); return {a,b,c:chs(1),t:$('#toast').textContent}; });
 ok(ow.a==='Em D Em D Em D Em D'&&ow.b==='Em D C G Em D Em D','C G typed at bar 3 over written chords writes just two bars '+JSON.stringify(ow));
 ok(ow.c==='C - - - - - - -','C x is written once, not repeated '+ow.c);
 // a line that doesn't divide the bars writes just those bars
 const nd=await p.evaluate(()=>{ blankSong(); selectSection(1); setLayer('chords'); renderRoll(); chordPick(0,{at:[400,400]}); const i=$('#clType'); i.value='C G Am'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); const v=chs(1); closeCMenu(); return v; });
 ok(nd==='C G Am - - - - -','three chords in 8 bars are written once '+nd);

 // --- lyrics: one line over three notes
 const ly=await p.evaluate(async()=>{ blankSong(); selectSection(1); SHELL.part='lead'; setLayer('melody'); const m=matOfSel(); m.melody=[{m:60,start:0,dur:1},{m:62,start:1.5,dur:.5},{m:64,start:2.75,dur:.5}]; invalidateViews(); S.piece=sectionView(1); renderAll(); shellDock('lyrics'); await new Promise(r=>setTimeout(r,150)); const i=$('#wlNew'); i.value='Walking down the river side'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); await new Promise(r=>setTimeout(r,250)); wordsRender(); const R=lyricMap(1), t=document.querySelector('.wl-row .wl-text'), ws=[...t.querySelectorAll('.wd')], tops=new Set(ws.map(w=>Math.round(w.getBoundingClientRect().top))); return {lines:S.lyrics[1].split('\n').length,syl:R.syl,per:R.map.map(s=>s&&s.t),extra:R.extra,rows:document.querySelectorAll('.wl-row').length,count:$('.wl-syl').textContent,over:[...document.querySelectorAll('.wd.over')].map(w=>w.textContent),dots:document.querySelectorAll('.wl-dots i.over').length,say:($('#wlOver')||{}).textContent||'',oneLine:tops.size===1}; });
 console.log(JSON.stringify(ly));
 ok(ly.lines===1&&ly.rows===1&&ly.oneLine,'the line stays one line as typed, on one row');
 ok(ly.syl===7&&ly.per.length===3&&ly.per.every(Boolean),'a 7-syllable line over 3 notes: one syllable on each note '+ly.per.join(' '));
 ok(ly.extra===4&&ly.dots===4&&ly.over.length>=1&&/4 syllables don’t have a note yet/.test(ly.say),'the 4 syllables without a note are marked and said in words '+JSON.stringify({over:ly.over,say:ly.say}));
 ok(/^7 \/ 3 notes$/.test(ly.count),'the count compares the line with all three notes '+ly.count);
 const two=await p.evaluate(async()=>{ const i=$('#wlNew'); i.value='and the lights were low'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); await new Promise(r=>setTimeout(r,250)); wordsRender(); return {n:S.lyrics[1].split(String.fromCharCode(10)).length,counts:[...document.querySelectorAll('.wl-syl')].map(e=>e.textContent),filled:[...document.querySelectorAll('.wl-row')].map(r=>r.querySelectorAll('.wl-dots i:not(.over)').length),lc:prosodyReport(1).lineCheck.map(c=>c.notes)}; });
 ok(two.n===2&&two.counts[0]==='7 / 3 notes'&&two.counts[1]==='5 / 0 notes'&&two.filled.join()==='3,0'&&two.lc.join()==='3,0','with two lines, each count matches the notes its syllables are sung on '+JSON.stringify(two));
 // a line too long for its phrase: the count matches what is sung, and the line says it runs past the gap
 const gap=await p.evaluate(async()=>{ const m=matOfSel(); m.melody=[0,1,2,3].map(i=>({m:60+i,start:i*.5,dur:.4})).concat([0,1,2,3].map(i=>({m:64+i,start:4+i*.5,dur:.4}))); invalidateViews(); S.piece=sectionView(1); S.lyrics[1]='one two three four five six\nseven eight'; wordsRender(); renderLyrics(); const rows=[...document.querySelectorAll('.wl-row')]; return {counts:rows.map(r=>r.querySelector('.wl-syl').textContent),cls:rows.map(r=>r.querySelector('.wl-syl').className),fit:rows.map(r=>(r.querySelector('.wl-fit')||{}).textContent||''),gapAt:[...rows[0].querySelectorAll('.wl-dots > *')].findIndex(e=>e.classList.contains('wl-gap')),lc:prosodyReport(1).lineCheck.map(c=>[c.cross,c.mid])}; });
 ok(gap.counts[0]==='6 / 6 notes'&&/off/.test(gap.cls[0])&&/runs past a gap/.test(gap.fit[0])&&/its phrase has 4 notes/.test(gap.fit[0])&&gap.gapAt===4,'a 6-syllable line over a 4-note phrase is marked: it runs past the gap after its 4th syllable '+JSON.stringify(gap));
 ok(/partway into a phrase/.test(gap.fit[1])&&gap.lc[0][0]===true&&gap.lc[1][1]===true,'and the next line starts partway into a phrase (also in the lyric check) '+JSON.stringify(gap.lc));
 const fits=await p.evaluate(()=>{ S.lyrics[1]='one two three four\nfive six sev-en'; wordsRender(); return {n:document.querySelectorAll('.wl-fit').length,cls:[...document.querySelectorAll('.wl-syl')].map(e=>e.className).join()}; });
 ok(fits.n===0&&!/off/.test(fits.cls),'lines that match their phrases show no warning '+JSON.stringify(fits));
 await p.evaluate(()=>{ const m=matOfSel(); m.melody=[{m:60,start:0,dur:1},{m:62,start:1.5,dur:.5},{m:64,start:2.75,dur:.5}]; invalidateViews(); S.piece=sectionView(1); S.lyrics[1]='Walking down the river side'; wordsRender(); });
 const roll=await p.evaluate(async()=>{ window.LYR_OVER=null; S.showLyrics=true; shellDock('roll'); renderRoll(); await new Promise(r=>setTimeout(r,200)); return window.LYR_OVER; }); ok(roll&&roll.n===4,'the piano roll marks +4 after the last sung note '+JSON.stringify(roll));
 // weak words no longer break the line (the global .weak rule made the word a block)
 const wk=await p.evaluate(()=>{ shellDock('lyrics'); wordsRender(); const w=document.querySelector('.wd.weak'); return w?getComputedStyle(w).display:'none'; }); ok(wk!=='flex'&&wk!=='block','a word marked weak stays inline '+wk);

 // --- Loops pane: Add a loop file…
 const buf=wav();
 await p.evaluate(()=>{ S.loops=undefined; shellDock('loop'); loopPaneRender(); }); await p.waitForTimeout(150);
 const emp=await p.evaluate(()=>({btn:!!document.querySelector('#loopPane [data-loopadd]'),t:$('#loopPane').textContent}));
 ok(emp.btn&&/Add a loop file/.test(emp.t),'the empty Loops pane has an Add a loop file… button');
 const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:3000}).catch(()=>null),p.click('#loopPane [data-loopadd]')]);
 ok(!!fc,'it opens a file chooser');
 if(fc){ await fc.setFiles({name:'Pad Loop 100bpm Am.wav',mimeType:'audio/wav',buffer:buf}); await p.waitForTimeout(1200); }
 const lp=await p.evaluate(()=>({n:(S.loops||[]).length,name:S.loops&&S.loops[0].name,secs:S.loops&&S.loops[0].secs,sel:S.sel,btn:!!document.querySelector('#loopPane .lp-h [data-loopadd]')}));
 ok(lp.n===1&&/100bpm/.test(lp.name)&&lp.secs.join()===String(lp.sel),'the picked file becomes a loop in the selected section '+JSON.stringify(lp));
 ok(lp.btn,'and the pane keeps the button to add another');
 // the same input with setInputFiles
 await p.evaluate(()=>{ impInput().dataset.how='loop'; }); await p.setInputFiles('#impFile',{name:'Second 100bpm.wav',mimeType:'audio/wav',buffer:buf}); await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>(S.loops||[]).length)===2,'setInputFiles on the loop input adds a second loop');

 // --- Start page: 'a loop' asks for the file, then the song follows it
 // from File › New song… with the old song still loaded: its loop, lyrics and transition samples must not come along
 await p.evaluate(()=>{ startClose(); S.loops=[{id:'old1',name:'Old loop',secs:[0],bars:2,srcBpm:100,srcKey:0,srcMinor:false,fitT:true,fitK:true}]; S.lyrics={1:'old words here'}; S.trSmp=[{id:'x',name:'riser',lane:0,at:0}]; S.bpm=80; syncControls(); actNewSong(); }); await p.waitForTimeout(250);
 // cancelling the chooser leaves the open song linked to its file (only a picked loop starts a new song)
 const nf=await p.evaluate(async()=>{ if(typeof NATIVE==='undefined') return 'none'; NATIVE.songFile='C:/x/Test.semitone'; $('.st-from [data-st="loop"]').click(); await new Promise(r=>setTimeout(r,100)); return NATIVE.songFile; });
 ok(nf==='none'||nf==='C:/x/Test.semitone','clicking a loop and cancelling keeps the open song’s file '+nf);
 // a file that won't open as audio leaves the page open and the song linked
 const [fcb]=await Promise.all([p.waitForEvent('filechooser',{timeout:3000}).catch(()=>null),p.click('.st-from [data-st="loop"]')]);
 if(fcb){ await fcb.setFiles({name:'notes.wav',mimeType:'audio/wav',buffer:Buffer.from('these are just some words, not audio')}); await p.waitForTimeout(800); }
 const bad=await p.evaluate(()=>({open:!$('#startView').hidden,nf:typeof NATIVE==='undefined'?'none':NATIVE.songFile,n:(S.loops||[]).length,t:$('#toast').textContent}));
 ok(!!fcb&&bad.open&&(bad.nf==='none'||bad.nf==='C:/x/Test.semitone')&&bad.n===1&&/wouldn.t open/.test(bad.t),'a file that won’t open keeps the new-song page and the file link '+JSON.stringify(bad));
 const [fc2]=await Promise.all([p.waitForEvent('filechooser',{timeout:3000}).catch(()=>null),p.click('.st-from [data-st="loop"]')]);
 const still=await p.evaluate(()=>!$('#startView').hidden); ok(!!fc2&&still,'the a loop chip opens a file chooser and leaves the page open until a file is picked');
 if(fc2){ await fc2.setFiles({name:'Keys 100bpm Am.wav',mimeType:'audio/wav',buffer:buf}); await p.waitForTimeout(1500); }
 const st=await p.evaluate(()=>({open:!$('#startView').hidden,n:(S.loops||[]).length,names:(S.loops||[]).map(l=>l.name).join('|'),lyr:Object.values(S.lyrics||{}).join(''),trs:(S.trSmp||[]).length,secs:S.loops&&S.loops[0].secs.length,all:S.song.sections.length,bpm:Math.round(S.bpm),key:S.key,mode:S.mode,nf:typeof NATIVE==='undefined'?'':NATIVE.songFile,t:$('#toast').textContent,mel:songParts().length&&S.song.sections.reduce((a,s,i)=>a+sectionView(i).melody.length,0),chords:S.song.sections.reduce((a,s,i)=>a+sectionView(i).chords.filter(c=>!c.rest).length,0)}));
 console.log(JSON.stringify(st));
 ok(st.mel===0&&st.chords===0,'the song starts blank around the loop: no melody or chords written against it '+JSON.stringify({mel:st.mel,chords:st.chords}));
 ok(/empty song/.test(st.t)&&/doesn.t read the loop.s chords/.test(st.t),'and the toast says the song is empty and why');
 ok(!st.open&&st.n===1&&st.secs===st.all,'then the song opens with the loop in every section');
 ok(st.names==='Keys 100bpm Am.wav'&&!st.lyr&&!st.trs,'the old song’s loop, lyrics and transition samples stay with the old song '+JSON.stringify({names:st.names,lyr:st.lyr,trs:st.trs}));
 ok(!st.nf,'a picked loop starts a new song, not linked to the old file '+st.nf);
 ok(st.bpm===100,'the song takes the loop’s tempo '+st.bpm);
 const minor=/aeolian|dorian|phrygian|minor/.test(st.mode); ok(minor?st.key===9:st.key===0,'and a key the loop fits (A minor or its relative C major) '+st.key+' '+st.mode);
 ok(/every section/.test(st.t),'the toast says what happened '+st.t);
 // a song in another key moves to one the loop fits (D major → C major, the relative major of A minor), notes and all
 const kk=await p.evaluate(async b64=>{ S.loops=undefined; songTranspose(2-S.key); if(/aeolian|dorian|phrygian/.test(S.mode)) songModeTo('ionian'); const m0=sectionView(1).chords.map(c=>c.rest?'-':c.sym).join(' '); S.bpm=90; syncControls(); histCheck(true); H.quietUntil=0; const h0=H.past.length; const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); await loopAddFile(new File([bytes],'Keys 100bpm Am.wav',{type:'audio/wav'}),0,null,{lead:true}); return {key:S.key,mode:S.mode,t:$('#toast').textContent,m0,m1:sectionView(1).chords.map(c=>c.rest?'-':c.sym).join(' '),steps:(histCheck(true),H.past.length-h0),label:H.past[H.past.length-1].label,bpm:Math.round(S.bpm),shift:loopRootShift(S.loops[0]),to:(shellDock('loop'),LOOP.sel=S.loops[0].id,loopPaneRender(),($('#loopPane .lp-fit')||{}).textContent||''),...(histUndo(),{ub:Math.round(S.bpm),uk:S.key,ul:(S.loops||[]).length})}; },buf.toString('base64'));
 ok(kk.key===0&&/C major/.test(kk.t),'a song in D moves to C to fit the A minor loop, and says so '+JSON.stringify(kk));
 ok(kk.shift===0&&/A mins*→s*100 BPM · A min/.test(kk.to),'the loop itself stays in A minor, the relative minor of C major '+JSON.stringify({shift:kk.shift,to:kk.to}));
 // any minor loop in a major song goes to the song's relative minor (D major → B minor), not D minor
 const rel=await p.evaluate(()=>{ const l={srcKey:9,srcMinor:true,rel:true}, old={srcKey:9,srcMinor:true}, keep=[S.key,S.mode]; songTranspose(2-S.key); const a=[loopRootShift(l),loopKeyWord(loopTargetKey(l),true)], o=[loopRootShift(old),loopKeyWord(loopTargetKey(old),true)]; songModeTo('aeolian'); const b=[loopRootShift(l),loopKeyWord(loopTargetKey(l),true)]; return {a,b,o}; });
 ok(rel.o[0]===5&&rel.o[1]==='D min','a loop from a song saved before keeps the pitch it had (D minor in D major) '+JSON.stringify(rel.o));
 ok(rel.a[0]===2&&rel.a[1]==='B min'&&rel.b[1]==='D min','D major: an A minor loop moves to B minor; D minor: to D minor '+JSON.stringify(rel));
 ok(kk.steps===1&&kk.label==='Start from a loop'&&kk.ub===90&&kk.uk===2&&kk.ul===0,'tempo, key and loop are one undo step, and Undo puts all three back');
 console.log(fails.length?`${fails.length} failed`:'all passed'); console.log(JSON.stringify(errs.slice(0,4))); await b.close(); process.exit(fails.length||errs.length?1:0); })();
