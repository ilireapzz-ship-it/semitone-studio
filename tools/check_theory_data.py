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
  --stage K|1|2     newest shipped stage (default K): lessons.json must hold a record for every registry lesson up to it, and no others are demanded
  --lint FILE|none  role 8's name lint (title_artist_lyric_lint.py): its FAIL results fail the run, its FLAGs are warnings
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
        self.glossary_ids = set(); self.tails = {}
        norm = lambda t: re.sub(r'[\s_-]+', ' ', t.replace('\u2019', "'")).strip()
        self.title_by = {norm(t).lower(): t for t in titles if norm(t)}
        alts = sorted(self.title_by, key=len, reverse=True)
        self.title_re = re.compile(r'(?<![A-Za-z])(' + '|'.join(re.escape(x).replace(r'\ ', r'\s+') for x in alts) + r')(?![A-Za-z])', re.I) if alts else None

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

    # ---- exact id exemption (rev 4). A value escapes the title scan only when it sits at a path G1 defines as an id or id reference
    # AND is a member of the registered list for that field. A value at an id path that is not a member is a failure of its own.
    def exempt_paths(self, f, doc):
        G, E, rep = self.G1, self.E, self.rep
        ex = set()
        def ok(path, v, allowed, what):
            if isinstance(v, str) and v in allowed: ex.add(path)
            else: rep.fail(f, path, f'{what} {v!r} is not in the registered list')
        def lst(base, xs, allowed, what):
            for k, v in enumerate(xs or []): ok(f'{base}[{k}]', v, allowed, what)
        cards = {c['id']: c for c in G['cards']}
        profiles = {p for c in G['cards'] for p in c['profiles']} | set(G['byProfile'])
        built = {p for c in G['cards'] for p in c['builtIn']}
        recs = {p for c in G['cards'] for p in c['records']}
        sch = set(self.schema_g1) | set(self.galant)
        glos = {a['id'] for a in G['glossaryAnchors']} | self.glossary_ids
        if f == 'style-briefs.json':
            for i, c in enumerate(doc.get('cards') or []):
                b = f'cards[{i}]'
                ok(b + '.id', c.get('id'), set(cards), 'card id')
                lst(b + '.profiles', c.get('profiles'), profiles, 'profile id'); lst(b + '.builtIn', c.get('builtIn'), built, 'built-in style id')
                lst(b + '.records', c.get('records'), recs, 'research record id'); lst(b + '.checks', c.get('checks'), self.rule_ids, 'rule id')
                if self.GROOVES: lst(b + '.grooves', c.get('grooves'), self.GROOVES, 'groove id')
                for k, p in enumerate(c.get('progressions') or []): ok(f'{b}.progressions[{k}].id', p.get('id'), sch, 'schema id')
                for k, x in enumerate(c.get('breakIt') or []):
                    v = x.get('id')
                    if isinstance(v, str) and re.fullmatch(re.escape(str(c.get('id'))) + r'\.[a-z0-9]+(-[a-z0-9]+)*', v): ex.add(f'{b}.breakIt[{k}].id'); self.tails[f'{b}.breakIt[{k}].id'] = str(c.get('id')) + '.'
                    else: rep.fail(f, f'{b}.breakIt[{k}].id', f'{v!r} must be "<card id>.<kebab-case name>"')
            for k, v in (doc.get('byProfile') or {}).items():
                if k in G['byProfile']: ex.add(f'byProfile.{k}#key')
                else: rep.fail(f, f'byProfile.{k}#key', f'profile id {k!r} is not in the registered list')
                lst(f'byProfile.{k}', v, set(cards), 'card id')
            for k in (doc.get('sources') or {}):
                if re.fullmatch(r'W-[A-Z0-9]+(-[A-Z0-9]+)*', k): ex.add(f'sources.{k}#key'); self.tails[f'sources.{k}#key'] = 'W-'
                else: rep.fail(f, f'sources.{k}#key', f'source key {k!r} must look like W-NAME')
        elif f == 'lessons.json':
            for i, L in enumerate(doc.get('lessons') or []):
                b = f'lessons[{i}]'
                ok(b + '.id', L.get('id'), set(self.lessons), 'lesson id'); lst(b + '.needs', L.get('needs'), set(self.lessons), 'lesson id')
                lst(b + '.rules', L.get('rules'), self.rule_ids, 'rule id'); lst(b + '.glossary', L.get('glossary'), glos, 'glossary id')
                if isinstance(L.get('sandbox'), dict): ok(b + '.sandbox.mode', L['sandbox'].get('mode'), set(self.MODES), 'mode id')
                for k, st in enumerate(L.get('steps') or []):
                    sb = f'{b}.steps[{k}]'
                    if 'show' in st: ok(sb + '.show', st['show'], set(E['show']), 'show id')
                    if isinstance(st.get('try'), dict) and 'type' in st['try']: ok(sb + '.try.type', st['try']['type'], set(E['try']), 'try type')
                    if isinstance(st.get('hear'), dict) and 'groove' in st['hear'] and self.GROOVES: ok(sb + '.hear.groove', st['hear']['groove'], self.GROOVES, 'groove id')
        elif f == 'glossary.json':
            items = next((doc[k] for k in ('terms', 'glossary', 'entries') if isinstance(doc.get(k), list)), [])
            for i, x in enumerate(items):
                key = next(k for k in ('terms', 'glossary', 'entries') if isinstance(doc.get(k), list))
                if x.get('id') in {a['id'] for a in G['glossaryAnchors']}: ex.add(f'{key}[{i}].id')
                if x.get('lesson') in self.lessons: ex.add(f'{key}[{i}].lesson')
        elif f == 'teach-flow.json':
            tools = {t['key'] for t in G['toolKeys']} | {'lesson:' + l for l in self.lessons}
            acts = {a['id'] for a in G['teachActs']}; conds = set(E['doneTest']) | set(E['state']) | {'!' + x for x in set(E['doneTest']) | set(E['state'])}
            fr = doc.get('firstRun') or {}
            if 'where' in fr: ok('firstRun.where', fr['where'], set(G['flowSteps']), 'flow step id')
            for i, st in enumerate(doc.get('steps') or []):
                b = f'steps[{i}]'
                ok(b + '.id', st.get('id'), set(G['flowSteps']), 'flow step id')
                if st.get('next') is not None: ok(b + '.next', st.get('next'), set(G['flowSteps']), 'flow step id')
                lst(b + '.tools', st.get('tools'), tools, 'tool key'); lst(b + '.lessons', st.get('lessons'), set(self.lessons), 'lesson id')
                if isinstance(st.get('done'), dict): ok(b + '.done.test', st['done'].get('test'), set(E['doneTest']), 'done test')
                for k, bt in enumerate(st.get('buttons') or []): ok(f'{b}.buttons[{k}].act', bt.get('act'), acts, 'action id')
                for k, v in enumerate(st.get('variants') or []): lst(f'{b}.variants[{k}].when', v.get('when'), conds, 'condition')
                for k, w in enumerate(st.get('whatNext') or []):
                    lst(f'{b}.whatNext[{k}].when', w.get('when'), conds, 'condition')
                    if w.get('tool') is not None: ok(f'{b}.whatNext[{k}].tool', w['tool'], tools, 'tool key')
                    if isinstance(w.get('alt'), dict) and w['alt'].get('tool') is not None: ok(f'{b}.whatNext[{k}].alt.tool', w['alt']['tool'], tools, 'tool key')
            for k, e in enumerate(doc.get('askMenu') or []): ok(f'askMenu[{k}].tool', e.get('tool'), tools, 'tool key')
            for k in doc.get('jobs') or {}:
                if k in SECTION_TYPES or k in [r['id'] for r in G['sectionRoles']]: ex.add(f'jobs.{k}#key')
                else: rep.fail(f, f'jobs.{k}#key', f'jobs key {k!r} is not a section type or role id')
            for k in doc.get('topics') or {}:
                if k in self.rule_ids: ex.add(f'topics.{k}#key')
                else: rep.fail(f, f'topics.{k}#key', f'topics key {k!r} is not a G1 rule id')
        elif f == 'schemas.json':
            for i, r in enumerate(doc.get('schemas') or []):
                b = f'schemas[{i}]'
                ok(b + '.id', r.get('id'), sch, 'schema id'); ok(b + '.lesson', r.get('lesson'), set(self.lessons), 'lesson id')
                for k, v in enumerate(r.get('variants') or []):
                    vid = v.get('id')
                    if isinstance(vid, str) and re.fullmatch(re.escape(str(r.get('id'))) + r'\.[a-z0-9]+(-[a-z0-9]+)*', vid): ex.add(f'{b}.variants[{k}].id'); self.tails[f'{b}.variants[{k}].id'] = str(r.get('id')) + '.'
        elif f == 'theory.json':
            for tbl in ('functions', 'nextChord', 'swaps', 'modeCues'):
                for i, r in enumerate(doc.get(tbl) or []):
                    if 'lesson' in r: ok(f'{tbl}[{i}].lesson', r['lesson'], set(self.lessons), 'lesson id')
            for i, r in enumerate(doc.get('modeCues') or []):
                ok(f'modeCues[{i}].id', r.get('id'), set(self.MODES), 'mode id'); ok(f'modeCues[{i}].versus', r.get('versus'), set(self.MODES), 'mode id')
        return ex

    def text_scan(self, f, data, where_prefix=''):
        ex = self.exempt_paths(f, data)
        def walk(o, path=''):
            if isinstance(o, str): yield path, o, False
            elif isinstance(o, dict):
                for k, v in o.items():
                    p = f'{path}.{k}' if path else k
                    yield p + '#key', k, True
                    yield from walk(v, p)
            elif isinstance(o, list):
                for n, v in enumerate(o): yield from walk(v, f'{path}[{n}]')
        for path, s, is_key in walk(data):
            leaf = re.sub(r'\[\d+\]', '', path.split('#')[0]).rsplit('.', 1)[-1]
            if not is_key:
                m = self.banned.search(s)
                if m and path not in ex and not re.fullmatch(r'(id|lesson|tool|layer|prov|c)', leaf):
                    self.rep.fail(f, where_prefix + path, f'banned word {m.group(0)!r} in "{s[:60]}"')
            if path in ex and path not in self.tails: continue
            if path in self.tails: s = s[len(self.tails[path]):]
            flat = re.sub(r'[\s_-]+', ' ', s.replace('\u2019', "'"))
            m = self.title_re.search(flat) if self.title_re else None
            if m:
                t = self.title_by.get(re.sub(r'[\s_-]+', ' ', m.group(1)).lower(), m.group(1))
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
            if r.get('lesson') != cx.G1['galantIds'].get('lesson', 'galant-patterns'): rep.fail(f, w, f"galant records teach through {cx.G1['galantIds'].get('lesson', 'galant-patterns')!r}, not {r.get('lesson')!r}")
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
    cx.text_scan(f, d)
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
    ns = {x['id']: x for x in cx.G1['notSchemas'] if x.get('goesTo', '').endswith('chordFamilies')}
    for r in d.get('chordFamilies', []):
        w = r.get('id', '?'); cx.provcheck(f, r, w)
        t = cx.G1.get('aliases', {}).get(w, w)
        if w != t: rep.warn(f, w, f'old id: G1 renamed it to {t!r} (alias accepted); use the new id')
        if t not in ns: rep.fail(f, w, 'chordFamilies id not in G1 notSchemas'); continue
        if r.get('roots') != ns[t].get('roots'): rep.fail(f, w, f"roots {r.get('roots')} differ from G1 {ns[t].get('roots')}")
    cx.text_scan(f, d)

