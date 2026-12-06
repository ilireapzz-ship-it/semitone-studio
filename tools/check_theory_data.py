#!/usr/bin/env python3
"""Checker for the Teacher-mode data files: data/theory.json, schemas.json, style-briefs.json, lessons.json, glossary.json,
teach-flow.json (plus the sidecar galant-stages.json when present, and the new rules in coach.json).

It fails a file that has a chord code that does not parse, an id outside the G1 registry, a cross-reference that does not
resolve, a record without provenance, a banned word, a song title, or a plan fix-list 5.5 item that the data contradicts.
A file that does not exist yet is reported SKIP (never PASS), and a fix-list item whose data is not there yet is PENDING.

Run from the repo root:   python3 tools/check_theory_data.py
Options:
  --data DIR        data folder (default data)
  --html FILE       the page whose QUAL, MODES and GROOVES are the truth for codes (default web/semitone-studio.html)
  --g1 FILE         G1 registry twin (default tools/g1_registry.json, then data/g1_registry.json, then the team plan folder)
  --omt FILE        the book's text (omt.txt) for the eight-word overlap check; skipped when the file is absent
  --assume-d1       accept the qualities and scales D1 adds ('5'; melodic, bluesmin, bluesmaj) before the page has them
  --require-all     a missing file or a PENDING fix-list item is a failure (use at the end of the build)
  --selftest        inject known faults into the loaded data and show that each one is caught
Exit 0 only when there are no FAIL lines (and, with --require-all, no SKIP or PENDING).
Never imports the app; reads QUAL, MODES and GROOVES out of the page text, so a rename in the page shows up here.
"""
import argparse, copy, json, os, re, sys

KEBAB = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
CODE = re.compile(r'^(\d|1[01]):([A-Za-z0-9]+)(?:/(\d|1[01]))?$')
DEGREE = re.compile(r'^[b#]?[1-7](-[b#]?[1-7])?$')
SECTION_TYPES = ['intro', 'verse', 'pre', 'chorus', 'bridge', 'outro']
# OMT v2 chapter names (headings in omt.txt and the book's table of contents). Dashes are compared as '-', case ignored.
OMT_CHAPTERS = [
    'Blues Harmony', 'Blues-Based Schemas', 'Classical Schemas (in a Pop Context)', 'Four-Chord Schemas', 'Galant Schemas',
    'Galant Schemas - Summary', 'Introduction to Form in Popular Music', 'Introduction to Harmonic Schemas in Pop Music', 'Modal Schemas',
    'Puff Schemas', 'Substitutions', 'ii-V-I', 'Verse-Chorus Form', 'Embellishing Chords', 'Texture in Pop Music', 'Diatonic Modes',
    'Pentatonic and Blues Scales', 'Strengthening Endings with V7', 'Strengthening Endings with Strong Predominants',
    'Strengthening Endings with Subdominants', 'Introduction to Harmony, Cadences, and Phrase Endings', 'Mixture', 'Chromatic Mediants',
    'Introduction to Rhythm and Meter', 'Rhythm and Meter in Pop Music', 'Drum Patterns in Pop Music', 'Harmonic Rhythm', 'Form and Phrase in Pop Music']
BANNED_FALLBACK = ['wrong', 'error', 'mistake', 'should']

def norm_src(s):
    return re.sub(r'\s+', ' ', s.replace('–', '-').replace('—', '-')).strip().lower()
OMT_SET = {norm_src(x) for x in OMT_CHAPTERS}

# ---------------------------------------------------------------- reading the page and the registry
def read_page(path, assume_d1):
    t = open(path, encoding='utf-8').read()
    qual, modes, grooves = {}, [], []
    pat = re.compile(r"(?:'([^']+)'|([A-Za-z0-9]+)):\[\[([0-9,]+)\],'[^']*'\]")
    m = re.search(r"const QUAL=\{(.*?)\};\n", t, re.S)
    if not m: raise SystemExit('cannot find const QUAL in ' + path)
    for a, b, iv in pat.findall(m.group(1)): qual[a or b] = [int(x) for x in iv.split(',')]
    for m in re.finditer(r"Object\.assign\(QUAL,\{(.*?)\}\);", t, re.S):
        for a, b, iv in pat.findall(m.group(1)): qual[a or b] = [int(x) for x in iv.split(',')]
    m = re.search(r"const MODES=\{(.*?)\n\};?", t, re.S) or re.search(r"const MODES=\{(.*?)\};", t, re.S)
    if m: modes = re.findall(r"(?:^|[,{\n])\s*([a-z0-9]+):\{label:", m.group(1))
    i = t.find('const GROOVES={')
    if i >= 0: grooves = re.findall(r"\n\s*([a-z0-9]+):\{name:'", t[i:i + 6000])
    if assume_d1:
        qual.setdefault('5', [0, 7]); modes = modes + [x for x in ('melodic', 'bluesmin', 'bluesmaj') if x not in modes]
    return qual, modes, set(grooves)

def find_g1(arg, root):
    for p in [arg, os.path.join(root, 'tools', 'g1_registry.json'), os.path.join(root, 'data', 'g1_registry.json'),
              '/home/claude/team/plan/g1_registry.json']:
        if p and os.path.exists(p): return p
    raise SystemExit('g1_registry.json not found: pass --g1 (the checker needs it to reject unknown ids)')

# ---------------------------------------------------------------- result bookkeeping
class R:
    def __init__(self): self.rows = []
    def fail(self, f, where, msg): self.rows.append(('FAIL', f, where, msg))
    def warn(self, f, where, msg): self.rows.append(('WARN', f, where, msg))
    def n(self, lvl): return sum(1 for r in self.rows if r[0] == lvl)

# ---------------------------------------------------------------- generic helpers
def texts(o, path=''):
    """every (path, string) in a JSON value"""
    if isinstance(o, str): yield path, o
    elif isinstance(o, dict):
        for k, v in o.items(): yield from texts(v, f'{path}.{k}' if path else k)
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from texts(v, f'{path}[{i}]')

def parse_code(c):
    m = CODE.match(c) if isinstance(c, str) else None
    return (int(m.group(1)), m.group(2), None if m.group(3) is None else int(m.group(3))) if m else None

def chord_tones(code, QUAL):
    r, q, b = parse_code(code)
    return {(r + x) % 12 for x in QUAL[q]}

