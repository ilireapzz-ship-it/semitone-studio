#!/usr/bin/env python3
"""Lint for song titles, album titles, artist names and lyric-like lines in new text files. Role 8, asset T1.

Rulings 13, 14 and 17: our new assets carry no song title, no artist name (an artist's name appears only as the
player's own tag) and never a lyric. This lint finds candidates. It gives three kinds of result:

  FAIL  a name that can hardly be anything else: a multi-word title or album with at least one uncommon word
        ("Summertime Sadness"), or an artist's or producer's full name ("First Last"), anywhere, any letter case;
        or a multi-word title made only of everyday words, when it is written as a title (Title Case or in quotes).
  FLAG  for a human to read: a one-word title or a surname that is an uncommon word; an everyday-word title or name
        only when something marks it as a name (see below); every lyric-like line.
  (count only) everyday words that happen to be titles, used as everyday words. These are counted per file in the
        summary and NOT listed, which is what keeps the list short enough to read.

How ordinary words are kept from drowning the signal
  1. Commonness is looked up, not guessed. Two sources: an everyday-word list (--wordlist; by default the app's own
     data/rhymes.json, about 40,000 common English words from CMUdict and SCOWL) and word counts from the book text
     given with --corpus (a 355,000-word music-teaching text; "common" = at least --common occurrences).
  2. One-word titles, one-word artist names and surnames fall in three classes:
       not an everyday word at all ("Ultraviolence", "Antonoff")  -> FLAG wherever it appears
       an everyday word that is rare in music teaching ("Honeymoon", "Cherry", "Cash")
                                                                -> FLAG only when capitalised mid-sentence or in quotes
       a word that is common in music teaching ("Love", "Time", "Change", "Single")
                                                                -> FLAG only when capitalised mid-sentence or in quotes
                                                                   AND within six words of song, track, single, album,
                                                                   record, hit, cover, tune, by, artist, band, singer
     A capital at the start of a sentence, in a heading, or inside a Title Case label is not a cue.
  3. Multi-word titles fall in three classes:
       at least one word that is not an everyday word ("Norman ... Rockwell")      -> FAIL anywhere, any letter case
       everyday words, and the phrase never occurs in lower case in the book text
       ("Summertime Sadness", "Blue Jeans")     -> FAIL when written as a title (Title Case or quotes); FLAG in lower case
       everyday words, and the phrase does occur in lower case in the book text
       ("At Last", "By the Way")                -> FAIL when written as a title; in lower case counted, not listed
     Artist and producer full names: FAIL anywhere, except band names made only of everyday words ("The Doors"),
     which follow the second class.
  4. Ids are not prose: a word inside a kebab-case or snake_case id (lana-uv, spector_girl_group_pop), a tag id
     (artist:...), a file name, or a JSON value under an id-like key (id, profiles, builtIn, byProfile, records...)
     is counted as "id use" (ruling 13 keeps the existing profile ids) and never flagged.
  5. Each distinct hit is listed once per file with a count, not once per occurrence. Numbers-only titles are ignored.

Where the names come from: the app's own data (--data: every "song", "title", "album" and "artist" value and
"songs" list in progressions.json, catalog.json and style-library.json, plus the artist, producer, composer and
soundtrack tags), and an optional --names file (one name per line; "# comment" allowed; prefix "artist:" or
"title:"). Nothing is taken from memory.

Lyric-like lines (always FLAG, never FAIL: only a person can tell a lyric from a plain sentence):
  a. a quoted passage of five or more words with a first- or second-person word (I, me, my, you, your, we, baby...)
     and no theory word (chord, bar, key, beat, tempo, scale, section...)
  b. three or more short phrases separated by " / " (the usual way to quote lines of a song)
  c. a note sign (U+266A, U+266B) next to words
  d. the words "lyric:", "lyrics:", "sings", "the line", "opening line", "as the song says" followed by a quotation
  e. in .md and .txt: three or more consecutive short lines (3 to 9 words) with no end punctuation, two of which
     end in the same two letters
  f. any text of four or more words in a JSON field whose key suggests sample words (lyric, lyrics, sampleLyric,
     placeholderLyric, exampleLine)

Usage:
  python3 -I title_artist_lyric_lint.py --data <branch>/data --corpus /home/claude/omt/omt.txt [--names extra.txt]
          [--out report.md] [--json report.json] PATH [PATH...]
  python3 -I title_artist_lyric_lint.py --data ... --corpus ... --selftest
Exit code: 1 if there is any FAIL (or the self-test fails), else 0. FLAGs do not fail.
"""
import argparse, json, os, re, sys, unicodedata
from collections import Counter, defaultdict