def check_briefs(cx, d, schemas):
    f, rep = 'style-briefs.json', cx.rep
    cards = {c['id']: c for c in cx.G1['cards']}
    sch = {r['id']: r for r in schemas or []}
    for k in ('cards', 'byProfile', 'sources'):
        if k not in d: rep.fail(f, 'top', f'missing {k}')
    CARD_KEYS = {'id', 'label', 'kind', 'stage', 'records', 'profiles', 'builtIn', 'tagline', 'feel', 'meters', 'modes', 'pool', 'progressions', 'harmonicRhythm', 'forms', 'grooves', 'layers', 'melodyHabits', 'production', 'mood', 'breakIt', 'checks', 'evidence'}
    for c in d.get('cards', []):
        for k in set(c) - CARD_KEYS: rep.fail(f, c.get('id', '?'), f'unexpected card key {k!r} (not in the G1 card shape)')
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
    cx.text_scan(f, d)

def hear_codes(cx, f, w, h):
    """hear is {codes:[...], bars?} | {groove:id} | {ab:[{label,codes},{label,codes}]}: stock material, playback only"""
    if not isinstance(h, dict): cx.rep.fail(f, w, 'hear must be an object'); return
    if 'codes' in h:
        if not set(h) <= {'codes', 'bars'}: cx.rep.fail(f, w, 'hear {codes} allows only codes and bars')
        for c in h['codes']: cx.code(f, w + '.hear', c)
        if 'bars' in h and not (isinstance(h['bars'], int) and h['bars'] > 0): cx.rep.fail(f, w, 'hear.bars must be a positive integer')
    elif 'groove' in h:
        if set(h) != {'groove'}: cx.rep.fail(f, w, 'hear {groove} allows only groove')
        if cx.GROOVES and h['groove'] not in cx.GROOVES: cx.rep.fail(f, w, f"groove {h['groove']!r} is not a GROOVES id in the page")
    elif 'ab' in h:
        ab = h['ab']
        if set(h) != {'ab'} or not isinstance(ab, list) or len(ab) != 2: cx.rep.fail(f, w, 'hear.ab must be exactly two {label, codes} options'); return
        for k, o in enumerate(ab):
            if not (isinstance(o, dict) and o.get('label') and isinstance(o.get('codes'), list) and o['codes']): cx.rep.fail(f, w, f'hear.ab[{k}] needs label and codes'); continue
            for c in o['codes']: cx.code(f, w + f'.hear.ab[{k}]', c)
    else: cx.rep.fail(f, w, 'hear must hold codes, groove or ab')