class Ctx:
    def __init__(self, G1, QUAL, MODES, GROOVES, rep, titles):
        self.G1, self.QUAL, self.MODES, self.GROOVES, self.rep, self.titles = G1, QUAL, MODES, GROOVES, rep, titles
        self.E = G1['enums']
        self.lessons = {x['id']: x for x in G1['lessons']}
        self.schema_g1 = {x['id']: x for x in G1['schemas']}
        self.galant = list(G1['galantIds']['ids'])
        self.rule_ids = {x['id'] for x in G1['rules']}
        self.banned = re.compile(r'\b(' + '|'.join(self.E.get('bannedWords', BANNED_FALLBACK)) + r')\b', re.I)
        self.stage_rank = {'K': 0, '1': 1, '2': 2, 'held': 9}

    def code(self, f, where, c, need_bass_in=False):
        p = parse_code(c)
        if not p: self.rep.fail(f, where, f'chord code {c!r} does not parse as offset:quality[/bass]'); return False
        if p[1] not in self.QUAL: self.rep.fail(f, where, f'quality {p[1]!r} is not a QUAL key (an unknown quality plays as maj)'); return False
        return True

    def provcheck(self, f, rec, where, need_src=True):
        E = self.E
        if rec.get('prov') not in E['prov']: self.rep.fail(f, where, f"prov {rec.get('prov')!r} not in {E['prov']}")
        if rec.get('c') not in E['c']: self.rep.fail(f, where, f"c {rec.get('c')!r} not in {E['c']}")
        src = rec.get('src')
        if need_src:
            if not isinstance(src, list) or not src or not all(isinstance(s, str) and s.strip() for s in src):
                self.rep.fail(f, where, 'src must be a non-empty list of strings'); return
            for s in src:
                if s.startswith('OMT v2, '):
                    if norm_src(s[8:]) not in OMT_SET: self.rep.fail(f, where, f'src {s!r}: chapter name not in the OMT chapter list')
                elif s.startswith('Note: '): pass          # corrected-misprint note, allowed after a chapter entry
                elif rec.get('prov') == 'OMT' and not any(x.startswith('OMT v2, ') for x in src):
                    self.rep.fail(f, where, f'prov OMT but src {s!r} is not "OMT v2, <chapter>"')
            if rec.get('prov') == 'OMT' and not any(x.startswith('OMT v2, ') for x in src):
                self.rep.fail(f, where, 'prov OMT needs at least one "OMT v2, <chapter>" source')

    def text_scan(self, f, data, where_prefix=''):
        for path, s in texts(data):
            m = self.banned.search(s)
            if m and not path.endswith('.id') and not re.search(r'(^|\.)(id|lesson|tool|layer|prov|c)$', path):
                self.rep.fail(f, where_prefix + path, f'banned word {m.group(0)!r} in "{s[:60]}"')
            for t in self.titles:
                if re.search(r'(?<![A-Za-z])' + re.escape(t) + r'(?![A-Za-z])', s, re.I):
                    self.rep.fail(f, where_prefix + path, f'song title {t!r} appears; no record may come from one song')

# ---------------------------------------------------------------- schemas.json
SCHEMA_KEYS = {'id', 'name', 'shape', 'families', 'mode', 'bars', 'prog', 'needsHalfBar', 'halfBarProg', 'minorReading', 'tonicAmbiguous',
               'approach', 'popFn', 'where', 'variants', 'line', 'ghost', 'mood', 'stage', 'lesson', 'prov', 'c', 'src'}
SCHEMA_REQ = SCHEMA_KEYS - {'halfBarProg', 'line', 'ghost'}