WORD = re.compile(r"[A-Za-z0-9À-ɏ]+(?:['’][A-Za-z]+)?")
FUNC = set("a an and are as at be but by for from in into is it its of on or so that the their this to was with you your i me my we us he she they them his her not no all any".split())
CUES = {'song', 'songs', 'track', 'tracks', 'single', 'album', 'albums', 'record', 'hit', 'cover', 'covers', 'tune', 'by', 'artist', 'band', 'singer'}
PERSON = {'i', "i'm", "i've", "i'll", 'me', 'my', 'mine', 'you', 'your', "you're", 'we', 'us', 'our', 'baby', 'darling', 'honey', 'heart', 'tonight', 'forever', 'kiss', 'cry', 'lonely'}
THEORY = set("chord chords bar bars key keys beat beats tempo scale scales section sections verse chorus bridge note notes melody bass mode modes cadence block blocks tonic step steps button press tap drag undo teacher lesson song songs sound sounds play plays listen hear part parts drum drums progression loop interval rhythm metre meter pitch voicing".split())
ID_KEYS = {'id', 'ids', 'profiles', 'profile', 'builtin', 'byprofile', 'records', 'record', 'cards', 'card', 'style', 'styles', 'tool', 'tools', 'lesson', 'lessons', 'rule', 'rules', 'needs', 'checks', 'glossary', 'act', 'next', 'when', 'key', 'schema', 'pick', 'tags', 'tag', 'file', 'path', 'ref', 'kind', 'stage', 'layer', 'prov', 'c'}
LYRIC_KEYS = {'lyric', 'lyrics', 'samplelyric', 'placeholderlyric', 'exampleline', 'sampleline', 'words'}
TEXT_EXT = {'.json', '.md', '.txt', '.js', '.html', '.htm', '.css', '.py', '.patch', '.diff', '.csv', '.yml', '.yaml', ''}
SKIP_EXT = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.woff', '.woff2', '.pdf', '.zip', '.log', '.pyc'}
CODE_EXT = {'.js', '.py', '.html', '.htm', '.css', '.patch', '.diff', '.sh', '.yml', '.yaml'}
IDLIKE = re.compile(r"^[a-z0-9]+(?:[-_.:][A-Za-z0-9 ]+)+$")


def fold(s):
    s = unicodedata.normalize('NFKD', s)
    return ''.join(c for c in s if not unicodedata.combining(c)).replace('’', "'")


def toks(s):
    return [m.group(0) for m in WORD.finditer(fold(s))]


def corpus_freq(path):
    c = Counter()
    if path and os.path.exists(path):
        with open(path, encoding='utf-8', errors='replace') as f:
            for line in f:
                c.update(w.lower() for w in toks(line))
    return c


