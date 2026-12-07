// Style Brief (asset C3, plan 4.4): a Teacher song starts on the Brief; every choice is a dash until the player presses Use; Use is
// an accept through the gate and can be undone; ▶ only plays; the card's tempo is the felt band and never a grid tempo; a hint carries
// no count and the legend calls it an unchecked guess; no song title, artist name or older style text is on the page; the built-in
// song pool is not read; a quiet start opens nothing; the welcome of the first project sits on the Brief.
const {chromium}=require('playwright'); const url='file://'+(process.env.SEMITONE_HTML||require('path').resolve(__dirname,'../../web/semitone-studio.html'));
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}}); const errs=[], fails=[]; p.on('pageerror',e=>errs.push(e.message)); const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
 await p.addInitScript(()=>{ window.__noStart=1; if(!sessionStorage.getItem('tfKeep')){ try{ localStorage.clear(); }catch(e){} sessionStorage.setItem('tfKeep','1'); } }); await p.goto(url); await p.waitForTimeout(1800);
 const snap=()=>p.evaluate(()=>{ const d=projectData(); delete d.sel; return JSON.stringify(d)+'|'+H.past.length+'|'+teachRecGet().log.length; });
 const PICK=['artist:Lana Del Rey','lana:lana-uv'];
 const txt=()=>p.evaluate(()=>document.getElementById('tfBrief').innerText);
 // the data and the registrations
 const d=await p.evaluate(()=>{ const D=libJSON('styleBriefs'), ids=D.cards.map(c=>c.id); return {ids,by:Object.values(D.byProfile).every(l=>l.every(c=>ids.includes(c))),regs:['brief.open','brief.audition','brief.use-tempo','brief.use-mode'].map(id=>{ const e=TEACH_ACTS.find(x=>x.id===id); return e?[typeof e.run==='function',e.accept]:null; })}; });
 ok(d.ids.includes('hazy-slow')&&d.by,'the card file has Hazy and slow, and every style points only at cards that exist');
 ok(JSON.stringify(d.regs)==='[[true,false],[true,false],[true,true],[true,true]]','opening and hearing are not accepts; Use tempo and Use mode are');
 const rn=await p.evaluate(()=>{ S.demo=false; blankSong(); return {o:teachAct('brief.open',{}),h:teachAct('brief.audition',{schema:'aeolian-shuttle'}),shown:!document.getElementById('tfBrief').hidden}; }); ok(rn.o===false&&rn.h===false&&!rn.shown,'in an ordinary song there is no Style Brief');
 // a quiet start opens nothing
 await p.evaluate(P=>{ teachAct('start.begin',{pick:P,choices:{},quiet:true}); },PICK); await p.waitForTimeout(200);
 const q=await p.evaluate(()=>({br:!document.getElementById('tfBrief').hidden,pl:!document.getElementById('tchPlan').hidden,seen:localStorage.getItem('ss_teach_seen')})); ok(!q.br&&!q.pl&&q.seen==null,'a quiet start opens neither the Brief nor the planner, and does not spend the welcome');
 // the first project: the Brief opens, the welcome is on it
 await p.evaluate(P=>{ teachAct('start.begin',{pick:P,choices:{}}); },PICK); await p.waitForTimeout(300);
 const w=await p.evaluate(()=>{ const br=document.getElementById('tfBrief'), h=br.querySelector('.tf-fl-hello'), u=document.getElementById('tfBrUseTempo'); return {open:!br.hidden,plan:!document.getElementById('tchPlan').hidden,hello:h?h.textContent:'',cur:(tfFlowCurrent()||{}).id,title:document.getElementById('tfBrTitle').textContent,dash:[...br.querySelectorAll('#tfBrChoices dd')].map(x=>x.textContent.trim()),bpm:document.getElementById('tfBrBpm').value,use:[u.disabled,u.textContent],hear:document.getElementById('tfBrHearSpeed').disabled,ch:JSON.stringify(S.teach.chosen),inuse:br.querySelectorAll('.tf-br-inuse').length,accepts:[...br.querySelectorAll('[data-teach-accept]')].map(x=>x.dataset.teachAct),noact:[...br.querySelectorAll('.tv-main button')].filter(x=>!x.dataset.teachAct&&x.id!=='tfBrTap').length}; });
 ok(w.open&&!w.plan&&w.cur==='brief'&&/Hazy and slow/.test(w.title),'a Teacher song starts on the Style Brief, not on the planner');
 ok(/I'm your teacher/.test(w.hello)&&/won't write any of it/.test(w.hello),'on the first project the welcome sits at the top of the Brief');
 ok(w.dash.length===4&&w.dash.every(x=>/^— not (chosen|laid out) yet$/.test(x))&&w.inuse===0,'tempo, mode, key and layout each show a dash: '+JSON.stringify(w.dash));
 ok(w.bpm===''&&w.use[0]===true&&w.use[1]==='Set a tempo first'&&w.hear===true,'the tempo field is empty and its Use button waits for a number');
 ok(!/true/.test(w.ch),'nothing is marked as chosen'); const keyReal=await p.evaluate(()=>tfBriefKeyLive()); ok(w.accepts.length===6+(keyReal?1:0)&&w.accepts.filter(x=>x==='brief.use-mode').length===5&&w.noact===0,'the only buttons that change the song are the Use buttons (tempo, five modes'+(keyReal?', key':'')+'); every other control names its action');
 const t0=await txt();
 ok(/between 48 and 96 beats a minute/.test(t0),'the card shows the felt tempo band');
 const grid=await p.evaluate(()=>{ const c=tfBriefCard(); c.feel.grid=[133,177]; tfBriefDraw(); const t=document.getElementById('tfBrief').innerText; c.feel.grid=null; tfBriefDraw(); return /133|177/.test(t); }); ok(!grid,'a grid tempo in the data never reaches the page');
 ok(/unchecked guess/.test(t0)&&!/\b\d+\s+(songs?|tracks?|analys)/i.test(t0)&&!/analysed|analyzed/i.test(t0),'the legend calls a hint an unchecked guess, and no hint carries a count of songs');
 const hints=await p.evaluate(()=>[...new Set([...document.querySelectorAll('#tfBrief .tf-br-hint')].map(x=>x.textContent))]); ok(hints.length===1&&hints[0]==='hint','a hint mark is the one word "hint"');
 ok(!/\b(wrong|error|mistake|should)\b/i.test(t0),'no banned word on the Brief');
 const names=await p.evaluate(()=>{ const t=document.getElementById('tfBrief').innerText.toLowerCase(), out=[]; const walk=(o,dep)=>{ if(!o||dep>6) return; if(Array.isArray(o)) return o.forEach(x=>walk(x,dep+1)); if(typeof o==='object'){ ['title','song','artist'].forEach(k=>{ if(typeof o[k]==='string'&&o[k].trim().split(/\s+/).length>1&&o[k].length>7) out.push(o[k].toLowerCase()); }); Object.values(o).forEach(v=>walk(v,dep+1)); } }; ['catalog','styleLibrary'].forEach(id=>{ try{ if(document.getElementById(id)) walk(libJSON(id),0); }catch(e){} }); const U=[...new Set(out)]; const rx=x=>new RegExp('(^|[^a-z])'+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z]|$)'); return {n:U.length,hit:U.filter(x=>rx(x).test(t)),lana:/lana|del rey/.test(t)}; });
 ok(names.n>20&&names.hit.length===0&&!names.lana,'no song title or artist name from the app\'s lists is on the Brief ('+names.n+' names checked): '+JSON.stringify(names.hit.slice(0,5)));
 const progs=await p.evaluate(()=>[...document.querySelectorAll('#tfBrief [data-tf-br-prog]')].map(x=>x.dataset.tfBrProg)); ok(progs.length===5&&!progs.includes('singer-songwriter'),'only progressions that have shipped are listed: '+progs.join(', '));
 const nums=await p.evaluate(()=>document.querySelector('#tfBrief [data-tf-br-prog="aeolian-shuttle"] .tf-br-num').textContent); ok(typeof nums==='string'&&nums.length>3,'a progression shows its numerals: '+nums);
 // hearing changes nothing
 const s0=await snap();
 const heard=await p.evaluate(()=>{ const calls=[], was=window.teachAudition; window.teachAudition=function(w){ calls.push(JSON.stringify(w)); return {stop(){}}; }; const br=document.getElementById('tfBrief'); br.querySelector('.tf-br-chip[data-tf-br-hear="chord"]').click(); br.querySelector('[data-tf-br-hear="schema"]').click(); br.querySelector('[data-tf-br-hear="mode"]').click(); const r=teachAct('brief.audition',{schema:'aeolian-shuttle'}), bad=teachAct('brief.audition',{schema:'no-such'}); window.teachAudition=was; return {calls,r,bad}; });
 ok(heard.calls.length===4&&/"codes":\["0:min"\]/.test(heard.calls[0])&&/"schema"/.test(heard.calls[1])&&heard.r===true&&heard.bad===false,'a chord, a progression and a mode each play through the audition call: '+heard.calls.join(' '));
 ok(await snap()===s0,'hearing changed nothing: same song, same undo list, same record');
 // tempo: type, then Use
 await p.fill('#tfBrBpm','72');
 const t1=await p.evaluate(()=>{ const u=document.getElementById('tfBrUseTempo'); return {use:[u.disabled,u.textContent],bpm:S.bpm,ch:S.teach.chosen.tempo,hear:document.getElementById('tfBrHearSpeed').disabled}; });
 ok(t1.use[0]===false&&t1.use[1]==='Use 72 BPM'&&!t1.ch&&t1.bpm!==72&&!t1.hear,'typing a number names it on the Use button and sets nothing'); ok(await snap()===s0,'typing changed nothing');
 const sp=await p.evaluate(()=>{ const calls=[], was=window.teachAudition; window.teachAudition=function(w){ calls.push(w); return {stop(){}}; }; document.getElementById('tfBrHearSpeed').click(); window.teachAudition=was; return calls[0]||null; }); ok(sp&&sp.bpm===72&&typeof sp.groove==='string','Hear this speed plays a beat at the typed tempo');
 const before=await p.evaluate(()=>[H.past.length,teachRecGet().log.length]);
 await p.click('#tfBrUseTempo'); await p.waitForTimeout(250);
 const t2=await p.evaluate(()=>({bpm:S.bpm,ch:S.teach.chosen.tempo,h:H.past.length,r:teachRecGet().log.length,last:teachRecGet().log.slice(-1)[0],c:document.querySelector('#tfBrChoices [data-tf-br-c="tempo"]').textContent,open:!document.getElementById('tfBrief').hidden}));
 ok(t2.bpm===72&&t2.ch===true&&t2.h===before[0]+1&&t2.r===before[1]+1&&JSON.stringify(t2.last).includes('brief.use-tempo'),'Use 72 BPM is one accepted step: the tempo is set, one undo step, one line in the record');
 ok(t2.c==='72 BPM'&&t2.open,'the Brief stays open and shows the choice');
 const un=await p.evaluate(async()=>{ histUndo(); await new Promise(r=>setTimeout(r,200)); return {ch:S.teach.chosen.tempo,c:document.querySelector('#tfBrChoices [data-tf-br-c="tempo"]').textContent.trim(),bpm:S.bpm}; });
 ok(un.ch===false&&/^— not chosen yet$/.test(un.c)&&un.bpm!==72,'Undo takes the choice back and the dash returns');
 await p.click('#tfBrUseTempo'); await p.waitForTimeout(200);
 // outside the band is allowed, and said plainly
 await p.fill('#tfBrBpm','140'); const out=await p.evaluate(()=>document.getElementById('tfBrTempoNote').textContent); ok(/140/.test(out)&&/choice/.test(out)&&!/\b(wrong|error|mistake|should)\b/i.test(out),'a tempo outside the band is the player\'s choice: "'+out+'"');
 // tapping fills the field and sets nothing
 await p.evaluate(()=>{ document.getElementById('tfBrBpm').value=''; tfBriefTyped(); }); await p.evaluate(()=>{ const real=performance.now; let t=5000; performance.now=()=>t; for(let i=0;i<4;i++){ document.getElementById('tfBrTap').click(); t+=500; } performance.now=real; });
 const tap=await p.evaluate(()=>({v:+document.getElementById('tfBrBpm').value,bpm:S.bpm})); ok(tap.v===120&&tap.bpm===72,'four taps half a second apart read 120 and set nothing: '+tap.v);
 // mode
 const mb=await p.evaluate(()=>[H.past.length,S.mode]);
 await p.click('#tfBrief [data-tf-br-mode="dorian"]'); await p.waitForTimeout(300);
 const m=await p.evaluate(()=>({mode:S.mode,ch:S.teach.chosen.mode,h:H.past.length,row:document.querySelector('#tfBrief [data-tf-br-moderow="dorian"]').textContent,c:document.querySelector('#tfBrChoices [data-tf-br-c="mode"]').textContent,uses:document.querySelectorAll('#tfBrief [data-tf-br-mode]').length,key:document.querySelector('#tfBrChoices [data-tf-br-c="key"]').textContent.trim()}));
 ok(m.mode==='dorian'&&m.ch===true&&m.h===mb[0]+1,'Use Dorian is one accepted step'); ok(/in use/.test(m.row)&&m.c==='Dorian'&&m.uses===4,'the row says in use and the choice is listed');
 ok(/^— not chosen yet$/.test(m.key),'the key stays a dash: nothing chose it for the player');
 // the key (home note). The accept itself is role 2's (brief.use-key, registry revision 4). Where it is not in the tree yet, a stand-in
 // that only records the call is registered here, so the page's own part is still checked; the line below says which was used.
 await p.evaluate(()=>{ if(!tfBriefKeyLive()) teachReg('brief.use-key',{run:q=>{ window.__key=q; return true; },demo:()=>({key:3})}); tfBriefDraw(); });
 console.log('note the key accept under test is '+(keyReal?'the real one':'a stand-in that only records the call (the real accept is not in this tree)'));
 const k0=await p.evaluate(()=>{ const br=document.getElementById('tfBrief'), u=document.getElementById('tfBrUseKey'); return {chips:br.querySelectorAll('[data-tf-br-key]').length,pressed:br.querySelectorAll('[data-tf-br-key][aria-pressed="true"]').length,use:u?[u.disabled,u.textContent]:null,done:tfFlowTest('brief-chosen',0)}; });
 ok(k0.chips===12&&k0.pressed===0&&k0.use&&k0.use[0]===true&&k0.use[1]==='Pick a home note first','the key section has twelve home notes, none marked, and its Use button waits'); ok(k0.done===false,'tempo and mode alone do not finish the Brief: the key is the third choice');
 const sk=await snap();
 const k1=await p.evaluate(()=>{ const calls=[], was=window.teachAudition; window.teachAudition=function(w){ calls.push(w); return {stop(){}}; }; document.querySelector('#tfBrief [data-tf-br-key="3"]').click(); window.teachAudition=was; const u=document.getElementById('tfBrUseKey'); return {c:calls[0]||null,use:[u.disabled,u.textContent],pressed:[...document.querySelectorAll('#tfBrief [data-tf-br-key][aria-pressed="true"]')].map(x=>x.dataset.tfBrKey),ch:!!S.teach.chosen.key}; });
 ok(k1.c&&k1.c.key===3&&Array.isArray(k1.c.codes)&&k1.use[0]===false&&k1.use[1]==='Use E♭ as home'&&k1.pressed.join()==='3'&&!k1.ch,'pressing a home note plays home in that key, marks it and names it on the Use button; nothing is set'); ok(await snap()===sk,'hearing a key changed nothing');
 const kb=await p.evaluate(()=>H.past.length); await p.click('#tfBrUseKey'); await p.waitForTimeout(250);
 const k2=await p.evaluate(()=>({key:S.key,ch:!!S.teach.chosen.key,h:H.past.length,got:window.__key||null,c:document.querySelector('#tfBrChoices [data-tf-br-c="key"]').textContent.trim(),done:tfFlowTest('brief-chosen',0)}));
 if(keyReal) ok(k2.key===3&&k2.ch&&k2.h===kb+1&&k2.c==='E♭'&&k2.done,'Use E♭ as home is one accepted step, the choice is listed and the Brief counts as done'); else ok(k2.got&&k2.got.key===3,'the Use button sends the key accept the marked home note, {key:3}');
 // What next? answers on the page and changes nothing
 const s1=await snap(); await p.click('#tfBrNext'); const wn=await p.evaluate(()=>({a:(document.getElementById('tfBrAns')||{}).textContent||'',open:!document.getElementById('tfBrief').hidden})); ok(wn.a.length>10&&wn.open,'What next? answers on the Brief: "'+wn.a+'"'); ok(await snap()===s1,'What next? changed nothing');
 // Why? opens the lesson above the Brief; Esc closes the lesson first
 const why=await p.evaluate(()=>{ const b=document.querySelector('#tfBrief [data-tf-br-lesson]'); if(!b) return null; b.click(); const m=document.querySelector('#tfLesson .modal'); return m?{z:+getComputedStyle(m).zIndex,zb:+getComputedStyle(document.getElementById('tfBrief')).zIndex}:{z:0,zb:1}; });
 if(why){ ok(why.z>why.zb,'Why? opens the lesson in front of the Brief'); await p.keyboard.press('Escape'); const e1=await p.evaluate(()=>({les:!!document.querySelector('#tfLesson .modal'),br:!document.getElementById('tfBrief').hidden})); ok(!e1.les&&e1.br,'Esc closes the lesson and leaves the Brief'); } else ok(true,'(no lesson is installed for a listed progression, so Why? is not shown)');
 // Next: the planner, and the welcome is spent
 await p.click('#tfBrGo'); await p.waitForTimeout(200);
 const nx=await p.evaluate(()=>({br:!document.getElementById('tfBrief').hidden,pl:!document.getElementById('tchPlan').hidden,seen:localStorage.getItem('ss_teach_seen'),hello:!!document.querySelector('#tchPlan .tf-fl-hello')})); ok(!nx.br&&nx.pl&&nx.seen==='1'&&!nx.hello,'Next closes the Brief and opens the planner; the welcome has been shown once');
 await p.click('#tchPlanOne'); await p.waitForTimeout(900);
 // afterwards: the Brief is one press away in the Teacher panel, and a route can land on a part of it
 const slot=await p.evaluate(()=>{ const el=document.querySelector('#songSide .tf-br-slot'); return el?{t:el.textContent,b:!!el.querySelector('[data-tf-br-open]')}:null; }); ok(slot&&slot.b&&/72 BPM/.test(slot.t)&&/Dorian/.test(slot.t),'the Teacher panel keeps a way back to the Brief and shows the two choices');
 const s2=await snap(); const re=await p.evaluate(()=>{ document.querySelector('#songSide [data-tf-br-open]').click(); const o=!document.getElementById('tfBrief').hidden, lay=document.querySelector('#tfBrChoices [data-tf-br-c="layout"]').textContent; tfBriefClose(); const r=teachAct('route.go',{tool:'brief',focus:'mode'}); const pulsed=!!document.querySelector('#tfBrief [data-tf-br-sec="mode"].tf-rt-pulse'); return {o,lay,r,pulsed,hello:!!document.querySelector('#tfBrief .tf-fl-hello')}; });
 ok(re.o&&/block/.test(re.lay)&&re.r===true&&re.pulsed&&!re.hello,'the panel button and Show me both open the Brief; a route lands on the mode list; the layout is listed'); ok(await snap()===s2,'opening the Brief changed nothing');
 await p.keyboard.press('Escape'); ok(await p.evaluate(()=>document.getElementById('tfBrief').hidden),'Esc closes the Brief');
 // a style without a card still lets the player choose
 const nc=await p.evaluate(()=>{ const was=S.teach.cards; S.teach.cards=[]; teachAct('brief.open',{}); const br=document.getElementById('tfBrief'), r={note:!!br.querySelector('#tfBrNoCard'),legend:!!br.querySelector('#tfBrLegend'),tempo:!!br.querySelector('#tfBrBpm'),modes:br.querySelectorAll('[data-tf-br-moderow]').length,pool:!!br.querySelector('[data-tf-br-sec="pool"]')}; tfBriefClose(); S.teach.cards=was; return r; });
 ok(nc.note&&!nc.legend&&nc.tempo&&nc.modes>=5&&!nc.pool,'with no card for the style the page says so and still offers tempo and mode');
 // a second project: the Brief again, no welcome
 await p.evaluate(P=>{ teachAct('start.begin',{pick:P,choices:{}}); },PICK); await p.waitForTimeout(300);
 const w2=await p.evaluate(()=>({open:!document.getElementById('tfBrief').hidden,hello:!!document.querySelector('#tfBrief .tf-fl-hello'),dash:[...document.querySelectorAll('#tfBrChoices dd')].filter(x=>/^— /.test(x.textContent.trim())).length,bpm:document.getElementById('tfBrBpm').value})); ok(w2.open&&!w2.hello&&w2.dash===4&&w2.bpm==='','a second project starts on a fresh Brief with four dashes and no welcome');
 // leaving Teacher mode closes it
 const lv=await p.evaluate(()=>{ blankSong(); const br=document.getElementById('tfBrief'); return br.hidden||getComputedStyle(br).display==='none'; }); ok(lv,'starting an ordinary song closes the Brief');
 // narrow screen
 await p.evaluate(P=>{ teachAct('start.begin',{pick:P,choices:{}}); },PICK); await p.setViewportSize({width:390,height:780}); await p.waitForTimeout(300);
 const nar=await p.evaluate(()=>{ const br=document.getElementById('tfBrief'); return {over:[...br.querySelectorAll('.tv-main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).length,small:[...br.querySelectorAll('.tf-br-row .btn')].filter(e=>e.getBoundingClientRect().height<40).length}; }); ok(nar.over===0&&nar.small===0,'at phone width nothing runs off the side and the row buttons are 40px tall or more');
 // the block itself
 const src=await p.evaluate(()=>{ const t=document.documentElement.innerHTML, i=t.indexOf('TEACH:BEGIN C3'), j=t.indexOf('TEACH:END C3'); return i>0&&j>i?t.slice(i,j):''; });
 ok(src.length>500&&!/Math\.random|prand\(|teachCommit\(/.test(src),'the Brief block calls no chance and no commit of its own');
 ok(!/sadcore|builtIn|\.grid\b|feel\.grid|dnaPoints|styleDNA/i.test(src.replace(/\/\*[\s\S]*?\*\//g,'')),'the block reads no built-in song pool, no grid tempo and none of the older style text');
 ok(errs.length===0,'no page errors: '+errs.join(' | '));
 await b.close(); console.log(fails.length?('\n'+fails.length+' FAILED'):'\nall ok'); process.exit(fails.length?1:0); })();