def check_schemas(cx, d):
    f, rep, E = 'schemas.json', cx.rep, cx.E
    if d.get('version') != 1: rep.fail(f, 'top', 'version must be 1')
    if not isinstance(d.get('about'), str) or 'Open Music Theory' not in d['about']: rep.fail(f, 'top', 'about must carry the credit line (Open Music Theory, CC BY-SA 4.0)')
    recs = d.get('schemas')
    if not isinstance(recs, list): rep.fail(f, 'top', 'schemas must be a list'); return
    ids = [r.get('id') for r in recs]
    if len(set(ids)) != len(ids): rep.fail(f, 'ids', 'duplicate ids')
    want = [x['id'] for x in cx.G1['schemas']] + cx.galant
    for i in want:
        if i not in ids: rep.fail(f, i, 'registry id has no record')
    for r in recs:
        i = r.get('id'); w = i or '?'
        if i not in want: rep.fail(f, w, 'id is not in the G1 registry'); continue
        if not KEBAB.match(i): rep.fail(f, w, 'id is not kebab-case')
        for k in SCHEMA_REQ - set(r): rep.fail(f, w, f'missing key {k}')
        for k in set(r) - SCHEMA_KEYS: rep.fail(f, w, f'unexpected key {k} (melody degrees may live only in ghost)')
        if r.get('shape') not in E['shape']: rep.fail(f, w, f"shape {r.get('shape')!r}")
        if r.get('stage') not in E['stage']: rep.fail(f, w, f"stage {r.get('stage')!r}")
        if r.get('mode') not in ('major', 'minor'): rep.fail(f, w, f"mode {r.get('mode')!r}")
        if not isinstance(r.get('families'), list) or not r['families']: rep.fail(f, w, 'families must be a non-empty list')
        if r.get('approach') not in ('authentic', 'plagal', 'skip', None): rep.fail(f, w, f"approach {r.get('approach')!r}")
        if not set(r.get('where') or []) <= set(SECTION_TYPES): rep.fail(f, w, f"where {r.get('where')!r} has an unknown section type")
        cx.provcheck(f, r, w)
        # lesson and registry agreement
        g = cx.schema_g1.get(i)
        if g:
            for k in ('name', 'shape', 'families', 'mode', 'stage', 'lesson', 'needsHalfBar', 'tonicAmbiguous'):
                if r.get(k) != g[k]: rep.fail(f, w, f'{k} {r.get(k)!r} differs from G1 {g[k]!r}')
        elif i in cx.galant:
            if r.get('stage') != cx.G1['galantIds']['stage']: rep.fail(f, w, 'galant records are stage 2')
            if 'galant' not in (r.get('families') or []): rep.fail(f, w, "galant records carry family 'galant'")
        L = cx.lessons.get(r.get('lesson'))
        if r.get('lesson') not in cx.lessons: rep.fail(f, w, f"lesson {r.get('lesson')!r} is not a G1 lesson id")
        elif cx.stage_rank[r['stage']] < cx.stage_rank[L['stage']]: rep.fail(f, w, f"ships (stage {r['stage']}) before its lesson {L['id']} (stage {L['stage']})")
        # chords
        half = r.get('needsHalfBar'); n = r.get('bars'); prog = r.get('prog') or []
        flat = []
        if half:
            if prog: rep.fail(f, w, 'needsHalfBar records keep prog empty')
            hb = r.get('halfBarProg')
            if not isinstance(hb, list) or len(hb) != n: rep.fail(f, w, 'halfBarProg must hold one entry per bar')
            else:
                if not any(len(b) > 1 for b in hb): rep.fail(f, w, 'needsHalfBar but no bar holds two chords')
                for k, b in enumerate(hb):
                    if not isinstance(b, list) or not b: rep.fail(f, w, f'halfBarProg bar {k + 1} empty')
                    else: flat += b
        else:
            if 'halfBarProg' in r: rep.fail(f, w, 'halfBarProg on a record that does not need it')
            if len(prog) != n: rep.fail(f, w, f'prog has {len(prog)} chords but bars is {n}')
            flat = list(prog)
        okc = all(cx.code(f, w, c) for c in flat)
        pf = r.get('popFn') or []
        if len(pf) != len(flat): rep.fail(f, w, f'popFn has {len(pf)} labels for {len(flat)} chords')
        if not set(pf) <= set(E['popFn']): rep.fail(f, w, 'popFn labels must be T, S or D')
        mr = r.get('minorReading')
        if mr is not None:
            if len(mr) != len(prog): rep.fail(f, w, 'minorReading length differs from prog')
            else:
                for a, b in zip(prog, mr):
                    if cx.code(f, w, b) and okc:
                        pa, pb = parse_code(a), parse_code(b)
                        if (pb[0] + 9) % 12 != pa[0] or pa[1] != pb[1]: rep.fail(f, w, f'minorReading {b} is not {a} seen from the relative minor tonic'); break
            if not r.get('tonicAmbiguous'): rep.fail(f, w, 'a minorReading means the tonic is ambiguous')
        # variants
        vids = set()
        for v in r.get('variants') or []:
            vi = v.get('id', '')
            if not vi.startswith(i + '.') or not KEBAB.match(vi.replace('.', '-', 1)): rep.fail(f, w, f'variant id {vi!r} must be "{i}.<name>"')
            if vi in vids: rep.fail(f, w, f'duplicate variant id {vi}')
            vids.add(vi)
            if not v.get('name') or 'note' not in v: rep.fail(f, vi, 'variant needs name and note')
            if not v.get('prog'): rep.fail(f, vi, 'variant has no prog')
            for c in v.get('prog') or []: cx.code(f, vi, c)
        # melody degrees only in ghost; line is bass offsets
        if 'line' in r:
            if len(r['line']) != n or not all(isinstance(x, int) and 0 <= x < 12 for x in r['line']): rep.fail(f, w, 'line must hold one bass offset (0-11) per bar')
            elif okc and not half:
                for k, c in enumerate(prog):
                    p = parse_code(c); b = p[0] if p[2] is None else p[2]
                    if b != r['line'][k]: rep.fail(f, w, f'bar {k + 1}: bass of {c} is {b} but line says {r["line"][k]}')
        if 'ghost' in r:
            if not all(isinstance(x, str) and DEGREE.match(x) for x in r['ghost']): rep.fail(f, w, 'ghost entries must be melody degrees like "5" or "1-b7"')
            if i in cx.galant and len(r['ghost']) != n: rep.fail(f, w, 'galant ghost needs one melody entry per stage')
        for k, c in enumerate(flat):
            if isinstance(c, str) and re.search(r'\b[1-7]\b', c) and ':' not in c: rep.fail(f, w, f'{c!r} looks like Roman or degree text, not a code')
        # mood
        m = r.get('mood')
        if m is not None:
            if not (isinstance(m, dict) and isinstance(m.get('say'), str) and m['say'].startswith('Writers often') and isinstance(m.get('src'), str) and m['src'].startswith('OMT v2, ')):
                rep.fail(f, w, 'mood must be {say:"Writers often ...", src:"OMT v2, <chapter>"} or null')
            elif norm_src(m['src'][8:]) not in OMT_SET: rep.fail(f, w, 'mood src chapter not in the OMT chapter list')
        if r.get('prov') in ('INFERENCE', 'VERIFY') and r.get('c') == 'high': rep.fail(f, w, f"prov {r['prov']} cannot have c high (the hint mark depends on it)")
        if half and r.get('prov') != 'VERIFY' and i == 'blues-jazz': rep.fail(f, w, 'jazz blues chords stay VERIFY')
    cx.text_scan(f, {k: v for k, v in d.items() if k != 'about'})
    # the builder never sees needsHalfBar records
    return recs

def check_galant_side(cx, side, recs):
    f, rep = 'galant-stages.json', cx.rep
    by = {r['id']: r for r in recs or []}
    S = side.get('schemas', {})
    for i in cx.galant:
        if i not in S: rep.fail(f, i, 'no sidecar entry'); continue
        st = S[i]['stages']; r = by.get(i)
        if r and len(st) != r['bars']: rep.fail(f, i, f"{len(st)} stages but schemas.json has {r['bars']} bars")
        for k, s in enumerate(st):
            w = f'{i} stage {k + 1}'
            if s.get('stage') != k + 1: rep.fail(f, w, 'stage numbering')
            if s.get('meter') not in ('S', 'W'): rep.fail(f, w, 'meter must be S or W (book labels)')
            if s.get('chordProv') not in ('OMT', 'STD', 'INFERENCE', 'VERIFY'): rep.fail(f, w, 'chordProv')
            if not s.get('figurePrinted') or not s.get('numeralPrinted'): rep.fail(f, w, 'figure and numeral as printed must be kept')
            if cx.code(f, w, s.get('code')) and r and not r['needsHalfBar'] and r['prog'][k] != s['code']: rep.fail(f, w, f"code {s['code']} differs from schemas.json {r['prog'][k]}")
            pc = parse_code(s.get('code') or '')
            if r and pc and 'line' in r and r['line'][k] != (pc[0] if pc[2] is None else pc[2]): rep.fail(f, w, 'bass differs from line in schemas.json')