def harvest(data_dir, names_file):
    """Collect titles and artist names from the app's data. Returns {'title': {...}, 'artist': {...}} of display strings."""
    T, A = set(), set()
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                kl = str(k).lower()
                if isinstance(v, str):
                    if kl in ('song', 'title', 'album', 'refsong'): T.add(v)
                    elif kl == 'artist': A.add(v)
                elif isinstance(v, list) and kl == 'songs':
                    for x in v:
                        if isinstance(x, str): T.add(x)
                        elif isinstance(x, dict):
                            for kk in ('song', 'title', 'name'):
                                if isinstance(x.get(kk), str): T.add(x[kk])
                walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    for fn in ('progressions.json', 'catalog.json', 'style-library.json'):
        p = os.path.join(data_dir, fn)
        if not os.path.exists(p): continue
        d = json.load(open(p, encoding='utf-8'))
        walk(d)
        if fn == 'style-library.json':
            for prof in d.get('profiles', []):
                if prof.get('kind') in ('artist', 'producer', 'composer', 'soundtrack', 'media'):
                    for t in prof.get('tags', []): (T if prof.get('kind') in ('soundtrack', 'media') else A).add(t)
                for t in prof.get('alsoTags', []):
                    m = re.match(r'(artist|producer|composer|soundtrack):(.+)', t)
                    if m: (T if m.group(1) == 'soundtrack' else A).add(m.group(2))
            for pr in d.get('producers', []) + d.get('orchestral', []):
                for t in pr.get('tags', []): A.add(t)
                for t in pr.get('alsoTags', []):
                    m = re.match(r'(artist|producer|composer|soundtrack):(.+)', t)
                    if m: (T if m.group(1) == 'soundtrack' else A).add(m.group(2))
            for k in (d.get('existingTags', {}).get('artist') or {}): A.add(k)
            for k in (d.get('artistEras') or {}):
                if k != 'about': A.add(k)
            for e in (d.get('soundtrackLibrary', {}).get('entries') or []):
                if isinstance(e.get('tag'), str): T.add(e['tag'])
        if fn == 'catalog.json':
            for k, v in (d.get('artists') or {}).items():
                A.add(k)
                if isinstance(v, dict) and isinstance(v.get('name'), str): A.add(v['name'])
    if names_file and os.path.exists(names_file):
        for line in open(names_file, encoding='utf-8'):
            line = line.split('#')[0].strip()
            if not line: continue
            m = re.match(r'(artist|title):\s*(.+)', line)
            if m: (A if m.group(1) == 'artist' else T).add(m.group(2))
            else: A.add(line)
    clean = lambda S: {re.sub(r'\s*\([^)]*\)\s*', ' ', s).strip() for s in S if isinstance(s, str) and 1 < len(s.strip()) < 80}
    A2 = set()
    for s in clean(A):                                            # "X feat. Y", "X & Y", "X with Y" are two names
        parts = [q.strip() for q in re.split(r'\s+(?:feat\.?|ft\.?|featuring|with|&|and His|and Her|x)\s+', s) if q.strip()]
        A2.add(s) if len(parts) == 1 else A2.update(parts)
    return {'title': clean(T), 'artist': A2}


def load_wordlist(paths):
    W = set()
    for p in paths:
        if not p or not os.path.exists(p): continue
        if p.endswith('.json'):
            def walk(o):
                if isinstance(o, dict):
                    for v in o.values(): walk(v)
                elif isinstance(o, list):
                    for v in o: walk(v)
                elif isinstance(o, str): W.update(re.findall(r"[a-z]+(?:'[a-z]+)?", o))
            d = json.load(open(p, encoding='utf-8')); d.pop('about', None) if isinstance(d, dict) else None; walk(d)
        else:
            for line in open(p, encoding='utf-8', errors='replace'):
                w = line.strip()
                if w and w == w.lower(): W.add(w)
    return W


def lower_phrases(corpus_path):
    """The corpus as one lower-case-preserving string, for asking: does this phrase occur in lower case there?"""
    if not corpus_path or not os.path.exists(corpus_path): return ''
    return ' ' + re.sub(r'[^A-Za-z0-9\']+', ' ', fold(open(corpus_path, encoding='utf-8', errors='replace').read())) + ' '


def classify(names, freq, common, W=frozenset(), corpus_text=''):
    """Turn display strings into matchers {kind, tier, words, show}. Tiers:
       fail      fails anywhere                     named     fails as a title; lower case is counted only
       namedflag fails as a title; lower case flags flag      flags anywhere
       cap       flags when capitalised mid-sentence or quoted     cue   the same, and only near a cue word"""
    is_common = lambda w: w in FUNC or freq.get(w, 0) >= common
    everyday = lambda w: is_common(w) or w in W or w.isdigit() or freq.get(w, 0) >= 3      # used three times in a music textbook = a term, not a name
    def one(w): return 'flag' if not everyday(w) else ('cue' if is_common(w) else 'cap')
    out, seen = [], set()
    for kind in ('artist', 'title'):
        for s in sorted(names[kind]):
            ws = [w.lower() for w in toks(s)]
            content = [w for w in ws if w not in FUNC]
            if not ws or not content or all(w.isdigit() or len(w) < 2 for w in content) or (kind, tuple(ws)) in seen: continue
            if all(re.fullmatch(r'[ivx]+[0-9o]*', w) for w in ws): continue      # a chord progression entered in the data as a "song" ("ii-V-I") is not a title
            seen.add((kind, tuple(ws)))
            if len(ws) >= 2:
                if [w for w in content if not everyday(w)]: tier = 'fail'
                elif kind == 'artist' and not ws[0] == 'the' and len(content) >= 2 and not all(w in W for w in content): tier = 'fail'
                elif len(content) == 1 and kind == 'title': tier = 'named1'      # "The Record": one everyday word plus function words
                else:
                    attested = bool(corpus_text) and (' ' + ' '.join(ws) + ' ') in corpus_text
                    tier = 'named' if attested else 'namedflag'
            else:
                tier = one(ws[0])
            out.append({'kind': kind, 'tier': tier, 'words': ws, 'show': s})
            if kind == 'artist' and 2 <= len(ws) <= 3 and ws[0] != 'the':   # a person's surname on its own
                last = ws[-1]
                if len(last) > 3 and not last.isdigit() and ('artist1', (last,)) not in seen and not any(m['words'] == [last] for m in out):
                    seen.add(('artist1', (last,)))
                    out.append({'kind': 'artist surname', 'tier': one(last), 'words': [last], 'show': s.split()[-1] + ' (from ' + s + ')'})
    return out


