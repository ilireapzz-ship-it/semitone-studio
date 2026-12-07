// Invariant I5 (plan 4.9): shortcuts are repeatable. The same state and the same choice give identical data, and no teacher
// action draws on chance (Math.random) or on the app's pseudo-random note picker (prand).
//   1. two fresh pages whose random streams and clocks differ run the same session; the songs and the sounds must be identical
//   2. during every TEACH_ACTS action, Math.random and prand are not called
//   3. accept, undo, accept again gives byte-identical data and sound
//   4. the Teacher start itself is repeatable and never picks a real song, a groove or a seed by chance (plan 4.2)
// Needs assets C1 and C2. The static half of I5 (no Math.random or prand in the teacher modules' source) is tools/teach_static_scan.py.
const T = require('./_teach-harness.js');
const SESSION = ['brief.use-mode', 'brief.use-tempo', 'palette.drop-chord', 'builder.drop', 'stamp.bass-roots'];   // stage K accepts, in G1 order
async function session(seed, clockShift) {
  const h = await T.open('teach-determinism (run with seed ' + seed + ')', { seed, clockShift, keepErrs: true });
  await T.need(h, ['teachStart', 'teachOn', 'teachCommit', 'TEACH_ACTS'], 'assets C1 and C2');
  await h.p.evaluate(() => { __T1.wrapAll(['prand', 'styleRoll', 'groovePick', 'generate', 'freshBand', 'mulberry']); __T1.wrap('loadStyle', (st, fresh) => !!fresh); __T1.resetCalls(); });
  const st = await T.startTeacher(h);
  const out = await h.p.evaluate(async ({ SESSION, P }) => {
    const r = { steps: [], acts: {} }; const c0 = __T1.readCalls();
    r.start = { song: __T1.song(), aud: __T1.audible(), seed: S.seed, scaffold: c0.scaffold, calls: c0.calls, trips: c0.trips.slice(0, 8), rndWhere: c0.rndWhere.filter(w => !/keepSong/.test(w)).slice(0, 4) };
    const reg = __T1.acts();
    for (const id of SESSION) { if (!reg.some(a => a.id === id && a.runnable)) { r.acts[id] = { skipped: true }; continue; }
      __T1.settle(); __T1.resetCalls(); const s0 = __T1.song(); let err = null; try { await __T1.run(id, __T1.payload(id, P[id])); } catch (e) { err = String(e.message).slice(0, 160); } await __T1.sleep(60); __T1.settle();
      const c = __T1.readCalls(), s1 = __T1.song(), a1 = __T1.audible(); let again = null;
      if (s1 !== s0 && !err) { histUndo(); await __T1.sleep(50); const back = __T1.song() === s0; __T1.settle(); try { await __T1.run(id, __T1.payload(id, P[id])); } catch (e) {} await __T1.sleep(60); __T1.settle(); again = { back, song: __T1.song() === s1, aud: __T1.audible() === a1, diff: __T1.diff(s1, __T1.song()) }; }
      r.acts[id] = { err, changed: s1 !== s0, rnd: c.rndChoice, rndWhere: c.rndChoiceWhere.slice(0, 3), prand: c.calls.prand || 0, mulberry: c.calls.mulberry || 0, again };
      r.steps.push({ id, song: s1, aud: a1 }); }
    // every non-accept action as well: an audition that picks its notes by chance is not repeatable either
    r.quiet = {}; r.sched = {}; r.sound = {}; for (const a of reg.filter(a => a.accept === 0 && a.runnable)) { __T1.resetCalls(); __T1.schedOn(); try { await __T1.run(a.id, __T1.payload(a.id, P[a.id])); } catch (e) {} await __T1.sleep(250); try { stopPlay(); } catch (e) {} try { if (typeof teachAuditionStop === 'function') teachAuditionStop(); } catch (e) {} r.sched[a.id] = __T1.schedOff(); const c = __T1.readCalls(); if (c.rndChoice || c.calls.prand) r.quiet[a.id] = { chanceInChoice: c.rndChoice, prand: c.calls.prand || 0, where: c.rndChoiceWhere.slice(0, 2) }; if (c.rndSound > 0) r.sound[a.id] = c.rndSound; }
    r.final = { song: __T1.song(), aud: __T1.audible(), log: __T1.log().log.map(l => Object.assign({}, l, { t: 0 })) };
    return r; }, { SESSION, P: T.PAYLOADS });
  out.st = st; out.errs = h.errs.slice(); await h.b.close(); return out;
}
(async () => {
  const A = await session(1001, 0), B = await session(987654321, 86400000 * 3 + 12345);
  const fails = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); }; const note = m => console.log('note ' + m);
  const diff = (a, b) => { const X = JSON.parse(a), Y = JSON.parse(b), o = []; ['song', 'orch'].forEach(g => Object.keys(Object.assign({}, X[g], Y[g])).forEach(k => { if (JSON.stringify(X[g][k]) !== JSON.stringify(Y[g][k])) o.push(g + '.' + k); })); return o; };
  ok(!A.st.err && !B.st.err && A.st.on === true && B.st.on === true, 'both runs start a Teacher project' + (A.st.err ? ': ' + A.st.err : ''));
  // 4. the start
  ok(A.start.song === B.start.song, 'Start twice from the same tags, with different random streams and clocks, gives identical projects' + (A.start.song === B.start.song ? '' : ': differ in ' + diff(A.start.song, B.start.song).join(', ')));
  ok(A.start.aud === B.start.aud, 'and identical sound');
  ok(A.start.seed === B.start.seed, `the seed is fixed (${A.start.seed}, ${B.start.seed})`);
  const banned = ['styleRoll', 'groovePick', 'generate', 'loadStyle', 'freshBand'].filter(k => A.start.calls[k] || B.start.calls[k]);
  ok(!banned.length, 'the start never calls styleRoll, groovePick, generate, freshBand or loadStyle(…, true)' + (banned.length ? ': called ' + banned.join(', ') : ''));
  ok(!A.start.rndWhere.length, 'the start draws no random number outside keepSong (the id of the kept old song)' + (A.start.rndWhere.length ? ': ' + A.start.rndWhere.join(' || ') : ''));
  if (A.start.scaffold) note(`the start went through the base loader applyProject, which calls generate and overwrites the result (${A.start.scaffold} generator calls, not counted above); the identical-project checks are what guard this path`);
  // 1. the whole session
  A.steps.forEach((s, i) => { const t = B.steps[i]; ok(!!t && t.id === s.id && t.song === s.song, `after ${s.id} both runs hold the same song` + (t && t.song !== s.song ? ': differ in ' + diff(s.song, t.song).join(', ') : '')); ok(!!t && t.aud === s.aud, `after ${s.id} both runs sound the same`); });
  ok(A.steps.length >= 4, 'the session ran the stage K accept actions (' + A.steps.map(s => s.id).join(', ') + ')');
  ok(A.final.song === B.final.song && A.final.aud === B.final.aud, 'at the end the two songs and their sound are identical');
  ok(JSON.stringify(A.final.log) === JSON.stringify(B.final.log), 'and the two records match line for line (times aside)');
  // 2 and 3. per action
  for (const id of SESSION) { const a = A.acts[id] || {}; if (a.skipped) { ok(false, `${id} is registered and runnable`); continue; } if (a.err) { ok(false, `${id} ran: ${a.err}`); continue; }
    ok(a.rnd === 0, `${id} draws no random number` + (a.rnd ? ` (${a.rnd} calls): ` + a.rndWhere.join(' || ') : ''));
    ok(a.prand === 0, `${id} does not use prand` + (a.prand ? ` (${a.prand} calls)` : ''));
    if (a.again) { ok(a.again.back, `${id}: Undo returns exactly the earlier song`); ok(a.again.song && a.again.aud, `${id}: doing it again gives byte-identical data and sound` + (a.again.song ? '' : ': differs in ' + a.again.diff.join(', '))); } else note(`${id} changed nothing, so "again" was not compared`); }
  // auditions: what is handed to the sound engine must be the same notes under two different random streams. Random numbers used
  // below that point only make noise inside the sound (a pluck's burst, a reverb tail) and are reported, not failed.
  { const ids = Object.keys(A.sched), playing = ids.filter(id => A.sched[id].length), differ = ids.filter(id => JSON.stringify(A.sched[id]) !== JSON.stringify((B.sched || {})[id]));
    ok(differ.length === 0, `every non-accept action schedules exactly the same notes in both runs (${playing.length} of ${ids.length} play something: ${playing.map(id => id + ' ' + A.sched[id].length).join(', ') || 'none'})` + (differ.length ? ': differ: ' + differ.join(', ') : ''));
    if (Object.keys(A.sound).length) note('random numbers used inside the sound engine while auditioning (noise in the sound itself, not a choice of notes): ' + Object.entries(A.sound).map(([k, v]) => k + ' ' + v).join(', ')); }
  ok(Object.keys(A.quiet).length === 0, 'no audition, pop-up, router or lesson action draws on chance when deciding what to play or show' + (Object.keys(A.quiet).length ? ': ' + JSON.stringify(A.quiet).slice(0, 400) : ''));
  ok(!A.errs.length && !B.errs.length, 'no page errors ' + A.errs.concat(B.errs).slice(0, 3).join(' | '));
  console.log(fails.length ? `${fails.length} failed` : 'all passed'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL teach-determinism crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
