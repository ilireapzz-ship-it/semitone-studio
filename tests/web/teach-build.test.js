// Build it with me (14 Dec 2026, Jamie: "how come the teacher can't show how it builds a track one thing at a time? ... player can choose to move
// things around ... and teacher should be able to adapt the rest of the song to that and work WITH player"). Module B1.
// Checks: the choice on the start card; each layer is one press = one undo step and one record line; the order of steps; who wrote what;
// the player's edits make a layer theirs and no step writes over them; later steps read the player's changes; a teacher layer whose ground
// changed is offered a refit, and the refit fits the player's change; "I'll write it"; switching the way of working; moving sections; save and open.
const T = require('./_teach-harness.js');
(async () => {
  const h = await T.open('teach-build'), { p, ok, note } = h;
  await T.need(h, ['teachStart', 'teachOn', 'teachCommit', 'TEACH_ACTS'], 'Teacher mode');

  // ---- the start card offers both ways of working ----
  const card = await p.evaluate(async () => { S.demo = false; TL.pick = ['artist:Lana Del Rey', 'lana:lana-uv']; TL.choices = {}; teachTagOpen('teach'); await __T1.sleep(150);
    const B = [...document.querySelectorAll('#tagCard [data-tbpick]')].map(b => b.textContent.trim()); document.querySelector('#tagCard [data-tbpick="1"]').click(); await __T1.sleep(50);
    const on = document.querySelector('#tagCard [data-tbpick="1"]').getAttribute('aria-pressed'); document.querySelector('#tchStart').click(); await __T1.sleep(300); __T1.settle();
    return { B, on, teach: teachOn(), build: !!(S.teach && S.teach.build && S.teach.build.on), secs: S.song.sections.length, box: !!document.querySelector('#songSide #tbBox'), plan: !document.querySelector('#tchPlan') || document.querySelector('#tchPlan').hidden, line: (__T1.log().log.slice(-1)[0] || {}).choice }; });
  ok(card.B.length === 2 && /I write, you explain/.test(card.B[0]) && /Build it with me/.test(card.B[1]), 'the start card offers "I write, you explain" and "Build it with me": ' + JSON.stringify(card.B));
  ok(card.on === 'true' && card.teach && card.build, 'picking Build it with me starts a Teacher song in build mode');
  ok(card.box, 'the Build it with me card is at the top of the Teacher panel');
  ok(card.plan, 'the one-block planner does not open: the song shape is a step of its own');
  ok(card.line && card.line.build === true, 'the record of the start names the way of working: ' + JSON.stringify(card.line));

  // ---- each step: one press, one undo step, one record line, in order ----
  const order = [], steps = [];
  for (let i = 0; i < 9; i++) {
    const r = await p.evaluate(async () => { __T1.settle(); const b = document.querySelector('#tbBox [data-tb="next"]'); if (!b) return null; const step = b.dataset.step, n0 = H.past.length, l0 = __T1.log().log.length;
      b.click(); await __T1.sleep(120); try { stopPlay(); } catch (e) {} __T1.settle(); const line = __T1.log().log.slice(-1)[0] || {};
      return { step, past: H.past.length - n0, lines: __T1.log().log.length - l0, top: H.past[H.past.length - 1].label, line, said: !!document.querySelector('#tbBox .tbk-said p') }; });
    if (!r) break; order.push(r.step); steps.push(r);
  }
  ok(JSON.stringify(order) === JSON.stringify(['feel', 'shape', 'chords', 'bass', 'drums', 'melody', 'extra', 'trans', 'mix']), 'the teacher builds one layer at a time, in order: ' + order.join(', '));
  ok(steps.every(r => r.past === 1 && r.lines === 1), 'every step is exactly one undo step and one record line: ' + JSON.stringify(steps.map(r => [r.step, r.past, r.lines])));
  ok(steps.every(r => r.line.act === 'build.step' && r.line.label === r.top && r.line.choice && r.line.choice.step === r.step && /^Teacher builds the /.test(r.top)), 'each undo step says what the teacher built, and its record line names the step: ' + JSON.stringify(steps.map(r => r.top)));
  ok(steps.every(r => r.said), 'after each step the panel explains what the teacher did and why');
  const song = await p.evaluate(() => { const kinds = [...new Set(S.song.sections.map(s => matKey(s)))]; return { secs: S.song.sections.map(s => s.name), chords: kinds.every(k => matHasChords(S.song.mats[k])), mel: kinds.every(k => S.song.mats[k].melody.length > 0), bass: S.song.sections.every((s, i) => (S.bassOwn[secKey(i)] || []).length > 0), drums: [...new Set(S.song.sections.map(s => s.type))].every(tbBeatHas), extra: xList().length, trans: S.transOn, room: S.room, chosen: S.teach.chosen, owners: Object.keys(S.teach.build.made).map(k => tbOwner(k)), next: tbNext(), done: !!document.querySelector('#tbBox .tbk-next') && !document.querySelector('#tbBox [data-tb="next"]') }; });
  ok(song.secs.length > 3 && song.chords && song.bass && song.drums && song.mel && song.extra >= 1 && song.trans && song.room !== 'off', 'the finished build has a shape, chords, bass, drums, melody, an extra part, transitions and a room: ' + JSON.stringify({ secs: song.secs, extra: song.extra, room: song.room }));
  ok(song.chosen.tempo && song.chosen.mode, 'the tempo and mode step counts as a choice made (S.teach.chosen)');
  ok(song.owners.every(o => o === 'teacher'), 'the song records every layer as the teacher\'s: ' + JSON.stringify(song.owners));
  ok(song.next === null && song.done, 'when every layer is there, the panel says the song is yours from here');
  ok((await p.evaluate(() => __T1.trace({ strict: true }))).length === 0, 'every sounding note traces to stored material the player accepted (I6)');

  // ---- the player changes the chorus chords: theirs now; the teacher offers to refit its bass and melody there, and never touches the chords ----
  const ch = await p.evaluate(async () => { const si = S.song.sections.findIndex(s => s.type === 'chorus'); const k = matKey(S.song.sections[si]); __T1.player.chords(['5:maj', '7:maj', '0:min', '0:min'], si); await __T1.sleep(60); tbDraw();
    const before = tbMatChords(S.song.mats[k]); const stale = tbStale(); const btn = document.querySelector('#tbBox [data-tb="refit"]'); return { k, si, owner: tbOwner('chords|' + k), stale, btn: btn ? btn.textContent : null, before, text: (document.querySelector('#tbBox .tbk-stale') || {}).textContent || '' }; });
  ok(ch.owner === 'you', 'chords the player changed are the player\'s now');
  ok(ch.stale.some(k => k.startsWith('bass|chorus')) && ch.stale.some(k => k === 'lead|' + ch.k), 'the teacher notices its chorus bass and melody were built on the old chords: ' + JSON.stringify(ch.stale));
  ok(!!ch.btn && /Chorus/.test(ch.text), 'the panel offers to fit them to the new chords: ' + ch.text.slice(0, 140));
  const fit = await p.evaluate(async (c) => { const n0 = H.past.length; const b = document.querySelector('#tbBox [data-tb="refit"]'); b.click(); await __T1.sleep(100); __T1.settle();
    const si = c.si, v = sectionView(si), bass = S.bassOwn[secKey(si)], firstRoot = v.chords[0].bass, low = Math.min(...bass.filter(n => n.start < 1e-6).map(n => n.m));
    return { past: H.past.length - n0, top: H.past[H.past.length - 1].label, same: tbMatChords(S.song.mats[c.k]) === c.before, stale: tbStale().length, fits: ((low - firstRoot) % 12 + 12) % 12 === 0, owner: tbOwner('bass|' + secKey(si)), chordsOwner: tbOwner('chords|' + c.k) }; }, ch);
  ok(fit.past === 1 && /fits its .* to your changes/.test(fit.top), 'the refit is one undo step: ' + fit.top);
  ok(fit.same && fit.chordsOwner === 'you', 'the player\'s chords are exactly as they wrote them');
  ok(fit.fits && fit.owner === 'teacher', 'the refitted bass starts on the new chord\'s root');
  ok(fit.stale === 0, 'nothing is left built on old ground after the refit (bass, melody and the extra part fitted)');
  const again = await p.evaluate(async (c) => { const was = tbMatChords(S.song.mats[c.k]); tbStep({ step: 'chords', try: 1 }); await __T1.sleep(60); __T1.settle(); return tbMatChords(S.song.mats[c.k]) === was; }, ch);
  ok(again, 'building the chords again never rewrites the chords the player wrote');

  // ---- "Leave it" keeps the teacher's layer as it is, and the offer goes ----
  const leave = await p.evaluate(async () => { const si = S.song.sections.findIndex(s => s.type === 'verse'); __T1.player.chord(0, '3:maj', si); tbDraw(); const n0 = H.past.length, had = tbStale().length; const b = document.querySelector('#tbBox [data-tb="leave"]'); if (b) b.click(); await __T1.sleep(40); return { had, after: tbStale().length, past: H.past.length - n0, box: !!document.querySelector('#tbBox .tbk-stale') }; });
  ok(leave.had > 0 && leave.after === 0 && leave.past === 0 && !leave.box, 'Leave it keeps the teacher\'s layer and drops the offer, without touching the song: ' + JSON.stringify(leave));

  // ---- the player moves a section: who wrote what follows it ----
  const mv = await p.evaluate(async () => { const owners0 = S.song.sections.map((s, i) => tbOwner('bass|' + secKey(i))); const n = S.song.sections.length; secMove(1, n, false); await __T1.sleep(80); __T1.settle();
    const owners1 = S.song.sections.map((s, i) => tbOwner('bass|' + secKey(i))); return { owners0, owners1 }; });
  ok(mv.owners1.filter(o => o === 'teacher').length === mv.owners0.filter(o => o === 'teacher').length, 'after moving a section the teacher\'s bass is still known as the teacher\'s: ' + JSON.stringify(mv));

  // ---- save and open: the record of who wrote what survives ----
  const rt = await p.evaluate(async () => { const o0 = Object.keys(S.teach.build.made).map(k => k + '=' + tbOwner(k)).join(','); const d = JSON.parse(JSON.stringify(projectData())); H.restoring = true; try { applyProject(d); } finally { H.restoring = false; H.reset = false; } __T1.settle(); return { same: Object.keys(S.teach.build.made).map(k => k + '=' + tbOwner(k)).join(',') === o0, on: tbOnMode() }; });
  ok(rt.same && rt.on, 'a saved and reopened song keeps who wrote what, and the way of working');

  // ---- undo takes a step back exactly ----
  const un = await p.evaluate(async () => { __T1.settle(); const s0 = __T1.song(); tbStep({ step: 'drums', try: 2 }); await __T1.sleep(60); __T1.settle(); const changed = __T1.song() !== s0; histUndo(); await __T1.sleep(60); return { changed, back: __T1.song() === s0 }; });
  ok(un.changed && un.back, 'one Undo takes a teacher step back exactly');

  // ---- a second song: the player writes a melody before the chords step; the teacher fits chords to it and leaves the melody alone ----
  const own = await p.evaluate(async () => { TB.pick = true; teachStart({ pick: ['artist:Lana Del Rey', 'lana:lana-uv'], choices: {}, build: true }); await __T1.sleep(150); __T1.settle();
    tbStep({}); await __T1.sleep(40); tbStep({}); await __T1.sleep(60); __T1.settle();   // tempo and mode, then the shape
    const si = S.song.sections.findIndex(s => s.type === 'verse'), k = matKey(S.song.sections[si]); __T1.player.melody(si); const mel = tbNotes(S.song.mats[k].melody);
    const next = tbNext(); tbStep({}); await __T1.sleep(60); __T1.settle(); const m = S.song.mats[k], B = METERS[S.meter].B;
    let held = 0, all = 0; m.melody.forEach(n => { const c = sectionView(si).chords[Math.floor(n.start / B)]; if (!c || c.rest) return; all++; if (c.pcs.includes(((n.m % 12) + 12) % 12)) held++; });
    tbStep({}); tbStep({}); tbStep({}); await __T1.sleep(60); __T1.settle();   // bass, drums, melody
    return { next, same: tbNotes(S.song.mats[k].melody) === mel, melOwner: tbOwner('lead|' + k), chordsOwner: tbOwner('chords|' + k), held, all, other: [...new Set(S.song.sections.map(s => matKey(s)))].filter(q => q !== k).every(q => S.song.mats[q].melody.length > 0) }; });
  ok(own.next === 'chords', 'after the shape, the next step is the chords');
  ok(own.chordsOwner === 'teacher' && own.held / Math.max(1, own.all) >= 0.5, `with the player's melody already in the verse, the teacher's chords hold most of its notes (${own.held} of ${own.all})`);
  ok(own.same && own.melOwner === 'you', 'the melody step leaves the player\'s verse melody exactly as written');
  ok(own.other, 'and writes melodies only where there were none');

  // ---- "I'll write it": the teacher's drums go, the step waits for the player, and the next step moves on ----
  const cl = await p.evaluate(async () => { __T1.settle(); const n0 = H.past.length; const types = [...new Set(S.song.sections.map(s => s.type))]; tbClear({ step: 'drums' }); await __T1.sleep(80); __T1.settle();
    return { past: H.past.length - n0, top: H.past[H.past.length - 1].label, empty: types.every(t => !tbBeatHas(t)), skip: S.teach.build.skip.slice(), next: tbNext(), line: __T1.log().log.slice(-1)[0] }; });
  ok(cl.past === 1 && /Leave the drums to me/.test(cl.top) && cl.line.act === 'build.clear', 'I\'ll write it is one undo step: ' + cl.top);
  ok(cl.empty && cl.skip.includes('drums') && cl.next !== 'drums', 'the teacher\'s beat goes and the drums wait for the player: next is ' + cl.next);
  const pb = await p.evaluate(async () => { const si = 0; __T1.player.beat(si); const t = S.song.sections[si].type; tbStep({ step: 'drums' }); await __T1.sleep(60); __T1.settle(); return { owner: tbOwner('drums|' + t), kept: (TB.last && TB.last.kept || []).join(' ') }; });
  ok(pb.owner === 'you' && /your beat stays/.test(pb.kept), 'a beat the player wrote stays theirs when the teacher builds drums: ' + pb.kept);

  // ---- switching the way of working ----
  const sw = await p.evaluate(async () => { const n0 = H.past.length; document.querySelector('#tbBox [data-tb="mode"]').click(); await __T1.sleep(80); __T1.settle(); const off = !tbOnMode(), offer = !!document.querySelector('#songSide .tbk-offer'), steps = !!document.querySelector('#songSide #tbBox');
    const kept = xList().length + Object.keys(S.bassOwn).length > 0; histUndo(); await __T1.sleep(60); return { off, offer, steps, kept, past: H.past.length - n0, back: tbOnMode() }; });
  ok(sw.off && sw.offer && !sw.steps, 'switching to "I write it all" turns build-along off, and the panel offers it back');
  ok(sw.kept, 'what the teacher already built stays when switching');
  ok(sw.back, 'the switch is undoable');
  const menu = await p.evaluate(() => ACTS.some(a => a.label === 'Build it with me, or write it myself'));
  ok(menu, 'File › Build it with me, or write it myself switches it later');

  // ---- the strict way is unchanged: a Teacher song started without build mode still refuses Fill in ----
  const strict = await p.evaluate(async () => { TB.pick = false; teachStart({ pick: ['artist:Lana Del Rey', 'lana:lana-uv'], choices: {}, quiet: true }); await __T1.sleep(150); __T1.settle(); const s0 = __T1.song(); fillGo('drums'); __T1.settle(); return { on: tbOnMode(), same: __T1.song() === s0, offer: !!document.querySelector('#songSide .tbk-offer') }; });
  ok(!strict.on && strict.same, 'a song started with "I write, you explain" is strict as before: Fill in stays off');
  await p.screenshot({ path: process.env.BUILD_SHOT || require('path').join(require('os').tmpdir(), 'teach-build.png') }).catch(() => {});
  await h.done();
})().catch(e => { console.log('FAIL teach-build crashed: ' + String(e && e.stack || e).slice(0, 600)); console.log('1 failed (test crashed)'); process.exit(1); });