def segments(path, max_bytes):
    """Yield (where, text, key) for each piece of readable text. key is the JSON key (lower case) or ''."""
    ext = os.path.splitext(path)[1].lower()
    if ext in SKIP_EXT or ext not in TEXT_EXT: return
    try:
        if os.path.getsize(path) > max_bytes: return
        data = open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return
    if ext == '.json':
        try: obj = json.loads(data)
        except ValueError: obj = None
        if obj is not None:
            def walk(o, p, key):
                if isinstance(o, dict):
                    for k, v in o.items():
                        yield (p + '.' + str(k) + ' (key)', str(k), '__key__')
                        yield from walk(v, p + '.' + str(k) if p else str(k), str(k).lower())
                elif isinstance(o, list):
                    for i, v in enumerate(o): yield from walk(v, f'{p}[{i}]', key)
                elif isinstance(o, str) and o.strip(): yield (p, o, key)
            yield from walk(obj, '', ''); return
    html = ext in ('.html', '.htm')
    for ln, line in enumerate(data.split('\n'), 1):
        if ext == '.md': line = re.sub(r'`[^`]*`', ' ¦ ', line)       # inline code in notes is not prose
        if html: line = re.sub(r'<[^>]*>', ' ¦ ', line)      # markup is not prose; keep the text between tags
        if line.strip(' ¦\t'): yield (f'line {ln}', line, '')


def find_seq(low, seq):
    n, out = len(seq), []
    if n == 1:
        w = seq[0]; return [i for i, x in enumerate(low) if x == w]
    first = seq[0]
    for i, x in enumerate(low):
        if x == first and low[i:i + n] == seq: out.append(i)
    return out


def in_id(text, spans, i, n):
    """True when the matched words sit inside an id-like token: lana-uv, spector_girl_group_pop, artist:Name, file.name."""
    a, b = spans[i][0], spans[i + n - 1][1]
    left = text[max(0, a - 1):a]; right = text[b:b + 1]
    if left in ('-', '_', ':', '/', '.', '#') and a > 0 and re.match(r'[A-Za-z0-9]', text[a - 2:a - 1] or ' '): return True
    if right in ('-', '_') and re.match(r'[A-Za-z0-9]', text[b + 1:b + 2] or ' '): return True
    if re.search(r'(artist|producer|composer|soundtrack|lana|songtag|genre|mood|era):\s?$', text[max(0, a - 12):a]): return True
    # a multi-word name joined by hyphens or underscores inside running text is NOT an id ("summertime-sadness, slowly"): it is
    # matched like any other. A whole value that is id-shaped is already set aside by the caller (IDLIKE).
    return False


def written_as_title(text, raw, spans, i, n, code=False):
    a, b = spans[i][0], spans[i + n - 1][1]
    # in code and markup a straight quote is syntax, so only curly quotes count there; in prose a straight double quote counts too
    q1, q2 = (r'[“‘]$', r'[”’]') if code else (r'["“‘*]$', r'["”’*]')
    quoted = bool(re.search(q1, text[max(0, a - 1):a])) and bool(re.match(q2, text[b:b + 1]))
    caps = [w for w in raw[i:i + n] if w.lower() not in FUNC and not w.isdigit()]
    titlecase = bool(caps) and all(w[:1].isupper() for w in caps)
    return quoted, titlecase


