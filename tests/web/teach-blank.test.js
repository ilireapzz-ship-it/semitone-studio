// Teacher blank state (plan 4.2, 4.9 I6; rulings R2, R5, R7; G1 revision 3, 1.7 and section 3): after a Teacher start and one chord the player places, nothing plays
// except what the player placed. No bass, no drums, no fills, no transitions, no articulation, no added octaves; chords are sustained
// root-position blocks; the same holds after the player switches every part on, after time passes, and after playing and stopping.
// Needs only teachStart and teachOn (asset C1). Every edit in this file is a DIRECT PLAYER EDIT made with functions of the base branch.
// Written from the spec by role 8 before the feature existed: it fails with a plain message until C1 lands.
const T = require('./_teach-harness.js');
(async () => {
  const h = await T.open('teach-blank'), { p, ok, note } = h;
  await T.need(h, ['teachStart', 'teachOn'], 'asset C1: mode shell, start path, blank state');
  const st = await T.startTeacher(h);
  ok(!st.err, 'a Teacher project starts from the tags ' + JSON.stringify(T.START_PICK) + (st.err ? ': ' + st.err : ' (' + st.via.join(', ') + ')'));
  ok(st.on === true, 'teachOn() is true in the new project');
  ok(st.teach && st.teach.on === true && Array.isArray(st.teach.cards), 'S.teach is on and names its cards (G1 section 2): ' + JSON.stringify(st.teach));
  { const t = st.teach || {}, miss = T.TEACH_KEYS.filter(k => !(k in t)), extra = Object.keys(t).filter(k => !T.TEACH_KEYS.includes(k)), ch = t.chosen || {};
    ok(!miss.length && !extra.length, 'S.teach has exactly the keys G1 revision 3 freezes (ruling R5)' + (miss.length ? ': missing ' + miss.join(', ') : '') + (extra.length ? ': not in G1: ' + extra.join(', ') : ''));
    ok(t.layout === true, 'the planner commit set S.teach.layout');
    ok(['tempo', 'mode', 'key', 'metre'].every(k => ch[k] === false), 'nothing is marked as chosen yet: tempo, mode, key and metre all read "not chosen yet": ' + JSON.stringify(ch));
    ok(JSON.stringify(t.endings) === '{}' && Array.isArray(t.noWords) && !t.noWords.length && Array.isArray(t.staysBare) && !t.staysBare.length && t.staysLevel === false && Array.isArray(t.jobSet), 'no ending answered, nothing marked as wordless, bare or level: ' + JSON.stringify({ endings: t.endings, noWords: t.noWords, staysBare: t.staysBare, staysLevel: t.staysLevel, jobSet: t.jobSet })); }
  ok(st.teach && Array.isArray(st.teach.cards) && st.teach.cards[0] === 'hazy-slow', 'the lana-uv tag maps to the Hazy and slow card first (G1 1.4 byProfile): ' + JSON.stringify(st.teach && st.teach.cards));
  ok(st.sections.length >= 1, 'there is at least one block (plan 4.2)');
  ok(st.sections.length === 1 && st.sections[0][0] === 'verse' && st.sections[0][1] === 8, 'stage K planner: one empty 8-bar verse (G1 section 3): ' + JSON.stringify(st.sections));

  // 1. the fields plan 4.2 lists, read from the saved song
  const f = await p.evaluate(() => { const d = projectData(); return { key: d.key, mode: d.mode, bpm: d.bpm, meter: d.meter, fill: d.fill, smartArt: d.smartArt, smart: d.smart, transOn: d.transOn, lift: d.lift, comp: d.comp, energyOn: d.energyOn, perf: d.perf, seed: d.seed, teach: d.teach || null, bassOwn: JSON.stringify(d.bassOwn || {}), tags: d.tags, refSong: d.refSong || null, mats: Object.values(d.mats).map(m => ({ chords: m.prog.filter(c => c !== 'x' && c != null && c !== '').length, notes: m.melody.length })), beats: Object.values(d.beats || {}).reduce((n, P) => n + Object.values(P).reduce((a, r) => a + r.filter(Boolean).length, 0), 0), extra: (d.extra || []).length, lyrics: Object.values(d.lyrics || {}).join('').length, human: perfOn('human') }; });
  ok(f.key === 0 && f.mode === 'ionian' && f.bpm === 100 && f.meter === '4/4', 'key, mode, tempo and metre are the neutral defaults C, ionian, 100, 4/4 (G1 1.7): ' + JSON.stringify([f.key, f.mode, f.bpm, f.meter]));
  ok(f.fill === false && f.smartArt === false && f.smart === false && f.transOn === false, 'auto fills, smart articulation, smart mix and auto transitions are off: ' + JSON.stringify({ fill: f.fill, smartArt: f.smartArt, smart: f.smart, transOn: f.transOn }));
  ok(!f.lift, 'lift is 0'); ok(f.comp === 'sustain', 'chords play as sustained blocks (comp: ' + f.comp + ')');
  ok(!f.human, 'humanize is off (Jamie, decision 3; ruling R7): S.perf = ' + JSON.stringify(f.perf));
  ok(!(f.perf || {}).vary, '"vary repeats" is off (plan 4.2)');
  ok(f.teach && f.teach.on === true, 'Teacher mode is saved with the song (projectData().teach)');
  ok(!f.refSong, 'no reference song was picked (ruling 14: never start from one track)');
  ok(JSON.stringify(f.tags) === JSON.stringify(T.START_PICK), "the player's tags are kept as reference tags: " + JSON.stringify(f.tags));
  ok(f.mats.every(m => m.chords === 0 && m.notes === 0) && f.bassOwn === '{}' && f.beats === 0 && f.extra === 0 && f.lyrics === 0, 'the project holds no chords, notes, bass, beat, added parts or words: ' + JSON.stringify({ mats: f.mats, bassOwn: f.bassOwn, beats: f.beats, extra: f.extra, lyrics: f.lyrics }));
  ok(!/fill in/i.test(await p.evaluate(() => { const t = document.querySelector('#toast'); return t && !t.hidden ? t.textContent : ''; })), 'the start message does not promise Fill in (plan 4.8)');

  // 2. empty project: press play, hear nothing
  const c0 = await p.evaluate(() => __T1.counts());
  ok(Object.keys(c0).length === 0, 'an empty Teacher project is silent in both the engine timeline and the scheduler: ' + JSON.stringify(c0));

  // 3. the player places ONE chord in bar 1
  await p.evaluate(() => __T1.player.chord(0, '0:maj', 0));
  const one = await p.evaluate(() => ({ c: __T1.counts(), tr: __T1.trace({ strict: true }), sc: __T1.scheduler().ev, tl: __T1.timeline().notes, key: S.key }));
  const want = [60, 64, 67].map(m => m % 12).sort().join();
  ok(one.c['timeline:chords'] === 3 && one.c['scheduler:part:chords'] === 3, 'one C major chord gives exactly three sounding notes: ' + JSON.stringify(one.c));
  ok(Object.keys(one.c).every(k => /chords$/.test(k)), 'and nothing else sounds: no bass, drums, melody, layers, transitions, bends or stray sources: ' + JSON.stringify(one.c));
  ok(one.sc.map(e => e.m % 12).sort().join() === want && one.tl.map(e => e.m % 12).sort().join() === want, 'the three notes are C, E and G');
  ok(Math.min(...one.sc.map(e => e.m)) % 12 === 0 && Math.min(...one.tl.map(e => e.m)) % 12 === 0, 'with C at the bottom (root position): ' + JSON.stringify(one.sc.map(e => e.m)));
  ok(one.sc.every(e => e.t === 0) && one.tl.every(e => e.t === 0), 'all three start on beat 1 of bar 1');
  ok(one.sc.every(e => e.d >= 3) && one.tl.every(e => e.d >= 3), 'and are held for the bar (sustained block): ' + JSON.stringify(one.sc.map(e => e.d)));
  ok(one.tr.length === 0, 'every sounding note traces to the stored chord' + (one.tr.length ? ': ' + one.tr.slice(0, 4).join(' | ') : ''));

  // 4. the player switches every part on (a mute is not a choice of notes): still only the chord
  await p.evaluate(() => __T1.player.partsOn());
  const on = await p.evaluate(() => ({ c: __T1.counts(), tr: __T1.trace({ strict: true }) }));
  ok(Object.keys(on.c).every(k => /chords$/.test(k)) && on.c['scheduler:part:chords'] === 3, 'with all four parts switched on by the player, still only the chord sounds (no generator waits behind a mute): ' + JSON.stringify(on.c));
  ok(on.tr.length === 0, 'and it still traces' + (on.tr.length ? ': ' + on.tr.slice(0, 4).join(' | ') : ''));

  // 5. the player fills the block with four chords, one per bar
  await p.evaluate(() => __T1.player.chords(['0:min', '10:maj', '8:maj', '10:maj'], 0));
  const four = await p.evaluate(() => ({ c: __T1.counts(), tr: __T1.trace({ strict: true }), bars: S.song.sections[0].bars }));
  ok(four.c['scheduler:part:chords'] === four.bars * 3 && four.c['timeline:chords'] === four.bars * 3, `a chord in each of ${four.bars} bars gives ${four.bars * 3} notes, three per bar: ` + JSON.stringify(four.c));
  ok(Object.keys(four.c).every(k => /chords$/.test(k)), 'still no bass, drums, fills or transitions: ' + JSON.stringify(four.c));
  ok(four.tr.length === 0, 'every chord is a root-position block that traces to its stored code' + (four.tr.length ? ': ' + four.tr.slice(0, 5).join(' | ') : ''));

  // 6. the player writes a melody: it sounds exactly as written
  const nMel = await p.evaluate(() => __T1.player.melody(0));
  const mel = await p.evaluate(() => ({ c: __T1.counts(), tr: __T1.trace({ strict: true }) }));
  ok(mel.c['scheduler:part:lead'] === nMel && mel.c['timeline:lead'] === nMel, `${nMel} melody notes written, ${nMel} sound (no grace notes, no octave doubles): ` + JSON.stringify(mel.c));
  ok(!mel.c['timeline:bends'] && !mel.c['timeline:bass'] && !mel.c['scheduler:part:bass'], 'no pitch bends and still no bass');
  ok(mel.tr.length === 0, 'the melody plays as written: same notes, same places, even strength' + (mel.tr.length ? ': ' + mel.tr.slice(0, 5).join(' | ') : ''));

  // 7. the player puts a kick and a snare in the step grid: only those hits sound, on the grid, with no fill in the last bar
  await p.evaluate(() => __T1.player.beat(0));
  const dr = await p.evaluate(() => ({ c: __T1.counts(), tr: __T1.trace({ strict: true }), bars: S.song.sections[0].bars, last: __T1.drums().filter(e => e.b === S.song.sections[0].bars - 1).length }));
  ok(dr.c['drumPerf:hits'] === dr.bars * 4 && dr.last === 4, `four hits a bar were placed; ${dr.bars * 4} sound and the last bar has four, not a fill: ` + JSON.stringify({ hits: dr.c['drumPerf:hits'], lastBar: dr.last }));
  ok(dr.tr.length === 0, 'every drum hit is a stored step, on the grid' + (dr.tr.length ? ': ' + dr.tr.slice(0, 5).join(' | ') : ''));
  ok(!dr.c['timeline:transitions'] && !dr.c['scheduler:noise:fx'] && !dr.c['scheduler:rawSources'], 'no transition effects appeared with the beat');

  // 7b. the player adds a block with the app's own Insert a section: it must arrive EMPTY. (In the base branch secInsert writes
  //     chords and a melody into a new section type; in Teacher mode that would be the app composing.)
  const add = await p.evaluate(async () => { const c0 = __T1.pitches(); const r = __T1.player.addSection(1, 'chorus'); await __T1.sleep(150); __T1.settle(); const sec = S.song.sections[1], m = sec && matOf(sec), B = METERS[S.meter].B, s = __T1.secBeats()[1], A = __T1.audibleObj(); const inNew = s ? A.tl.notes.filter(n => n.t >= s.a - 1e-6 && n.t < s.b - 1e-6).length + A.sc.ev.filter(e => e.t >= s.a - 1e-6 && e.t < s.b - 1e-6).length : -1; const d = projectData(); return { r, n: S.song.sections.length, chords: m ? m.chords.filter(c => c && !c.rest).length : -1, notes: m ? (m.melody || []).length : -1, inNew, tr: __T1.trace({ strict: true }), on: __T1.on(), autoNotes: (d.autoNotes || []).length, energy: d.energy }; });
  ok(add.n === 2 && add.on === true, 'the player inserts a chorus block after the verse (' + add.n + ' blocks)');
  ok(add.chords === 0 && add.notes === 0, `the new block arrives empty: ${add.chords} chords and ${add.notes} melody notes were written into it`);
  ok(add.inNew === 0, 'and it is silent (' + add.inNew + ' sounding events in the new block)');
  ok(add.tr.length === 0, 'everything still traces' + (add.tr.length ? ': ' + add.tr.slice(0, 3).join(' | ') : ''));

  // 8. nothing changes by itself: screen redraws, the Session feed, the coach, time passing, play and stop
  const idle = await p.evaluate(async () => { __T1.settle(); const s0 = __T1.song(), a0 = __T1.audible(), u0 = __T1.undo(); renderAll(); try { sessGather(); } catch (e) {} try { coachMeasure(); } catch (e) {} try { if (typeof sessRender === 'function') sessRender(); } catch (e) {} await __T1.sleep(2600); play('song'); await __T1.sleep(500); stopPlay(); await __T1.sleep(200); play('section'); await __T1.sleep(300); stopPlay(); __T1.settle(); const s1 = __T1.song(), a1 = __T1.audible(), u1 = __T1.undo(); return { song: s0 === s1, diff: s0 === s1 ? [] : __T1.diff(s0, s1), aud: a0 === a1, again: __T1.audible() === a1, undo: u0.n === u1.n }; });
  ok(idle.song, 'redraws, the Session feed, the coach, three seconds of waiting, and play and stop leave the song unchanged' + (idle.song ? '' : ': changed ' + idle.diff.join(', ')));
  ok(idle.aud, 'and leave the audible list unchanged'); ok(idle.again, 'asking twice gives the same audible list (nothing is drawn by chance at playback)'); ok(idle.undo, 'and add no undo step');

  // 9. save and open again in a fresh page: same sound, still a Teacher project (no setting falls back to "on" when loaded)
  const saved = await p.evaluate(() => ({ json: songStateJSON(), aud: __T1.audible(), song: __T1.song() }));
  const h2 = await T.open('teach-blank (reopened)', { keepErrs: true });
  const re = await h2.p.evaluate(async ({ json }) => { const okk = nativeRestore(json, 'file'); await __T1.sleep(300); return { okk, on: __T1.on(), aud: __T1.audible(), song: __T1.song(), tr: __T1.trace({ strict: true }) }; }, saved);
  ok(re.okk && re.on === true, 'the saved song opens again as a Teacher project');
  ok(re.aud === saved.aud, 'and sounds exactly the same after save and open');
  ok(re.tr.length === 0, 'and still traces' + (re.tr.length ? ': ' + re.tr.slice(0, 4).join(' | ') : ''));
  ok(!h2.errs.length, 'no page errors on reopen ' + h2.errs.slice(0, 3).join(' | ')); await h2.b.close();
  await h.done();
})().catch(e => { console.log('FAIL teach-blank crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
