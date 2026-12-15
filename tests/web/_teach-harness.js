// Shared harness for the Teacher-mode ownership tests (teach-*.test.js). Not a test: the suite runner only picks up *.test.js.
// Written by role 8 (Ownership and Licence Verifier) FROM THE SPEC (MASTER_PLAN 4.2, 4.8, 4.9, section 9; G1_REGISTRY 1.6 and 2),
// before the features existed. It reads only names frozen in G1 (teachStart, teachCommit, teachOn, TEACH_ACTS, S.teach,
// songStateJSON().teach.log) plus functions that are already in the base branch (projectData, orchData, engTracks, scheduleBar...).
// Where the spec leaves a shape open, the harness accepts more than one form and HOOKS_FOR_ROLE2.md says which.
//
// Two views of "the audible list" (plan 4.9: "the notes the scheduler or st_timeline would play"):
//   timeline  = engTracks('song') + nativeTrans() + pitch-bend events: what the desktop engine is sent
//   scheduler = every playPart / playInstr / drumHit / fxNoise / playSample call scheduleBar makes over the whole song,
//               plus any oscillator or buffer source created on the side
// Both must be explainable by stored material the player entered or accepted (I6).
const path = require('path');
const HTML = process.env.SEMITONE_HTML || path.resolve(__dirname, '../../web/semitone-studio.html');

// G1 1.6, REVISION 3 (7 Dec 2026): id -> [accept, stage]. A registry entry that disagrees with this table fails teach-ownership.
// Revision 3: write.answer-ending and flow.mark-skip are accepts (they change S.teach, which is in the saved song); planner.commit
// sets S.teach.layout and is always one undo step and one record line.
// Revision 4 (14 Dec 2026, Jamie's request "build it with me", against plan 4.8): three accepts for the teacher building a layer
// (build.step, also a refit), leaving a layer to the player (build.clear) and the way of working (build.mode); S.teach gains `build`.
const G1_REV = 4;
const G1_ACTS = {"start.begin":[1,"K"],"planner.commit":[1,"K"],"brief.use-tempo":[1,"K"],"brief.use-mode":[1,"K"],"brief.use-metre":[1,"1"],"brief.use-key":[1,"1"],"palette.drop-chord":[1,"K"],"builder.drop":[1,"K"],"stamp.bass-roots":[1,"K"],"swap.apply":[1,"1"],"structure.set-role":[1,"1"],"structure.own-section":[1,"1"],"voicing.apply":[1,"2"],"stamp.play-style":[1,"2"],"stamp.rhythm":[1,"2"],"motif.apply":[1,"2"],"fit.pick-chord":[1,"2"],"flow.first-run":[0,"K"],"flow.what-next":[0,"K"],"flow.ask-teacher":[0,"K"],"flow.enter-step":[0,"K"],"pop.show":[0,"K"],"pop.show-me":[0,"K"],"pop.why":[0,"K"],"pop.not-now":[0,"K"],"pop.stop-topic":[0,"1"],"route.go":[0,"K"],"route.back":[0,"K"],"brief.open":[0,"K"],"brief.audition":[0,"K"],"palette.audition":[0,"K"],"builder.slot-edit":[0,"K"],"builder.audition":[0,"K"],"write.answer-ending":[1,"1"],"flow.mark-skip":[1,"1"],"lesson.open":[0,"K"],"lesson.hear":[0,"K"],"lesson.done":[0,"K"],"build.step":[1,"K"],"build.clear":[1,"K"],"build.mode":[1,"K"]};
// S.teach as G1 revision 3 freezes it (ruling R5): everything but the record and the snoozes lives in the saved song.
const TEACH_KEYS = ['on', 'v', 'cards', 'layout', 'chosen', 'endings', 'noWords', 'jobSet', 'staysBare', 'staysLevel', 'build'];

// Payloads the tests send when a registry entry has no demo() of its own. G1 freezes the ids, not the payloads, so these are
// role 8's proposal (HOOKS_FOR_ROLE2.md, hook 3). They only use ids that G1 lists for stage K.
const PAYLOADS = {
  'start.begin':        { pick: ['artist:Lana Del Rey', 'lana:lana-uv'], choices: {} },
  'planner.commit':     { form: 'one-block' },
  'brief.use-tempo':    { bpm: 72 },
  'brief.use-mode':     { mode: 'aeolian' },
  'brief.use-metre':    { meter: '4/4' },
  'brief.use-key':      { key: 9 },
  'palette.drop-chord': { si: 0, bar: 0, code: '0:min' },
  'builder.drop':       { si: 0, schema: 'aeolian-shuttle', scope: 'only-this' },
  'stamp.bass-roots':   { si: 0 },
  'write.answer-ending': { si: 0, ending: 'open' },
  'flow.mark-skip':     { si: 0, what: 'noWords' },
  'flow.first-run':     {}, 'flow.what-next': {}, 'flow.ask-teacher': { si: 0 }, 'flow.enter-step': { step: 'write.chords', si: 0 },
  'pop.show':           { rule: 'schema-recognised', si: 0 }, 'pop.show-me': { rule: 'schema-recognised', si: 0 },
  'pop.why':            { rule: 'schema-recognised', si: 0 }, 'pop.not-now': { rule: 'schema-recognised', si: 0 },
  'pop.stop-topic':     { rule: 'schema-recognised' },
  'route.go':           { tool: 'chords', si: 0 }, 'route.back': {},
  'brief.open':         {}, 'brief.audition': { schema: 'aeolian-shuttle' },
  'palette.audition':   { si: 0, bar: 0, code: '10:maj' },
  'builder.slot-edit':  { slot: 0, code: '5:maj' }, 'builder.audition': { schema: 'dorian-shuttle' },
  'build.step':         { step: 'shape' }, 'build.clear': { step: 'drums' }, 'build.mode': { on: true },
  'lesson.open':        { id: 'endings' }, 'lesson.hear': { id: 'endings', step: 0 }, 'lesson.done': { id: 'endings' },
};
const START_PICK = PAYLOADS['start.begin'].pick;