def check_lessons(cx, d, stage):
    f, rep = 'lessons.json', cx.rep
    items = d.get('lessons')
    if not isinstance(items, list): rep.fail(f, 'top', 'lessons must be a list'); return
    reg = {x['id']: x for x in cx.G1['lessons']}
    ids = [x.get('id') for x in items]
    if len(set(ids)) != len(ids): rep.fail(f, 'ids', 'duplicate lesson ids')
    shipped = [i for i, x in reg.items() if cx.stage_rank[x['stage']] <= cx.stage_rank[stage]]
    for i in shipped:
        if i not in ids: rep.fail(f, i, f'lesson has stage {reg[i]["stage"]}, which has shipped (--stage {stage}), but the file has no record')
    for L in items:
        w = L.get('id', '?')
        if w not in reg: rep.fail(f, w, 'id not in G1'); continue
        g = reg[w]
        for k in ('subject', 'title', 'stage'):
            if L.get(k) != g[k]: rep.fail(f, w, f'{k} {L.get(k)!r} differs from G1 {g[k]!r}')
        if L.get('subject') not in cx.E['subject']: rep.fail(f, w, 'subject')
        for k in ('needs', 'rules', 'steps', 'sandbox', 'glossary'):
            if k not in L: rep.fail(f, w, f'missing key {k}')
        for n in L.get('needs', []):
            if n not in reg: rep.fail(f, w, f'needs {n!r} not a lesson id')
            elif cx.stage_rank[reg[n]['stage']] > cx.stage_rank[g['stage']]: rep.fail(f, w, f'needs {n} which ships later')
            elif n not in ids and cx.stage_rank[reg[n]['stage']] <= cx.stage_rank[stage]: rep.fail(f, w, f'needs {n}, which has no record')
        for r in L.get('rules', []):
            if r not in cx.rule_ids: rep.fail(f, w, f'rule {r!r} not a G1 rule id')
        sb = L.get('sandbox')
        if sb is not None:
            if not (isinstance(sb, dict) and isinstance(sb.get('key'), int) and 0 <= sb['key'] < 12 and sb.get('mode') in cx.MODES and isinstance(sb.get('codes'), list) and sb['codes']):
                rep.fail(f, w, 'sandbox must be {key 0-11, mode a MODES id, codes:[...]} or null')
            else:
                for c in sb['codes']: cx.code(f, w + '.sandbox', c)
        steps = L.get('steps') or []
        if not 3 <= len(steps) <= 6: rep.fail(f, w, f'{len(steps)} steps; a lesson has 3 to 6')
        need_sb = False
        for k, s in enumerate(steps):
            ww = f'{w} step {k + 1}'
            if not isinstance(s.get('say'), str) or not s['say'].strip(): rep.fail(f, ww, 'say is required'); continue
            n = len(re.findall(r"[A-Za-z0-9\u2019'\u266d{}?\u25b6]+", s['say']))
            if n > 60: rep.fail(f, ww, f'say is {n} words; at most 60')
            if not set(s) <= {'say', 'show', 'hear', 'try'}: rep.fail(f, ww, f'unexpected keys {sorted(set(s) - {"say", "show", "hear", "try"})}')
            if s.get('show') and s['show'] not in cx.E['show']: rep.fail(f, ww, f"show {s['show']!r} not in {cx.E['show']}")
            if 'hear' in s: hear_codes(cx, f, ww, s['hear'])
            if 'try' in s:
                t = s['try']
                if not isinstance(t, dict): rep.fail(f, ww, 'try must be an object {type, on, prompt}, never a bare string'); continue
                if set(t) != {'type', 'on', 'prompt'}: rep.fail(f, ww, f'try keys must be type, on, prompt (got {sorted(t)})')
                if t.get('type') not in cx.E['try']: rep.fail(f, ww, f"try.type {t.get('type')!r} not in {cx.E['try']}")
                if t.get('on') not in ('section', 'sandbox'): rep.fail(f, ww, f"try.on {t.get('on')!r} must be section or sandbox")
                if not isinstance(t.get('prompt'), str) or not t['prompt'].strip(): rep.fail(f, ww, 'try.prompt is required')
                if t.get('on') == 'section': need_sb = True
                if t.get('on') == 'sandbox' and sb is None: rep.fail(f, ww, 'try on the sandbox but the lesson has no sandbox')
        if steps and 'try' not in steps[-1]: rep.fail(f, w, 'the last step needs a try')
        if need_sb and sb is None: rep.fail(f, w, "try.on 'section' falls back to the sandbox, so the lesson needs one")
        cx.provcheck(f, L, w)
    cx.text_scan(f, d)