def mid_sentence_cap(text, raw, spans, i):
    """Capitalised, not at the start of a sentence, and not part of a Title Case run or an ALL CAPS word."""
    w = raw[i]
    if not w[:1].isupper() or w.isupper(): return False
    a = spans[i][0]
    before = text[:a].rstrip()
    if not before or before[-1] in '.!?:;|>#*([{"“—-/=,¦\'`' or before.endswith('\n'): return False
    prev = raw[i - 1] if i > 0 else ''
    nxt = raw[i + 1] if i + 1 < len(raw) else ''
    if (prev[:1].isupper() and prev.lower() not in FUNC) or (nxt[:1].isupper() and nxt.lower() not in FUNC): return False   # a Title Case label
    return True


def lyric_like(where, text, key, ext):
    out = []
    code = ext in CODE_EXT
    low = [w.lower() for w in toks(text)]
    if key in LYRIC_KEYS and len(low) >= 4:
        out.append(('f', text.strip()[:140]))
    for m in re.finditer(r'“([^“”]{12,200})”' if code else r'["“]([^"“”]{12,200})["”]', text):
        q = [w.lower() for w in toks(m.group(1))]
        if len(q) >= 5 and (set(q) & PERSON) and not (set(q) & THEORY): out.append(('a', m.group(1)[:140]))
    parts = [p.strip() for p in re.split(r'\s/\s', text)]
    if ext not in ('.py', '.js', '.css', '.sh') and len(parts) >= 3 and sum(1 for p in parts if 2 <= len(toks(p)) <= 9) >= 3 and not (set(low) & THEORY): out.append(('b', text.strip()[:140]))
    if re.search(r'[♪♫]\s*[A-Za-z]|[A-Za-z]\s*[♪♫]', text): out.append(('c', text.strip()[:140]))
    if re.search(r'(lyrics?:|\bsings\b|\bthe line\b|\bopening line\b|as the song says)[^"“]{0,30}' + ('“' if code else '["“]'), text, re.I): out.append(('d', text.strip()[:140]))
    return out