# ---------------------------------------------------------------- the other five files (G1 shapes)
def check_theory(cx, d):
    f, rep = 'theory.json', cx.rep
    top = ['functions', 'nextChord', 'swaps', 'modeCues', 'sectionProps']
    for k in top:
        if k not in d: rep.fail(f, 'top', f'missing table {k}')
    seen = set()
    def idu(x, w):
        if x in seen: rep.fail(f, w, 'duplicate id')
        seen.add(x)
    for r in d.get('functions', []):
        w = r.get('id', '?'); idu(w, w); cx.code(f, w, r.get('code')); cx.provcheck(f, r, w)
        if r.get('mode') not in ('major', 'minor'): rep.fail(f, w, 'mode')
        if r.get('classical') not in cx.E['classicalFn']: rep.fail(f, w, 'classical label')
        if not set(r.get('pop', [])) <= set(cx.E['popFn']): rep.fail(f, w, 'pop labels')
        if r.get('lesson') not in cx.lessons: rep.fail(f, w, f"lesson {r.get('lesson')!r} not in G1")
    for r in d.get('nextChord', []):
        w = r.get('id', '?'); idu(w, w); cx.provcheck(f, r, w)
        for k in ('from',): cx.code(f, w, r.get(k))
        for k in ('usual', 'also', 'colour', 'backward'):
            for c in r.get(k, []): cx.code(f, w, c)
        if r.get('lesson') not in cx.lessons: rep.fail(f, w, f"lesson {r.get('lesson')!r} not in G1")
    for r in d.get('swaps', []):
        w = r.get('id', '?'); idu(w, w); cx.provcheck(f, r, w)
        if r.get('cat') not in cx.E['swapCat']: rep.fail(f, w, f"cat {r.get('cat')!r}")
        mk = r.get('make', {})
        if mk.get('from') not in ('this', 'next') or not (0 <= mk.get('offset', -1) < 12) or mk.get('quality') not in cx.QUAL:
            rep.fail(f, w, f'make {mk!r}: from this|next, offset 0-11, quality a QUAL key')
        if r.get('lesson') not in cx.lessons: rep.fail(f, w, f"lesson {r.get('lesson')!r} not in G1")
        if r.get('cat') == 'borrow' and not r.get('src'): rep.fail(f, w, 'mixture swaps carry their own source')
    for r in d.get('modeCues', []):
        w = r.get('id', '?'); cx.provcheck(f, r, w)
        if w not in cx.MODES: rep.fail(f, w, 'id is not a MODES id (scale ids follow MODES)')
        if r.get('versus') not in cx.MODES: rep.fail(f, w, f"versus {r.get('versus')!r} is not a MODES id")
        if not all(isinstance(x, int) and 0 <= x < 12 for x in r.get('colour', [])): rep.fail(f, w, 'colour must be offsets 0-11')
        for c in r.get('colourChords', []): cx.code(f, w, c)
        if r.get('lesson') not in cx.lessons: rep.fail(f, w, f"lesson {r.get('lesson')!r} not in G1")
    for r in d.get('sectionProps', []):
        w = r.get('id', '?'); cx.provcheck(f, r, w)
        if r.get('type') not in SECTION_TYPES: rep.fail(f, w, f"type {r.get('type')!r}")
        if r.get('role') not in [None] + [x['id'] for x in cx.G1['sectionRoles']]: rep.fail(f, w, f"role {r.get('role')!r} not in G1 sectionRoles")
        for p in r.get('props', []):
            if p.get('evid') not in cx.E['evid']: rep.fail(f, w, f"prop evid {p.get('evid')!r}")
            if p.get('rule') and p['rule'] not in cx.rule_ids: rep.fail(f, w, f"prop rule {p['rule']!r} not a G1 rule id")
    for r in d.get('chordFamilies', []):
        w = r.get('id', '?'); cx.provcheck(f, r, w)
        if w not in [x['id'] for x in cx.G1['notSchemas']]: rep.fail(f, w, 'chordFamilies id not in G1 notSchemas')
    cx.text_scan(f, {k: v for k, v in d.items() if k != 'about'})

def check_briefs(cx, d, schemas):
    f, rep = 'style-briefs.json', cx.rep
    cards = {c['id']: c for c in cx.G1['cards']}
    sch = {r['id']: r for r in schemas or []}
    for k in ('cards', 'byProfile', 'sources'):
        if k not in d: rep.fail(f, 'top', f'missing {k}')
    for c in d.get('cards', []):
        w = c.get('id', '?')
        if w not in cards: rep.fail(f, w, 'card id not in G1'); continue
        for p in c.get('profiles', []):
            if p not in cards[w]['profiles']: rep.fail(f, w, f'profile {p!r} not in G1 for this card')
        for g in c.get('grooves', []):
            if cx.GROOVES and g not in cx.GROOVES: rep.fail(f, w, f'groove {g!r} is not a GROOVES id in the page')
        for m in c.get('modes', []):
            if m.get('mode') not in cx.MODES: rep.fail(f, w, f"mode {m.get('mode')!r} not a MODES id")
            if m.get('weight') not in ('common', 'occasional', 'rare'): rep.fail(f, w, 'mode weight')
        for k in ('core', 'colour', 'rare'):
            for code in c.get('pool', {}).get(k, []): cx.code(f, w, code)
        for p in c.get('progressions', []):
            i = p.get('id')
            if i not in cx.schema_g1 and i not in cx.galant: rep.fail(f, w, f'progression {i!r} not a G1 schema id')
            if sch and i in sch and sch[i]['needsHalfBar']: rep.fail(f, w, f'progression {i!r} needs half bars; the Brief lists only builder-ready schemas')
            if p.get('likelihood') not in cx.E['likelihood']: rep.fail(f, w, 'likelihood')
        for fm in c.get('forms', []):
            for s in fm.get('sections', []):
                if s[0] not in SECTION_TYPES: rep.fail(f, w, f'form section {s[0]!r}')
        for r in c.get('checks', []):
            if r not in cx.rule_ids: rep.fail(f, w, f'check {r!r} not a G1 rule id')
        fl = c.get('feel', {})
        if not (isinstance(fl.get('felt'), list) and len(fl['felt']) == 2) or ('grid' not in fl): rep.fail(f, w, 'feel needs felt [lo,hi] and grid ([lo,hi] or null), stored apart')
        for blk in ('feel', 'pool', 'harmonicRhythm', 'melodyHabits'):
            if blk in c: cx.provcheck(f, c[blk], f'{w}.{blk}', need_src=False)
    cx.text_scan(f, {k: v for k, v in d.items() if k != 'about'})

def check_lessons(cx, d):
    f, rep = 'lessons.json', cx.rep
    ids = [x.get('id') for x in d.get('lessons', [])]
    reg = [x['id'] for x in cx.G1['lessons']]
    for i in reg:
        if i not in ids: rep.fail(f, i, 'G1 lesson has no record')
    for L in d.get('lessons', []):
        w = L.get('id', '?')
        if w not in reg: rep.fail(f, w, 'id not in G1'); continue
        if L.get('subject') not in cx.E['subject']: rep.fail(f, w, 'subject')
        for n in L.get('needs', []):
            if n not in reg: rep.fail(f, w, f'needs {n!r} not a lesson id')
            elif cx.stage_rank[cx.lessons[n]['stage']] > cx.stage_rank[cx.lessons[w]['stage']]: rep.fail(f, w, f'needs {n} which ships later')
        for r in L.get('rules', []):
            if r not in cx.rule_ids: rep.fail(f, w, f'rule {r!r} not a G1 rule id')
        for k, s in enumerate(L.get('steps', [])):
            if s.get('show') and s['show'] not in cx.E['show']: rep.fail(f, w, f"step {k + 1}: show {s['show']!r}")
            if s.get('try') and s['try'] not in cx.E['try'] and s['try'] != 'label-your-blocks': rep.fail(f, w, f"step {k + 1}: try {s['try']!r}")
        cx.provcheck(f, L, w)
    cx.text_scan(f, {k: v for k, v in d.items() if k != 'about'})

