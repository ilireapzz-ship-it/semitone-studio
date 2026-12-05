// 5 Dec (menus phase 1): one menu bar (File … Help) and Ctrl+K search, both read from one list of actions (ACTS), so an action has one
// name and one place. The logo goes Home, ⚙ is Settings, shortcut labels match the computer (Ctrl on Windows, ⌘ on a Mac), old saved names
// (taste ranking, chained actions, bar shortcuts to controls that left the ⋯ menu) still work, and opening any menu in the plug-in never moves the header.
const {chromium}=require('playwright'), path=require('path'); const url='file://'+path.resolve(__dirname,'../../web/semitone-studio.html');
const WIN='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
(async()=>{ const b=await chromium.launch(); const errs=[], fails=[]; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 const page=async(ua,init)=>{ const ctx=await b.newContext({viewport:{width:1440,height:900},userAgent:ua}); const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ window.__noStart=1; }); if(init) await p.addInitScript(init); await p.goto(url); await p.waitForTimeout(1500); await p.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; }); return p; };
 const menu=async(p,g)=>{ await p.click(`#menuBar [data-mb="${g}"]`); await p.waitForTimeout(60); const L=await p.evaluate(()=>[...document.querySelectorAll('#ctxMenu [data-ci] > span')].map(s=>(s.firstChild&&s.firstChild.textContent||'').trim())); await p.keyboard.press('Escape'); await p.waitForTimeout(30); return L; };
 const p=await page(WIN);

 // the bar: nine menu words, each opens with its items
 ok(await p.evaluate(()=>[...document.querySelectorAll('#menuBar [data-mb]:not(.mb-all)')].map(b=>b.textContent).join()==='File,Edit,Add,Record,Song,Mix,View,Learn,Help'),'one menu bar: File Edit Add Record Song Mix View Learn Help');
 const want={File:['New song…','Open…','Open recent  ›','Save','Save as…','Export…','Convert an audio file to WAV…','Settings…','Audio file as a clip…'],Edit:['Undo','Redo','History…','Quantize','Slice','Chop into halves'],Add:['Counter melody','Second bass','More ways to add a part…'],Record:['Record an audio take','Hum a melody','Click and count-in…'],Song:['Producer pass','Song doctor','Rewrite the melody (new take)','Arrange for orchestra'],Mix:['Mixer','Calibrate the mix','Mono check (listening only)','Routing map'],View:['Write','Produce','Orchestral','Hide or show the editor','Full screen','App and DAW panel…'],Learn:['Learn the maths','Ear training','Your degree','Play a game'],Help:['Keyboard shortcuts','Customise the toolbars  ›']};
 for(const g of Object.keys(want)){ const L=await menu(p,g); const miss=want[g].filter(x=>!L.includes(x)); ok(!miss.length,`${g} opens with its items${miss.length?' (missing '+miss.join(', ')+')':''}`); }
 ok(!(await menu(p,'File')).includes('New idea'),'File no longer starts with “New idea” (it is Song › Rewrite the melody)');
 // Esc closes an open menu (and nothing behind it) and the menu word is no longer marked open
 await p.click('#menuBar [data-mb="File"]'); await p.waitForTimeout(60); await p.keyboard.press('Escape'); await p.waitForTimeout(40);
 ok(await p.evaluate(()=>$('#ctxMenu').hidden&&$('#menuBar [data-mb="File"]').getAttribute('aria-expanded')==='false'),'Esc closes an open menu');
 // File › New song… has a way back to the song you had open, and Esc takes it
 const nb=await p.evaluate(async()=>{ const name0=(S.project&&S.project.name)||'Untitled song', sig0=keptSig(); actNewSong(); await new Promise(r=>setTimeout(r,80)); const b=$('#stBackSong'), o={open:!$('#startView').hidden,btn:!!b&&/Back to/.test(b.textContent)}; document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,80)); o.closed=$('#startView').hidden; actNewSong(); await new Promise(r=>setTimeout(r,80)); S.bpm=S.bpm+7; $('#stBackSong').click(); await new Promise(r=>setTimeout(r,150)); o.closed2=$('#startView').hidden; o.same=keptSig()===sig0; return o; });
 ok(nb.open&&nb.btn,'New song… shows “← Back to” your song'); ok(nb.closed,'Esc on the New song page goes back to the song'); ok(nb.closed2&&nb.same,'Back puts your song back as it was, even after a change on the New song page');
 const rec=await menu(p,'Record'); ok(/^Record (notes|audio|drums) →/.test(rec[0]),'Record says what it will record: '+rec[0]);

 // one name, one place
 const dup=await p.evaluate(()=>{ const seen={}, out=[]; [...MENU_GROUPS,'Settings'].forEach(g=>mbItems(g).forEach(i=>{ if(!Array.isArray(i)) return; const n=i[0].replace(/\s+›$/,''); if(seen[n]&&seen[n]!==g) out.push(n+' in '+seen[n]+' and '+g); seen[n]=g; })); const labs=ACTS.map(a=>a.label), twice=labs.filter((l,i)=>labs.indexOf(l)!==i); return out.concat(twice.map(t=>'two entries called '+t)); });
 ok(!dup.length,'no label appears in two menus '+dup.join('; '));
 ok(await p.evaluate(()=>CMDS.length===ACTS.length&&CMDS.every((c,i)=>c[0]===ACTS[i].label)),'Ctrl+K’s list (CMDS) is ACTS itself');
 const miss=await p.evaluate(()=>{ const bad=[]; ACTS.forEach(a=>{ if(typeof a.run!=='function'&&typeof a.list!=='function') bad.push(a.label+': no run'); const src=String(a.run||'')+String(a.when||'')+String(a.name||''); (src.match(/(^|[^.\w$])([A-Za-z_$][\w$]*)\(/g)||[]).map(m=>m.replace(/^[^A-Za-z_$]/,'').slice(0,-1)).forEach(id=>{ if(['if','return','function','typeof','setTimeout','toast','String','Math','Date','JSON','try','catch','for','while','switch','new','Number','Boolean','Array','Object'].includes(id)) return; let t; try{ t=eval('typeof '+id); }catch(e){ t='err'; } if(t!=='function') bad.push(a.label+': '+id); }); }); return bad; });
 ok(!miss.length,'every action’s function exists '+miss.join(', '));
 const al=await p.evaluate(()=>({blank:(actFind('Start a blank song')||{}).run===undefined?null:String(actFind('Start a blank song').run),home:(actFind('Home: open a song or start a new one')||{}).label,cls:(actFind('Classroom')||{}).label,tp:(()=>{ $('#cmdIn').value='tool pool'; cmdRender(); const L=[...document.querySelectorAll('#cmdRows [data-cmd]')].map(b=>b.textContent); $('#cmdModal').hidden=true; return L.filter(x=>/tool pool/i.test(x)); })()}));
 ok(/blankSong/.test(al.blank||'')&&al.home==='Home'&&al.cls==='Keep learning','old names land on the right action: Start a blank song, Home, Classroom '+JSON.stringify(al));
 ok(al.tp.length===1,'Tool Pool is one entry in search '+JSON.stringify(al.tp));
 const hb=await p.evaluate(()=>{ const a=actFind('Customise the toolbars'); return a.list().map(x=>x[0]); }); ok(hb.length===4&&hb.some(x=>/transport/.test(x)),'Help › Customise the toolbars lists the bars to rearrange '+JSON.stringify(hb));
 // a menu entry still works after the old button it used to click has left the page
 const sb=await p.evaluate(async()=>{ const e=[]; const h=x=>e.push(x.message); addEventListener('error',h); try{ lensShow('mix'); snapSave(); actRun('Sound library and recipes'); }catch(x){ e.push(x.message); } await new Promise(r=>setTimeout(r,100)); removeEventListener('error',h); const pn=document.querySelector('#ss_dock .dock-pane[data-pane="sound"]'); return {e,open:!!(pn&&!pn.hidden&&pn.offsetParent)}; });
 ok(!sb.e.length&&sb.open,'View › Sound library opens after a mix snapshot '+JSON.stringify(sb)); await p.evaluate(()=>lensShow('write'));

 // Ctrl+K finds the DAW words
 const top=async q=>{ await p.evaluate(()=>{ $('#cmdModal').hidden=true; }); await p.keyboard.press('Control+k'); await p.waitForTimeout(60); await p.fill('#cmdIn',q); await p.waitForTimeout(80); const r=await p.evaluate(()=>{ const b=$('#cmdRows [data-cmd]'); return b?{t:b.textContent,path:b.dataset.path}:null; }); await p.keyboard.press('Escape'); return r||{}; };
 for(const [q,t,pa] of [['wav','Export…'],['stems','Export stems','Export'],['import','Audio file as a clip…','Import'],['settings','Settings…'],['new song','New song…'],['preferences','Settings…'],['mixdown','Export…'],['export to daw','Export to your DAW']]){ const r=await top(q); ok(r.t===t&&(!pa||(r.path||'').includes(pa)),`Ctrl+K “${q}” → ${r.t} (${r.path})`); }
 ok(await p.evaluate(()=>{ $('#cmdIn').value='export'; cmdRender(); const L=[...document.querySelectorAll('#cmdRows [data-cmd]')].map(b=>b.textContent); $('#cmdModal').hidden=true; return L.filter(x=>/your DAW|to DAW/.test(x)).length===1; }),'“Export to DAW” is one entry, not two');
 ok(await p.evaluate(()=>{ $('#cmdIn').value='doctor'; cmdRender(); const L=[...document.querySelectorAll('#cmdRows [data-cmd]')].map(b=>b.textContent); $('#cmdModal').hidden=true; return L.filter(x=>/doctor|A&R/i.test(x)).length===1; }),'Song doctor is one entry, not three');

 // shortcut labels on Windows, and the one list
 const winKb=await p.evaluate(()=>{ ctxOpen(0,0,mbItems('File')); const k=[...document.querySelectorAll('#ctxMenu kbd')].map(x=>x.textContent); ctxClose(); return {k,cmd:$('#cmdBtn kbd').textContent}; });
 ok(winKb.k.includes('Ctrl+S')&&winKb.k.includes('Ctrl+Shift+S')&&winKb.k.includes('Ctrl+E')&&!winKb.k.some(x=>/⌘/.test(x))&&winKb.cmd==='Ctrl+K','on Windows the labels say Ctrl '+JSON.stringify(winKb));
 await p.evaluate(()=>{ actRun('Keyboard shortcuts'); }); await p.waitForTimeout(80); const hk=await p.evaluate(()=>({vis:!$('#helpModal').hidden,t:$('#helpBody').textContent})); ok(hk.vis&&/Ctrl\+K/.test(hk.t)&&/Ctrl\+S/.test(hk.t)&&/Select tool/.test(hk.t)&&/Play along/.test(hk.t)&&!/⌘/.test(hk.t),'Help › Keyboard shortcuts is the one list, with Ctrl on Windows'); await p.evaluate(()=>closeModals());
 ok(await p.evaluate(()=>{ helpKeys(); const v=!$('#helpModal').hidden; closeModals(); return v; }),'the old short list opens the same window');
 const m=await page(MAC); const macKb=await m.evaluate(()=>{ ctxOpen(0,0,mbItems('File')); const k=[...document.querySelectorAll('#ctxMenu kbd')].map(x=>x.textContent); ctxClose(); return {k,cmd:$('#cmdBtn kbd').textContent}; }); ok(macKb.k.includes('⌘S')&&macKb.k.includes('⇧⌘S')&&macKb.cmd==='⌘K','on a Mac they say ⌘ '+JSON.stringify(macKb)); await m.context().close();

 // logo, gear, keys
 await p.click('#hdLogo'); await p.waitForTimeout(250); ok(await p.evaluate(()=>!$('#startView').hidden&&HOME.on&&$('#hdMenu').hidden),'the logo goes Home'); await p.evaluate(()=>startClose());
 await p.click('#setBtn'); await p.waitForTimeout(80); const st=await p.evaluate(()=>[...document.querySelectorAll('#ctxMenu [data-ci]')].map(b=>({t:b.textContent,off:b.classList.contains('off')}))); ok(st.some(x=>/Tool Pool/.test(x.t))&&st.some(x=>/Audio and MIDI settings/.test(x.t)&&x.off&&/Needs the Semitone Studio app/.test(x.t)),'⚙ is Settings; app-only items are greyed with a reason on the web'); await p.evaluate(()=>ctxClose());
 await p.evaluate(()=>{ S.selSet=new Set(); }); await p.mouse.click(700,140); await p.keyboard.press('Control+e'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!$('#exModal').hidden),'Ctrl+E opens Export'); await p.evaluate(()=>exClose());
 await p.evaluate(()=>{ cmdShowCompose(); shellDock('lyrics'); }); await p.waitForTimeout(150); const ly=await p.$('#lyrIn:visible, textarea:visible'); if(ly){ await ly.click(); await p.keyboard.press('Control+e'); await p.waitForTimeout(120); ok(await p.evaluate(()=>$('#exModal').hidden),'Ctrl+E while typing in a text box doesn’t open Export'); await p.evaluate(()=>{ document.activeElement.blur(); lensShow('write'); }); } else ok(false,'a text box is on the page');
 await p.keyboard.press('Control+,'); await p.waitForTimeout(100); ok(await p.evaluate(()=>!$('#ctxMenu').hidden&&/Tool Pool/.test($('#ctxMenu').textContent)),'Ctrl+, opens Settings'); await p.evaluate(()=>ctxClose());
 await p.evaluate(()=>{ window.__kept=KEPT.list.length; }); await p.keyboard.press('Control+n'); await p.waitForTimeout(300); ok(await p.evaluate(()=>!$('#startView').hidden&&!HOME.on&&newPage()),'Ctrl+N opens the new-song page (the song you had is kept)'); await p.evaluate(()=>{ $('#stKeep').click(); });
 await p.waitForTimeout(200); const k1=await p.evaluate(()=>KEPT.list.length); await p.keyboard.press('Control+n'); await p.waitForTimeout(200); await p.evaluate(()=>{ $('#stKeep').click(); }); await p.waitForTimeout(200); const k2=await p.evaluate(()=>KEPT.list.length); ok(k2===k1,'Ctrl+N again on the same unchanged song keeps no second copy '+k1+'→'+k2);
 await p.keyboard.press('Control+s'); await p.waitForTimeout(300); ok(await p.evaluate(()=>!!S.project.id&&/Saved/.test(document.body.textContent)),'Ctrl+S saves on the web page');
 await p.context().close();

 // old saved names keep working: taste ranking, chained actions, a bar shortcut to a control that left the ⋯ menu
 const o=await page(WIN,()=>{ if(!sessionStorage.getItem('b5')){ sessionStorage.setItem('b5','1'); localStorage.setItem('ss_acts',JSON.stringify({'New idea':40,'Export to DAW':3})); localStorage.setItem('ss_chains',JSON.stringify([{name:'Fresh idea',steps:['New idea','Produce lens']}])); localStorage.setItem('ss_bars',JSON.stringify({slots:{tools:['rt:up','rt:down'],transport:['el:#audioBtn','el:#newBtn'],head:[],mix:[]},order:{}})); } });
 const tr=await o.evaluate(()=>{ cmdOpen(); const t=$('#cmdRows [data-cmd]').textContent; $('#cmdModal').hidden=true; return {t,a:actFind('New idea')&&actFind('New idea').label,d:actFind('Export to DAW')&&actFind('Export to DAW').label}; });
 ok(tr.t==='Rewrite the melody (new take)'&&tr.a===tr.t&&tr.d==='Export to your DAW','an old “New idea” ranking still lifts the renamed action '+JSON.stringify(tr));
 const ch=await o.evaluate(async()=>{ H.quietUntil=0; histCheck(true); const n=H.past.length; cmdRun('Fresh idea'); await new Promise(r=>setTimeout(r,2200)); histCheck(true); return {lab:H.past.slice(n).map(e=>e.label).join(' | '),lens:HEAD.lens}; });
 ok(/new take/i.test(ch.lab)&&ch.lens==='produce','an old chain with “New idea” and “Produce lens” still runs '+JSON.stringify(ch)); await o.evaluate(()=>lensShow('write'));
 const sc=await o.evaluate(()=>({tr:[...document.querySelectorAll('.transport .sc-slot .sc-b')].map(b=>b.dataset.sc+'='+b.textContent.trim()),saved:JSON.parse(localStorage.getItem('ss_bars')).slots.transport}));
 ok(sc.saved.join()==='act:Export…,act:Rewrite the melody (new take)'&&sc.tr.length===2,'saved el:#audioBtn and el:#newBtn shortcuts become actions and are re-saved '+JSON.stringify(sc));
 await o.click('.transport [data-sc="act:Export…"]'); await o.waitForTimeout(200); ok(await o.evaluate(()=>!$('#exModal').hidden),'the migrated shortcut still opens Export'); await o.evaluate(()=>{ exClose(); SCB=SCB_DEF(); scSave(); });
 ok(await o.evaluate(()=>[...document.querySelectorAll('#rollMore button')].filter(b=>/New idea|Copy song chart|Arrange for orchestra/.test(b.textContent)&&b.offsetParent).length===0&&!!$('#newBtn')&&!!$('#rollMoreBtn')),'the ⋯ menu keeps only roll tools; the old buttons stay in the page, hidden');
 await o.context().close();

 // the search box shows its whole shortcut at every width
 { const c=await b.newContext({viewport:{width:1440,height:900},userAgent:WIN}); const w=await c.newPage(); await w.addInitScript(()=>{ window.__noStart=1; }); await w.goto(url); await w.waitForTimeout(1200); await w.evaluate(()=>{ S.demo=false; const r=$('#restoreBar'); if(r) r.hidden=true; });
   for(const W of [900,1100,1280,1440,1920]){ await w.setViewportSize({width:W,height:900}); await w.waitForTimeout(150); const r=await w.evaluate(()=>{ const B=$('#cmdBtn').getBoundingClientRect(), K=$('#cmdBtn kbd').getBoundingClientRect(); return {t:$('#cmdBtn kbd').textContent,in:K.left>=B.left-0.5&&K.right<=B.right+0.5&&K.width>0,K:[K.left,K.right],B:[B.left,B.right]}; }); ok(r.t==='Ctrl+K'&&r.in,`at ${W}px the search box shows Ctrl+K whole `+JSON.stringify(r)); }
   await c.close(); }

 // in the plug-in, opening any menu never moves the header
 const ctx=await b.newContext({viewport:{width:1400,height:900},userAgent:WIN}); const q=await ctx.newPage(); q.on('pageerror',e=>errs.push(e.message));
 await q.addInitScript(()=>{ window.__noStart=1; window.__nlog=[]; const L={}; window.__JUCE__={backend:{emitEvent:(id,o)=>__nlog.push([id,o]),addEventListener:(id,fn)=>{(L[id]=L[id]||[]).push(fn);}}}; window.__fire=(id,o)=>(L[id]||[]).forEach(f=>f(o)); });
 await q.goto(url); await q.waitForTimeout(1200); await q.evaluate(()=>__fire('st_init',{plugin:true,host:'Fruity Loops Studio (64 bit)',project:'',recent:[]})); await q.waitForTimeout(600); await q.evaluate(()=>{ const r=$('#boot'); if(r) r.remove(); });
 const tops=[]; for(const g of ['File','Edit','Add','Record','Song','Mix','View','Learn','Help']){ await q.click(`#menuBar [data-mb="${g}"]`); await q.waitForTimeout(50); tops.push(await q.evaluate(()=>$('.topbar').getBoundingClientRect().top)); await q.keyboard.press('Escape'); await q.waitForTimeout(30); }
 await q.click('#setBtn'); await q.waitForTimeout(50); tops.push(await q.evaluate(()=>$('.topbar').getBoundingClientRect().top)); await q.evaluate(()=>ctxClose());
 await q.evaluate(()=>actRun('App and DAW panel…')); await q.waitForTimeout(80); const np=await q.evaluate(()=>({vis:!$('#nbPop').hidden,txt:$('#nbPop').textContent,top:$('.topbar').getBoundingClientRect().top,nb:getComputedStyle(document.documentElement).getPropertyValue('--nb-h')}));
 ok(tops.every(t=>t===0)&&np.top===0,'plug-in: the header stays at the top while any menu is open '+tops.join(','));
 ok(np.vis&&/FL Studio plays/.test(np.txt)&&/Follow the playhead/.test(np.txt)&&!np.nb.trim(),'View › App and DAW panel… shows the FL Studio options in a pop-over');
 await q.keyboard.press('Escape'); ok(await q.evaluate(()=>$('#nbPop').hidden),'Esc closes it');
 ok(await q.evaluate(()=>{ ctxOpen(0,0,mbItems('Settings')); const r=[...document.querySelectorAll('#ctxMenu [data-ci]')].find(b=>/Find my plug-ins/.test(b.textContent)); ctxClose(); return r&&r.classList.contains('off')&&/FL Studio handles this/.test(r.textContent); }),'in the plug-in, app-only items say FL Studio handles them');
 await ctx.close();

 console.log(fails.length?fails.length+' FAILED':'all passed'); console.log(errs.slice(0,6)); await b.close(); process.exit(fails.length||errs.length?1:0); })();