def scan(paths, matchers, freq, common, max_bytes=3_000_000, skip=None, allow=()):
    skip_re = re.compile(skip) if skip else None
    by_first = defaultdict(list)
    for m in matchers: by_first[m['words'][0]].append(m)
    res = {'fail': [], 'flag': [], 'lyric': [], 'allowed': [], 'counted': defaultdict(Counter), 'id_use': defaultdict(Counter), 'files': []}
    todo = []
    for p in paths:
        if os.path.isdir(p):
            for root, dirs, fs in os.walk(p):
                dirs[:] = sorted(d for d in dirs if d not in ('.git', 'node_modules', '__pycache__'))
                for f in sorted(fs): todo.append(os.path.join(root, f))
        else: todo.append(p)
    for path in todo:
        if skip_re and skip_re.search(path): continue
        ext = os.path.splitext(path)[1].lower()
        agg = {}
        short_run = []
        got = False
        for where, text, key in segments(path, max_bytes):
            got = True
            ftext = fold(text)
            ms = list(WORD.finditer(ftext)); raw = [m.group(0) for m in ms]; spans = [m.span() for m in ms]; low = [w.lower() for w in raw]
            id_field = key in ID_KEYS or key == '__key__' or bool(IDLIKE.match(text.strip()))
            code = ext in CODE_EXT
            covered = set()
            cands = []
            for i, w in enumerate(low):
                for m in by_first.get(w, ()):
                    n = len(m['words'])
                    if low[i:i + n] == m['words']: cands.append((-n, 0 if m['kind'] == 'artist' else 1, i, m))
            for negn, _, i, m in sorted(cands, key=lambda c: c[:3]):      # longest first; a surname inside a full name is one hit, not two
                    n = -negn
                    if any(k in covered for k in range(i, i + n)): continue
                    covered.update(range(i, i + n))
                    name = m['show']
                    if id_field or in_id(ftext, spans, i, n):
                        res['id_use'][path][name] += 1; continue
                    tier = m['tier']; why = ''
                    if tier in ('named', 'namedflag'):
                        quoted, tc = written_as_title(ftext, raw, spans, i, n, code)
                        if quoted or (tc and not (i == 0 and n <= 2)): tier, why = 'fail', 'written as a title (' + ('in quotes' if quoted else 'Title Case') + ')'
                        elif tier == 'namedflag': tier, why = 'flag', 'everyday words in lower case; the phrase does not occur in the book'
                        else: res['counted'][path][name] += 1; continue
                    elif tier == 'named1':
                        quoted, tc = written_as_title(ftext, raw, spans, i, n, code)
                        j = next(k for k in range(i, i + n) if low[k] not in FUNC)
                        if quoted and tc: tier, why = 'fail', 'written as a title (in quotes)'
                        elif tc and i > 0 and mid_sentence_cap(ftext, raw, spans, j): tier, why = 'flag', 'Title Case mid-sentence'
                        else: res['counted'][path][name] += 1; continue
                    elif tier in ('cap', 'cue'):
                        quoted, _ = written_as_title(ftext, raw, spans, i, n, code)
                        near = set(low[max(0, i - 6):i] + low[i + n:i + n + 6]) & CUES
                        cap = mid_sentence_cap(ftext, raw, spans, i)
                        if tier == 'cap' and (cap or quoted): why = 'capitalised mid-sentence' if cap else 'in quotes'
                        elif tier == 'cue' and (cap or quoted) and near: why = ('capitalised mid-sentence' if cap else 'in quotes') + ' near "' + sorted(near)[0] + '"'
                        else: res['counted'][path][name] += 1; continue
                        tier = 'flag'
                    k = (tier, m['kind'], name, why)
                    a = agg.setdefault(k, {'n': 0, 'where': where, 'ctx': ftext[max(0, spans[i][0] - 45):spans[i + n - 1][1] + 45].replace('\n', ' ').strip()})
                    a['n'] += 1
            for kind, snippet in lyric_like(where, text, key, ext):
                res['lyric'].append({'file': path, 'where': where, 'rule': kind, 'text': snippet})
            if ext in ('.md', '.txt'):
                ws = toks(text); plain = text.strip()
                if 3 <= len(ws) <= 9 and not re.search(r'[.:;,|!?)\]`]$', plain) and not re.match(r'^[#>|*\-`\d]', plain): short_run.append((where, plain))
                else:
                    if len(short_run) >= 3:
                        ends = Counter(re.sub(r'[^a-z]', '', p.lower())[-2:] for _, p in short_run)
                        if ends.most_common(1)[0][1] >= 2: res['lyric'].append({'file': path, 'where': short_run[0][0], 'rule': 'e', 'text': ' / '.join(p for _, p in short_run)[:160]})
                    short_run = []
        if got: res['files'].append(path)
        for (tier, kind, name, why), a in agg.items():
            hit = next((al for al in allow if re.search(al[0], path) and al[1].lower() == name.lower()), None)
            if hit: res['allowed'].append({'file': path, 'kind': kind, 'name': name, 'count': a['n'], 'reason': hit[2], 'was': tier}); continue
            res[tier].append({'file': path, 'kind': kind, 'name': name, 'why': why, 'count': a['n'], 'where': a['where'], 'context': a['ctx']})
    return res