def check_glossary(cx, d):
    f, rep = 'glossary.json', cx.rep
    items = next((d[k] for k in ('terms', 'glossary', 'entries') if isinstance(d.get(k), list)), None)
    if items is None: rep.fail(f, 'top', 'no list of terms (expected terms, glossary or entries)'); return
    anchors = {a['id']: a['lesson'] for a in cx.G1['glossaryAnchors']}
    ids = [x.get('id') for x in items]
    if len(set(ids)) != len(ids): rep.fail(f, 'ids', 'duplicate ids')
    for a in anchors:
        if a not in ids: rep.fail(f, a, 'G1 glossary anchor has no entry')
    for x in items:
        w = x.get('id', '?')
        if not KEBAB.match(str(w)): rep.fail(f, w, 'id is not kebab-case')
        for k in ('term', 'short', 'aka', 'lesson', 'stage'):
            if k not in x: rep.fail(f, w, f'missing key {k}')
        if not isinstance(x.get('aka', []), list): rep.fail(f, w, 'aka must be a list')
        if isinstance(x.get('short'), str) and len(re.findall(r'[.?!](\s|$)', x['short'])) > 1: rep.fail(f, w, 'short is one sentence')
        if w in anchors and x.get('lesson') != anchors[w]: rep.fail(f, w, f"lesson {x.get('lesson')!r} differs from G1 anchor {anchors[w]!r}")
        if x.get('lesson') is not None and x.get('lesson') not in cx.lessons: rep.fail(f, w, 'lesson not in G1')
        if x.get('stage') not in cx.E['stage']: rep.fail(f, w, f"stage {x.get('stage')!r}")
        cx.provcheck(f, x, w, need_src=False)
    cx.text_scan(f, d)

STEP_REQ = {'id', 'playerStep', 'title', 'enter', 'done', 'whatNext', 'next', 'tools', 'lessons', 'ask', 'stage', 'prov'}
STEP_OPT = {'enterTitle', 'variants', 'chatty', 'doneSay', 'buttons'}

