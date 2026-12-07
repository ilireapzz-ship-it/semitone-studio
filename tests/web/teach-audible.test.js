// Invariant I6 (plan 4.9): the AUDIBLE note list changes only by a player edit or an accepted commit, and every sounding note
// comes from stored material the player entered or accepted. No generator adds notes at playback.
// The audible list is read two ways: what the engine is sent (st_timeline) and what the page's scheduler would play.
//   1. after Start: silence.  2. after each accepted commit: every note traces; chords are sustained root-position blocks.
//   3. bass from roots: one held root per chord, stored in S.bassOwn, and it sounds exactly as stored.
//   4. no non-accept action, redraw, wait, play or stop changes the audible list.
//   5. scope: a drop into "only this" block leaves a linked block's sound alone.
//   6. the energy lane, dragged to the top by the player, changes loudness at most: it adds and removes no notes.
//   7. save, open in a fresh page: same sound.
// Needs assets C1, C2 and the stage K tools (C5 drop, C7 bass from roots). Written from the spec by role 8 before they existed.
const T = require('./_teach-harness.js');
(async () => {
  const h = await T.open('teach-audible'), { p, ok, note } = h;
  await T.need(h, ['teachStart', 'teachOn', 'teachCommit', 'TEACH_ACTS'], 'assets C1 and C2 (and C5, C7 for the drop and the bass stamp)');
  const st = await T.startTeacher(h);
  ok(!st.err && st.on === true, 'Teacher project started' + (st.err ? ': ' + st.err : ''));
  const reg = await p.evaluate(() => __T1.acts()), can = id => reg.some(a => a.id === id && a.runnable);
  const c0 = await p.evaluate(() => __T1.counts());
  ok(Object.keys(c0).length === 0, '1. after Start nothing sounds: ' + JSON.stringify(c0));

  // 2. accepted commits, one at a time
  const step = async (id, strict) => p.evaluate(async ({ id, pay, strict }) => { __T1.settle(); const a0 = __T1.audible(); let err = null; try { await __T1.run(id, __T1.payload(id, pay)); } catch (e) { err = String(e.message).slice(0, 160); } await __T1.sleep(80); __T1.settle(); const a1 = __T1.audible(); return { err, changed: a0 !== a1, c: __T1.counts(), tr: __T1.trace({ strict }), bars: S.song.sections[0].bars, twice: __T1.audible() === a1 }; }, { id, pay: T.PAYLOADS[id], strict });
  if (can('brief.use-mode')) { const r = await step('brief.use-mode', true); ok(!r.err && Object.keys(r.c).length === 0, '2. choosing a mode on the Brief adds no sound: ' + JSON.stringify(r.c) + (r.err ? ' ' + r.err : '')); } else ok(false, 'brief.use-mode is registered and runnable');
  if (can('palette.drop-chord')) { const r = await step('palette.drop-chord', true); ok(!r.err && r.c['scheduler:part:chords'] === 3 && r.c['timeline:chords'] === 3 && Object.keys(r.c).every(k => /chords$/.test(k)), '2. one chord dropped from the palette: three notes, nothing else: ' + JSON.stringify(r.c) + (r.err ? ' ' + r.err : '')); ok(r.tr.length === 0, '   it is a sustained root-position block that traces to the stored chord' + (r.tr.length ? ': ' + r.tr.slice(0, 4).join(' | ') : '')); } else ok(false, 'palette.drop-chord is registered and runnable');
  if (can('builder.drop')) { const r = await step('builder.drop', true); ok(!r.err && r.c['scheduler:part:chords'] === r.bars * 3 && Object.keys(r.c).every(k => /chords$/.test(k)), `2. the Aeolian shuttle dropped into the block tiles to ${r.bars} bars: ${r.bars * 3} chord notes and nothing else: ` + JSON.stringify(r.c) + (r.err ? ' ' + r.err : '')); ok(r.tr.length === 0, '   every chord is a sustained root-position block' + (r.tr.length ? ': ' + r.tr.slice(0, 4).join(' | ') : '')); ok(r.twice, '   asked twice, the audible list is the same');
    const prog = await p.evaluate(() => matOf(S.song.sections[0]).chords.map(c => String(codeOf(c)))); ok(prog.join() === ['0:min', '10:maj', '8:maj', '10:maj', '0:min', '10:maj', '8:maj', '10:maj'].join(), '   the stored chords are the registry progression, tiled, and nothing invented: ' + prog.join(' ')); } else ok(false, 'builder.drop is registered and runnable');

  // 3. bass from roots
  if (can('stamp.bass-roots')) { const r = await step('stamp.bass-roots', true); const b = await p.evaluate(() => { const B = METERS[S.meter].B, own = (S.bassOwn || {})[secKey(0)] || [], v = sectionView(0), pc = m => ((m % 12) + 12) % 12; return { n: own.length, bars: S.song.sections[0].bars, roots: own.every(n => { const bar = Math.floor(n.start / B + 1e-6), c = v.chords[bar]; return c && pc(n.m) === pc(c.root) && Math.abs(n.start - bar * B) < 1e-6; }), held: own.every(n => n.dur >= B - 0.26), keys: Object.keys(S.bassOwn || {}) }; });
    ok(!r.err && r.changed, '3. bass from roots is an accepted commit and changes what sounds' + (r.err ? ': ' + r.err : ''));
    ok(b.n === b.bars && b.roots && b.held, `   it writes one held root per chord into S.bassOwn (${b.n} notes for ${b.bars} bars)`);
    ok(r.c['scheduler:part:bass'] === b.n && r.c['timeline:bass'] === b.n, '   and exactly those notes sound: ' + JSON.stringify(r.c));
    ok(r.tr.length === 0, '   every bass note traces to a stored note' + (r.tr.length ? ': ' + r.tr.slice(0, 4).join(' | ') : ''));
    const ed = await p.evaluate(() => { __T1.settle(); const own = S.bassOwn[secKey(0)]; own[0].m += 12; invalidateViews(); __T1.settle(); const tr = __T1.trace({ strict: true }); const hit = __T1.scheduler().ev.some(e => e.k === 'part' && e.p === 'bass' && e.m === own[0].m && e.t === 0); return { tr, hit }; });
    ok(ed.hit && ed.tr.length === 0, '   the stamped bass is ordinary stored notes: the player moves one up an octave and that is what sounds'); } else ok(false, 'stamp.bass-roots is registered and runnable');

  // 4. nothing but an edit or an accepted commit changes the audible list
  await p.evaluate(() => { __T1.player.melody(0); });
  const quiet = reg.filter(a => a.accept === 0 && a.runnable);
  const q = await p.evaluate(async ({ ids, P }) => { const bad = []; for (const id of ids) { __T1.settle(); try { stopPlay(); } catch (e) {} const a0 = __T1.audible(); try { await __T1.run(id, __T1.payload(id, P[id])); } catch (e) {} await __T1.sleep(300); try { stopPlay(); } catch (e) {} __T1.settle(); if (__T1.audible() !== a0) bad.push(id); } const a0 = __T1.audible(); renderAll(); try { sessGather(); coachMeasure(); } catch (e) {} await __T1.sleep(2200); play('song'); await __T1.sleep(500); stopPlay(); __T1.settle(); return { bad, idle: __T1.audible() === a0, tr: __T1.trace({ strict: true }) }; }, { ids: quiet.map(a => a.id), P: T.PAYLOADS });
  ok(q.bad.length === 0, `4. none of the ${quiet.length} non-accept actions changes the audible list` + (q.bad.length ? ': changed by ' + q.bad.join(', ') : ''));
  ok(q.idle, '   nor do redraws, the Session feed, the coach, waiting, or play and stop');
  ok(q.tr.length === 0, '   and with a melody the player wrote, everything still traces' + (q.tr.length ? ': ' + q.tr.slice(0, 4).join(' | ') : ''));

  // 5. scope of a drop: "only this" must not sound in a linked block
  const sc = await p.evaluate(async ({ P }) => { if (typeof secDup !== 'function' || !__T1.acts().some(a => a.id === 'builder.drop' && a.runnable)) return { skip: 'secDup or builder.drop not available' }; __T1.settle(); secDup(0); await __T1.sleep(120); __T1.settle(); if (S.song.sections.length < 2) return { skip: 'the player could not duplicate the block' }; const B = METERS[S.meter].B, s = __T1.secBeats()[1], other = () => JSON.stringify(__T1.timeline().notes.filter(n => n.t >= s.a - 1e-6 && n.t < s.b - 1e-6).map(n => [n.p, n.t, n.m])); const o0 = other(); selectSection(0); let err = null; try { await __T1.run('builder.drop', Object.assign({}, __T1.payload('builder.drop', P['builder.drop']), { si: 0, schema: 'plagal-vamp', scope: 'only-this' })); } catch (e) { err = String(e.message).slice(0, 160); } await __T1.sleep(80); __T1.settle(); const o1 = other(), first = matOf(S.song.sections[0]).chords.map(c => String(codeOf(c))).slice(0, 2).join(); return { err, same: o0 === o1, first, tr: __T1.trace({ strict: true }) }; }, { P: T.PAYLOADS });
  if (sc.skip) note('5. scope check skipped: ' + sc.skip); else { ok(!sc.err && sc.first === '0:maj,5:maj', '5. the player duplicates the block, then drops the Plagal vamp into the first with scope "only this": the first block changes' + (sc.err ? ': ' + sc.err : ' (' + sc.first + ')')); ok(sc.same, '   and the second block sounds exactly as before'); ok(sc.tr.length === 0, '   everything still traces' + (sc.tr.length ? ': ' + sc.tr.slice(0, 3).join(' | ') : '')); }

  // 6. the energy lane is a loudness control, not a note generator
  const en = await p.evaluate(async () => { __T1.player.beat(0); __T1.settle(); const p0 = __T1.pitches(); S.energyOn = true; S.song.sections.forEach(s => { s.energy = 1; }); invalidateViews(); __T1.settle(); const hi = __T1.pitches(); S.song.sections.forEach(s => { s.energy = 0.05; }); invalidateViews(); __T1.settle(); const lo = __T1.pitches(); const d = (a, b) => { const A = JSON.parse(a), Bq = JSON.parse(b), o = []; ['tl', 'sc', 'dr'].forEach(k => { const x = new Set(A[k]), y = new Set(Bq[k]); const add = Bq[k].filter(v => !x.has(v)).length, gone = A[k].filter(v => !y.has(v)).length; if (add || gone) o.push(`${k}: +${add} -${gone}`); }); return o; }; return { hi: d(p0, hi), lo: d(p0, lo) }; });
  ok(en.hi.length === 0, '6. the player drags every block to full energy: no note is added or removed' + (en.hi.length ? ' (' + en.hi.join('; ') + ': the energy lane doubles notes at playback)' : ''));
  ok(en.lo.length === 0, '   and to the lowest energy: no note is added or removed' + (en.lo.length ? ' (' + en.lo.join('; ') + ': the energy lane thins or drops notes at playback)' : ''));

  // 7. save and open again
  const saved = await p.evaluate(() => { S.song.sections.forEach(s => { s.energy = null; }); S.energyOn = false; invalidateViews(); __T1.settle(); return { json: songStateJSON(), aud: __T1.audible() }; });
  const h2 = await T.open('teach-audible (reopened)', { keepErrs: true });
  const re = await h2.p.evaluate(async ({ json }) => { const okk = nativeRestore(json, 'file'); await __T1.sleep(300); return { okk, on: __T1.on(), aud: __T1.audible(), tr: __T1.trace({ strict: true }) }; }, saved);
  ok(re.okk && re.on === true && re.aud === saved.aud, '7. saved and opened in a fresh page: still a Teacher project, and it sounds exactly the same');
  ok(re.tr.length === 0, '   and still traces' + (re.tr.length ? ': ' + re.tr.slice(0, 3).join(' | ') : '')); ok(!h2.errs.length, 'no page errors on reopen ' + h2.errs.slice(0, 3).join(' | ')); await h2.b.close();
  await h.done();
})().catch(e => { console.log('FAIL teach-audible crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