// ------------------------------------------------------------------ page side ------------------------------------------------------------------
// Runs inside the page before its own scripts (addInitScript). Everything hangs off window.__T1 and touches page globals only when called.
function kit(opt) {
  const T = (window.__T1 = { opt: opt || {}, calls: {}, trips: [], rnd: { n: 0, stacks: [] }, restoring: 0 });
  try { Error.stackTraceLimit = 60; } catch (e) {}
  // --- randomness: count every Math.random call and remember who asked. With opt.seed the stream is replaced by a seeded one,
  //     so two pages with different seeds expose anything that depends on chance.
  (function () {
    const R0 = Math.random; let s = (T.opt.seed >>> 0) || 0;
    const seeded = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    Math.random = function () { T.rnd.n++; const raw = String(new Error().stack || ''); if (T.SOUND && T.SOUND.test(raw)) { T.rnd.sound = (T.rnd.sound || 0) + 1; } else { T.rnd.choice = (T.rnd.choice || 0) + 1; if (T.rnd.stacks.length < 60) T.rnd.stacks.push(raw.split('\n').slice(2, 7).map(x => x.trim().replace(/\(?file:[^)]*html/, '').replace(/^at /, '')).join(' < ')); } return T.opt.seed ? seeded() : R0(); };
    if (T.opt.clockShift) { const D0 = Date.now.bind(Date); Date.now = () => D0() + T.opt.clockShift; }
  })();
  const defd = n => { try { return (0, eval)('typeof ' + n) !== 'undefined'; } catch (e) { return false; } };
  const get = n => { try { return (0, eval)(n); } catch (e) { return undefined; } };
  T.has = () => ({ teachStart: typeof get('teachStart') === 'function', teachCommit: typeof get('teachCommit') === 'function', teachOn: typeof get('teachOn') === 'function', TEACH_ACTS: defd('TEACH_ACTS') && !!get('TEACH_ACTS'), teachAct: typeof get('teachAct') === 'function' });
  T.on = () => { try { return !!teachOn(); } catch (e) { return null; } };
  // --- the action registry, in whichever of the two shapes role 2 chose: an array of {id,...} or an object keyed by id
  T.entries = () => { const R = get('TEACH_ACTS'); if (!R) return []; const L = Array.isArray(R) ? R : Object.entries(R).map(([id, e]) => Object.assign({ id }, typeof e === 'object' && e ? e : { accept: !!e })); return L.filter(e => e && e.id); };
  T.acts = () => T.entries().map(e => ({ id: e.id, accept: e.accept === true ? 1 : e.accept === false ? 0 : -1, stage: e.stage == null ? null : String(e.stage), runnable: typeof e.run === 'function' || (typeof get('teachAct') === 'function' && !get('TEACH_ACTS')), built: typeof e.run === 'function', demo: typeof e.demo === 'function' }));
  T.payload = (id, fallback) => { const e = T.entries().find(x => x.id === id); if (e && typeof e.demo === 'function') { try { const d = e.demo(); if (d !== undefined) return d; } catch (err) {} } return fallback; };
  T.run = async (id, payload) => { const e = T.entries().find(x => x.id === id); if (e && typeof e.run === 'function') return await e.run(payload); const f = get('teachAct'); if (typeof f === 'function') return await f(id, payload); throw new Error('T1: no way to run "' + id + '": the registry entry has no run(payload) and there is no teachAct(id, payload)'); };
  // --- the song (plan 4.9: projectData() plus orchData()). Left out: exactly the keys the app's own undo comparison leaves out
  //     (histCapture in the base): `sel` (which block is selected; the router may move it), `vers` (the list of saved versions,
  //     which the app appends to by itself after some steps) and the three plug-in host blobs. Nothing else is exempt.
  T.VIEW_KEYS = ['sel', 'vers', 'hostState', 'hostOf', 'hostOld'];
  //     The two mixes are normalised with the base's own histMix (an untouched strip equals no entry), as the undo comparison does.
  T.songObj = () => { const song = JSON.parse(JSON.stringify(projectData())); T.VIEW_KEYS.forEach(k => delete song[k]); const orch = JSON.parse(JSON.stringify(orchData())); try { song.mix = histMix(song.mix); orch.mix = histMix(orch.mix); song.hostFx = hostFxBare(song.hostFx); } catch (e) {} return { song: JSON.parse(JSON.stringify(song)), orch: JSON.parse(JSON.stringify(orch)) }; };
  T.song = () => JSON.stringify(T.songObj());
  T.diff = (a, b) => { const A = JSON.parse(a), B = JSON.parse(b), out = []; ['song', 'orch'].forEach(g => { new Set([...Object.keys(A[g] || {}), ...Object.keys(B[g] || {})]).forEach(k => { if (JSON.stringify(A[g][k]) !== JSON.stringify(B[g][k])) out.push(g + '.' + k); }); }); return out; };
  T.settle = () => { try { H.quietUntil = 0; histCheck(true); } catch (e) {} };
  T.undo = () => ({ n: H.past.length, f: H.future.length, top: H.past.length ? H.past[H.past.length - 1].label : null });
  T.state = () => { try { return JSON.parse(songStateJSON()); } catch (e) { return null; } };
  T.log = () => { const st = T.state(), t = st && st.teach; return { present: !!t, log: (t && Array.isArray(t.log)) ? t.log : [], snooze: (t && t.snooze) || {} }; };
  T.restore = snap => { const d = JSON.parse(snap); H.restoring = true; try { applyProject(Object.assign({}, d.song, { sel: S.sel })); if (JSON.stringify(orchData()) !== JSON.stringify(d.orch)) { Object.assign(O, JSON.parse(JSON.stringify(d.orch)), { selNote: null, selSet: new Set() }); try { renderOrch(); } catch (e) {} } } finally { H.restoring = false; H.reset = false; } try { H.cur = histCapture(); } catch (e) {} };
  // --- tripwires: wrap page functions (function declarations are window properties) and count calls; nothing is blocked.
  T.wrap = (name, test) => { const f = window[name]; if (typeof f !== 'function') return false; if (f.__t1) return true; const w = function () { const hit = !test || test.apply(this, arguments); if (hit) { T.calls[name] = (T.calls[name] || 0) + 1; if (T.trips.length < 80) T.trips.push(name + '(' + Array.from(arguments).slice(0, 3).map(a => typeof a === 'object' ? (a && a.id ? '{' + a.id + '}' : typeof a) : String(a).slice(0, 24)).join(',') + ')'); } return f.apply(this, arguments); }; w.__t1 = 1; w.__orig = f; window[name] = w; return true; };
  // The base loader applyProject() calls generate() and then overwrites the result with the saved material (applyMats). A Teacher
  // start, an undo or a file open that goes through applyProject therefore runs the generator as scaffolding. Those calls are
  // counted apart (T.scaffold) and the tests check the outcome instead: save/open and undo must give identical songs and sound.
  T.scaffold = 0; T.inStack = re => re.test(String(new Error().stack || ''));
  T.notLoader = () => { if (T.inStack(/\bapplyProject\b/)) { T.scaffold++; return false; } return true; };
  T.wrapAll = names => names.map(n => Array.isArray(n) ? [n[0], T.wrap(n[0], n[1])] : [n, T.wrap(n, T.notLoader)]).filter(x => !x[1]).map(x => x[0]);
  // Chance in the SOUND is not chance in the NOTES. The base synth draws random numbers to make noise: the burst that excites a
  // plucked string (renderPluck), a reverb's impulse response (plateIR), a drum's noise. Those calls sit BELOW the point where a
  // note is handed over (playPart, playInstr, drumHit, playSample) or inside the effects and master chain, so they cannot change
  // which notes play, when, or for how long. A random call anywhere else during a teacher action is a choice made by chance.
  // Decision and reasons: modules/T1/reviews/determinism-and-auditions.decision.md
  T.SOUND = /\b(playPart0?|playInstr|playLib|playSample|drumHit|fxNoise|fxBuild|newMaster|getIBuf|renderPluck|plateIR|prewarmSong|ensureAudio)\b/;
  // what an action hands to the sound engine: part, pitch, time after the first note, length. Recorded, then passed on.
  T.schedOn = () => { const rec = []; T._sched = { rec, keep: {} }; const wrap = (n, f) => { const o = window[n]; if (typeof o !== 'function') return; T._sched.keep[n] = o; window[n] = function () { try { rec.push(f(arguments)); } catch (e) {} return o.apply(this, arguments); }; };
    wrap('playPart', a => ['part', a[0], a[1], a[2], a[3]]); wrap('playInstr', a => ['instr', a[0], a[1], a[2], a[3]]); wrap('drumHit', a => ['drum', a[0], 0, a[1], 0]); wrap('playSample', a => ['sample', '', 0, a[1], a[2]]); };
  T.schedOff = () => { const X = T._sched; if (!X) return []; Object.keys(X.keep).forEach(n => { window[n] = X.keep[n]; }); T._sched = null; const t0 = X.rec.length ? Math.min(...X.rec.map(r => r[3])) : 0; return X.rec.map(r => [r[0], r[1], r[2], +(r[3] - t0).toFixed(3), +(+r[4] || 0).toFixed(3)].join('|')).sort(); };
  T.resetCalls = () => { T.calls = {}; T.trips = []; T.rnd.n = 0; T.rnd.stacks = []; T.rnd.sound = 0; T.rnd.choice = 0; T.restoring = 0; T.scaffold = 0; };
  T.readCalls = () => ({ calls: Object.assign({}, T.calls), trips: T.trips.slice(), rnd: T.rnd.n, rndWhere: [...new Set(T.rnd.stacks)], rndChoice: T.rnd.choice || 0, rndSound: T.rnd.sound || 0, rndChoiceWhere: [...new Set(T.rnd.stacks)], restoring: T.restoring, scaffold: T.scaffold });
  // `H.restoring = true` is how the base app writes a song and puts the old one back (sketchPlay). Count it: I3 says auditions never do that.
  T.watchRestoring = () => { try { if (T._wr) return true; let v = H.restoring; Object.defineProperty(H, 'restoring', { configurable: true, get: () => v, set: x => { if (x && !v) T.restoring++; v = x; } }); T._wr = 1; return true; } catch (e) { return false; } };

  // --- the audible list -------------------------------------------------------------------------------------------------
  const r3 = x => +(+x).toFixed(3);
  T.secBeats = () => { const B = METERS[S.meter].B; let b = 0; return S.song.sections.map((s, i) => { const a = b; b += s.bars * B; return { si: i, a, b, type: s.type, bars: s.bars }; }); };
  T.timeline = () => {
    try { invalidateViews(); } catch (e) {}
    const D = engTracks('song'), notes = [];
    D.tracks.forEach(t => t.notes.forEach(n => notes.push({ p: t.id, t: r3(n.t), d: r3(n.d), m: n.m, v: n.v })));
    let trans = []; try { trans = nativeTrans().map(x => ({ k: x.k, at: r3(x.at) })); } catch (e) { trans = [{ k: 'ERR ' + e.message, at: 0 }]; }
    let bends = 0; try { bends = songLeadBends().length; } catch (e) {}
    return { notes, trans, bends, total: D.total };
  };
  T.scheduler = () => {
    ensureAudio(); const ev = []; let cur = null, raw = 0;
    const BP = (window.BaseAudioContext || window.AudioContext).prototype, o1 = BP.createOscillator, o2 = BP.createBufferSource;
    BP.createOscillator = function () { raw++; return o1.apply(this, arguments); }; BP.createBufferSource = function () { raw++; return o2.apply(this, arguments); };
    const keep = {}, put = (n, f) => { keep[n] = window[n]; window[n] = f; };
    const beat = t => r3(cur.beat0 + (t - cur.t) / cur.spb);
    put('playPart', (p, m, t, dur, mul, ex) => { const P = S.parts[p]; if (!P || !P.on) return; /* a part that is switched off does not sound */ ev.push({ k: 'part', p, m, t: beat(t), d: r3(dur / cur.spb), v: r3(mul == null ? 1 : mul), ex: Object.keys(ex || {}).filter(q => q !== 'attack').sort().join('+') }); });
    put('playInstr', (kind, m, t) => { ev.push({ k: 'layer', p: String(kind), m, t: beat(t) }); });
    put('drumHit', (kind, t, vel) => { ev.push({ k: 'drum', p: String(kind), t: beat(t), v: r3(vel) }); });
    put('fxNoise', (st) => { ev.push({ k: 'noise', p: 'fx', t: beat(st) }); return ac.createGain(); });
    put('playSample', () => { ev.push({ k: 'sample', p: 'sample', t: cur.beat0 }); });
    const playingWas = S.playing;
    try { const B = METERS[S.meter].B; let t = ac.currentTime + 2, b0 = 0; barList('song').forEach(bar => { const tm = barTiming(bar); cur = { t, spb: tm.spb, beat0: b0, bar }; scheduleBar(bar, t, tm.spb, 0); t += tm.dur; b0 += B; }); }
    finally { Object.keys(keep).forEach(n => { window[n] = keep[n]; }); BP.createOscillator = o1; BP.createBufferSource = o2; S.playing = playingWas; }
    return { ev, raw };
  };
  T.drums = () => { const out = []; if (!S.parts.drums || !S.parts.drums.on || (S.trackGone || {}).drums) return out; barList('song').forEach(bar => drumPerf(bar).forEach(e => out.push({ si: bar.si, b: bar.b, type: bar.type, r: e.r, i: e.i, x: r3(e.x), dt: +(+e.dt || 0).toFixed(5), vel: r3(e.vel), gr: e.gr ? 1 : 0 }))); return out; };
  T.audibleObj = () => { const tl = T.timeline(), sc = T.scheduler(), dr = T.drums(); return { tl, sc, dr }; };
  // one canonical string: equal strings mean "the same thing would sound"
  T.audible = () => { const A = T.audibleObj(); const s = o => JSON.stringify(o); return JSON.stringify({ tl: A.tl.notes.map(s).sort(), trans: A.tl.trans.map(s).sort(), bends: A.tl.bends, sc: A.sc.ev.map(s).sort(), raw: A.sc.raw, dr: A.dr.map(s).sort() }); };
  T.counts = () => { const A = T.audibleObj(), c = {}; const add = (k, n) => { c[k] = (c[k] || 0) + (n == null ? 1 : n); }; A.tl.notes.forEach(n => add('timeline:' + n.p)); add('timeline:transitions', A.tl.trans.length); add('timeline:bends', A.tl.bends); A.sc.ev.forEach(e => add('scheduler:' + e.k + ':' + (e.k === 'part' ? e.p : e.k === 'drum' ? 'hit' : e.p))); add('scheduler:rawSources', A.sc.raw); add('drumPerf:hits', A.dr.length); Object.keys(c).forEach(k => { if (!c[k]) delete c[k]; }); return c; };
  // pitched notes only, velocity left out: used to ask "did anything gain or lose a note?"
  T.pitches = () => { const A = T.audibleObj(); return JSON.stringify({ tl: A.tl.notes.map(n => [n.p, n.t, n.m].join('|')).sort(), sc: A.sc.ev.filter(e => e.k === 'part' || e.k === 'layer').map(e => [e.k, e.p, e.t, e.m].join('|')).sort(), dr: A.dr.map(e => [e.si, e.b, e.r, e.i].join('|')).sort() }); };

  // --- trace: every sounding note must come from stored material (I6). Returns a list of plain-language problems. -----------------
  // strict = the Teacher blank state still holds for chords (no voicing or play style accepted yet): sustained root-position blocks.
  T.trace = (o) => {
    o = o || {}; const strict = o.strict !== false, bad = [], say = (m) => { if (bad.length < 60) bad.push(m); else if (bad.length === 60) bad.push('... more'); };
    const B = METERS[S.meter].B, secs = T.secBeats(), where = t => secs.find(s => t >= s.a - 1e-6 && t < s.b - 1e-6), A = T.audibleObj(), pc = m => ((m % 12) + 12) % 12, nm = si => (S.song.sections[si] || {}).name || ('section ' + si);
    const extraIds = new Set((S.extra || []).map(x => x.id));
    const chordAt = (si, b) => { const sec = S.song.sections[si], mat = matOf(sec), st = mat.chords[b % mat.blockBars], v = sectionView(si).chords[b]; const code = st && !st.rest ? String(codeOf(st)) : null, slash = code && /\/(\d+)$/.exec(code); return { rest: !st || !!st.rest, code, custom: !!(st && st.custom), pcs: (v && v.pcs) || [], root: v ? v.root : null, pad: (v && v.pad) || [], bassPc: slash ? pc(S.key + (+slash[1])) : null }; };
    const melOf = si => (matOf(S.song.sections[si]).melody || []);
    const bassOf = si => { try { return (S.bassOwn && S.bassOwn[secKey(si)]) || null; } catch (e) { return null; } };
    const transOwned = () => Object.keys(S.transOwn || {}).filter(k => S.transOwn[k]).length > 0;
    const checkPitched = (view, p, t, m, info) => {
      const s = where(t); if (!s) { say(`${view}: ${p} note ${m} at beat ${t} is outside every section`); return; }
      const rel = t - s.a, b = Math.floor(rel / B + 1e-6), x = rel - b * B;
      if (p === 'chords' || info.layer) {
        const c = chordAt(s.si, b);
        if (c.rest) { say(`${view}: a chord note (${m}) sounds in ${nm(s.si)} bar ${b + 1}, where no chord is stored`); return; }
        if (!c.pcs.includes(pc(m))) { say(`${view}: chord note ${m} in ${nm(s.si)} bar ${b + 1} is not a note of the stored chord ${c.code}`); return; }
        if (!c.pad.includes(m)) say(`${view}: chord note ${m} in ${nm(s.si)} bar ${b + 1} is not in the stored voicing [${c.pad}] of ${c.code} (an added octave or re-voicing at playback)`);
        if (strict && !c.custom && !info.layer && Math.abs(x) > 0.02) say(`${view}: chords in ${nm(s.si)} bar ${b + 1} start at beat ${r3(x)} of the bar; the blank state plays one sustained block per bar`);
        return;
      }
      if (p === 'bass') { const own = bassOf(s.si); if (!own) { say(`${view}: a bass note (${m}) sounds in ${nm(s.si)} bar ${b + 1} but S.bassOwn holds nothing for that section: a generator wrote it at playback`); return; } if (!own.some(n => n.m === m && Math.abs(n.start - rel) < 0.03)) say(`${view}: bass note ${m} at beat ${r3(rel)} of ${nm(s.si)} is not one of the stored bass notes`); return; }
      if (p === 'lead') { const mel = melOf(s.si).concat((sectionView(s.si).melody || []));   /* a block shorter than its section repeats: the repeat is the same stored notes */ if (!mel.some(n => n.m === m && Math.abs(n.start - rel) < 0.03)) say(`${view}: melody note ${m} at beat ${r3(rel)} of ${nm(s.si)} is not in the stored melody (grace note, octave double or shifted timing)`); return; }
      if (extraIds.has(p)) { const X = (S.extra || []).find(q => q.id === p); let L = []; try { L = xNotes(X, s.si) || []; } catch (e) {} const stored = ((X.notes || {})[s.si]) || ((X.notes || {})[secKey(s.si)]) || null; if (!stored && !X.link && !X.from) say(`${view}: added part "${X.name || p}" sounds in ${nm(s.si)} with no stored notes there`); return; }
      if (p === 'drums') return; /* drums are traced from drumPerf below */
      say(`${view}: a note on "${p}" (${m}, beat ${t}) has no stored source the harness knows about`);
    };
    A.tl.notes.forEach(n => checkPitched('timeline', n.p, n.t, n.m, {}));
    A.sc.ev.forEach(e => { if (e.k === 'part') { checkPitched('scheduler', e.p, e.t, e.m, {}); if (e.ex && e.p === 'lead') { const s = where(e.t), mel = s ? melOf(s.si) : [], src = mel.find(n => n.m === e.m && Math.abs(n.start - (e.t - s.a)) < 0.03); if (!src || !src.artU) say(`scheduler: melody note ${e.m} at beat ${e.t} plays with ${e.ex}, which the player did not set`); } } else if (e.k === 'layer') checkPitched('scheduler', 'chords', e.t, e.m, { layer: 1 }); else if (e.k === 'noise' || e.k === 'sample') { if (e.k === 'noise' && !transOwned()) say(`scheduler: a transition noise plays at beat ${e.t}; the player set no transition`); } });
    // root-position blocks: one check per bar, from the stored voicing the app would play
    if (strict) secs.forEach(s => { for (let b = 0; b < s.bars; b++) { const c = chordAt(s.si, b); if (c.rest || c.custom) continue; const pcs = [...new Set(c.pad.map(pc))], low = Math.min(...c.pad), want = c.bassPc != null ? c.bassPc : pc(c.root); if (c.pad.length !== c.pcs.length || pcs.length !== c.pad.length) say(`${nm(s.si)} bar ${b + 1}: ${c.code} is voiced [${c.pad}], not one note per chord tone`); else if (pc(low) !== want) say(`${nm(s.si)} bar ${b + 1}: ${c.code} is voiced [${c.pad}] with ${low} at the bottom: not root position`); const on = A.sc.ev.filter(e => e.k === 'part' && e.p === 'chords' && e.t >= s.a + b * B - 1e-6 && e.t < s.a + (b + 1) * B - 1e-6), tl = A.tl.notes.filter(n => n.p === 'chords' && n.t >= s.a + b * B - 1e-6 && n.t < s.a + (b + 1) * B - 1e-6); if (on.length && on.length !== c.pad.length) say(`scheduler: ${nm(s.si)} bar ${b + 1} sounds ${on.length} chord notes for a ${c.pad.length}-note chord`); if (tl.length && tl.length !== c.pad.length) say(`timeline: ${nm(s.si)} bar ${b + 1} holds ${tl.length} chord notes for a ${c.pad.length}-note chord`); } });
    // melody: count and evenness (a per-note velocity change is expression the player did not ask for)
    secs.forEach(s => { const mel = melOf(s.si), a = A.sc.ev.filter(e => e.k === 'part' && e.p === 'lead' && e.t >= s.a - 1e-6 && e.t < s.b - 1e-6); const blk = (matOf(S.song.sections[s.si]) || {}).blockBars || s.bars, reps = Math.max(1, Math.ceil(s.bars / blk));   /* a block shorter than its section repeats to fill it; anything beyond exact repeats is still caught */ if (a.length > mel.length * reps) say(`scheduler: ${nm(s.si)} sounds ${a.length} melody notes; ${mel.length} are stored`); const flat = mel.length > 1 && mel.every(n => (n.vel == null ? null : n.vel) === (mel[0].vel == null ? null : mel[0].vel)); if (flat && a.length > 1 && new Set(a.map(e => e.v)).size > 1) say(`scheduler: melody notes in ${nm(s.si)} play at ${new Set(a.map(e => e.v)).size} different strengths although the stored notes are all alike (humanize or expression)`); });
    // drums: every hit is a stored step; nothing stored is replaced by a fill; no timing drift
    const byBar = {}; A.dr.forEach(e => { (byBar[e.si + ':' + e.b] = byBar[e.si + ':' + e.b] || []).push(e); });
    barList('song').forEach(bar => { const L = byBar[bar.si + ':' + bar.b] || [], pat = drumBar(bar.type, bar.b).pat; L.forEach(e => { if (!(pat[e.r] || [])[e.i]) say(`drums: a ${e.r} hit on step ${e.i + 1} of ${nm(bar.si)} bar ${bar.b + 1} is not in the stored beat (fill, ghost note or variation)`); else if (Math.abs(e.dt) > 1e-6) say(`drums: the ${e.r} on step ${e.i + 1} of ${nm(bar.si)} bar ${bar.b + 1} is nudged ${e.dt}s by humanize`); }); if (S.parts.drums && S.parts.drums.on) Object.keys(pat).forEach(r => (pat[r] || []).forEach((v, i) => { if (v && !(r === 'crash') && !((S.rowSet || {})[r] || {}).mute && !L.some(e => e.r === r && e.i === i)) say(`drums: the stored ${r} on step ${i + 1} of ${nm(bar.si)} bar ${bar.b + 1} does not sound (replaced by a fill, or thinned)`); })); });
    const extraHits = A.sc.ev.filter(e => e.k === 'drum').length - A.dr.filter(e => true).length; if (extraHits > 0 && !transOwned()) say(`scheduler: ${extraHits} drum hit(s) beyond the stored beat (a transition snare roll?)`);
    if (A.tl.trans.length && !transOwned()) say(`timeline: ${A.tl.trans.length} transition effect(s) are sent to the engine; the player set none`);
    if (A.tl.bends) { const any = S.song.sections.some((_, si) => melOf(si).some(n => n.art && n.artU)); if (!any) say(`timeline: ${A.tl.bends} pitch-bend event(s) on the melody; the player set no articulation`); }
    if (A.sc.raw && !transOwned()) say(`scheduler: ${A.sc.raw} sound source(s) created outside the part players (a riser, click or loop the player did not place)`);
    return bad;
  };
  // --- small player gestures, done with functions that are already in the base branch (these are DIRECT PLAYER EDITS) ------------
  T.player = {
    addSection(at, type) { T.settle(); secInsert(at, type); T.settle(); const sec = S.song.sections[at], m = sec && matOf(sec); return sec ? { type: sec.type, name: sec.name, bars: sec.bars, chords: m.chords.filter(c => c && !c.rest).length, notes: (m.melody || []).length } : null; },
    bass(si) { if (si != null) selectSection(si); T.settle(); const B = METERS[S.meter].B, v = sectionView(S.sel), k = secKey(S.sel); S.bassOwn = Object.assign({}, S.bassOwn || {}, { [k]: v.chords.map((c, b) => c && !c.rest ? { start: b * B, dur: B / 2, m: 36 + (((c.root % 12) + 12) % 12), vel: .9 } : null).filter(Boolean) }); invalidateViews(); T.settle(); return S.bassOwn[k].length; },
    fullBeat(si) { if (si != null) selectSection(si); const t = S.song.sections[S.sel].type; T.settle(); const P = S.beats[t]; for (let i = 0; i < P.hat.length; i++) P.hat[i] = 1; P.kick[0] = 1; P.kick[8] = 1; P.snare[4] = 1; P.snare[12] = 1; if (P.open) P.open[14] = 1; if (P.crash) P.crash[0] = 1; if (P.rim) P.rim[6] = 1; if (S.parts.drums) S.parts.drums.on = true; invalidateViews(); T.settle(); return t; },
    partsOn() { T.settle(); ['lead', 'chords', 'bass', 'drums'].forEach(p => { if (S.parts[p]) S.parts[p].on = true; }); S.solo = null; S.secMute = {}; invalidateViews(); T.settle(); },
    chord(bar, code, si) { if (si != null) selectSection(si); const N = laneRegions().D.slice(); N[bar] = code; setBlockChords(N, 'T1: player typed a chord'); T.settle(); },
    chords(codes, si) { if (si != null) selectSection(si); const N = laneRegions().D.slice(); for (let i = 0; i < N.length; i++) N[i] = codes[i % codes.length]; setBlockChords(N, 'T1: player typed chords'); T.settle(); },
    melody(si) { if (si != null) selectSection(si); const m = matOfSel(), B = METERS[S.meter].B, k = 60 + S.key, sc = MODES[S.mode].steps.map(x => k + x), bars = Math.min(m.blockBars, 4); T.settle(); m.melody = []; for (let b = 0; b < bars; b++) { m.melody.push({ start: b * B, m: sc[(b * 2) % 7], dur: 1, vel: .9 }, { start: b * B + 1, m: sc[(b * 2 + 1) % 7], dur: 1, vel: .9 }, { start: b * B + 2, m: sc[(b * 2 + 2) % 7], dur: 2, vel: .9 }); } invalidateViews(); T.settle(); return m.melody.length; },
    beat(si) { if (si != null) selectSection(si); const t = S.song.sections[S.sel].type; T.settle(); const P = S.beats[t]; P.kick[0] = 1; P.kick[8] = 1; P.snare[4] = 1; P.snare[12] = 1; if (S.parts.drums) S.parts.drums.on = true; invalidateViews(); T.settle(); return t; },
  };
  // loudness per part (mean strength of what the scheduler would play), for "the energy lane changes loudness only" (ruling R4)
  T.loudness = () => { const A = T.audibleObj(), acc = {}; A.sc.ev.forEach(e => { if (e.v == null) return; const k = e.k === 'drum' ? 'drums' : e.p; (acc[k] = acc[k] || []).push(e.v); }); const out = {}; Object.keys(acc).forEach(k => { out[k] = +(acc[k].reduce((a, b) => a + b, 0) / acc[k].length).toFixed(4); }); return out; };
  // the voicing a chord code gets, every way the page can build it (ruling R3: plain root-position blocks everywhere)
  T.voicing = (code) => { const c = chordOf(code), pc = m => ((m % 12) + 12) % 12, pad = (c.pad || []).slice(), slash = /\/(\d+)$/.exec(String(code)); const bassPc = slash ? pc(S.key + (+slash[1])) : null, inChord = bassPc != null && (c.pcs || []).includes(bassPc); const want = inChord ? bassPc : pc(c.root), sorted = pad.slice().sort((a, b) => a - b); return { code, pad, pcs: (c.pcs || []).slice(), root: c.root, lowOk: pad.length > 0 && pc(Math.min(...pad)) === want, once: new Set(pad.map(pc)).size === pad.length, all: (c.pcs || []).every(q => pad.map(pc).includes(q)) && pad.length === (c.pcs || []).length, span: pad.length ? Math.max(...pad) - Math.min(...pad) : 0, ordered: JSON.stringify(pad) === JSON.stringify(sorted), slashOutside: bassPc != null && !inChord }; };
  T.sleep = ms => new Promise(f => setTimeout(f, ms));
}

