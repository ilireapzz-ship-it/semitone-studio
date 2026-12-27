// 21 Dec tidy-up (Jamie): the master is a knob with no "Master" word and a visualiser beside it; Click and Capture are icons; the transport
// sits in the header when it fits; File + one Studio button (Edit … Help in a pop-out); V for Versions; "Search"; Arrange for orchestra is a
// Session widget and leaves the transport bar once; a taller ruler; grid opacity 0–100; minimise/close are corner wedges; + Part sits in the
// editor bar; double-click a tab for compact/full; loops and takes on the timeline are drawn like Keeper's prints.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const ctx=await b.newContext({viewport:{width:1920,height:1080}}); const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ window.__noStart=1; localStorage.setItem('ss_bars',JSON.stringify({slots:{transport:['act:Arrange for orchestra']},order:{},mv:1})); });
 await p.goto(url); await p.waitForTimeout(1500); await p.evaluate(()=>{ if(!$('#startView').hidden) startClose(); S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; }); await p.waitForTimeout(300);
 const J=(f,a)=>p.evaluate(f,a);

 // top bar
 const top=await J(()=>({label:!!document.querySelector('.tr-vol label'),word:/Master/.test(document.querySelector('.tr-vol').innerText),knob:!!$('#trKnob svg'),viz:!!$('#trViz')&&$('#trViz').offsetWidth>100,clk:$('#clkBtn').innerText.trim(),cap:$('#capBtn').innerText.trim(),v:$('#verChip').textContent,srch:document.querySelector('.cmd-t').textContent,merged:!!document.querySelector('header.topbar > .wrap > .song-top.transport'),one:document.querySelector('header.topbar').getBoundingClientRect().height}));
 ok(!top.label&&!top.word&&top.knob,'the master is a knob, with no word “Master”');
 ok(top.viz,'a visualiser sits where the meter was');
 ok(top.clk===''&&top.cap==='⟲','Click and Capture show only their icons');
 ok(top.v==='V'&&top.srch==='Search','Versions is “V” and the search box says “Search”');
 ok(top.merged&&top.one<70,'at 1920 wide the transport sits in the header, one bar ('+Math.round(top.one)+'px)');
 const kb=await p.locator('#trKnob').boundingBox(); const v0=await J(()=>strip('song','master').vol);
 await p.mouse.move(kb.x+kb.width/2,kb.y+kb.height/2); await p.mouse.down(); await p.mouse.move(kb.x+kb.width/2,kb.y-60,{steps:6}); await p.mouse.up(); await p.waitForTimeout(100);
 const v1=await J(()=>({v:strip('song','master').vol,r:+$('#trVol').value,o:$('#trVolOut').textContent}));
 ok(v1.v>v0&&Math.abs(v1.v-v1.r)<1e-6&&/^\+/.test(v1.o),'dragging the knob up raises the master ('+v0+' → '+v1.v.toFixed(2)+', '+v1.o+')');
 await p.dblclick('#trKnob'); await p.waitForTimeout(80); ok(Math.abs(await J(()=>strip('song','master').vol)-1)<1e-6,'double-click puts it back to 0 dB');
 await p.focus('#trKnob'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(450); ok(await J(()=>strip('song','master').vol<1),'arrow keys move it too');
 await p.setViewportSize({width:1280,height:800}); await p.waitForTimeout(250);
 ok(await J(()=>!document.querySelector('header.topbar > .wrap > .song-top.transport')&&!!$('.song-top.transport').offsetParent&&$('#trKnob').offsetWidth>0),'in a narrow window it goes back to its own row, knob still there');
 await p.setViewportSize({width:1920,height:1080}); await p.waitForTimeout(250);

 // Studio menu
 await p.click('#menuBar [data-mb="studio"]'); await p.waitForTimeout(80);
 const st=await J(()=>({open:!$('#stuPop').hidden,groups:[...document.querySelectorAll('#stuPop [data-stugrp]')].map(b=>b.dataset.stugrp).join(),icons:document.querySelectorAll('#stuPop .stu-g svg').length,items:document.querySelectorAll('#stuPop .stu-it').length,focus:document.activeElement&&document.activeElement.classList.contains('stu-q')}));
 ok(st.open&&st.groups==='Edit,Add,Record,Song,Mix,View,Learn,Help'&&st.icons===8&&st.items>5&&st.focus,'the Studio button opens one pop-out with the eight menus, each with an icon, the search box ready');
 await p.click('#stuPop [data-stugrp="Song"]'); ok(/Producer pass/.test(await p.textContent('#stuPop .stu-items')),'picking Song shows its actions');
 await p.fill('#stuPop .stu-q','undo'); await p.waitForTimeout(60); ok(await J(()=>[...document.querySelectorAll('#stuPop .stu-it')].some(b=>/^Undo/.test(b.textContent))),'typing finds actions across every menu');
 await p.fill('#stuPop .stu-q',''); await p.click('#stuPop [data-stugrp="View"]'); await p.click('#stuPop .stu-it:has-text("Timeline grid")'); await p.waitForTimeout(120);
 ok(await J(()=>$('#stuPop').hidden&&!!document.querySelector('.tg-pop')),'an item runs its action and the pop-out closes');

 // grid opacity 0–100
 const g=await J(()=>{ const s=$('#tgStrength'); return {min:s.min,max:s.max,val:+s.value,out:$('#tgOpOut').textContent}; }); ok(g.min==='0'&&g.max==='100'&&g.out===g.val+'%','grid opacity runs 0–100 with a % readout');
 const px=async v=>{ const got=await J(v=>{ const s=$('#tgStrength'); s.value=v; s.dispatchEvent(new Event('input',{bubbles:true})); return TG.op; },v); if(got!==v) return 'slider gave '+got; await J(()=>tlGridDraw()); await p.waitForTimeout(60); return J(()=>{ const c=document.querySelector('#tlGrid'); if(!c) return -1; const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let a=0; for(let i=3;i<d.length;i+=4) a+=d[i]; return a; }); };
 const a0=await px(0), a100=await px(100); ok(a0===0&&a100>0,'0 hides the grid completely, 100 shows it in full ('+a0+' / '+a100+')');
 await J(()=>{ document.querySelectorAll('.tg-pop').forEach(x=>x.remove()); TG.op=50; tlGridSave(); });

 // orchestra widget + migration
 const ow=await J(()=>({w:!!$('#ssOrch')&&$('#ssOrch').offsetWidth>100,btn:$('#ssOrchGo').scrollWidth<=$('#ssOrchGo').clientWidth+1,bars:JSON.stringify(SCB.slots),mv:SCB.mv}));
 ok(ow.w&&ow.btn,'Arrange for orchestra is a widget in the Session panel, button whole');
 ok(!/Arrange for orchestra/.test(ow.bars)&&ow.mv>=2,'it left the transport bar shortcuts once: '+ow.bars);

 // timeline
 const tl=await J(()=>({ruler:document.querySelector('#tlRuler').offsetHeight,font:getComputedStyle(document.querySelector('#tlRuler i')).fontSize,
   min:(document.querySelector('#arr .arr-row.track [data-trdo="min"]')||{}).title,del:(document.querySelector('#arr .arr-row.track [data-trdo="del"]')||{}).title,wTxt:(document.querySelector('#arr .arr-row.track [data-trdo="del"]')||{}).textContent,
   addIn:!!document.querySelector('.dock-tabs #addPartBtn'),order:(()=>{ const a=$('#addPartBtn'), s=$('#drSel'); return !!(a&&s&&(a.compareDocumentPosition(s)&Node.DOCUMENT_POSITION_FOLLOWING)); })(),row:!!(($('#addPartRow')||{}).offsetHeight)}));
 ok(tl.ruler>=24&&parseFloat(tl.font)>=10.5,'the bar numbers are a little taller and bigger ('+tl.ruler+'px, '+tl.font+')');
 ok(tl.min==='Minimize'&&tl.del==='Close'&&tl.wTxt==='','minimise and close are wedges that say Minimize / Close');
 const wc=await J(()=>{ const r=document.querySelector('#arr .arr-row.track'), m=r.querySelector('[data-trdo="min"]'), d=r.querySelector('[data-trdo="del"]'), hr=r.querySelector('.arr-name').getBoundingClientRect(), mr=m.getBoundingClientRect(), dr=d.getBoundingClientRect(); return {top:Math.abs(mr.top-hr.top)<3&&Math.abs(mr.right-hr.right)<3,bot:Math.abs(dr.bottom-hr.bottom)<3&&Math.abs(dr.right-hr.right)<3,col:(()=>{ const pr=document.createElement('i'); pr.style.color=getComputedStyle(m).getPropertyValue('--c'); document.body.append(pr); const w=getComputedStyle(pr).color; pr.remove(); return getComputedStyle(m,'::before').backgroundColor===w&&getComputedStyle(d,'::before').backgroundColor===w; })()}; });
 ok(wc.top&&wc.bot&&wc.col,'the wedges sit in the tab’s top-right and bottom-right corners, in its colour');
 ok(tl.addIn&&tl.order&&!tl.row,'＋ Part sits in the editor bar before the section picker, and its old row is gone');
 await p.click('#addPartBtn',{button:'right'}); await p.waitForTimeout(120); ok(await J(()=>!$('#recipePop').hidden&&/Counter melody|More ways|Second/.test($('#recipePop').textContent)),'right-click ＋ Part opens the add menu (a click adds an empty track, 27 Dec)'); await p.keyboard.press('Escape'); await J(()=>{ $('#recipePop').hidden=true; });
 await J(()=>spFold()); await p.waitForTimeout(250);
 const h0=await J(()=>document.querySelector('#arrRows .arr-row.track[data-track="lead"]').offsetHeight), tH=await J(()=>document.querySelector('#arrRows .arr-row.lane.trl-row').offsetHeight);
 { const nb=await p.locator('#arrRows .arr-row.track[data-track="lead"] > .arr-name').boundingBox(); await p.mouse.dblclick(nb.x+3,nb.y+nb.height-3); } await p.waitForTimeout(200); /* 27 Dec: on the tab beside the name (two clicks on the name rename it) */
 const h1=await J(()=>document.querySelector('#arrRows .arr-row.track[data-track="lead"]').offsetHeight);
 ok(h1<h0&&Math.abs(h1-tH)<=10,'double-click a part’s tab: compact, about the Transitions row’s size ('+h0+' → '+h1+', Transitions '+tH+')');
 { const nb=await p.locator('#arrRows .arr-row.track[data-track="lead"] > .arr-name').boundingBox(); await p.mouse.dblclick(nb.x+3,nb.y+nb.height-3); } await p.waitForTimeout(200); /* 27 Dec: on the tab beside the name (two clicks on the name rename it) */ ok(await J(()=>document.querySelector('#arrRows .arr-row.track[data-track="lead"]').offsetHeight)>=h0-2,'double-click again: full size');
 await p.dblclick('#arrRows .arr-row.lane.trl-row > .arr-name',{position:{x:30,y:6}}); await p.waitForTimeout(200);
 const t1=await J(()=>document.querySelector('#arrRows .arr-row.lane.trl-row').offsetHeight); ok(t1>tH+8,'double-click Transitions: it grows to a part’s size ('+tH+' → '+t1+')');
 await p.dblclick('#arrRows .arr-row.lane.trl-row > .arr-name',{position:{x:30,y:6}}); await p.waitForTimeout(200); ok(Math.abs(await J(()=>document.querySelector('#arrRows .arr-row.lane.trl-row').offsetHeight)-tH)<=2,'and back');

 // Keeper look for loops on the timeline, never in the chop pop-out
 await J(()=>{ ensureAudio(); const n=44100*8, q=ac.createBuffer(1,n,44100), d=q.getChannelData(0); for(let i=0;i<n;i++) d[i]=.3*Math.sin(i*2*Math.PI*220/44100); LOOP.raw.A=q; S.loops=[{id:'A',name:'Keys.wav',secs:[1],bars:4,srcBpm:120,srcKey:0,fitT:true,fitK:false,mode:'resample',kind:'tonal'}]; loopRender(S.loops[0]); invalidateViews(); histCheck(true); arrRender(); });
 await p.waitForTimeout(250);
 const lk=await J(()=>{ const l=document.querySelector('#arr .lc'); if(!l) return null; const c=getComputedStyle(l), pth=l.querySelector('svg path'); const probe=document.createElement('i'); probe.style.color='var(--st-loop)'; document.body.append(probe); const want=getComputedStyle(probe).color; probe.remove(); return {bg:c.backgroundColor,want,fill:pth?getComputedStyle(pth).fill:'',svgH:l.querySelector('svg').getBoundingClientRect().height,h:l.getBoundingClientRect().height}; });
 ok(lk&&lk.bg===lk.want&&/rgba\(0, 0, 0, 0\.8\)/.test(lk.fill)&&lk.svgH>0&&lk.svgH<=lk.h,'a loop on the timeline is a solid block in its colour with a dark waveform, like Keeper '+JSON.stringify(lk));
 ok(await J(()=>{ const css=[...document.styleSheets].flatMap(s=>{ try{ return [...s.cssRules].map(r=>r.cssText); }catch(e){ return []; } }).filter(t=>/rgba\(0, 0, 0, 0\.8\)/.test(t)); return css.length>0&&css.every(t=>/#arr/.test(t)); }),'the Keeper look is only on the timeline (#arr), so the chop pop-out keeps its own');

 ok(!errs.length,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close(); console.log(fails.length?fails.length+' failed':'top-tidy ok'); process.exit(fails.length?1:0); })().catch(e=>{ console.log('FAIL crashed: '+String(e.message).slice(0,300)); process.exit(1); });
