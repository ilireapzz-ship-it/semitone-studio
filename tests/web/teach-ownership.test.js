// Ownership invariants I1, I3 and I4 (plan 4.9), over every action in TEACH_ACTS (G1 1.6):
//   I1  the song (projectData + orchData) changes only by a direct player edit or by teachCommit from a control marked accept
//   I3  an audition is playback only: nothing is written, and nothing is written and put back
//   I4  one teachCommit = one labelled undo step and one line in the record
// For every action NOT marked accept: song, audible list, undo list and record are identical before and after, and teachCommit is not called.
// For every action marked accept: exactly one teachCommit, one labelled undo step, one record line naming the action; undo restores exactly.
// Needs assets C1 and C2 (teachStart, teachOn, teachCommit, TEACH_ACTS). Written from the spec by role 8 before they existed.
const T = require('./_teach-harness.js');
const STAGE_NOW = (process.env.TEACH_STAGE || 'K');                       // which stage has landed: K, 1 or 2
const landed = st => ({ K: ['K'], '1': ['K', '1'], '2': ['K', '1', '2'] }[STAGE_NOW] || ['K']).includes(String(st));
// base-branch functions that write the song. An audition must call none of them (I3: "nothing is written and restored").
const WRITERS = ['applyProject', 'applyMats', 'setBlockChords', 'applyChordCode', ['loadStyle', (st, fresh) => true], 'blankSong', 'generate', 'fillWrite', 'histUndo', 'histRedo', 'nativeRestore', 'secInsert', 'secDup'];
(async () => {
  const h = await T.open('teach-ownership'), { p, ok, note } = h;
  await T.need(h, ['teachStart', 'teachOn', 'teachCommit', 'TEACH_ACTS'], 'assets C1 and C2: start path, commit gate, action registry, record');

  // ---- the registry against G1 1.6 ----
  const reg = await p.evaluate(() => __T1.acts());
  ok(reg.length > 0, 'TEACH_ACTS lists actions (' + reg.length + ')');
  const unknown = reg.filter(a => !T.G1_ACTS[a.id]).map(a => a.id), flipped = reg.filter(a => T.G1_ACTS[a.id] && a.accept !== T.G1_ACTS[a.id][0]).map(a => `${a.id} (registry says accept:${a.accept}, G1 says ${T.G1_ACTS[a.id][0]})`);
  ok(!unknown.length, 'every registered action id is in the G1 registry' + (unknown.length ? ': not in G1: ' + unknown.join(', ') : ''));
  ok(!flipped.length, 'every action carries the accept flag G1 froze for it' + (flipped.length ? ': ' + flipped.join('; ') : ''));
  const missing = Object.keys(T.G1_ACTS).filter(id => landed(T.G1_ACTS[id][1]) && !reg.some(a => a.id === id));
  ok(!missing.length, `every stage-${STAGE_NOW} action of G1 is registered` + (missing.length ? ': missing ' + missing.join(', ') : ''));
  const later = Object.keys(T.G1_ACTS).filter(id => !landed(T.G1_ACTS[id][1]) && !reg.some(a => a.id === id)); if (later.length) note(later.length + ' later-stage actions are not registered yet (expected): ' + later.join(', '));
  const norun = reg.filter(a => !a.runnable).map(a => a.id);
  ok(!norun.length, `every registered stage-${STAGE_NOW} action is built, so a test can run it (entry.run(payload))` + (norun.length ? `: ${norun.length} registered but not built yet, and so NOT tested below: ` + norun.join(', ') : ''));

  // ---- a Teacher project with a little material the player wrote ----
  const st = await T.startTeacher(h, null, { planner: false });        // the planner commit is measured below, as the accept it is
  ok(!st.err && st.on === true, 'Teacher project started' + (st.err ? ': ' + st.err : ''));
  ok(st.teach && st.teach.layout === false, 'before the planner commit S.teach.layout is false (G1 revision 3): ' + JSON.stringify(st.teach && st.teach.layout));
  const unwrapped = await p.evaluate(W => { __T1.watchRestoring(); const miss = __T1.wrapAll(W.map(w => [typeof w === 'string' ? w : w[0], () => true])); __T1.wrap('teachCommit'); return miss.concat(window.teachCommit && window.teachCommit.__t1 ? [] : ['teachCommit']); }, WRITERS.map(w => Array.isArray(w) ? [w[0]] : w));
  ok(!unwrapped.includes('teachCommit'), 'teachCommit is a global function declaration the test can watch (window.teachCommit)');
  if (unwrapped.filter(x => x !== 'teachCommit').length) note('base functions not found to watch: ' + unwrapped.filter(x => x !== 'teachCommit').join(', '));
  { // planner.commit: an accept since revision 3. One teachCommit, one undo step, one record line, and it sets S.teach.layout.
    const pc = await p.evaluate(async ({ pay }) => { __T1.settle(); const s0 = __T1.song(), u0 = __T1.undo(), l0 = __T1.log(); __T1.resetCalls(); let err = null; try { await __T1.run('planner.commit', __T1.payload('planner.commit', pay)); } catch (e) { err = String(e.message).slice(0, 160); } await __T1.sleep(120); __T1.settle(); try { if (typeof teachPlanClose === 'function') teachPlanClose(); } catch (e) {} const u1 = __T1.undo(), l1 = __T1.log(), c = __T1.readCalls(), line = l1.log[l1.log.length - 1] || {}; return { err, diff: __T1.diff(s0, __T1.song()), past: u1.n - u0.n, top: u1.top, lines: l1.log.length - l0.log.length, line, commits: c.calls.teachCommit || 0, layout: S.teach && S.teach.layout, secs: S.song.sections.map(x => [x.type, x.bars]) }; }, { pay: T.PAYLOADS['planner.commit'] });
    ok(!pc.err && pc.commits === 1 && pc.past === 1 && pc.lines === 1, `planner.commit (accept) is one teachCommit, one undo step and one record line (${pc.commits}, ${pc.past}, ${pc.lines})` + (pc.err ? ': ' + pc.err : ''));
    ok(pc.layout === true && pc.line.act === 'planner.commit' && pc.line.kind === 'shortcut' && pc.line.label === pc.top, 'it sets S.teach.layout, and the record line names it with the undo label: ' + JSON.stringify(pc.line));
    ok(pc.secs.length === 1 && pc.secs[0][0] === 'verse' && pc.secs[0][1] === 8, 'stage K: one empty 8-bar verse: ' + JSON.stringify(pc.secs)); try { await p.evaluate(() => selectSection(0)); } catch (e) {} }
  const direct = await p.evaluate(() => { const s0 = __T1.song(), u0 = __T1.undo(), l0 = __T1.log(); __T1.player.chord(0, '0:maj', 0); const s1 = __T1.song(), u1 = __T1.undo(), l1 = __T1.log(); return { changed: s0 !== s1, steps: u1.n - u0.n, logPresent: l1.present, lines: l1.log.length - l0.log.length, last: l1.log[l1.log.length - 1] || null }; });
  ok(direct.changed && direct.steps === 1, "the guard leaves the player's own edits alone: a typed chord lands as one undo step");
  ok(direct.logPresent, 'the record is saved beside the song (songStateJSON().teach.log)');
  ok(direct.lines === 1 && direct.last && direct.last.kind === 'edit', "the player's own edit is one record line of kind edit (plan 4.10): " + JSON.stringify(direct.last));
  await p.evaluate(() => { __T1.player.melody(0); });

  // ---- every action NOT marked accept leaves everything as it was ----
  const quiet = reg.filter(a => a.accept === 0 && a.runnable && T.G1_ACTS[a.id]);
  for (const a of quiet) {
    const r = await p.evaluate(async ({ id, pay }) => {
      __T1.settle(); try { stopPlay(); } catch (e) {} const s0 = __T1.song(), a0 = __T1.audible(), u0 = __T1.undo(), l0 = __T1.log(); __T1.resetCalls(); let err = null, mid = true;
      try { const pr = __T1.run(id, __T1.payload(id, pay)); mid = __T1.song() === s0; await pr; mid = mid && __T1.song() === s0; await __T1.sleep(120); mid = mid && __T1.song() === s0; await __T1.sleep(450); mid = mid && __T1.song() === s0; } catch (e) { err = String(e && e.message || e).slice(0, 200); }
      try { stopPlay(); } catch (e) {} await __T1.sleep(60); __T1.settle();
      const s1 = __T1.song(), a1 = __T1.audible(), u1 = __T1.undo(), l1 = __T1.log(), c = __T1.readCalls();
      return { err, mid, song: s0 === s1, diff: s0 === s1 ? [] : __T1.diff(s0, s1), aud: a0 === a1, past: u1.n - u0.n, future: u1.f - u0.f, lines: l1.log.length - l0.log.length, commits: c.calls.teachCommit || 0, writers: Object.keys(c.calls).filter(k => k !== 'teachCommit'), trips: c.trips, restoring: c.restoring };
    }, { id: a.id, pay: T.PAYLOADS[a.id] });
    if (r.err) note(`${a.id} threw: ${r.err}`);
    ok(r.song && r.mid, `${a.id} (not accept) leaves the song unchanged` + (r.song ? (r.mid ? '' : ': it was changed and put back while running') : ': changed ' + r.diff.join(', ')));
    ok(r.aud, `${a.id} leaves the audible list unchanged`);
    ok(r.past === 0 && r.future === 0, `${a.id} adds no undo step and keeps the redo list (${r.past}, ${r.future})`);
    ok(r.lines === 0, `${a.id} adds no record line (${r.lines})`);
    ok(r.commits === 0, `${a.id} does not call teachCommit (${r.commits})`);
    ok(!r.writers.length && r.restoring === 0, `${a.id} calls no function that writes the song and never writes-then-restores (I3)` + (r.writers.length || r.restoring ? ': ' + r.trips.slice(0, 5).join(', ') + (r.restoring ? ' ; H.restoring was set ' + r.restoring + ' time(s)' : '') : ''));
  }
  if (!quiet.length) note('no non-accept action is built yet, so the "leaves everything as it was" sweep ran on nothing');

  // ---- every action marked accept: one commit, one labelled undo step, one record line; undo restores exactly ----
  const GENERIC = /^(Changed the (song|chords|drums|energy|mix|sounds|structure|lyrics)|Edited the (notes|bass)|Changed (key|mode|tempo) to)/;
  const accepts = Object.keys(T.G1_ACTS).filter(id => T.G1_ACTS[id][0] === 1 && !['start.begin', 'planner.commit'].includes(id))   /* both measured above */.map(id => reg.find(a => a.id === id)).filter(a => a && a.runnable);
  for (const a of accepts) {
    const r = await p.evaluate(async ({ id, pay }) => {
      __T1.settle(); const s0 = __T1.song(), a0 = __T1.audible(), u0 = __T1.undo(), l0 = __T1.log(); __T1.resetCalls(); let err = null; const payload = __T1.payload(id, pay);
      try { await __T1.run(id, payload); } catch (e) { err = String(e && e.message || e).slice(0, 200); }
      await __T1.sleep(80); __T1.settle();
      const s1 = __T1.song(), a1 = __T1.audible(), u1 = __T1.undo(), l1 = __T1.log(), c = __T1.readCalls(), line = l1.log[l1.log.length - 1] || null;
      let undoBack = null, redoSame = null, logAfterUndo = null, undoDiff = [], tr = []; const ck = (/^brief\.use-(tempo|mode|key|metre)$/.exec(id) || [])[1], chosenAfter = ck ? !!(S.teach.chosen || {})[ck] : null; let chosenUndone = null;
      try { tr = __T1.trace({ strict: !/^(voicing|stamp\.play-style|stamp\.rhythm)/.test(id) }); } catch (e) { tr = ['trace crashed: ' + e.message]; }
      if (s1 !== s0 && u1.n - u0.n >= 1) { histUndo(); await __T1.sleep(60); undoBack = __T1.song() === s0; if (!undoBack) undoDiff = __T1.diff(s0, __T1.song()); if (ck) chosenUndone = !(S.teach.chosen || {})[ck]; logAfterUndo = __T1.log().log.length; histRedo(); await __T1.sleep(60); redoSame = __T1.song() === s1 && __T1.audible() === a1; __T1.settle(); }
      return { err, payload, changed: s0 !== s1, diff: __T1.diff(s0, s1), audChanged: a0 !== a1, past: u1.n - u0.n, top: u1.top, lines: l1.log.length - l0.log.length, line, commits: c.calls.teachCommit || 0, rnd: c.rnd, rndWhere: c.rndWhere.slice(0, 2), undoBack, undoDiff, redoSame, logAfterUndo, logLen: l1.log.length, tr, ck, chosenAfter, chosenUndone };
    }, { id: a.id, pay: T.PAYLOADS[a.id] });
    if (r.err) { ok(false, `${a.id} (accept) runs with payload ${JSON.stringify(r.payload)}: ${r.err}`); continue; }
    if (!r.changed) note(`${a.id} changed nothing with payload ${JSON.stringify(r.payload)} (already in that state?)`);
    ok(r.commits === 1, `${a.id} (accept) calls teachCommit exactly once (${r.commits})`);
    ok(r.past === 1, `${a.id} is exactly one undo step (${r.past})`);
    ok(!!r.top && !GENERIC.test(r.top), `${a.id}: the undo step has its own label: "${r.top}"`);
    ok(r.lines === 1, `${a.id} adds exactly one record line (${r.lines})`);
    ok(!!r.line && r.line.kind === 'shortcut' && r.line.act === a.id && !!r.line.label && typeof r.line.t === 'number', `${a.id}: the line is {t, kind:'shortcut', label, si, act:'${a.id}', choice}: ` + JSON.stringify(r.line));
    ok(!!r.line && r.line.label === r.top, `${a.id}: the record line and the undo step carry the same label`);
    ok(!!r.line && r.line.choice !== undefined, `${a.id}: the line records the choice the player made`);
    if (r.ck) ok(r.chosenAfter === true && r.chosenUndone !== false, `${a.id}: S.teach.chosen.${r.ck} is set in the same commit as the value, and Undo clears it with the value (ruling R5)`);
    if (a.id === 'builder.drop') ok(!!r.line && r.line.choice && ['all-linked', 'only-this'].includes(r.line.choice.scope), 'builder.drop records its scope (all-linked or only-this): ' + JSON.stringify(r.line && r.line.choice));
    ok(r.tr.length === 0, `${a.id}: afterwards every sounding note traces to stored material (I6)` + (r.tr.length ? ': ' + r.tr.slice(0, 3).join(' | ') : ''));
    if (r.undoBack !== null) { ok(r.undoBack, `${a.id}: one Undo brings back exactly the song from before` + (r.undoBack ? '' : ': still different in ' + r.undoDiff.join(', '))); ok(r.redoSame, `${a.id}: Redo gives exactly the same song and sound again`); ok(r.logAfterUndo >= r.logLen, `${a.id}: Undo does not shorten the record (${r.logLen} lines, then ${r.logAfterUndo})`); }
  }
  note('accept actions tested: ' + (accepts.map(a => a.id).join(', ') || 'none') + ' (plus start.begin and planner.commit above)');

  // ---- the gate itself (I1): teachCommit(actId, label, fn, choice) refuses an id that is not a registered accept ----
  const gate = await p.evaluate(async () => { const out = {}; const tryIt = async (name, call) => { __T1.settle(); const s0 = __T1.song(), u0 = __T1.undo(), l0 = __T1.log().log.length; let ran = false, ret, threw = null; try { ret = await call(() => { ran = true; S.bpm = S.bpm + 3; }); } catch (e) { threw = String(e.message).slice(0, 100); } __T1.settle(); const changed = __T1.song() !== s0, past = __T1.undo().n - u0.n, lines = __T1.log().log.length - l0; if (changed) { try { __T1.restore(s0); } catch (e) {} } out[name] = { ran, ret: ret === undefined ? null : ret, threw, changed, past, lines }; };
    await tryIt('an id that is not registered', fn => teachCommit('not.an.action', 'T1 direct call', fn, {}));
    await tryIt('a registered action that is not an accept (pop.why)', fn => teachCommit('pop.why', 'T1 direct call', fn, {}));
    await tryIt('the old two-argument form (label, fn)', fn => teachCommit('T1 direct call', fn));
    await tryIt('no id at all', fn => teachCommit(undefined, 'T1 direct call', fn));
    return out; });
  for (const [name, g] of Object.entries(gate)) ok(!g.ran && !g.changed && g.past === 0 && g.lines === 0, `teachCommit refuses ${name}: the change does not run, no undo step, no record line` + (g.ran || g.changed ? ': ' + JSON.stringify(g) : ''));
  { const h3 = await T.open('teach-ownership (Render)', { keepErrs: true }); const rg = await h3.p.evaluate(async () => { S.demo = false; blankSong(); await __T1.sleep(100); __T1.settle(); const s0 = __T1.song(); let ran = false; try { await teachCommit('builder.drop', 'T1 in Render', () => { ran = true; S.bpm += 3; }, {}); } catch (e) {} __T1.settle(); return { on: __T1.on(), ran, same: __T1.song() === s0, rec: __T1.log().present }; }); ok(rg.on === false && !rg.ran && rg.same, 'outside a Teacher song teachCommit refuses even a real accept id: ' + JSON.stringify(rg)); ok(!rg.rec, 'and a Render song carries no record (plan 4.10)'); await h3.b.close(); }

  // ---- controls on screen: anything marked as a teacher action that is not an accept must be safe to press ----
  const dom = await p.evaluate(async (G) => { const els = [...document.querySelectorAll('[data-teach-act]')], out = { n: els.length, acceptMarked: document.querySelectorAll('[data-teach-accept]').length, bad: [], unknown: [] }; for (const el of els) { const id = el.dataset.teachAct; if (!G[id]) { out.unknown.push(id); continue; } if (G[id][0] === 1 || el.dataset.teachAccept != null) continue; __T1.settle(); const s0 = __T1.song(); try { el.click(); } catch (e) {} await __T1.sleep(80); try { stopPlay(); } catch (e) {} __T1.settle(); if (__T1.song() !== s0) { out.bad.push(id); break; } } return out; }, T.G1_ACTS);
  if (!dom.n && !dom.acceptMarked) note('no element carries data-teach-act or data-teach-accept, so the on-screen sweep had nothing to press (hook 5 in HOOKS_FOR_ROLE2.md)');
  else { ok(!dom.bad.length, 'pressing each on-screen teacher control that is not an accept leaves the song unchanged' + (dom.bad.length ? ': ' + dom.bad.join(', ') + ' changed it' : ` (${dom.n} controls)`)); ok(!dom.unknown.length, 'every on-screen teacher control names a G1 action' + (dom.unknown.length ? ': ' + dom.unknown.join(', ') : '')); }
  await h.done();
})().catch(e => { console.log('FAIL teach-ownership crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