def report_md(R, M, args):
    o = ['# Lint: song titles, artist names and lyric-like lines\n']
    tiers = Counter(m['tier'] for m in M)
    o.append(f'Names known to the lint: {len(M)}, all taken from the app\'s own data: {tiers["fail"]} fail anywhere; {tiers["namedflag"] + tiers["named"] + tiers["named1"]} multi-word names of everyday words (fail when written as a title; {tiers["namedflag"]} of them also flag in lower case); '
             f'{tiers["flag"]} single words that are not everyday words (flag anywhere); {tiers["cap"]} everyday single words (flag when capitalised mid-sentence or quoted); {tiers["cue"]} single words common in music teaching (flag only with a cue word too). Files read: {len(R["files"])}.\n')
    counted = sum(sum(c.values()) for c in R['counted'].values()); idu = sum(sum(c.values()) for c in R['id_use'].values())
    o.append(f'**Result: {"FAIL" if R["fail"] else "PASS"}**: {len(R["fail"])} fail(s), {len(R["flag"])} name flag(s) to read, {len(R["lyric"])} lyric-like line(s) to read. '
             f'Not listed: {counted} uses of everyday words that are also titles, and {idu} uses inside ids.\n')
    for tier, head in (('fail', 'FAIL: names in our text'), ('flag', 'FLAG: read these')):
        if not R[tier]: continue
        o.append(f'## {head}\n'); o.append('| File | Kind | Name | Times | Why | First place | Context |\n|---|---|---|---|---|---|---|')
        for r in sorted(R[tier], key=lambda r: (r['file'], r['name'])):
            o.append(f'| `{r["file"]}` | {r["kind"]} | {r["name"]} | {r["count"]} | {r["why"] or "distinct name"} | {r["where"]} | …{r["context"].replace("|", "/")}… |')
        o.append('')
    if R['lyric']:
        o.append('## FLAG: lyric-like lines\n'); o.append('| File | Where | Rule | Text |\n|---|---|---|---|')
        for r in R['lyric'][:200]: o.append(f'| `{r["file"]}` | {r["where"]} | {r["rule"]} | {r["text"].replace("|", "/")} |')
        o.append('')
    if R.get('allowed'):
        o.append('## Allowed by the allow file (each with its reason)\n'); o.append('| File | Kind | Name | Times | Would have been | Reason |\n|---|---|---|---|---|---|')
        for r in R['allowed']: o.append(f'| `{r["file"]}` | {r["kind"]} | {r["name"]} | {r["count"]} | {r["was"]} | {r["reason"]} |')
        o.append('')
    o.append('## Counted, not listed\n'); o.append('| File | Everyday words that are also titles (top five) | Uses inside ids (top five) |\n|---|---|---|')
    for f in R['files']:
        c, i = R['counted'].get(f), R['id_use'].get(f)
        if not c and not i: continue
        fmt = lambda C: ', '.join(f'{k} ×{v}' for k, v in C.most_common(5)) + (f' … {sum(C.values())} in all' if len(C) > 5 else '') if C else ''
        o.append(f'| `{f}` | {fmt(c)} | {fmt(i)} |')
    return '\n'.join(o) + '\n'