def check_flow(cx, d, stage):
    f, rep, G = 'teach-flow.json', cx.rep, cx.G1
    for k in ('firstRun', 'steps', 'labels', 'jobs', 'askMenu', 'topics', 'small'):
        if k not in d: rep.fail(f, 'top', f'missing table {k}')
    tools = {t['key'] for t in G['toolKeys']}
    def tool_ok(t, w):
        if t in tools: return
        m = re.match(r'^lesson:(.+)$', t or '')
        if m and m.group(1) in cx.lessons: return
        rep.fail(f, w, f'tool {t!r} is not a G1 tool key')
    acts = {a['id'] for a in G['teachActs']}
    conds = set(cx.E['doneTest']) | set(cx.E['state'])
    def cond_ok(c, w):
        if c.lstrip('!') not in conds: rep.fail(f, w, f'condition {c!r} is not a done-test or state id')
    fr = d.get('firstRun') or {}
    if fr.get('where') not in G['flowSteps']: rep.fail(f, 'firstRun', f"where {fr.get('where')!r} is not a flow step")
    steps = d.get('steps') or []
    ids = [s.get('id') for s in steps]
    order = [x for x in G['flowSteps'] if x in ids]
    if ids != order: rep.fail(f, 'steps', f'step ids must follow the registry order {G["flowSteps"]}; got {ids}')
    for s in steps:
        w = s.get('id', '?')
        if w not in G['flowSteps']: rep.fail(f, w, 'step id not in G1 flowSteps'); continue
        for k in STEP_REQ - set(s): rep.fail(f, w, f'missing key {k}')
        for k in set(s) - STEP_REQ - STEP_OPT: rep.fail(f, w, f'unexpected key {k}')
        if s.get('stage') not in cx.E['stage']: rep.fail(f, w, f"stage {s.get('stage')!r}")
        if s.get('playerStep') is not None and s.get('playerStep') not in range(1, 7): rep.fail(f, w, 'playerStep must be 1-6 or null')
        dn = s.get('done') or {}
        if dn.get('test') not in cx.E['doneTest']: rep.fail(f, w, f"done.test {dn.get('test')!r} not in the doneTest enum")
        nxt = s.get('next')
        if nxt is None:
            if w != 'package': rep.fail(f, w, 'next may be null on package only')
        elif nxt not in G['flowSteps']: rep.fail(f, w, f'next {nxt!r} is not a flow step')
        for t in s.get('tools') or []: tool_ok(t, w)
        for l in s.get('lessons') or []:
            if l not in cx.lessons: rep.fail(f, w, f'lesson {l!r} not in G1')
        for b in s.get('buttons') or []:
            if b.get('act') not in acts: rep.fail(f, w, f"button act {b.get('act')!r} is not a G1 teach action")
        for k in ('job', 'style', 'notices'):
            if not isinstance((s.get('ask') or {}).get(k), bool): rep.fail(f, w, f'ask.{k} must be a boolean')
        for v in s.get('variants') or []:
            for c in v.get('when', []): cond_ok(c, w + ' variant')
        wn = s.get('whatNext') or []
        if not wn: rep.fail(f, w, 'whatNext is empty')
        else:
            if wn[-1].get('when') != []: rep.fail(f, w, 'the last whatNext entry needs when: [] so there is always an answer')
            for e in wn:
                for c in e.get('when', []): cond_ok(c, w + ' whatNext')
                if e.get('tool'): tool_ok(e['tool'], w + ' whatNext')
                if e.get('alt') and e['alt'].get('tool'): tool_ok(e['alt']['tool'], w + ' whatNext.alt')
    for k in (d.get('jobs') or {}):
        if k not in SECTION_TYPES and k not in [r['id'] for r in G['sectionRoles']]: rep.fail(f, 'jobs', f'key {k!r} is not a section type or role id')
    for k in (d.get('topics') or {}):
        if k not in cx.rule_ids: rep.fail(f, 'topics', f'key {k!r} is not a G1 rule id')
    for e in d.get('askMenu') or []: tool_ok(e.get('tool'), 'askMenu')
    if stage == 'K':
        kset = [x for x in G['flowSteps'] if x in ('switch', 'brief', 'planner', 'write.chords')]
        have = [x for x in ids if x in kset]
        if have != kset: rep.fail(f, 'steps', f'stage K needs the steps {kset}; has {ids}')
    cx.text_scan(f, d)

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
    elif not cf: add(7, 'PENDING' if T else 'PENDING', 'pentatonic chord families not in schemas.json (PASS part); theory.json chordFamilies not present yet: pentatonic-flat6-roots must read [0,3,5,8,10] (ledger P-PENTA)')
    else:
        al = cx.G1.get('aliases', {}); cf = {al.get(k, k): v for k, v in cf.items()}
        a, b = cf.get('pentatonic-minor-roots'), cf.get('pentatonic-flat6-roots')
        need(7, bool(a and b and a.get('roots') == [0, 3, 5, 7, 10] and b.get('roots') == [0, 3, 5, 8, 10]), 'chordFamilies roots [0,3,5,7,10] and [0,3,5,8,10] (ids pentatonic-minor-roots, pentatonic-flat6-roots)')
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
                     ('style-library.json', lambda d: [y for p in d.get('profiles', []) for s in p.get('songsAnalysed', []) for y in (s.get('song'), s.get('album'))])):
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
    gl = files.get('glossary') or {}
    cx.glossary_ids = {x.get('id') for k in ('terms', 'glossary', 'entries') if isinstance(gl.get(k), list) for x in gl[k] if x.get('id') in {a['id'] for a in G1['glossaryAnchors']}}
    schemas = None
    if 'schemas' in files: schemas = check_schemas(cx, files['schemas'])
    if 'galant' in files: check_galant_side(cx, files['galant'], schemas)
    if 'theory' in files: check_theory(cx, files['theory'])
    if 'styleBriefs' in files: check_briefs(cx, files['styleBriefs'], schemas)
    if 'lessons' in files: check_lessons(cx, files['lessons'], args.stage)
    if 'glossary' in files: check_glossary(cx, files['glossary'])
    if 'teachFlow' in files: check_flow(cx, files['teachFlow'], args.stage)
    for k in ('theory', 'styleBriefs', 'lessons', 'glossary', 'teachFlow'):
        if k in files and (not isinstance(files[k].get('about'), str) or not files[k]['about'].strip()): rep.fail(FILE_NAMES[k], 'top', 'about (credit line) missing')
        if k in files and files[k].get('version') != 1: rep.fail(FILE_NAMES[k], 'top', 'version must be 1')
    if args.omt and os.path.exists(args.omt):
        g8, g5 = omt_grams(args.omt); overlap(files, g8, g5, rep, ); status['(text overlap vs omt.txt)'] = 'checked'
    else: status['(text overlap vs omt.txt)'] = 'SKIP (omt.txt not found: pass --omt)'
    status['(name lint, role 8)'] = run_lint(args, rep, [os.path.join(args.data, n) for n in list(FILE_NAMES.values()) + ['galant-stages.json'] if os.path.exists(os.path.join(args.data, n))])
    fx = fixlist(cx, files, None, args.assume_d1)
    return rep, cx, status, fx, files

LINT_DEFAULT = '/home/claude/team/build/modules/T1/tools/text_checks/title_artist_lyric_lint.py'
def find_lint(args):
    if args.lint: return args.lint
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'title_artist_lyric_lint.py')
    return here if os.path.exists(here) else LINT_DEFAULT

def run_lint(args, rep, paths, quiet_sources=False):
    """Role 8's title, artist and lyric lint (T1) over the data files. Its FAIL results are failures here; its FLAGs are warnings for a human read."""
    if args.lint == 'none': rep.warn('(name lint)', '', 'skipped by --lint none: artist names, one-word titles and the about line were not checked'); return 'SKIPPED (--lint none)'
    lint = find_lint(args)
    if not os.path.exists(lint): rep.fail('(name lint)', '', f'role 8 lint not found at {lint}: ship tools/title_artist_lyric_lint.py or pass --lint FILE (or --lint none to skip on purpose)'); return 'FAILED (not found)'
    if not paths: return 'SKIP (no data files)'
    import subprocess, tempfile
    with tempfile.TemporaryDirectory() as td:
        js = os.path.join(td, 'lint.json')
        cmd = [sys.executable, '-I', lint, '--data', args.data, '--out', os.path.join(td, 'lint.md'), '--json', js] + (['--corpus', args.omt] if args.omt and os.path.exists(args.omt) else []) + paths
        r = subprocess.run(cmd, capture_output=True, text=True)
        try: d = json.load(open(js, encoding='utf-8'))
        except Exception: rep.fail('(name lint)', '', f'the lint did not produce a report (exit {r.returncode}): {(r.stderr or r.stdout)[-200:]}'); return 'FAILED TO RUN'
    for x in d.get('fail', []): rep.fail(os.path.basename(x.get('file', '?')), x.get('where', ''), f"name lint: {x.get('kind', x.get('rule', '?'))} {x.get('name', x.get('text', ''))!r} ({x.get('why') or 'distinct name'})")
    for x in d.get('flag', []): rep.warn(os.path.basename(x.get('file', '?')), x.get('where', ''), f"name lint flag for a human read: {x.get('kind', '?')} {x.get('name', '?')!r}")
    for x in d.get('lyric', []): rep.warn(os.path.basename(x.get('file', '?')), x.get('where', x.get('line', '')), f"lyric-like text for a human read ({x.get('rule', '?')}): {str(x.get('text', ''))[:60]!r}")
    return f"checked ({len(d.get('fail', []))} fail, {len(d.get('flag', []))} flag)"

