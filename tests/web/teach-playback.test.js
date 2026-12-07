// Three rulings the lead made after Wave A, each a promise about what plays in a Teacher song (plan 4.2; invariant I6):
//   R2  a section the player inserts arrives EMPTY: no chords, no melody, no bass, no beat, no automation; one undo step; Undo is exact
//   R3  chords sound as plain root-position block chords EVERYWHERE (engine timeline, page playback, MIDI export, the chord preview),
//       for every chord quality, in every key, whatever the neighbours are, until the player picks a voicing or play style
//   R4  the energy lane changes LOUDNESS ONLY: at any energy no note is added and no drum hit is removed; loudness does follow it
// Every edit here is a direct player edit made with functions of the base branch. Needs asset C1 only (teachStart, teachOn).
// Written from the rulings by role 8.
const T = require('./_teach-harness.js');
(async () => {
  const h = await T.open('teach-playback'), { p, ok, note } = h;
  await T.need(h, ['teachStart', 'teachOn'], 'asset C1: start path, blank state');
  const st = await T.startTeacher(h);
  ok(!st.err && st.on === true, 'Teacher project started' + (st.err ? ': ' + st.err : ''));

  // ------------------------------------------------ R3: root-position blocks everywhere ------------------------------------------------
  const r3 = await p.evaluate(async () => {
    const out = { bad: [], n: 0, notes: [], ctx: [], views: [], octave: [] }; const pc = m => ((m % 12) + 12) % 12, quals = Object.keys(QUAL);
    out.quals = quals.length;
    const keys = [[0, 'ionian'], [4, 'aeolian'], [11, 'dorian'], [7, 'mixolydian']];
    for (const [key, mode] of keys) { __T1.settle(); S.key = key; S.mode = mode; invalidateViews(); __T1.settle();
      for (const q of quals) for (const off of [0, 5, 7, 10]) { const v = __T1.voicing(off + ':' + q); out.n++; if (!(v.lowOk && v.once && v.all && v.ordered && v.span < 24)) { if (out.bad.length < 12) out.bad.push(`${v.code} in key ${key}: [${v.pad}]` + (!v.lowOk ? ' root not lowest' : '') + (!v.once ? ' a note doubled' : '') + (!v.all ? ' not one note per chord tone' : '') + (v.span >= 24 ? ' spread over two octaves or more' : '')); else out.more = (out.more || 0) + 1; } }
      for (let d = 0; d < 7; d++) { let c = null; try { c = makeChord(d); } catch (e) {} if (!c || !c.pad) continue; out.n++; if (pc(Math.min(...c.pad)) !== pc(c.root) || new Set(c.pad.map(pc)).size !== c.pad.length) out.bad.push(`scale chord ${d + 1} in key ${key} ${mode}: [${c.pad}]`); }
      const sl = __T1.voicing('0:maj/4'); if (!sl.lowOk) out.bad.push(`slash chord 0:maj/4 in key ${key}: [${sl.pad}] does not put its bass note at the bottom`); const so = __T1.voicing('0:maj/2'); if (so.slashOutside && !so.lowOk) out.notes.push(`0:maj/2 in key ${key} (bass note outside the chord) is voiced [${so.pad}]`);
    }
    // sevenths switched on by the player still stack from the root
    __T1.settle(); S.key = 0; S.mode = 'ionian'; const sv = S.sevenths; S.sevenths = true; invalidateViews(); for (let d = 0; d < 7; d++) { let c = null; try { c = makeChord(d); } catch (e) {} if (c && c.pad && pc(Math.min(...c.pad)) !== pc(c.root)) out.bad.push(`with sevenths on, scale chord ${d + 1}: [${c.pad}]`); } S.sevenths = sv; invalidateViews(); __T1.settle();
    // the same chord sounds the same whatever stands next to it (no voice-leading), in every view
    const sounding = (bar) => { const B = METERS[S.meter].B, A = __T1.audibleObj(), a = bar * B, b = a + B; return { tl: A.tl.notes.filter(n => n.p === 'chords' && n.t >= a - 1e-6 && n.t < b - 1e-6).map(n => n.m).sort((x, y) => x - y), sc: A.sc.ev.filter(e => e.k === 'part' && e.p === 'chords' && e.t >= a - 1e-6 && e.t < b - 1e-6).map(e => e.m).sort((x, y) => x - y), on: A.sc.ev.filter(e => e.k === 'part' && e.p === 'chords' && e.t >= a - 1e-6 && e.t < b - 1e-6).map(e => +(e.t - a).toFixed(3)) }; };
    __T1.player.chords(['0:maj', '5:maj', '0:maj', '7:maj', '9:min', '0:maj', '2:min', '0:maj'], 0); const A1 = [0, 2, 5, 7].map(sounding);
    __T1.player.chords(['7:7', '0:maj', '10:maj', '0:maj', '8:maj', '3:maj', '0:maj', '0:maj'], 0); const A2 = [1, 3, 6, 7].map(sounding);
    const all = A1.concat(A2), first = JSON.stringify(all[0].tl); out.ctx = all.map(x => x.tl.join(' ')); out.same = all.every(x => JSON.stringify(x.tl) === first && JSON.stringify(x.sc) === first); out.cmaj = all[0].tl; out.onsets = all.every(x => x.on.every(t => Math.abs(t) < 0.02));
    // MIDI export (not the engine path) and the chord preview use the same voicing
    try { const D = dawTracks('song'), t = D.tracks.find(x => x.id === 'chords'), B = METERS[S.meter].B; out.midi = t ? t.notes.filter(n => n.t >= B - 1e-6 && n.t < 2 * B - 1e-6).map(n => n.m).sort((a, b) => a - b) : null; } catch (e) { out.midi = 'ERR ' + e.message; }
    try { ensureAudio(); const got = [], k1 = window.playPart, k2 = window.playInstr; window.playPart = (pp, m) => { if (pp === 'chords') got.push(m); else out.previewOther = (out.previewOther || 0) + 1; }; window.playInstr = (kk, m) => { got.push(m); }; try { previewChord('5:maj', 0, 1); } finally { window.playPart = k1; window.playInstr = k2; } try { sugStop(); } catch (e) {} const okSet = new Set([].concat(...['5:maj', '7:7', '0:maj', '10:maj'].map(c => chordOf(c).pad))); out.preview = got.length; out.previewOk = got.every(m => okSet.has(m) || okSet.has(m - 12) || okSet.has(m + 12)); out.previewExact = got.filter(m => !okSet.has(m)); } catch (e) { out.previewErr = String(e.message).slice(0, 120); }
    // a strummed or pedalled sound must not change how the block is played (no play style has been chosen)
    const snd = S.parts.chords.sound; out.kinds = {}; for (const s2 of ['i:nylon', 'i:piano', 'i:steel']) { __T1.settle(); S.parts.chords.sound = s2; invalidateViews(); const x = sounding(1); out.kinds[s2] = { same: JSON.stringify(x.sc) === first, on: x.on.every(t => Math.abs(t) < 0.02), kind: (() => { try { return chordPerfKind(); } catch (e) { return '?'; } })() }; } S.parts.chords.sound = snd; invalidateViews(); __T1.settle();
    out.tr = __T1.trace({ strict: true }); out.rootLow = (typeof TEACH !== 'undefined' && TEACH.rootLow) || null;
    return out; });
  ok(r3.bad.length === 0, `R3: all ${r3.n} chords tried (${r3.quals} qualities on four roots, the seven scale chords and a slash chord, in four keys and modes) are voiced as one note per chord tone, stacked upward from the root` + (r3.bad.length ? ': ' + r3.bad.slice(0, 6).join(' | ') + (r3.more ? ` | and ${r3.more} more` : '') : ''));
  r3.notes.forEach(n => note('R3: ' + n + ' (role 3 to decide; the ruling covers bass notes that belong to the chord)'));
  ok(r3.same, 'R3: C major sounds as the same notes [' + (r3.cmaj || []).join(' ') + '] in eight different surroundings, in the engine timeline and in page playback (no voice-leading)' + (r3.same ? '' : ': ' + r3.ctx.join(' | ')));
  ok(r3.onsets, 'R3: every chord starts on beat 1 of its bar');
  ok(Array.isArray(r3.midi) && JSON.stringify(r3.midi) === JSON.stringify(r3.cmaj), 'R3: the MIDI export holds the same root-position notes: ' + JSON.stringify(r3.midi));
  ok(!r3.previewErr && r3.preview > 0 && r3.previewOk && !r3.previewExact.length, 'R3: the chord preview plays root-position voicings too' + (r3.previewErr ? ': ' + r3.previewErr : ` (${r3.preview} notes` + (r3.previewExact.length ? ', not in the stored voicings: ' + r3.previewExact.join(' ') : '') + ')'));
  if (r3.previewOther) note(`R3: the app's chord preview also sounds ${r3.previewOther} note(s) on another part (a root in the bass). It is an audition and writes nothing, but it is a bass note the player did not place`);
  for (const [k, v] of Object.entries(r3.kinds)) ok(v.same && v.on, `R3: with the sound ${k} the block is still struck once, all notes together (no strum or pedal style until the player picks one; chordPerfKind = "${v.kind}")`);
  ok(r3.tr.length === 0, 'R3: everything traces' + (r3.tr.length ? ': ' + r3.tr.slice(0, 3).join(' | ') : ''));
  if (r3.rootLow) note('R3: lowest root allowed is MIDI ' + r3.rootLow + ' (role 3 chooses the octave; on Jamie\'s listening sheet)');

  // ------------------------------------------------ R2: an inserted section arrives empty ------------------------------------------------
  await p.evaluate(() => { __T1.player.chords(['0:min', '10:maj', '8:maj', '10:maj'], 0); __T1.player.melody(0); __T1.player.bass(0); __T1.player.fullBeat(0); });
  const kinds = ['intro', 'pre', 'chorus', 'bridge', 'outro'];
  for (const kind of kinds) {
    const r = await p.evaluate(async (kind) => { __T1.settle(); const s0 = __T1.song(), a0 = __T1.pitches(), u0 = __T1.undo(), d0 = projectData(); const at = S.song.sections.length; let err = null; try { secInsert(at, kind); } catch (e) { err = String(e.message).slice(0, 120); } await __T1.sleep(150); __T1.settle(); const sec = S.song.sections[at], d = projectData(), u1 = __T1.undo(); if (!sec) return { err: err || 'no section was added' }; const m = matOf(sec), s = __T1.secBeats()[at], A = __T1.audibleObj(); const inNew = A.tl.notes.filter(n => n.t >= s.a - 1e-6 && n.t < s.b - 1e-6).length + A.sc.ev.filter(e => e.t >= s.a - 1e-6 && e.t < s.b - 1e-6).length + A.dr.filter(e => e.si === at).length; const hits = Object.values((d.beats || {})[kind] || {}).reduce((n, r) => n + r.filter(Boolean).length, 0); const cnt = o => JSON.stringify(o || {}).length; const out = { err, type: sec.type, chords: m.chords.filter(c => c && !c.rest).length, notes: (m.melody || []).length, inNew, hits, bass: !!((S.bassOwn || {})[secKey(at)]), lyr: ((d.lyrics || {})[at] || '').length, auto: cnt((d.auto || {})[at]), autoNotes: (d.autoNotes || []).length - (d0.autoNotes || []).length, autoGen: cnt(d.autoGen) - cnt(d0.autoGen), trans: cnt(d.trans) - cnt(d0.trans), extra: (d.extra || []).length - (d0.extra || []).length, past: u1.n - u0.n, label: u1.top, others: __T1.pitches() === a0 || null, diff: __T1.diff(s0, __T1.song()), tr: __T1.trace({ strict: true }), on: __T1.on() }; const before = JSON.parse(a0), after = JSON.parse(__T1.pitches()); out.others = before.tl.every(x => after.tl.includes(x)) && before.dr.every(x => after.dr.includes(x)) && after.tl.length === before.tl.length; histUndo(); await __T1.sleep(120); out.undo = __T1.song() === s0; out.undoDiff = out.undo ? [] : __T1.diff(s0, __T1.song()); histRedo(); await __T1.sleep(120); __T1.settle(); out.redoEmpty = (() => { const s2 = S.song.sections[at], m2 = s2 && matOf(s2); return !!m2 && m2.chords.filter(c => c && !c.rest).length === 0 && (m2.melody || []).length === 0; })(); return out; }, kind);
    if (r.err && r.chords == null) { ok(false, `R2: the player inserts ${kind}: ${r.err}`); continue; }
    ok(r.type === kind && r.chords === 0 && r.notes === 0, `R2: an inserted ${kind} arrives empty (${r.chords} chords, ${r.notes} melody notes)`);
    ok(r.inNew === 0 && r.hits === 0 && !r.bass && r.lyr === 0, `R2: the new ${kind} is silent and holds no beat, bass or words: ` + JSON.stringify({ sounding: r.inNew, beatHits: r.hits, bass: r.bass, words: r.lyr }));
    ok(r.autoNotes <= 0 && r.autoGen <= 0 && r.trans <= 0 && r.extra === 0 && r.auto <= 2, `R2: inserting ${kind} adds no automation, mix move, transition or part` + ` (changed keys: ${r.diff.join(', ')})`);
    ok(r.others, `R2: the blocks the player already wrote sound exactly as before`);
    ok(r.past === 1, `R2: inserting ${kind} is one undo step (${r.past}: "${r.label}")`);
    ok(r.undo, `R2: Undo takes the ${kind} out and leaves exactly the earlier song` + (r.undo ? '' : ': still different in ' + r.undoDiff.join(', ')));
    ok(r.redoEmpty, `R2: Redo brings the ${kind} back, still empty`);
    ok(r.tr.length === 0 && r.on === true, `R2: everything still traces after inserting ${kind}` + (r.tr.length ? ': ' + r.tr.slice(0, 2).join(' | ') : ''));
  }
  // a second verse shares the first verse's material by the app's design; that is the player's own writing repeated, never new material
  const v2 = await p.evaluate(async () => { __T1.settle(); const mine = JSON.stringify(projectData().mats.verse); const at = S.song.sections.length; secInsert(at, 'verse'); await __T1.sleep(150); __T1.settle(); const sec = S.song.sections[at], m = matOf(sec); const d = projectData(), keys = Object.keys(d.mats).filter(k => /^verse/.test(k)); return { empty: m.chords.every(c => !c || c.rest) && !(m.melody || []).length, linked: matKey(sec) === 'verse', sameAsMine: JSON.stringify(d.mats.verse) === mine, keys, tr: __T1.trace({ strict: true }) }; });
  ok(v2.sameAsMine && (v2.empty || v2.linked), 'R2: a second verse is either empty or a linked repeat of the verse the player wrote; nothing new is composed for it (' + (v2.empty ? 'empty' : 'linked repeat') + ')');
  ok(v2.tr.length === 0, 'R2: and it traces' + (v2.tr.length ? ': ' + v2.tr.slice(0, 2).join(' | ') : ''));
  // the structure command (a whole new shape) must not write into new kinds either
  const stc = await p.evaluate(async () => { if (typeof structTo !== 'function' || typeof TEMPLATES === 'undefined') return { skip: 'structTo or TEMPLATES not found' }; const tp = TEMPLATES.find(t => t[0] !== 'random' && Array.isArray(t[2]) && t[2].some(x => x[0] === 'bridge') && t[2].some(x => x[0] === 'pre')) || TEMPLATES.find(t => t[0] !== 'random' && Array.isArray(t[2])); if (!tp) return { skip: 'no template' }; const id = tp[0]; __T1.settle(); const before = Object.keys(S.song.mats); let err = null; try { structTo(id, true); } catch (e) { err = String(e.message).slice(0, 120); } await __T1.sleep(250); __T1.settle(); const d = projectData(), fresh = Object.keys(d.mats).filter(k => !before.includes(k)); const written = fresh.filter(k => d.mats[k].prog.some(c => c && c !== 'x') || d.mats[k].melody.length); return { id, err, secs: S.song.sections.map(s => s.type).join(' '), fresh, written, on: __T1.on(), tr: __T1.trace({ strict: true }).slice(0, 3) }; });
  if (stc.skip) note('R2: structure change not checked: ' + stc.skip); else { ok(!stc.err && stc.on === true && stc.written.length === 0, `R2: changing the whole structure to the "${stc.id}" shape (${stc.secs}) writes nothing into the new kinds of section` + (stc.written.length ? ': written: ' + stc.written.join(', ') : '') + (stc.err ? ' ' + stc.err : '')); ok(stc.tr.length === 0, 'R2: and everything traces' + (stc.tr.length ? ': ' + stc.tr.join(' | ') : '')); }

  // ------------------------------------------------ R4: the energy lane is loudness only ------------------------------------------------
  // a fresh project, so R4 is judged on its own: three blocks with chords, melody, bass and a busy beat (hats on every step, open hat, crash, rim)
  const h4 = await T.open('teach-playback (energy)', { keepErrs: true }); await T.startTeacher(h4);
  const r4 = await h4.p.evaluate(async () => {
    const out = { levels: {}, bad: [], loud: {} };
    __T1.player.chords(['0:min', '10:maj', '8:maj', '10:maj'], 0); __T1.player.melody(0); __T1.player.bass(0); __T1.player.fullBeat(0);
    secInsert(1, 'chorus'); await __T1.sleep(120); __T1.settle(); __T1.player.chords(['8:maj', '10:maj', '0:min', '0:min'], 1); __T1.player.melody(1); __T1.player.bass(1); __T1.player.fullBeat(1);
    secInsert(2, 'chorus'); await __T1.sleep(120); __T1.settle(); selectSection(0); __T1.player.partsOn();
    out.secs = S.song.sections.map(s => s.type).join(' ');
    const set = (on, e) => { __T1.settle(); S.energyOn = on; S.song.sections.forEach(s => { s.energy = e; }); invalidateViews(); __T1.settle(); };
    set(false, null); const base = __T1.pitches(), B0 = JSON.parse(base); out.baseCount = { timeline: B0.tl.length, scheduler: B0.sc.length, drums: B0.dr.length };
    const cmp = (name) => { const P = JSON.parse(__T1.pitches()), o = []; ['tl', 'sc', 'dr'].forEach(k => { const x = new Set(B0[k]), y = new Set(P[k]); const add = P[k].filter(v => !x.has(v)).length, gone = B0[k].filter(v => !y.has(v)).length; if (add || gone) o.push(`${k} +${add} -${gone}`); }); out.levels[name] = o.join('; ') || 'same notes'; if (o.length) out.bad.push(name + ': ' + o.join('; ')); out.loud[name] = __T1.loudness(); };
    set(true, null); cmp('lane on, nothing drawn (the app\'s own curve)');
    for (const e of [0.02, 0.2, 0.3, 0.49, 0.6, 0.86, 0.96, 1]) { set(true, e); cmp('every block at ' + e); }
    set(true, null); S.song.sections[0].energy = 0.05; S.song.sections[2].energy = 1; invalidateViews(); __T1.settle(); cmp('first block 0.05, last block 1');
    out.lo = out.loud['every block at 0.02']; out.hi = out.loud['every block at 1']; out.tr = __T1.trace({ strict: true }).slice(0, 3); out.energyOf = S.song.sections.map((_, i) => +energyOf(i).toFixed(2));
    set(false, null); return out; });
  ok(r4.baseCount.timeline > 0 && r4.baseCount.drums > 0, 'R4: the test song has chords, melody, bass and a busy beat in three blocks (' + r4.secs + '): ' + JSON.stringify(r4.baseCount));
  ok(r4.bad.length === 0, 'R4: at every energy tried, from 0.02 to 1 and with the app\'s own curve, no note is added and no drum hit is removed' + (r4.bad.length ? ': ' + r4.bad.slice(0, 5).join(' | ') : ''));
  { const up = ['chords', 'lead', 'bass', 'drums'].filter(k => r4.lo && r4.hi && r4.hi[k] > r4.lo[k]), down = ['chords', 'lead', 'bass', 'drums'].filter(k => r4.lo && r4.hi && r4.hi[k] < r4.lo[k]);
    ok(up.length >= 1 && down.length === 0, 'R4: loudness does follow the lane: louder at 1 than at 0.02 for ' + (up.join(', ') || 'nothing') + (down.length ? '; QUIETER at full energy for ' + down.join(', ') : '') + ' (' + JSON.stringify(r4.lo) + ' to ' + JSON.stringify(r4.hi) + ')'); }
  ok(r4.tr.length === 0, 'R4: with the first block at 0.05 and the last at 1, every sounding note still traces' + (r4.tr.length ? ': ' + r4.tr.join(' | ') : ''));
  ok(!h4.errs.length, 'no page errors in the energy song ' + h4.errs.slice(0, 3).join(' | ')); await h4.b.close();
  await h.done();
})().catch(e => { console.log('FAIL teach-playback crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