// ------------------------------------------------------------------ node side ------------------------------------------------------------------
async function open(name, opt) {
  opt = opt || {};
  const { chromium } = require('playwright');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [], fails = [], notes = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 240)));
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); return !!c; };
  const note = m => { console.log('note ' + m); notes.push(m); };
  await p.addInitScript(() => { window.__noStart = 1; });
  await p.addInitScript(kit, { seed: opt.seed || 0, clockShift: opt.clockShift || 0 });
  await p.goto('file://' + HTML); await p.waitForTimeout(opt.wait || 1800);
  // harness self-check only: T1_MOCK=<path to selftest/mock-teacher.js> installs a test double into the page (see that file)
  if (process.env.T1_MOCK) { const m = require(path.resolve(process.env.T1_MOCK)); await p.evaluate(m.install, process.env.T1_MOCK_VARIANT || 'good'); console.log('note MOCK teacher installed (' + (process.env.T1_MOCK_VARIANT || 'good') + '): this run checks the tests, not the product'); }
  const done = async (extra) => { if (!opt.keepErrs) ok(!errs.length, 'no page errors ' + errs.slice(0, 4).join(' | ')); try { await b.close(); } catch (e) {} console.log(fails.length ? `${fails.length} failed${extra ? ' ' + extra : ''}` : 'all passed'); process.exit(fails.length ? 1 : 0); };
  return { b, p, ok, note, errs, fails, done, name };
}