def brief_fixture(G1, GROOVES):
    c0 = G1['cards'][0]
    card = {'id': c0['id'], 'label': c0['label'], 'kind': 'card', 'stage': c0['stage'], 'records': list(c0['records']), 'profiles': list(c0['profiles']), 'builtIn': list(c0['builtIn']),
            'tagline': 'Slow pulse, few chords.', 'progressions': [{'id': 'aeolian-shuttle', 'likelihood': 'typical', 'prov': 'INFERENCE', 'c': 'low'}],
            'grooves': [sorted(GROOVES)[0]] if GROOVES else [], 'checks': ['section-contrast'], 'mood': ['Writers often keep it quiet.'],
            'production': [{'say': 'Reverb is part of the sound.', 'prov': 'INFERENCE', 'c': 'low', 'src': 'W-DREAM'}],
            'breakIt': [{'id': c0['id'] + '.break-dry', 'change': 'A dry vocal', 'effect': 'The haze lifts.'}]}
    return {'version': 1, 'about': 'fixture', 'cards': [card], 'byProfile': {k: list(v) for k, v in G1['byProfile'].items() if c0['id'] in v}, 'sources': {'W-DREAM': {'title': 'A source', 'url': '', 'note': 'x'}}}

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
        ok = ok and bool(hit)
    rep = R(); check_schemas(Ctx(G1, QUAL, MODES, GROOVES, rep, titles), copy.deepcopy(base))
    clean = rep.n('FAIL') == 0
    lines.append(f"  {'clean' if clean else 'NOT CLEAN'}    unmodified schemas.json gives {rep.n('FAIL')} FAIL")
    # lessons.json and teach-flow.json: valid fixtures built from G1's own example and flow step list, then faults
    L0, F0 = fixtures(G1)
    def run_l(d, stage='K'):
        rr = R(); check_lessons(Ctx(G1, QUAL, MODES, GROOVES, rr, titles), d, stage); return rr
    def run_f(d):
        rr = R(); check_flow(Ctx(G1, QUAL, MODES, GROOVES, rr, titles), d, 'K'); return rr
    for nm, rr in (('lessons fixture', run_l(L0)), ('flow fixture', run_f(F0))):
        c = rr.n('FAIL') == 0; clean = clean and c
        lines.append(f"  {'clean' if c else 'NOT CLEAN'}    unmodified {nm} gives {rr.n('FAIL')} FAIL" + ('' if c else ' ' + str([x[2:] for x in rr.rows if x[0] == 'FAIL'][:2])))
    def ls(fn): d = copy.deepcopy(L0); fn(d, d['lessons'][0]); return d
    lfaults = [
        ('try is a bare string', lambda d, L: L['steps'][-1].__setitem__('try', 'spot-it'), 'must be an object'),
        ('try type not in the enum', lambda d, L: L['steps'][-1]['try'].__setitem__('type', 'quiz'), 'try.type'),
        ('try.on neither section nor sandbox', lambda d, L: L['steps'][-1]['try'].__setitem__('on', 'song'), 'try.on'),
        ('last step has no try', lambda d, L: L['steps'][-1].pop('try'), 'last step needs a try'),
        ('try on section, no sandbox', lambda d, L: L.__setitem__('sandbox', None), 'sandbox'),
        ('seven steps', lambda d, L: L['steps'].extend([copy.deepcopy(L['steps'][0])] * 4), 'steps; a lesson has 3 to 6'),
        ('step over 60 words', lambda d, L: L['steps'][0].__setitem__('say', ' '.join(['word'] * 61)), 'at most 60'),
        ('chord code in hear does not parse', lambda d, L: L['steps'][0]['hear']['ab'][0]['codes'].__setitem__(0, 'IV'), 'does not parse'),
        ('unknown quality inside hear', lambda d, L: L['steps'][0]['hear']['ab'][1]['codes'].__setitem__(1, '7:wobble'), 'QUAL key'),
        ('hear.ab with one option', lambda d, L: L['steps'][0]['hear']['ab'].pop(), 'exactly two'),
        ('hear groove not in GROOVES', lambda d, L: L['steps'][0].__setitem__('hear', {'groove': 'no-such-groove'}), 'GROOVES'),
        ('sandbox code bad', lambda d, L: L['sandbox']['codes'].__setitem__(0, '0:zzz'), 'QUAL key'),
        ('sandbox mode not in MODES', lambda d, L: L['sandbox'].__setitem__('mode', 'wobbly'), 'sandbox must be'),
        ('show not in enum', lambda d, L: L['steps'][0].__setitem__('show', 'hologram'), 'show'),
        ('banned word in say', lambda d, L: L['steps'][1].__setitem__('say', 'You should end on home.'), 'banned word'),
        ('lesson id not in G1', lambda d, L: L.__setitem__('id', 'no-such-lesson'), 'not in G1'),
        ('title differs from G1', lambda d, L: L.__setitem__('title', 'Something else'), 'title'),
        ('rule id not in G1', lambda d, L: L['rules'].append('no-such-rule'), 'rule'),
        ('shipped lesson missing', lambda d, L: d['lessons'].pop(1), 'has shipped'),
    ]
    for name, fn, expect in lfaults:
        rr = run_l(ls(fn)); hit = [r for r in rr.rows if r[0] == 'FAIL' and expect.lower() in r[3].lower()]
        if not hit: ok = False
        lines.append(f"  {'caught' if hit else 'MISSED':8} lessons: {name}" + (f'   -> {hit[0][3][:80]}' if hit else ''))
    def fs(fn): d = copy.deepcopy(F0); fn(d, d['steps']); return d
    ffaults = [
        ('next null on a step other than package', lambda d, S: S[0].__setitem__('next', None), 'package only'),
        ('next is not a step', lambda d, S: S[0].__setitem__('next', 'nowhere'), 'not a flow step'),
        ('done test not in the enum', lambda d, S: S[1]['done'].__setitem__('test', 'has-vibes'), 'doneTest'),
        ('condition unknown', lambda d, S: S[1]['whatNext'].insert(0, {'when': ['!no-such-state'], 'say': 'Hi.', 'tool': 'brief'}), 'condition'),
        ('last whatNext has a condition', lambda d, S: S[1]['whatNext'][-1].__setitem__('when', ['brief-seen']), 'when: []'),
        ('tool not a G1 key', lambda d, S: S[1]['tools'].append('hammer'), 'tool'),
        ('lesson not in G1', lambda d, S: S[1]['lessons'].append('no-such-lesson'), 'not in G1'),
        ('steps out of order', lambda d, S: S.reverse(), 'registry order'),
        ('missing key', lambda d, S: S[2].pop('ask'), 'missing key'),
        ('button act not a teach action', lambda d, S: S[0].__setitem__('buttons', [{'label': 'Go', 'act': 'no.such.act'}]), 'teach action'),
        ('banned word in an enter line', lambda d, S: S[2]['enter'].append('That chord is a mistake.'), 'banned word'),
        ('topic key not a rule id', lambda d, S: d.__setitem__('topics', {'no-such-rule': 'x'}) if isinstance(d, dict) else None, None),
    ]
    for name, fn, expect in ffaults[:-1]:
        d = fs(fn); rr = run_f(d); hit = [r for r in rr.rows if r[0] == 'FAIL' and expect.lower() in r[3].lower()]
        if not hit: ok = False
        lines.append(f"  {'caught' if hit else 'MISSED':8} flow: {name}" + (f'   -> {hit[0][3][:80]}' if hit else ''))
    d = copy.deepcopy(F0); d['topics'] = {'no-such-rule': 'x'}; rr = run_f(d); hit = [r for r in rr.rows if r[0] == 'FAIL' and 'G1 rule id' in r[3]]
    if not hit: ok = False
    lines.append(f"  {'caught' if hit else 'MISSED':8} flow: topics key not a rule id" + (f'   -> {hit[0][3][:80]}' if hit else ''))
    d = copy.deepcopy(F0); d['firstRun']['where'] = 'nowhere'; rr = run_f(d); hit = [r for r in rr.rows if r[0] == 'FAIL' and 'firstRun' in r[2]]
    if not hit: ok = False
    lines.append(f"  {'caught' if hit else 'MISSED':8} flow: firstRun.where not a step" + (f'   -> {hit[0][3][:80]}' if hit else ''))
    # the title scan and the exact id exemption: role 8's 24 planted names (D9-rev3.review.md) on a card file built from the registry
    T = 'Summertime Sadness'; ttl = ['Summertime Sadness', 'Born to Die', 'Video Games', 'Honeymoon']
    BF = brief_fixture(G1, GROOVES)
    def scan_b(doc):
        rr = R(); cx = Ctx(G1, QUAL, MODES, GROOVES, rr, ttl); check_briefs(cx, doc, None); return {(r[2], r[3]) for r in rr.rows if r[0] == 'FAIL'}
    b0 = scan_b(BF); c = lambda d: d['cards'][0]
    def setdef(d, k, v): c(d).setdefault(k, []).append(v)
    plants = [
        ('title in tagline', lambda d: c(d).__setitem__('tagline', 'Like ' + T)),
        ('title in builtIn', lambda d: setdef(d, 'builtIn', T)), ('title in records', lambda d: setdef(d, 'records', T)),
        ('title in grooves', lambda d: setdef(d, 'grooves', T)), ('title in profiles', lambda d: setdef(d, 'profiles', T)),
        ('title in checks', lambda d: setdef(d, 'checks', T)),
        ('title as a byProfile value', lambda d: d['byProfile'].__setitem__(next(iter(d['byProfile'])), [T])),
        ('title as a byProfile key', lambda d: d['byProfile'].__setitem__(T, [c(d)['id']])),
        ('title in breakIt[].id', lambda d: c(d)['breakIt'][0].__setitem__('id', T)),
        ('title in progressions[].id', lambda d: c(d)['progressions'][0].__setitem__('id', T)),
        ('title as a sources key', lambda d: d['sources'].__setitem__(T, {'title': 'x', 'url': '', 'note': ''})),
        ('title in a sources title', lambda d: d['sources'].__setitem__('W-X', {'title': T, 'url': '', 'note': ''})),
        ('title in a new card field named glossary', lambda d: c(d).__setitem__('glossary', [T])),
        ('title in a new card field named rules', lambda d: c(d).__setitem__('rules', T)),
        ('title in a field named tool', lambda d: c(d)['production'][0].__setitem__('tool', T)),
        ('title under an object nested in records', lambda d: c(d).__setitem__('records', [{'say': T}])),
        ('title in the file about line', lambda d: d.__setitem__('about', 'x ' + T)),
        ('title Born to Die in tagline', lambda d: c(d).__setitem__('tagline', 'Born to Die mood')),
        ('title Video Games in tagline', lambda d: c(d).__setitem__('tagline', 'Video Games mood')),
        ('title with doubled spaces', lambda d: c(d).__setitem__('tagline', 'summertime  sadness')),
        ('id-shaped string in a text field is NOT exempt', lambda d: c(d).__setitem__('tagline', 'try lana-honeymoon here')),
        ('registered id in the wrong list (a card id under builtIn)', lambda d: setdef(d, 'builtIn', c(d)['id'])),
        ('title as a nested id one level down', lambda d: c(d)['production'][0].__setitem__('id', T)),
        ('title in a label', lambda d: c(d).__setitem__('label', T)),
        ('title in a mood line', lambda d: c(d)['mood'].append(T)),
    ]
    plants += [
        ('hyphen-joined title in a tagline', lambda d: c(d).__setitem__('tagline', 'try summertime-sadness here')),
        ('underscore-joined title in a tagline', lambda d: c(d).__setitem__('tagline', 'try summertime_sadness here')),
        ('title as the tail of a breakIt id', lambda d: c(d)['breakIt'][0].__setitem__('id', c(d)['id'] + '.summertime-sadness')),
        ('title as a sources key', lambda d: d['sources'].__setitem__('W-SUMMERTIME-SADNESS', {'title': 'x', 'url': '', 'note': ''})),
        ('hyphen-joined title in a source url', lambda d: d['sources']['W-DREAM'].__setitem__('url', 'https://example.org/wiki/Summertime-Sadness')),
    ]
    for nm, fn in plants:
        d = copy.deepcopy(BF); fn(d); new = scan_b(d) - b0
        good = bool(new)
        if not good: ok = False
        lines.append(f"  {'caught' if good else 'MISSED':8} planted title: {nm}" + (f'   -> {sorted(new)[0][1][:70]}' if good else ''))
    # exempt fields really are exempt: the real registered ids, unchanged, give no new failure (the baseline carries the profile ids)
    rr = R(); Ctx(G1, QUAL, MODES, GROOVES, rr, ['Honeymoon', 'Pink Pony Club']).text_scan('style-briefs.json', BF)
    good = not rr.n('FAIL'); ok = ok and good
    lines.append(f"  {'caught' if good else 'MISSED':8} planted title: registered ids with a title word in them (lana-honeymoon) are not flagged")
    # the lint itself: missing is a failure, --lint none is only a warning, and a lyric-like entry is a finding, not a crash
    import tempfile
    class A: pass
    a1 = A(); a1.lint = '/nonexistent/lint.py'; a1.data = args.data; a1.omt = args.omt
    rr = R(); run_lint(a1, rr, ['x.json']); good = rr.n('FAIL') >= 1; ok = ok and good
    lines.append(f"  {'caught' if good else 'MISSED':8} lint: a missing lint fails the run")
    a2 = A(); a2.lint = 'none'; a2.data = args.data; a2.omt = args.omt
    rr = R(); run_lint(a2, rr, ['x.json']); good = rr.n('FAIL') == 0 and rr.n('WARN') == 1; ok = ok and good
    lines.append(f"  {'caught' if good else 'MISSED':8} lint: --lint none is allowed but leaves a warning")
    with tempfile.TemporaryDirectory() as td:
        stub = os.path.join(td, 'stub.py')
        open(stub, 'w').write("import sys, json\nout = sys.argv[sys.argv.index('--json') + 1]\njson.dump({'fail': [], 'flag': [], 'lyric': [{'file': 'x.json', 'rule': 'a', 'text': 'I want you tonight baby', 'where': 'cards[0].tagline'}]}, open(out, 'w'))\n")
        a3 = A(); a3.lint = stub; a3.data = args.data; a3.omt = None
        rr = R()
        try: run_lint(a3, rr, ['x.json']); good = rr.n('WARN') == 1 and rr.n('FAIL') == 0
        except Exception: good = False
        ok = ok and good
        lines.append(f"  {'caught' if good else 'MISSED':8} lint: a lyric-like entry is reported as a warning, not a crash")
    # artist names, one-word titles and the about line belong to the lint
    lint = find_lint(args)
    if args.lint != 'none' and os.path.exists(lint) and os.path.exists(os.path.join(args.data, 'progressions.json')):
        import tempfile
        for nm, fn in (('artist name in tagline', lambda d: c(d).__setitem__('tagline', 'In the manner of Lana Del Rey')), ('artist name in label', lambda d: c(d).__setitem__('label', 'Lana Del Rey')),
                       ('album Ultraviolence in tagline', lambda d: c(d).__setitem__('tagline', 'Ultraviolence haze'))):
            d = copy.deepcopy(BF); fn(d)
            with tempfile.TemporaryDirectory() as td:
                pth = os.path.join(td, 'style-briefs.json'); json.dump(d, open(pth, 'w'))
                rr = R(); run_lint(args, rr, [pth])
            good = bool(rr.rows); ok = ok and good
            lines.append(f"  {'caught' if good else 'MISSED':8} planted name (role 8 lint): {nm}")
    else: lines.append('  (skipped) role 8 lint plants: lint or data folder not found')
    print('SELFTEST (faults injected into schemas.json, and into lessons and flow fixtures built from the registry)'); print('\n'.join(lines))
    total = sum(1 for l in lines if l.strip().startswith(('caught', 'MISSED')))
    print(f"selftest: {sum(1 for l in lines if l.strip().startswith('caught'))}/{total} faults caught; {'OK' if ok and clean else 'FAILED'}")
    return ok and clean