def selftest(M, freq, args):
    import tempfile
    two = next((m for m in M if m['tier'] == 'fail' and m['kind'] == 'title' and len(m['words']) >= 2), None)
    art = next((m for m in M if m['tier'] == 'fail' and m['kind'] == 'artist'), None)
    cue = next((m for m in M if m['tier'] == 'cue' and m['kind'] == 'title' and m['words'][0] == 'love'), None) or next((m for m in M if m['tier'] == 'cue' and m['kind'] == 'title'), None)
    capm = next((m for m in M if m['tier'] == 'cap' and m['kind'] == 'title' and m['words'][0] in ('honeymoon', 'cherry', 'ride', 'radio')), None) or next((m for m in M if m['tier'] == 'cap' and m['kind'] == 'title'), None)
    nf = next((m for m in M if m['tier'] == 'namedflag' and m['kind'] == 'title' and all(w.isalpha() for w in m['words']) and len([w for w in m['words'] if w not in FUNC]) >= 2), None)
    ok = True
    with tempfile.TemporaryDirectory() as d:
        w = cue['words'][0]
        open(os.path.join(d, 'a.md'), 'w').write(f'This lesson borrows from {two["show"].lower()} without saying so.\nA card by {art["show"]} would be wrong here.\n')
        open(os.path.join(d, 'b.md'), 'w').write(f'{w.capitalize()} the wave of the chorus. Let the bass {w} under the chords, and {w} again.\n')
        open(os.path.join(d, 'c.md'), 'w').write(f'Think of the song {w.capitalize()} when you write this part.\n')
        json.dump({'id': 'lana-uv', 'profiles': ['lana-uv'], 'say': 'Slow pulse, few chords.', 'tip': 'She sings "I will stay for you my love tonight" over one chord.'}, open(os.path.join(d, 'd.json'), 'w'))
        c2 = capm['words'][0]
        open(os.path.join(d, 'e.md'), 'w').write(f'{c2.capitalize()} is a plain word here, and so is {c2} in the middle.\nBut the mood of {c2.capitalize()} is a name.\n')
        open(os.path.join(d, 'f.md'), 'w').write(f'We wrote about {nf["show"].lower()} once.\nThen we cited {nf["show"]} as it is printed.\n')
        R = scan([d], M, freq, args.common)
        f = {(os.path.basename(r['file']), r['kind']) for r in R['fail']}
        checks = [(('a.md', 'title') in f, f'a multi-word title in lower case fails ("{two["show"]}")'),
                  (('a.md', 'artist') in f, f'an artist\'s full name fails ("{art["show"]}")'),
                  (not any(os.path.basename(r['file']) == 'b.md' for r in R['fail'] + R['flag']), f'the everyday word "{w}" used as a plain word is not listed, even capitalised at the start of a sentence'),
                  (any(os.path.basename(r['file']) == 'c.md' for r in R['flag']), f'the same word capitalised mid-sentence next to "song" is flagged'),
                  (not any(os.path.basename(r['file']) == 'd.json' for r in R['fail'] + R['flag']), 'the profile id lana-uv is counted as an id, not flagged'),
                  (sum(r['count'] for r in R['flag'] if os.path.basename(r['file']) == 'e.md') == 1, f'the everyday word "{c2}" is flagged once: only where it is capitalised mid-sentence'),
                  (any(os.path.basename(r['file']) == 'f.md' for r in R['fail']) and any(os.path.basename(r['file']) == 'f.md' for r in R['flag']), f'an everyday-word title ("{nf["show"]}") fails in Title Case and is flagged in lower case'),
                  (any(os.path.basename(r['file']) == 'd.json' for r in R['lyric']), 'a quoted first-person line is flagged as lyric-like')]
        for cond, msg in checks:
            print(('ok   ' if cond else 'FAIL ') + msg); ok = ok and cond
    print('self-test ' + ('passed' if ok else 'FAILED')); return ok


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('paths', nargs='*'); ap.add_argument('--data', required=True); ap.add_argument('--corpus', required=True)
    ap.add_argument('--names'); ap.add_argument('--common', type=int, default=15); ap.add_argument('--wordlist', action='append', help='everyday-word list (.json or one word per line); default <data>/rhymes.json and /usr/share/dict/words')
    ap.add_argument('--max-bytes', type=int, default=3_000_000); ap.add_argument('--skip', default=None)
    ap.add_argument('--allow', help='tab-separated file: path pattern, name, reason. A listed name in a matching file is reported as allowed, not failed')
    ap.add_argument('--out'); ap.add_argument('--json'); ap.add_argument('--selftest', action='store_true'); ap.add_argument('--dump-names')
    a = ap.parse_args()
    freq = corpus_freq(a.corpus)
    W = load_wordlist(a.wordlist or [os.path.join(a.data, 'rhymes.json'), '/usr/share/dict/words'])
    if not W: print('note: no everyday-word list found; every single-word title that is rare in the corpus will be flagged')
    M = classify(harvest(a.data, a.names), freq, a.common, W, lower_phrases(a.corpus))
    if a.dump_names: json.dump(sorted(({'kind': m['kind'], 'tier': m['tier'], 'name': m['show']} for m in M), key=lambda x: (x['tier'], x['kind'], x['name'])), open(a.dump_names, 'w'), indent=0, ensure_ascii=False)
    if a.selftest: sys.exit(0 if selftest(M, freq, a) else 1)
    if not a.paths: ap.error('give at least one file or folder')
    allow = []
    if a.allow and os.path.exists(a.allow):
        for line in open(a.allow, encoding='utf-8'):
            q = line.rstrip('\n').split('\t')
            if len(q) >= 3 and not line.startswith('#'): allow.append((q[0], q[1], q[2]))
    R = scan(a.paths, M, freq, a.common, a.max_bytes, a.skip, allow)
    md = report_md(R, M, a)
    if a.out: open(a.out, 'w').write(md)
    if a.json: json.dump({k: (v if isinstance(v, list) else {f: dict(c) for f, c in v.items()}) for k, v in R.items()}, open(a.json, 'w'), indent=1, ensure_ascii=False)
    print(md if not a.out else f'{"FAIL" if R["fail"] else "PASS"}: {len(R["fail"])} fail(s), {len(R["flag"])} name flag(s), {len(R["lyric"])} lyric-like line(s), {len(R["files"])} files. Report: {a.out}')
    for r in R['fail']: print(f'FAIL {r["file"]} [{r["where"]}] {r["kind"]}: "{r["name"]}" ({r["why"] or "distinct name"}) ×{r["count"]}')
    sys.exit(1 if R['fail'] else 0)


if __name__ == '__main__':
    main()