def check_glossary(cx, d):
    f, rep = 'glossary.json', cx.rep
    anchors = {a['id']: a['lesson'] for a in cx.G1['glossaryAnchors']}
    items = d.get('terms') or d.get('glossary') or []
    ids = [x.get('id') for x in items]
    for a in anchors:
        if a not in ids: rep.fail(f, a, 'G1 glossary anchor has no entry')
    for x in items:
        w = x.get('id', '?')
        if w in anchors and x.get('lesson') != anchors[w]: rep.fail(f, w, f"lesson {x.get('lesson')!r} differs from G1 anchor {anchors[w]!r}")
        if x.get('lesson') and x['lesson'] not in cx.lessons: rep.fail(f, w, 'lesson not in G1')
        cx.provcheck(f, x, w, need_src=False)
    cx.text_scan(f, {k: v for k, v in d.items() if k != 'about'})

def check_flow(cx, d):
    f, rep = 'teach-flow.json', cx.rep
    steps = d.get('steps') or []
    for s in steps:
        i = s.get('id') if isinstance(s, dict) else s
        if i not in cx.G1['flowSteps']: rep.fail(f, str(i), 'flow step not in G1 flowSteps')
        if isinstance(s, dict):
            if s.get('tool') and s['tool'] not in [t['key'] for t in cx.G1['toolKeys']]: rep.fail(f, str(i), f"tool {s['tool']!r} not a G1 tool key")
            if s.get('lesson') and s['lesson'] not in cx.lessons: rep.fail(f, str(i), 'lesson not in G1')
    cx.text_scan(f, {k: v for k, v in d.items() if k != 'about'})