def fixtures(G1):
    ex = copy.deepcopy(G1['shapes']['D6 lessons.json']['example'])
    reg = {x['id']: x for x in G1['lessons']}
    second = copy.deepcopy(ex); k = next(i for i, x in reg.items() if x['stage'] == 'K' and i != ex['id'])
    second.update(id=k, subject=reg[k]['subject'], title=reg[k]['title'], stage='K')
    L = {'version': 1, 'about': 'fixture', 'lessons': [ex, second]}
    steps = []
    fs = G1['flowSteps']
    for n, i in enumerate(fs):
        steps.append({'id': i, 'playerStep': None, 'title': 'Step', 'enter': ['A line.'], 'done': {'test': 'always'}, 'whatNext': [{'when': [], 'say': 'Go on.', 'tool': 'brief'}],
                      'next': fs[n + 1] if n + 1 < len(fs) else None, 'tools': ['brief'], 'lessons': [], 'ask': {'job': False, 'style': False, 'notices': False}, 'stage': 'K', 'prov': 'PRACTICE'})
    F = {'version': 1, 'about': 'fixture', 'firstRun': {'title': 'Hello.', 'say': ['Hi.'], 'where': 'brief'}, 'steps': steps, 'labels': {}, 'jobs': {}, 'askMenu': [{'label': 'Brief', 'tool': 'brief'}], 'topics': {}, 'small': {}}
    return L, F

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--data', default='data'); ap.add_argument('--html', default='web/semitone-studio.html'); ap.add_argument('--g1')
    ap.add_argument('--stage', default='K', choices=['K', '1', '2'], help='the newest stage that has shipped: lessons.json must hold every lesson up to it'); ap.add_argument('--omt', default='/home/claude/omt/omt.txt'); ap.add_argument('--lint', help="role 8's title/artist/lyric lint (default: the team T1 folder; 'none' to skip)"); ap.add_argument('--assume-d1', action='store_true'); ap.add_argument('--require-all', action='store_true'); ap.add_argument('--selftest', action='store_true')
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
