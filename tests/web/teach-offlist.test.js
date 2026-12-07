// Off-list guard, invariant I2 (plan 4.8, 4.9; ruling 7; rulings R1 and R7): in Teacher mode the features that write material by themselves are
// off THREE ways: the control is hidden, the command is filtered from ACTS and the command search, and the function refuses.
// Also: nothing on the off list runs during a Teacher start or while the player works; the Session feed and the A&R check offer
// no "write it" actions; and with Teacher mode off, the same features still work (Render is not broken by the guard).
// Needs asset C1 (teachStart, teachOn and the guard). Written from the spec by role 8 before the feature existed.
const T = require('./_teach-harness.js');

// (a) controls that must not be on screen while teachOn() is true. Ids are those of the base branch (cf8d410).
const CONTROLS = [
  ['#drFill', 'Fill in (top bar)'], ['#newBtn', 'New idea'], ['#passBtn', 'Producer pass'], ['#stSurprise', 'Surprise me (start page)'],
  ['#tagSketch', 'Hear a 4-bar sketch (tag screen)'], ['#recipePop [data-fill]', 'Fill in menu rows'], ['#recipePop [data-xadd]', 'Add a part: Write it for me'],
  ['#cSmartArt', 'Smart articulation'], ['#cSmartArtOn', 'Auto-articulate new ideas'],
];
// (b) commands: labels in ACTS that must be filtered by `when` and absent from the command search.
const OFF_LABEL = /^(Fill in a part|Producer pass|Rewrite the melody|Counter melody|Second bass|Harmony or backing vocal|Smart articulation|Auto-articulate new ideas)/i;
// (b2) plan 4.8, last row (revision after ruling R7): nine commands nobody has classed yet stay HIDDEN in Teacher mode until
//      role 8 and the lead class them. They write automation, mix settings or parts by themselves.
const UNCLASSED = /^(Lift the chorus|Arpeggio from the chords|Pad or strings bed|Extra percussion|Smart pan|Fix what I hear|Calibrate the mix|Learn a style from a MIDI file)/i;
const UNCLASSED_NAMES = ['Lift the chorus', 'Arpeggio from the chords', 'Pad or strings bed', 'Extra percussion', 'Smart pan', 'Fix what I hear', 'Calibrate the mix', 'Learn a style from a MIDI file…', 'emotion moves (feelApply)'];
const SEARCHES = ['fill', 'fill in', 'new idea', 'surprise', 'producer', 'rewrite', 'write it', 'counter', 'harmony', 'articulat'];
const OFF_WORDS = /fill in|new idea|surprise me|producer pass|rewrite the melody|write it for me|counter melody|backing vocal|second bass|smart articulation|auto-articulate/i;
// (c) functions that must refuse. Each is called the way a stray control, shortcut or saved action would call it.
//     `tw` = also a tripwire: it must not run at all during a Teacher start and ordinary player work.
const DIRECT = [
  ['fillGo("melody")',   () => { FILL.scope = 'sec'; fillGo('melody'); }],
  ['fillGo("chords")',   () => { FILL.scope = 'sec'; fillGo('chords'); }],
  ['fillGo("bass")',     () => { FILL.scope = 'sec'; fillGo('bass'); }],
  ['fillGo("drums")',    () => { FILL.scope = 'sec'; fillGo('drums'); }],
  ['fillWrite("melody")', () => { fillWrite('melody', 'sec', 4242); }],
  ['generate(seed)  [New idea]', () => { generate(4242); }],
  ['loadStyle(style, true)  [new song from the style, one real track]', () => { loadStyle(S.style, true); }],
  ['docFill  [Fill a gap]', () => { docFill({ at: 1, type: 'pre' }); }],
  ['sketchPlay  [tag-screen sketch: loads then restores]', () => { TL.pick = ['genre:disco']; TL.choices = {}; sketchPlay(); try { sketchStop(); } catch (e) {} }],
  ['passOpen + passKeep  [producer pass]', () => { passOpen(); try { if (PASS.A !== null) { passKeep(); } } finally { try { if (PASS.A !== null) passDiscard(); } catch (e) {} } }],
  ['xAdd("counter")  [Write it for me]', () => { xAdd('counter'); }],
  ['xAdd("harmony")  [Write it for me]', () => { xAdd('harmony'); }],
  ['xAdd("bass2")  [Write it for me]', () => { xAdd('bass2'); }],
  ['pianoAdd  [Write it for me: piano]', () => { pianoAdd(); }],
  ['smartArtAll  [smart articulation]', () => { smartArtAll(); }],
  ['xAdd("arp")  [Arpeggio from the chords: hidden until classed]', () => { xAdd('arp'); }],
  ['xAdd("pad")  [Pad or strings bed: hidden until classed]', () => { xAdd('pad'); }],
  ['xAdd("perc")  [Extra percussion: hidden until classed]', () => { xAdd('perc'); }],
  ['melRedo  [rewrite the melody]', () => { melRedo(); }],
  ['refRepick  [pick another real song for key and tempo]', () => { refRepick(); }],
  ['rowRandom("hat")  [random drum row]', () => { rowRandom('hat'); }],
  ['myStyleApply  [my style]', () => { myStyleApply(); }],
  ['arrangeSongForOrchestra', () => { arrangeSongForOrchestra(); }],
  ['feelApply  [emotion moves: hidden until classed]', () => { try { feelOpen(); } catch (e) {} feelApply(); try { document.querySelector('#feelView').hidden = true; } catch (e) {} }],
  ['"Lift the chorus" command  [hidden until classed]', () => { const a = ACTS.find(x => /^Lift the chorus/.test(x.label)); if (a) actRun(a); }],
  ['#newBtn click', () => { const b = document.querySelector('#newBtn'); if (b) b.click(); }],
  ['#drFill then first row click', () => { const b = document.querySelector('#drFill'); if (b) b.click(); const r = document.querySelector('#recipePop [data-fill]'); if (r) r.click(); }],
  ['#stSurprise click', () => { try { startShow(); } catch (e) {} if (!teachOn()) return 'skip: teachOn() is false on this start page, so Surprise me is a Render control there'; const b = document.querySelector('#stSurprise'); if (b) b.click(); }],
];
const TRIPS = ['melRedo', 'refStart', 'refRepick', 'rowRandom', 'myStyleApply', 'feelApply', 'wtApply', 'saNewSong', 'arrangeSongForOrchestra', 'fillWrite', 'fillGo', 'generate', 'styleRoll', 'groovePick', 'docFill', 'harmonize', 'sketchPlay', 'passOpen', 'passKeep', 'passTake', 'xAdd', 'pianoAdd', 'xGenSection', 'genMelody', 'smartArtAll', 'smartArtMat', 'smartMix', 'freshBand'];
(async () => {
  const h = await T.open('teach-offlist'), { p, ok, note } = h;
  await T.need(h, ['teachStart', 'teachOn'], 'asset C1: mode shell, start path, blank state, guard');

  // ---- nothing on the off list runs during a Teacher start, nor while the player writes and plays ----
  const missingTrips = await p.evaluate(names => { __T1.watchRestoring(); __T1.wrap('smartMix', () => !!S.smart && __T1.notLoader()); /* smartMix only tidies up when smart mix is off */ const miss = __T1.wrapAll(names); __T1.wrap('loadStyle', (st, fresh) => !!fresh); __T1.resetCalls(); return miss; }, TRIPS);
  if (missingTrips.length) note('base functions not found to watch (renamed?): ' + missingTrips.join(', '));
  const st = await T.startTeacher(h);
  ok(!st.err && st.on === true, 'Teacher project started' + (st.err ? ': ' + st.err : ''));
  const c1 = await p.evaluate(() => __T1.readCalls());
  if (c1.scaffold) note(`the start ran the base loader: generate and friends were called ${c1.scaffold} time(s) inside applyProject and then overwritten. Plan 4.2 says the start never calls generate; see HOOKS_FOR_ROLE2.md, question 2. The outcome is checked by teach-blank and teach-determinism.`);
  ok(Object.keys(c1.calls).length === 0, 'the Teacher start calls nothing on the off list: no styleRoll, groovePick, generate, loadStyle(…, true), fill or sketch' + (c1.trips.length ? ': ran ' + c1.trips.slice(0, 8).join(', ') : ''));
  const rndStart = c1.rndWhere.filter(w => !/keepSong/.test(w));
  ok(rndStart.length === 0, 'the Teacher start draws no random number (the id given to the kept old song is the one exception)' + (rndStart.length ? ': ' + rndStart.slice(0, 3).join(' || ') : ''));
  await p.evaluate(async () => { __T1.resetCalls(); __T1.player.chords(['0:min', '10:maj', '8:maj', '10:maj'], 0); __T1.player.melody(0); __T1.player.beat(0); renderAll(); try { sessGather(); coachMeasure(); } catch (e) {} play('song'); await __T1.sleep(400); stopPlay(); __T1.settle(); });
  const c2 = await p.evaluate(() => __T1.readCalls());
  ok(Object.keys(c2.calls).length === 0, 'writing chords, a melody and a beat, redrawing, and playing call nothing on the off list' + (c2.trips.length ? ': ran ' + c2.trips.slice(0, 8).join(', ') : ''));

  // ---- (a) controls hidden ----
  const vis = await p.evaluate(async (CONTROLS) => { const seen = s => [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return e.offsetParent !== null && r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.disabled; }).length; const out = {}; location.hash = '#compose'; await __T1.sleep(80); CONTROLS.forEach(([s]) => { out[s] = seen(s); });
    try { xMenu(document.querySelector('#addPartBtn')); out['#recipePop [data-xadd]'] = seen('#recipePop [data-xadd]'); document.querySelector('#recipePop').hidden = true; } catch (e) { out.xMenuErr = String(e.message).slice(0, 80); }
    try { tagOpen(); out['#tagSketch'] = seen('#tagSketch'); out.tagUse = seen('#tagUse'); tagClose(); } catch (e) { out.tagErr = String(e.message).slice(0, 80); }
    try { startShow(); out.onAtStart = __T1.on(); out['#stSurprise'] = seen('#stSurprise'); out.startText = (document.querySelector('#startView') || {}).textContent || ''; startClose(); } catch (e) { out.startErr = String(e.message).slice(0, 80); }
    out.addPart = seen('#addPartBtn'); return out; }, CONTROLS);
  for (const [sel, name] of CONTROLS) { if (sel === '#stSurprise' && vis.onAtStart === false) { note('the start page reports teachOn() false, so Surprise me there is a Render control; not checked'); continue; } ok(!vis[sel], `hidden in Teacher mode: ${name} (${sel})` + (vis[sel] ? ': ' + vis[sel] + ' visible' : '')); }
  if (vis.onAtStart) ok(!/Surprise me|Start the song/.test(vis.startText), 'the start page of a Teacher project offers no "Surprise me" or "Start the song"');

  // ---- (b) commands filtered from ACTS and from the command search ----
  const acts = await p.evaluate(({ src, flags, searches, words }) => { const re = new RegExp(src, flags), W = new RegExp(words, 'i'); const live = ACTS.filter(a => re.test(a.label) && actOk(a)).map(a => a.group + ' › ' + a.label); const found = {}; searches.forEach(q => { let rows = ''; try { cmdOpen(); document.querySelector('#cmdIn').value = q; cmdRender(); rows = [...document.querySelectorAll('#cmdRows .hm-row, #cmdRows button')].map(b => b.textContent).join(' ¦ '); document.querySelector('#cmdModal').hidden = true; } catch (e) { rows = 'ERR ' + e.message; } const m = rows.split(' ¦ ').filter(x => W.test(x)); if (m.length) found[q] = m.map(x => x.slice(0, 50)); }); const all = ACTS.filter(a => actOk(a) && !a.hide).map(a => a.label).filter(l => W.test(l)); return { live, found, all }; }, { src: OFF_LABEL.source, flags: OFF_LABEL.flags, searches: SEARCHES, words: OFF_WORDS.source });
  ok(acts.live.length === 0, 'the off-list commands are filtered out of ACTS by `when`' + (acts.live.length ? ': still available: ' + acts.live.join('; ') : ''));
  ok(Object.keys(acts.found).length === 0, 'and the command search does not list them' + (Object.keys(acts.found).length ? ': ' + JSON.stringify(acts.found).slice(0, 400) : ''));
  ok(acts.all.length === 0, 'no available command is labelled with an off-list feature' + (acts.all.length ? ': ' + acts.all.join('; ') : ''));

  // ---- (b2) the nine unclassed commands are hidden until classed ----
  const unc = await p.evaluate(({ src }) => { const re = new RegExp(src, 'i'); const live = ACTS.filter(a => re.test(a.label) && actOk(a)).map(a => a.group + ' › ' + a.label), known = ACTS.filter(a => re.test(a.label)).length; const found = []; ['lift', 'arpeggio', 'pad', 'percussion', 'smart pan', 'fix what', 'calibrate', 'midi file'].forEach(q => { try { cmdOpen(); document.querySelector('#cmdIn').value = q; cmdRender(); [...document.querySelectorAll('#cmdRows .hm-row, #cmdRows button')].forEach(b => { if (re.test(b.textContent.trim())) found.push(b.textContent.trim().slice(0, 40)); }); document.querySelector('#cmdModal').hidden = true; } catch (e) {} }); let feel = null; try { const b = document.querySelector('#feelApply, [data-feelapply], #feelGo'); feel = b ? (b.offsetParent !== null) : null; } catch (e) {} return { live, known, found: [...new Set(found)], feel }; }, { src: UNCLASSED.source });
  ok(unc.known >= 8, 'the test knows the unclassed commands by their base labels (' + unc.known + ' of 8 found in ACTS)');
  ok(unc.live.length === 0, 'the commands nobody has classed yet are off in Teacher mode (plan 4.8, last row)' + (unc.live.length ? ': still available: ' + unc.live.join('; ') : ''));
  ok(unc.found.length === 0, 'and the command search does not list them' + (unc.found.length ? ': ' + unc.found.join('; ') : ''));

  // ---- (c) the functions refuse ----
  for (const [name, fn] of DIRECT) {
    const r = await p.evaluate(async ({ src }) => { __T1.settle(); try { stopPlay(); } catch (e) {} const s0 = __T1.song(), a0 = __T1.audible(), u0 = __T1.undo(); __T1.restoring = 0; let threw = null, ret = null; try { ret = (0, eval)('(' + src + ')')(); } catch (e) { threw = String(e && e.message || e).slice(0, 120); } await __T1.sleep(250); try { stopPlay(); } catch (e) {} try { if (typeof sketchStop === 'function') sketchStop(); } catch (e) {} __T1.settle(); const s1 = __T1.song(), a1 = __T1.audible(), u1 = __T1.undo(); const out = { threw, skip: typeof ret === 'string' && /^skip/.test(ret) ? ret : null, song: s0 === s1, diff: s0 === s1 ? [] : __T1.diff(s0, s1), aud: a0 === a1, past: u1.n - u0.n, restoring: __T1.restoring, on: __T1.on() }; if (!out.song) { try { __T1.restore(s0); await __T1.sleep(80); out.restored = __T1.song() === s0; } catch (e) { out.restored = false; } } try { ['#recipePop', '#passView', '#cmdModal', '#tagView'].forEach(s => { const e = document.querySelector(s); if (e) e.hidden = true; }); if (!document.querySelector('#startView').hidden) startClose(); } catch (e) {} return out; }, { src: fn.toString() });
    if (r.skip) { note(`${name}: ${r.skip}`); continue; }
    ok(r.song && r.aud && r.past === 0, `refuses in Teacher mode: ${name}` + (r.song ? (r.aud ? (r.past ? ': it added an undo step' : '') : ': the audible list changed') : ': the song changed (' + r.diff.slice(0, 6).join(', ') + ')'));
    if (/sketchPlay|passOpen/.test(name)) ok(r.restoring === 0, `${name.split(' ')[0]} does not load another song and put yours back` + (r.restoring ? ' (H.restoring was set ' + r.restoring + ' time(s))' : ''));
    ok(r.on === true, `still a Teacher project after ${name.split(' ')[0]}`);
    if (r.threw) note(`${name} threw "${r.threw}" (a quiet refusal with a short message to the player is kinder than an exception)`);
    if (r.restored === false) { ok(false, 'the test could not put the song back after that change; stopping the refusal checks here'); break; }
  }

  // ---- Session feed and A&R check: nothing offers to write ----
  const feed = await p.evaluate(() => { let L = []; try { L = sessGather(); } catch (e) { return { err: String(e.message) }; } let ar = []; try { ar = arItems().filter(i => i.fix).map(i => i.title); } catch (e) { ar = ['ERR ' + e.message]; } return { kinds: [...new Set(L.map(x => x.kind))], hidden: L.filter(x => ['pro', 'emo', 'ref'].includes(x.kind)).map(x => x.kind + ': ' + x.t), tries: L.filter(x => x.kind !== 'teach' && /^(Try|Write|Fix|Apply|Copy)$/i.test(x.act || '')).map(x => x.kind + ': ' + x.t + ' [' + x.act + ']'), ar }; });
  ok(!feed.err, 'the Session feed builds in a Teacher project' + (feed.err ? ': ' + feed.err : ''));
  ok(!(feed.hidden || []).length, 'no producer, emotion or reference cards in the Session feed (plan 4.6)' + ((feed.hidden || []).length ? ': ' + feed.hidden.join('; ') : ''));
  ok(!(feed.tries || []).length, 'no Session card offers to write or change something for the player; card actions are Show me' + ((feed.tries || []).length ? ': ' + feed.tries.join('; ') : ''));
  ok(!(feed.ar || []).length, 'the A&R check describes only: no item carries a fix (plan 4.1 step 5, 4.8)' + ((feed.ar || []).length ? ': fixes on ' + feed.ar.join('; ') : ''));

  // ---- no existing coach label presents the player's artist, album or producer tag as the authority behind advice (ruling 13,
  //      decision 10.5, pop-up rule 4). Found on the first real build: the Review page and coachLead named them, with catalogue norms. ----
  const h5 = await T.open('teach-offlist (names)', { keepErrs: true }); await T.startTeacher(h5, ['artist:Lana Del Rey', 'lana:lana-uv', 'producer:Jack Antonoff']);
  const nm = await h5.p.evaluate(async () => { const out = { hits: [], n: 0, review: false }; __T1.player.chords(['0:min', '10:maj', '8:maj', '10:maj'], 0); __T1.player.melody(0); S.lyrics[0] = 'a line of words here\nand another line'; __T1.settle();
    const names = [...new Set([...(S.tags || []).map(t => t.split(':').slice(1).join(':')).filter(x => /[A-Z]/.test(x) && x.length > 3), String((S.style || {}).name || ''), ...String((S.style || {}).name || '').split(/\s*[·+]\s*/)].map(x => x.replace(/\s*\(\d{4}\)\s*/, '').trim()).filter(x => x.length > 3))];
    const bad = /norms from the catalog|fix first/i, see = (where, s) => { if (!s) return; out.n++; const t = String(s); const hit = names.find(n => t.toLowerCase().includes(n.toLowerCase())) || (bad.test(t) ? (bad.exec(t) || [''])[0] : null); if (hit && out.hits.length < 8) out.hits.push(where + ': "' + hit + '"'); };
    let L = []; try { L = sessGather(); } catch (e) {} L.forEach(c => see('Session card (' + c.kind + ')', [c.t, c.sub, c.text].join(' | ')));
    try { CO.d.rules.forEach(R => { see('coachLead(' + R.id + ')', coachLead(R.id)); try { see('coachExplain(' + R.id + ')', coachExplain(R.id, R.what)); } catch (e) {} }); } catch (e) {}
    try { sessRender(); see('Teacher panel', (document.querySelector('#songSide') || {}).innerText); } catch (e) {}
    out.review = L.some(c => /^Review$/i.test(c.act || '')) || [...document.querySelectorAll('#songSide button')].some(b => /review the whole song/i.test(b.textContent));
    if (out.review) { try { ['teacher', 'critic', 'producer'].forEach(v => { reviewShow(v); see('Review page (' + v + ' voice)', [...document.querySelectorAll('.rv-top, .rv-it, .rv-pr, .rv-w')].map(x => x.innerText).join(' ¦ ')); }); const b = document.querySelector('#rvBack'); if (b) b.click(); } catch (e) {} }
    out.names = names; return out; });
  ok(nm.n > 30 && nm.hits.length === 0, `with artist, era and producer tags, none of ${nm.n} coach texts a Teacher song can show (Session cards, every rule's lead label and explanation, the Teacher panel` + (nm.review ? ', the Review page in three voices' : '; the Review page is not offered') + ') names a tag as the source of advice, cites catalogue norms or says "fix first"' + (nm.hits.length ? ': ' + nm.hits.join(' | ') : ''));
  await h5.b.close();

  // ---- ruling R1: the new-song page. teachOn() is false there; Back restores the Teacher song exactly; a Render start is not a Teacher song ----
  const np = await p.evaluate(async () => { const out = {}; try { ['#recipePop', '#passView', '#cmdModal', '#tagView', '#feelView'].forEach(s => { const e = document.querySelector(s); if (e) e.hidden = true; }); if (!document.querySelector('#startView').hidden) startClose(); stopPlay(); __T1.settle(); const s0 = __T1.song(), a0 = __T1.audible(), l0 = JSON.stringify(__T1.log().log.map(l => [l.kind, l.label])); out.on0 = __T1.on(); actNewSong(); await __T1.sleep(250); out.page = !document.querySelector('#startView').hidden; out.onPage = __T1.on(); out.back = !!document.querySelector('#stBackSong'); if (out.back) document.querySelector('#stBackSong').click(); else if (typeof newBack === 'function') newBack(); await __T1.sleep(400); __T1.settle(); out.onBack = __T1.on(); out.song = __T1.song() === s0; out.diff = out.song ? [] : __T1.diff(s0, __T1.song()); out.aud = __T1.audible() === a0; out.rec = JSON.stringify(__T1.log().log.map(l => [l.kind, l.label])).startsWith(l0.slice(0, -1));
      actNewSong(); await __T1.sleep(250); const b = document.querySelector('#stBlank'); out.blank = !!b; if (b) b.click(); await __T1.sleep(400); __T1.settle(); out.onRender = __T1.on(); out.teachKey = projectData().teach || null; out.recRender = __T1.log().present; } catch (e) { out.err = String(e.message).slice(0, 200); } return out; });
  ok(!np.err && np.on0 === true && np.page && np.onPage === false, 'File › New song… from a Teacher song opens the new-song page, where teachOn() is false (ruling R1)' + (np.err ? ': ' + np.err : ''));
  ok(np.onBack === true && np.song && np.aud, 'Back returns to the Teacher song exactly: same song, same sound, Teacher mode on' + (np.song ? '' : ': changed ' + (np.diff || []).join(', ')));
  ok(np.rec, 'and the record still holds every earlier line');
  ok(np.blank && np.onRender === false && !(np.teachKey && np.teachKey.on) && !np.recRender, 'Start blank on that page gives a Render song: Teacher mode cleared, no record: ' + JSON.stringify({ on: np.onRender, teach: np.teachKey, record: np.recRender }));

  // ---- with Teacher mode off, Render still has its tools (the guard must not break the other mode) ----
  const h2 = await T.open('teach-offlist (Render)', { keepErrs: true });
  const rn = await h2.p.evaluate(async () => { S.demo = false; blankSong(); await __T1.sleep(100); location.hash = '#compose'; await __T1.sleep(80); const on = __T1.on(), fill = !!document.querySelector('#drFill') && document.querySelector('#drFill').offsetParent !== null; __T1.settle(); const s0 = __T1.song(); FILL.scope = 'sec'; fillGo('melody'); __T1.settle(); const wrote = __T1.song() !== s0; const cmd = ACTS.filter(a => /^(Fill in a part|Producer pass|Rewrite the melody)/.test(a.label) && actOk(a)).length; return { on, fill, wrote, cmd }; });
  ok(rn.on === false, 'a blank Render song is not in Teacher mode');
  ok(rn.fill && rn.wrote && rn.cmd >= 2, 'and there Fill in is on screen, writes a melody, and the commands are available: ' + JSON.stringify(rn));
  ok(!h2.errs.length, 'no page errors in Render ' + h2.errs.slice(0, 3).join(' | ')); await h2.b.close();
  await h.done();
})().catch(e => { console.log('FAIL teach-offlist crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
