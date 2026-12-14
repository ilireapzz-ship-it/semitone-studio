// Empty piano in two hands (14 Dec, Jamie): ＋ Part › Empty › "Piano · two hands, empty" adds Piano right hand and Piano left hand with no notes.
// It works in a Teacher song (it writes nothing), while "Write it for me" piano stays refused there; it also works in an ordinary song.
const T = require('./_teach-harness.js');
(async () => {
  const h = await T.open('teach-piano-hands'), { p, ok } = h;
  await T.need(h, ['teachStart', 'teachOn'], 'Teacher mode');
  const st = await T.startTeacher(h);
  ok(!st.err && st.on === true, 'a Teacher song starts');
  const menu = await p.evaluate(() => { xMenu(document.querySelector('#addPartBtn')); const P = document.querySelector('#recipePop'), b = P.querySelector('[data-xdo="pianoblank"]'), w = P.querySelector('[data-xadd="piano"]');
    return { blank: !!b && b.offsetParent !== null, write: !!w && w.offsetParent !== null }; });
  ok(menu.blank, 'the ＋ Part menu shows "Piano · two hands, empty" in a Teacher song');
  ok(!menu.write, '"Write it for me" piano stays hidden in a Teacher song');
  const r = await p.evaluate(() => { const n0 = H.past.length; document.querySelector('#recipePop [data-xdo="pianoblank"]').click();
    const xs = xList(), R = xs.find(x => x.role === 'pianoR'), L = xs.find(x => x.role === 'pianoL'), cnt = x => Object.values(x.notes || {}).reduce((a, v) => a + (v || []).length, 0);
    return { R: R && R.name, L: L && L.name, notes: R && L ? cnt(R) + cnt(L) : -1, pair: R && L && R.pair === L.pair, sel: SHELL.part === (R && R.id), steps: H.past.length - n0, label: H.past.length ? (H.past[H.past.length - 1].label || '') : '', teach: teachOn() }; });
  ok(r.R === 'Piano right hand' && r.L === 'Piano left hand', 'two tracks, Piano right hand and Piano left hand: ' + JSON.stringify([r.R, r.L]));
  ok(r.notes === 0, 'they hold no notes (the teacher writes nothing): ' + r.notes);
  ok(r.pair && r.sel, 'the hands are a pair and the right hand is selected to write in');
  ok(r.steps === 1, 'one undo step: ' + r.steps + ' ' + r.label);
  ok(r.teach, 'the song is still a Teacher song');
  ok(await p.evaluate(() => { pianoAdd(); return xList().filter(x => x.role === 'pianoR').length === 1; }), 'Write it for me piano is still refused in a Teacher song');
  const u = await p.evaluate(() => { histUndo ? histUndo() : document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })); return xList().filter(x => /^piano[RL]$/.test(x.role)).length; });
  ok(u === 0, 'Undo takes both hands away: ' + u);
  await h.done();
})();