# ---------------------------------------------------------------- fix list 5.5
def fixlist(cx, files, page_text, assume_d1):
    """returns [(n, status, text)] status PASS|FAIL|PENDING|MANUAL"""
    out = []
    def add(n, st, msg): out.append((n, st, msg))
    S = {r['id']: r for r in (files.get('schemas') or {}).get('schemas', [])}
    side = (files.get('galant') or {}).get('schemas', {})
    T = files.get('theory') or {}
    coach = files.get('coach') or {}
    briefs = files.get('styleBriefs') or {}
    lessons = {x['id']: x for x in (files.get('lessons') or {}).get('lessons', [])}
    have = lambda *ids: all(i in S for i in ids)
    def need(n, cond, msg):
        if cond is None: add(n, 'PENDING', msg + ' (data not present yet)')
        else: add(n, 'PASS' if cond else 'FAIL', msg)
    # 1
    if have('blues-jazz'):
        b = S['blues-jazz']; hb = b.get('halfBarProg') or []
        need(1, b['needsHalfBar'] and b['prog'] == [] and b['prov'] == 'VERIFY' and len(hb) == b['bars'] == 12 and len(hb[7]) == 2 and cx.parse_ok(hb[7]) ,
             'jazz blues: needsHalfBar, prog empty, prov VERIFY, 12 bars, bar 8 holds two chords (ii to V of the next bar)')
    else: need(1, None, 'jazz blues record')
    # 2
    if have('galant-cadenza-doppia', 'galant-evaded-cadence'):
        d, e = S['galant-cadenza-doppia'], S['galant-evaded-cadence']
        need(2, d['bars'] == 5 and e['line'] == [4, 5, 7, 4] and len(e['prog']) == 4,
             'Cadenza Doppia has five stages; Evaded Cadence has four stages and bass 3-4-5-3 (ledger G-EVADED relaxes the plan: ships as OMT)')
    else: need(2, None, 'doppia and evaded records')
    # 3, 4, 8 live in coach and theory
    rules = {x.get('id'): x for x in coach.get('rules', [])} if coach else {}
    r3 = rules.get('chorus-on-tonic'); r3b = rules.get('aaba-bridge-open')
    need(3, None if not (r3 and r3b) else ('most often' in r3.get('what', '') and 'AABA' in r3b.get('what', '')), 'coach: chorus-on-tonic says "most often"; aaba-bridge-open says AABA only')
    sw = {x.get('id'): x for x in T.get('swaps', [])} if T else {}
    ctd = next((x for k, x in sw.items() if 'common-tone' in k), None)
    need(4, None if not ctd else bool(ctd.get('when') and 'any' in ctd['when'].lower()), 'common-tone diminished: "any chord" in the jazz layer (swap record), "usually I or V" in the classical layer')
    # 5
    mc = {x.get('id'): x for x in T.get('modeCues', [])} if T else {}
    need(5, None if not mc else ('phrygian' in mc and 'locrian' not in mc and 'lydian' in mc), 'modeCues: Phrygian and Lydian present, no Locrian branch')
    # 6 qualities
    q = cx.QUAL
    ok6 = 'mmaj7' in q and '13' in q and '5' in q
    out.append((6, 'PASS' if ok6 else 'FAIL', f"page QUAL has mmaj7 ({'mmaj7' in q}), 13 ({'13' in q}), power chord 5 ({'5' in q})" + ('' if '5' in q else ' - D1 patch not applied to this page' if not assume_d1 else '')))
    # 7 pentatonic families: out of schemas, both VERIFY->(first confirmed, second corrected), second set [0,3,5,8,10]
    cf = {x.get('id'): x for x in T.get('chordFamilies', [])} if T else {}
    pent_in_schemas = [i for i in S if 'pentatonic' in i]
    if pent_in_schemas: add(7, 'FAIL', f'pentatonic records must stay out of schemas.json: {pent_in_schemas}')
    elif not cf: add(7, 'PENDING' if T else 'PENDING', 'pentatonic chord families not in schemas.json (PASS part); theory.json chordFamilies not present yet: second set must read [0,3,5,8,10] (ledger P-PENTA)')
    else:
        a, b = cf.get('pentatonic-minor-roots'), cf.get('pentatonic-major-roots')
        need(7, bool(a and b and a.get('roots') == [0, 3, 5, 7, 10] and b.get('roots') == [0, 3, 5, 8, 10]), 'chordFamilies roots [0,3,5,7,10] and [0,3,5,8,10]')
    # 8 devices / role tag
    sp = {x.get('id'): x for x in T.get('sectionProps', [])} if T else {}
    need(8, None if not sp else any(x.get('role') == 'post-chorus' for x in sp.values()), 'post-chorus carried as a role tag on a chorus section')
    # 9
    cards = briefs.get('cards') if briefs else None
    need(9, None if not cards else all(isinstance(c.get('feel', {}).get('felt'), list) and 'grid' in c.get('feel', {}) for c in cards), 'felt and grid tempo stored apart on every card')
    for n, t in ((10, 'swing ratio as a tempo-dependent range, light 1.3 to 1.6 PRACTICE'), (11, 'triple-meter snare on beat 3 "common option"; dembow positions'),
                 (12, 'backbeat and offbeat hats whitelisted; hypermeter period a variable'), (15, 'emergent tonic cue widened; fragile tonic gains its inversion list')):
        add(n, 'PENDING', t + ': needs theory.json or coach.json rules from role 2 (D2) or role 4 (D4); checker has no handle on them yet')
    # 13
    L = lessons.get('texture')
    need(13, None if not L else any('Texture in Pop Music' in s for s in L.get('src', [])), 'texture lesson cites OMT v2, Texture in Pop Music')
    # 14
    moods = [(i, r['mood']) for i, r in S.items() if r.get('mood')]
    if S:
        bad = [i for i, m in moods if not m['say'].startswith('Writers often')]
        un = [i for i, m in moods if 'unresolved' in m['say'].lower()]
        need(14, not bad and not un and all(r['mood'] is None or r['mood']['src'] for r in S.values()), f'moods ({len(moods)}) all "Writers often...", book-attributed, none "unresolved"')
    else: need(14, None, 'moods')
    # 16
    if have('circle-of-fifths'):
        c = S['circle-of-fifths']; need(16, c['mode'] == 'minor' and c['tonicAmbiguous'] and c['prog'] == ['0:min', '5:min', '10:maj', '3:maj'], 'circle of fifths: minor prototype i, iv, bVII, bIII, flagged ambiguous')
    else: need(16, None, 'circle-of-fifths')
    # 17
    if have('singer-songwriter', 'hopscotch'):
        ok = True
        for i in ('singer-songwriter', 'hopscotch'):
            r = S[i]; ok &= bool(r['minorReading']) and r['tonicAmbiguous'] and r['approach'] is not None and len(r['variants']) >= 1
        ok &= len(S['singer-songwriter']['variants']) >= 2
        need(17, ok, 'singer-songwriter and hopscotch: minor readings, rotations, tonicAmbiguous, approach set (plagal and skip)')
    else: need(17, None, 'singer-songwriter and hopscotch')
    # 18
    if have('lament', 'double-plagal', 'subtonic-shuttle'):
        lm = S['lament']; vids = {v['id'] for v in lm['variants']}
        ok = lm.get('line') == [0, 10, 8, 7] and {'lament.v7-turnaround', 'lament.passing-v6'} <= vids and len(lm['variants']) >= 4
        ok &= any(v['id'].endswith('.rotated') for v in S['double-plagal']['variants']) and bool(S['subtonic-shuttle']['variants'])
        need(18, ok, 'lament: bass line 1-b7-b6-5, passing chords, V7 turnaround, second family; double plagal rotation; subtonic shuttle minor variant')
    else: need(18, None, 'lament, double-plagal, subtonic-shuttle')
    # 19
    if have('puff', 'puff-major-iii', 'puff-minor'):
        need(19, all(S[i]['shape'] == 'opener' for i in ('puff', 'puff-major-iii', 'puff-minor')) and S['puff-minor']['mode'] == 'minor' and all(S[i]['variants'] for i in ('puff', 'puff-major-iii', 'puff-minor')),
             'puff: three openers (major, major with III#, minor), each with continuations')
    else: need(19, None, 'puff records')
    # 20
    if S:
        need(20, all(r['shape'] and len(r['popFn']) == (sum(map(len, r['halfBarProg'])) if r['needsHalfBar'] else len(r['prog'])) for r in S.values()), 'shape and popFn on every record')
    else: need(20, None, 'shape and popFn')
    # 21
    need(21, None if not S else (have('turnaround-jazz', 'turnaround-pop') and S['turnaround-jazz']['prog'] != S['turnaround-pop']['prog']), 'pop and jazz turnaround as two entries')
    # 22
    if side and S:
        exp = {'galant-quiescenza': 4}
        ok = all(len(side[i]['stages']) == S[i]['bars'] for i in cx.galant if i in side and i in S) and all(all(s.get('meter') and s.get('figurePrinted') for s in side[i]['stages']) for i in side)
        subs = all(S[i]['variants'] for i in ('galant-do-re-mi', 'galant-sol-fa-mi', 'galant-meyer') if i in S)
        need(22, ok and subs, 'galant: stage counts agree with the sidecar, metre and figures present, sub-parts as variants')
        # ledger N1-N6 as concrete assertions
        def code(i, k): return S[i]['prog'][k]
        led = {'N1 monte stage 2 is IV': code('galant-monte', 1) == '5:maj',
               'N2 quiescenza stage 2 is IV over the pedal': code('galant-quiescenza', 1) == '5:maj/0',
               'N3 fenaroli stage 3 is G7/D (STD)': code('galant-fenaroli', 2) == '7:7/2' and side['galant-fenaroli']['stages'][2]['chordProv'] == 'STD',
               'N4 indugio stages 1-3 are ii6/5': all(code('galant-indugio', k) == '2:m7/5' for k in range(3)),
               'N5 prinner stage 4 is root-position I': code('galant-prinner', 3) == '0:maj',
               'N6 every bass is a tone of its chord or a stated pedal': all(bass_ok(cx, S, side, i) for i in cx.galant)}
        for k, v in led.items(): add('22/' + k.split()[0], 'PASS' if v else 'FAIL', k)
    else: need(22, None, 'galant records and sidecar')
    # 23
    ok23 = not any(re.search(r'chord-?scale', k, re.I) for k in T) if T else None
    need(23, ok23 if (T and mc) else None, 'scale ids follow MODES; no chord-scale table for minor keys')
    # 24
    blob = json.dumps(files, ensure_ascii=False).lower()
    add(24, 'PASS' if 'pachelbel' not in blob else 'FAIL', 'no chromatic "Pachelbel" derivation in any file; mixture pivot count (4) belongs to theory.json and is not checkable until D2 lands')
    return out

def bass_ok(cx, S, side, i):
    r = S.get(i); s = side.get(i)
    if not r or not s: return False
    for k, st in enumerate(s['stages']):
        p = parse_code(r['prog'][k]); b = p[2] if p[2] is not None else p[0]
        if b not in chord_tones(r['prog'][k], cx.QUAL) and 'pedal' not in (st.get('note') or ''): return False
    return True

def _parse_ok(self, codes): return all(parse_code(c) and parse_code(c)[1] in self.QUAL for c in codes)
Ctx.parse_ok = _parse_ok

# ---------------------------------------------------------------- text overlap with the book (plan 9: eight-word run fails; five-word shingles listed)
def omt_grams(path):
    words = re.findall(r"[a-z0-9']+", open(path, encoding='utf-8', errors='ignore').read().lower())
    g8 = {hash(tuple(words[i:i + 8])) for i in range(len(words) - 7)}
    g5 = {hash(tuple(words[i:i + 5])) for i in range(len(words) - 4)}
    return g8, g5