// The features these tests check did not exist when the tests were written. Until they land, say so in one clear block and fail.
async function need(h, names, asset) {
  const has = await h.p.evaluate(() => __T1.has());
  const missing = names.filter(n => !has[n]);
  if (!missing.length) return has;
  console.log(`FAIL ${h.name}: this build has no ${missing.join(', ')} yet (${asset}).`);
  console.log(`     The test was written from the spec (MASTER_PLAN 4.2, 4.8, 4.9; G1 1.6) before the feature existed.`);
  console.log(`     It is expected to fail until ${asset} lands, and must pass after. Names it needs: ${names.join(', ')}.`);
  console.log(`     Hooks role 2 must provide are listed in build/modules/T1/HOOKS_FOR_ROLE2.md.`);
  h.fails.push('feature not landed: ' + missing.join(', '));
  try { await h.b.close(); } catch (e) {}
  console.log('1 failed (feature not landed: ' + missing.join(', ') + ')'); process.exit(1);
}

// Start a Teacher project the way the Start button would, then commit the planner with one empty block.
// Tries the registry first (start.begin, planner.commit) and falls back to teachStart(payload). Returns what it did.
async function startTeacher(h, pick, opt) {
  return await h.p.evaluate(async ({ pick, P, planner }) => {
    const out = { via: [], err: null };
    try {
      S.demo = false; TL.pick = pick.slice(); TL.choices = {};          // what the tag screen would hold
      const pay = __T1.payload('start.begin', Object.assign({}, P['start.begin'], { pick }));
      if (__T1.entries().some(e => e.id === 'start.begin' && typeof e.run === 'function')) { await __T1.run('start.begin', pay); out.via.push('TEACH_ACTS start.begin'); }
      else { await teachStart(pay); out.via.push('teachStart(payload)'); }
      await __T1.sleep(150); __T1.settle();
      if (planner && __T1.entries().some(e => e.id === 'planner.commit')) { try { await __T1.run('planner.commit', __T1.payload('planner.commit', P['planner.commit'])); out.via.push('planner.commit'); } catch (e) { out.plannerErr = String(e.message).slice(0, 200); } }
      await __T1.sleep(150); __T1.settle();
      try { if (typeof teachPlanClose === 'function' && planner) teachPlanClose(); } catch (e) {}
      try { selectSection(0); } catch (e) {}
    } catch (e) { out.err = String(e && e.message || e).slice(0, 300); }
    out.on = __T1.on(); out.teach = (() => { try { return JSON.parse(JSON.stringify(S.teach || null)); } catch (e) { return null; } })();
    out.sections = S.song.sections.map(s => [s.type, s.bars, s.name]);
    return out;
  }, { pick: pick || START_PICK, P: PAYLOADS, planner: !(opt && opt.planner === false) });
}

module.exports = { HTML, G1_REV, G1_ACTS, TEACH_KEYS, PAYLOADS, START_PICK, kit, open, need, startTeacher };
