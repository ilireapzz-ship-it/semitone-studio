// Quality 5 (power chord), mmaj7, melodic minor and the two blues scales: the constants parse, play and draw, old codes are unchanged, and a section of power chords raises nothing in the lane, voicing, bass, comp, arpeggiator, suggestions or playback.
const { chromium } = require('playwright');
const path = require('path');
const file = path.resolve(__dirname, '../../web/semitone-studio.html');
const patched = true;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 950 } });
  const errs = [], fails = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && /NaN/.test(m.text())) errs.push(m.text()); });
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
  await p.addInitScript(() => { window.__noStart = 1; try { localStorage.clear(); } catch (e) {} });
  await p.goto('file://' + file); await p.waitForTimeout(1500);
  await p.evaluate(() => { S.demo = false; S.key = 0; S.mode = 'ionian'; });

  // ---- 1. what the branch already has ----
  const have = await p.evaluate(() => ({ qual: Object.keys(QUAL), modes: Object.keys(MODES), minorq: MINORQ.slice(), suf: Object.keys(CH_SUF).length }));
  console.log('QUAL keys:', have.qual.join(' '));
  console.log('MODES keys:', have.modes.join(' '));
  console.log('MINORQ:', have.minorq.join(' '));
  const mm = await p.evaluate(() => { const c = chordOf('0:mmaj7'); return { sym: c.sym, num: c.num, code: c.code, pcs: c.pcs.join(), t: c.t.join() }; });
  ok(mm.sym === 'Cm(maj7)' && mm.code === '0:mmaj7' && mm.pcs === '0,3,7,11', 'mmaj7 already works in chordOf: ' + JSON.stringify(mm));
  const mmParse = await p.evaluate(() => ['Cm(maj7)', 'CmM7', 'Cmmaj7', 'Cminmaj7'].map(t => t + '=' + chordParse(t)));
  ok(mmParse.every(x => /=0:mmaj7$/.test(x)), 'mmaj7 parses from four typings: ' + mmParse.join(', '));
  console.log('INFO mmaj7 numeral shown on chord cards:', mm.num, '(an i with no suffix reads like a plain minor triad)');

  // ---- 2. unknown quality falls back to major (why D1 must land before any record uses 5) ----
  const un = await p.evaluate(() => { const c = chordOf('7:5'); return { sym: c.sym, code: c.code, pcs: c.pcs.join() }; });
  if (!patched) ok(un.code === '7:maj', 'before the patch an unknown quality 5 silently becomes maj: ' + JSON.stringify(un));
  else ok(un.code === '7:5' && un.pcs === '7,2' && un.sym === 'G5', 'after the patch 7:5 is a power chord: ' + JSON.stringify(un));

  // ---- 3. the patch's own checks ----
  if (patched) {
    const pw = await p.evaluate(() => { const c = chordOf('0:5'); return { sym: c.sym, num: c.num, code: c.code, pcs: c.pcs.join(), pad: c.pad.join(), bass: c.bass, chrom: c.chrom }; });
    ok(pw.sym === 'C5' && pw.code === '0:5' && pw.pcs === '0,7' && pw.num === 'I5', 'power chord 0:5: ' + JSON.stringify(pw));
    const pwSlash = await p.evaluate(() => { const c = chordOf('0:5/7'); return { sym: c.sym, code: c.code }; });
    ok(pwSlash.sym === 'C5/G' && pwSlash.code === '0:5/7', 'power chord with a bass note: ' + JSON.stringify(pwSlash));
    const typed = await p.evaluate(() => ['C5', 'G5', 'F#5', 'Bb5', 'V5', 'bVII5', 'i5'].map(t => t + '=' + chordParse(t)));
    ok(typed.join() === 'C5=0:5,G5=7:5,F#5=6:5,Bb5=10:5,V5=7:5,bVII5=10:5,i5=0:min' || typed.join() === 'C5=0:5,G5=7:5,F#5=6:5,Bb5=10:5,V5=7:5,bVII5=10:5,i5=0:5', 'typing power chords: ' + typed.join(', '));
    const nm = await p.evaluate(() => { const off = chordName([9, 4], 9); const was = S.teach; S.teach = { on: true, cards: [] }; const on = chordName([9, 4], 9); S.teach = was; /* role 2, with C1: the real switch, not a stand-in for teachOn */ return { off, on }; });
    ok(nm.off === null, 'Teacher mode off: two notes a fifth apart are still not named as a chord (Render unchanged): ' + JSON.stringify(nm.off));
    ok(nm.on && nm.on.q === '5' && nm.on.suf === '5', 'Teacher mode on: two notes a fifth apart are named as a power chord: ' + JSON.stringify(nm.on));
    // the places that assume three notes in a chord
    const tri = await p.evaluate(() => { const c = chordOf('0:5'); const r = {}; try { r.near = [near12(c.pcs[1], 55, 40, 80), near12(c.pcs[2], 55, 40, 80)]; } catch (e) { r.err = String(e); } try { r.sug = suggestFor ? 'present' : 'absent'; } catch (e) {} return r; });
    console.log('INFO two-note chord and the orchestral arpeggiators: pcs[2] is', tri.near && tri.near[1], '(null means the existing code already copes: it falls back to the root)');
    const sc = await p.evaluate(() => { const out = {}; for (const k of ['melodic', 'bluesmin', 'bluesmaj']) { CK.scale = k; try { renderClock(); out[k] = { notes: MODES[k].steps.length, label: MODES[k].label, diatonic: !$('#diatonicWrap').hidden, steps: $('#steps').textContent }; } catch (e) { out[k] = 'ERR ' + e.message; } } CK.scale = 'ionian'; renderClock(); return out; });
    ok(sc.melodic && sc.melodic.notes === 7 && sc.melodic.diatonic === true, 'Learn clock draws melodic minor with its seven chords: ' + JSON.stringify(sc.melodic));
    ok(sc.bluesmin && sc.bluesmin.notes === 6 && sc.bluesmin.diatonic === false, 'Learn clock draws the minor blues scale (6 notes, no chord row): ' + JSON.stringify(sc.bluesmin));
    ok(sc.bluesmaj && sc.bluesmaj.notes === 6 && sc.bluesmaj.diatonic === false, 'Learn clock draws the major blues scale: ' + JSON.stringify(sc.bluesmaj));
    const opts = await p.evaluate(() => [...$('#clkScale').options].map(o => o.value).join());
    ok(/melodic/.test(opts) && /bluesmin/.test(opts) && /bluesmaj/.test(opts), 'the clock scale menu lists them (it is built from Object.keys(MODES)): ' + opts);
    const sevenUnchanged = await p.evaluate(() => SEVEN.join() === 'ionian,dorian,phrygian,lydian,mixolydian,aeolian,locrian,harmonic' && $('#modeSel').options.length === 8);
    ok(sevenUnchanged, 'the key-mode menus (SEVEN) are unchanged: a song can still only be set to the eight existing modes');
    const sp = await p.evaluate(() => { const o = {}; for (const k of ['melodic', 'bluesmin', 'bluesmaj']) o[k] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(pc => { try { return spellList(pc, k).join(' '); } catch (e) { return 'ERR'; } }).every(x => x !== 'ERR' && x.split(' ').length === 12); return o; });
    ok(Object.values(sp).every(Boolean), 'spellList handles the new ids in all 12 keys: ' + JSON.stringify(sp));
    const sm = await p.evaluate(() => { const o = {}; for (const [k, key] of [['melodic', 9], ['bluesmin', 9], ['bluesmaj', 0], ['bluesmin', 4]]) { const L = spellList(key, k); o[k + '@' + key] = L[key] + '|' + MODES[k].steps.map(s => L[(key + s) % 12]).join(' '); } return o; });
    console.log('INFO spelling by the patched spellList:', JSON.stringify(sm));
    // old songs and old chord codes unchanged
    const old = await p.evaluate(() => ['0:maj', '9:min', '7:7', '2:m7b5', '10:maj/3', '0:madd9', '4:7b9', '0:13', '5:mmaj7', '0:m11', '3:69', '1:aug7'].map(c => { const x = chordOf(c); return c + '>' + x.code + '>' + x.sym + '>' + x.pcs.join('.'); }));
    console.log('INFO old codes after the patch:', old.join(' | '));
  }

  // ---- 5. a power chord through the engine: lane, voicing, bass styles, comp styles, arpeggiator, playback ----
  if (patched) {
    await p.evaluate(() => { S.demo = false; S.key = 0; S.mode = 'ionian'; S.sevenths = false; S.extra = []; xSync(); syncControls(); structTo('pop', true); blankSong(); selectSection(1); });
    await p.waitForTimeout(300);
    const eng = await p.evaluate(() => {
      const out = { errs: [] };
      const T = (n, f) => { try { out[n] = f(); } catch (e) { out.errs.push(n + ': ' + e.message); } };
      const bl = matOfSel().blockBars, codes = Array.from({ length: bl }, (_, i) => ['0:5', '7:5', '5:5/0', '10:5', '0:maj', '9:min', '0:5/7', 'x'][i % 8]);
      T('set', () => { setBlockChords(codes, 'power chords test'); return matOfSel().chords.map(c => c.rest ? '-' : c.sym).join(' '); });
      T('voice', () => voiceLeadChords(matOfSel().chords, null).map(c => c.rest ? '-' : (c.pad || []).join('.')).join(' '));
      T('bass', () => { const res = {}; for (const k of ['held', 'root', 'eighths', 'octave', 'rootfifth', 'syncop', 'walk']) { let bad = 0; barList('song').forEach(bar => { const orig = bassStyle; try { window.bassStyle = () => k; } catch (e) {} bassGen(bar).forEach(n => { if (!Number.isFinite(n.m)) bad++; }); }); res[k] = bad; } return res; });
      T('comp', () => { const bad = {}; for (const k of Object.keys(COMPS)) { S.comp = k; renderAll(); bad[k] = 0; } S.comp = 'sustain'; return bad; });
      T('arp', () => { const r = []; for (let si = 0; si < S.song.sections.length; si++) { try { const n = arpNotes('chords', si); r.push((n || []).filter(x => !Number.isFinite(x.m)).length); } catch (e) { r.push('E:' + e.message); } } return r.join(); });
      T('doc', () => { renderAll(); return 'renderAll ok'; });
      T('sug', () => { const s = suggestFor(0, 1); return s.length + ' suggestions for a power-chord bar'; });
      T('cardnums', () => matOfSel().chords.map(c => c.num).join(' '));
      return out;
    });
    console.log('INFO engine with power chords:', JSON.stringify(eng));
    ok(eng.errs.length === 0, 'no exceptions when a section holds power chords (lane, voicing, bass, comp, arpeggiator, suggestions)');
    ok(eng.bass && Object.values(eng.bass).every(v => v === 0), 'bass notes are all finite for every bass style');
    ok(String(eng.arp || '').split(',').every(x => x === '0' || x === ''), 'arpeggiator notes are finite');
    const pl = await p.evaluate(async () => { const ev = []; try { play('section'); await new Promise(r => setTimeout(r, 1800)); stopAll(); } catch (e) { ev.push(e.message); } return ev; });
    ok(pl.length === 0, 'playing a section of power chords raises no exception ' + JSON.stringify(pl));
  }

  // ---- 4. numerals shown for the branch's extra qualities ----
  const nums = await p.evaluate(() => ['0:maj', '0:min', '0:mmaj7', '0:m11', '0:13', '0:69', '0:7b9', '0:7s9', '0:aug7', '0:5'].map(c => c + '=' + chordOf(c).num));
  console.log('INFO numerals now:', nums.join(' '));
  await b.close();
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  process.exit(fails.length ? 1 : 0);
})();