def overlap(files, g8, g5, rep, skip_keys=('id', 'src', 'lesson', 'prov', 'c', 'code', 'prog', 'minorReading', 'variants.prog')):
    n5 = 0
    for fk, d in files.items():
        if fk in ('coach', 'galant'): continue
        fn = FILE_NAMES.get(fk, fk)
        for path, s in texts({k: v for k, v in d.items() if k != 'about'}):
            leaf = path.rsplit('.', 1)[-1]
            if re.sub(r'\[\d+\]', '', leaf) in skip_keys or path.startswith('schemas') and '.src[' in path: continue
            if CODE.match(s) or s.startswith('OMT v2, ') or s.startswith('Note: '): continue
            w = re.findall(r"[a-z0-9']+", s.lower())
            if len(w) >= 8 and any(hash(tuple(w[i:i + 8])) in g8 for i in range(len(w) - 7)): rep.fail(fn, path, f'eight-word run shared with omt.txt: "{s[:70]}"')
            elif len(w) >= 5 and any(hash(tuple(w[i:i + 5])) in g5 for i in range(len(w) - 4)):
                n5 += 1
                if n5 <= 12: rep.warn(fn, path, f'five-word shingle shared with omt.txt (role 8 reads it): "{s[:70]}"')
    if n5 > 12: rep.warn('(text)', '', f'{n5 - 12} more five-word shingle hits not listed')

# ---------------------------------------------------------------- driver
FILE_NAMES = {'theory': 'theory.json', 'schemas': 'schemas.json', 'styleBriefs': 'style-briefs.json', 'lessons': 'lessons.json', 'glossary': 'glossary.json', 'teachFlow': 'teach-flow.json'}

def song_titles(data_dir):
    t = set()
    for fn, pick in (('progressions.json', lambda d: [s.get('song') for v in d.get('profiles', {}).values() for s in v]),
                     ('style-library.json', lambda d: [s.get('song') for p in d.get('profiles', []) for s in p.get('songsAnalysed', [])])):
        p = os.path.join(data_dir, fn)
        if os.path.exists(p):
            try:
                for x in pick(json.load(open(p, encoding='utf-8'))):
                    if x and (len(x) >= 9 or ' ' in x.strip()): t.add(x.strip())
            except Exception: pass
    return sorted(t, key=len, reverse=True)

def run(args, quiet=False):
    root = os.getcwd()
    G1 = json.load(open(find_g1(args.g1, root), encoding='utf-8'))
    QUAL, MODES, GROOVES = read_page(args.html, args.assume_d1)
    rep = R(); cx = Ctx(G1, QUAL, MODES, GROOVES, rep, song_titles(args.data))
    status = {}; files = {}
    for key, fn in FILE_NAMES.items():
        p = os.path.join(args.data, fn)
        if not os.path.exists(p): status[fn] = 'SKIP (file not present)'; continue
        try: files[key] = json.load(open(p, encoding='utf-8'))
        except Exception as e: rep.fail(fn, 'file', f'not valid JSON: {e}'); status[fn] = 'FAIL'; continue
        status[fn] = 'checked'
    gp = os.path.join(args.data, 'galant-stages.json')
    if os.path.exists(gp): files['galant'] = json.load(open(gp, encoding='utf-8')); status['galant-stages.json'] = 'checked (sidecar, not embedded)'
    cp = os.path.join(args.data, 'coach.json')
    if os.path.exists(cp): files['coach'] = json.load(open(cp, encoding='utf-8'))
    schemas = None
    if 'schemas' in files: schemas = check_schemas(cx, files['schemas'])
    if 'galant' in files: check_galant_side(cx, files['galant'], schemas)
    if 'theory' in files: check_theory(cx, files['theory'])
    if 'styleBriefs' in files: check_briefs(cx, files['styleBriefs'], schemas)
    if 'lessons' in files: check_lessons(cx, files['lessons'])
    if 'glossary' in files: check_glossary(cx, files['glossary'])
    if 'teachFlow' in files: check_flow(cx, files['teachFlow'])
    for k in ('theory', 'styleBriefs', 'lessons', 'glossary', 'teachFlow'):
        if k in files and (not isinstance(files[k].get('about'), str) or not files[k]['about'].strip()): rep.fail(FILE_NAMES[k], 'top', 'about (credit line) missing')
        if k in files and files[k].get('version') != 1: rep.fail(FILE_NAMES[k], 'top', 'version must be 1')
    if args.omt and os.path.exists(args.omt):
        g8, g5 = omt_grams(args.omt); overlap(files, g8, g5, rep, ); status['(text overlap vs omt.txt)'] = 'checked'
    else: status['(text overlap vs omt.txt)'] = 'SKIP (omt.txt not found: pass --omt)'
    fx = fixlist(cx, files, None, args.assume_d1)
    return rep, cx, status, fx, files

def selftest(args):
    """Each fault is injected into a deep copy of the real schemas.json; the checker must report at least one FAIL naming it."""
    G1 = json.load(open(find_g1(args.g1, os.getcwd()), encoding='utf-8'))
    QUAL, MODES, GROOVES = read_page(args.html, args.assume_d1)
    base = json.load(open(os.path.join(args.data, 'schemas.json'), encoding='utf-8'))
    def mk(fn):
        d = copy.deepcopy(base); R_ = {r['id']: r for r in d['schemas']}; fn(d, R_); return d
    faults = [
        ('unknown quality in prog', lambda d, r: r['doo-wop']['prog'].__setitem__(1, '9:wobble'), 'QUAL key'),
        ('code not parseable', lambda d, r: r['doo-wop']['prog'].__setitem__(1, 'vi'), 'does not parse'),
        ('offset out of range', lambda d, r: r['doo-wop']['prog'].__setitem__(0, '12:maj'), 'does not parse'),
        ('id not in G1', lambda d, r: r['doo-wop'].__setitem__('id', 'doo-wopp'), 'not in the G1 registry'),
        ('missing provenance', lambda d, r: r['doo-wop'].pop('prov'), 'prov'),
        ('bad prov value', lambda d, r: r['doo-wop'].__setitem__('prov', 'GUESS'), 'prov'),
        ('missing src', lambda d, r: r['doo-wop'].__setitem__('src', []), 'src'),
        ('OMT chapter not real', lambda d, r: r['doo-wop'].__setitem__('src', ['OMT v2, Chapter That Is Not There']), 'chapter name'),
        ('prog length differs from bars', lambda d, r: r['doo-wop'].__setitem__('bars', 5), 'prog has'),
        ('needsHalfBar with prog', lambda d, r: r['blues-jazz'].__setitem__('prog', ['0:7']), 'prog empty'),
        ('halfBarProg on a plain record', lambda d, r: r['doo-wop'].__setitem__('halfBarProg', [['0:maj']] * 4), 'does not need'),
        ('variant id not prefixed', lambda d, r: r['doo-wop']['variants'][0].__setitem__('id', 'rotated'), 'variant id'),
        ('variant unknown quality', lambda d, r: r['doo-wop']['variants'][0]['prog'].__setitem__(0, '0:zzz'), 'QUAL key'),
        ('mood not "Writers often"', lambda d, r: r['aeolian-cadence']['mood'].__setitem__('say', 'This sounds triumphant.'), 'mood'),
        ('mood invented for a record', lambda d, r: r['doo-wop'].__setitem__('mood', {'say': 'This is sad.', 'src': 'OMT v2, Four-Chord Schemas'}), 'mood'),
        ('melody degrees outside ghost', lambda d, r: r['galant-romanesca'].__setitem__('melody', ['1', '5']), 'unexpected key'),
        ('ghost not degrees', lambda d, r: r['galant-romanesca'].__setitem__('ghost', ['C', 'G', 'A', 'E']), 'ghost entries'),
        ('line disagrees with chord bass', lambda d, r: r['galant-romanesca']['line'].__setitem__(1, 5), 'bass of'),
        ('banned word', lambda d, r: r['doo-wop']['variants'][0].__setitem__('note', 'you should use this'), 'banned word'),
        ('lesson not in G1', lambda d, r: r['doo-wop'].__setitem__('lesson', 'no-such-lesson'), 'lesson'),
        ('ships before its lesson', lambda d, r: r['singer-songwriter'].__setitem__('stage', 'K'), 'differs from G1'),
        ('G1 field drift (shape)', lambda d, r: r['aeolian-shuttle'].__setitem__('shape', 'cadence'), 'differs from G1'),
        ('inference marked high', lambda d, r: r['turnaround-jazz'].update(prov='INFERENCE', c='high'), 'hint mark'),
        ('popFn length', lambda d, r: r['doo-wop']['popFn'].pop(), 'popFn has'),
        ('minorReading not the same chords', lambda d, r: r['hopscotch']['minorReading'].__setitem__(0, '8:min'), 'minorReading'),
        ('Roman text as a code', lambda d, r: r['doo-wop']['prog'].__setitem__(0, 'IV'), 'does not parse'),
        ('song title in text', lambda d, r: r['doo-wop']['variants'][0].__setitem__('note', 'as heard in Good Luck, Babe!'), 'song title'),
        ('missing credit line', lambda d, r: d.__setitem__('about', 'Chords.'), 'credit line'),
        ('missing registry record', lambda d, r: d['schemas'].remove(r['plagal-vamp']), 'no record'),
    ]
    titles = ['Good Luck, Babe!', 'Pink Pony Club'] + song_titles(args.data)
    ok = True; lines = []
    for name, fn, expect in faults:
        d = mk(fn); rep = R(); cx = Ctx(G1, QUAL, MODES, GROOVES, rep, titles)
        try: check_schemas(cx, d)
        except Exception as e: rep.fail('schemas.json', '?', f'checker crashed: {e}')
        hit = [r for r in rep.rows if r[0] == 'FAIL' and expect.lower() in r[3].lower()]
        res = 'caught' if hit else ('MISSED' if not rep.n('FAIL') else f'caught, but not as "{expect}"')
        if not hit: ok = False
        lines.append(f'  {res:8} {name}' + (f'   -> {hit[0][2]}: {hit[0][3][:90]}' if hit else ''))
    if args.omt and os.path.exists(args.omt):
        g8, g5 = omt_grams(args.omt)
        para = next(l for l in open(args.omt, encoding='utf-8', errors='ignore').read().splitlines()[15000:] if len(l.split()) >= 14 and l.isascii() and re.fullmatch(r"[A-Za-z ,.']+", l))
        quote = ' '.join(para.split()[:12])
        d = copy.deepcopy(base); d['schemas'][5]['variants'][0]['note'] = quote
        rr = R(); overlap({'schemas': d}, g8, g5, rr)
        hit = [x for x in rr.rows if x[0] == 'FAIL' and 'eight-word' in x[3]]
        lines.append(f"  {'caught' if hit else 'MISSED':8} twelve words copied from the book into a note   -> {hit[0][3][:80] if hit else ''}")
        ok = ok and bool(hit); faults.append(None)
    rep = R(); check_schemas(Ctx(G1, QUAL, MODES, GROOVES, rep, titles), copy.deepcopy(base))
    clean = rep.n('FAIL') == 0
    lines.append(f"  {'clean' if clean else 'NOT CLEAN'}    unmodified schemas.json gives {rep.n('FAIL')} FAIL")
    print('SELFTEST (faults injected into a copy of schemas.json)'); print('\n'.join(lines))
    print(f"selftest: {sum(1 for l in lines if l.strip().startswith('caught'))}/{len(faults)} faults caught; {'OK' if ok and clean else 'FAILED'}")
    return ok and clean

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--data', default='data'); ap.add_argument('--html', default='web/semitone-studio.html'); ap.add_argument('--g1')
    ap.add_argument('--omt', default='/home/claude/omt/omt.txt'); ap.add_argument('--assume-d1', action='store_true'); ap.add_argument('--require-all', action='store_true'); ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest: sys.exit(0 if selftest(a) else 1)
    rep, cx, status, fx, files = run(a)
    print('FILES')
    for k, v in status.items(): print(f'  {k:22} {v}')
    print(f'CODES: QUAL has {len(cx.QUAL)} qualities, MODES has {len(cx.MODES)} ids; G1 has {len(cx.schema_g1)} schemas, {len(cx.galant)} galant ids, {len(cx.lessons)} lessons')
    if 'schemas' in files:
        recs = files['schemas']['schemas']
        ncodes = sum((sum(map(len, r['halfBarProg'])) if r['needsHalfBar'] else len(r['prog'])) + sum(len(v['prog']) for v in r['variants']) for r in recs)
        print(f"schemas.json: {len(recs)} records, {sum(len(r['variants']) for r in recs)} variants, {ncodes} chord codes parsed")
    print('PLAN FIX LIST 5.5')
    for n, st, msg in fx: print(f'  {str(n):9} {st:8} {msg}')
    print('PROBLEMS')
    for lvl, f, w, m in rep.rows: print(f'  {lvl} {f} {w}: {m}')
    nf = rep.n('FAIL') + sum(1 for x in fx if x[1] == 'FAIL')
    pend = sum(1 for x in fx if x[1] == 'PENDING'); skip = sum(1 for v in status.values() if v.startswith('SKIP'))
    print(f'RESULT: {nf} FAIL, {rep.n("WARN")} WARN, {pend} fix-list items PENDING, {skip} files SKIPPED')
    print(f'ISSUES {nf}')
    print(f'WARNINGS {rep.n("WARN")}')
    if a.require_all and (pend or skip): print('--require-all: pending items and missing files count as failure'); nf += pend + skip
    sys.exit(1 if nf else 0)

if __name__ == '__main__':
    main()
