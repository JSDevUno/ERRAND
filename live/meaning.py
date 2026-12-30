import json, re, sys, time, urllib.request, collections, os
sys.path.insert(0, 'live')
from cases import *
import numpy as np
from sentence_transformers import SentenceTransformer
P = json.load(urllib.request.urlopen('https://cdn.jsdelivr.net/npm/@openstreetmap/id-tagging-schema@7/dist/translations/en.min.json'))['en']['presets']['presets'] if False else None
def get(u):
    r = urllib.request.Request(u, headers={'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)'}); return urllib.request.urlopen(r, timeout=300)
D = json.load(get('https://cdn.jsdelivr.net/npm/@openstreetmap/id-tagging-schema@7/dist/translations/en.json'))['en']['presets']['presets']
want = set().union(*[s for _, s in WORDS + NEW])
want = [w for w in want if w in D]
GLOSS = collections.defaultdict(list)
try:
    n = 0
    for line in get('https://kaikki.org/dictionary/Tagalog/kaikki.org-dictionary-Tagalog.jsonl'):
        e = json.loads(line); n += 1
        for s in e.get('senses', []):
            for g in s.get('glosses', [])[-1:]: GLOSS[e['word'].lower()].append(g)
            for f in s.get('form_of', []): GLOSS[e['word'].lower()].append('=' + f['word'])
    print('MM dictionary', n, 'entries,', len(GLOSS), 'words')
except Exception as x: print('MM dictionary failed', x)
for w in ['ilog','dagat','kain','kumain','lakwatsa','gala','ihawan','magsimba','talon','kuweba','inuman','sine','sinehan','tiangge']: print('MM gloss', w, GLOSS.get(w, [])[:4])
def senses(w):
    out = []
    for g in GLOSS.get(w, []):
        if g.startswith('='): out += [x for x in GLOSS.get(g[1:], []) if not x.startswith('=')]
        else: out.append(g)
    return [re.sub(r'\([^)]*\)', '', g)[:120] for g in out][:6]
labels = want
text = lambda k: D[k]['name'] + ((': ' + ', '.join(D[k].get('terms', [])[:8])) if D[k].get('terms') else '')
covered = sum(bool(senses(w)) for w, _ in WORDS + NEW)
print('MM covered by dictionary', covered, 'of', len(WORDS + NEW), 'labels', len(labels))
kinds = [(k['id'], k['name']['en'] + ', ' + k['name']['fil'] + (': ' + ', '.join(s['name']['en'] for s in k['services']) if k.get('services') else '')) for k in rules['kinds'] if k['id'] != 'other']
MODELS = [('google/embeddinggemma-2', 'task: classification | query: ', 'task: classification | query: '), ('intfloat/multilingual-e5-small', 'query: ', 'query: '), ('alphaedge-ai/multilingual-e5-small-fil-16384', 'query: ', 'query: '), ('ibm-granite/granite-embedding-97m-multilingual-r2', '', ''), ('sentence-transformers/LaBSE', '', ''), ('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', '', '')]
for name, q, d in MODELS:
    try: m = SentenceTransformer(name, device='cpu', trust_remote_code=True)
    except Exception as x: print('MM cannot load', name, str(x)[:200]); continue
    enc = lambda xs, p: m.encode([p + x for x in xs], normalize_embeddings=True, batch_size=32)
    L = enc([text(k) for k in labels], d); K = enc([t for _, t in kinds], d)
    def best(w, use, M):
        xs = [w] + (senses(w) if use else [])
        s = (enc(xs, q) @ M.T).max(0); i = int(s.argmax()); return i, float(s[i])
    for use in (False, True):
        r = {}
        for part, data in (('known', WORDS), ('new', NEW)):
            ok, wrong, sc = 0, [], []
            for w, good in data:
                i, s = best(w, use, L); sc.append(s)
                if labels[i] in good: ok += 1
                else: wrong.append(f'{w}>{labels[i]}')
            r[part] = f'{ok}/{len(data)}'; r[part + 'low'] = round(float(np.percentile(sc, 10)), 3)
            if part == 'new' or use: r[part + 'wrong'] = wrong[:26]
        no = [best(w, use, L)[1] for w in NOTHING]
        kw = [(w, k['id']) for k in rules['kinds'] for w in k['words'] if '*' not in w]
        kok = [kinds[best(w, use, K)[0]][0] == k for w, k in kw]
        t = time.time(); [enc([w], q) for w in ('ilog', 'dagat', 'kainan', 'bundok')]; ms = (time.time() - t) / 4 * 1000
        print(f"MM {name} [{q[:8]}] dict={use} explore known {r['known']} new {r['new']} | errand words {sum(kok)}/{len(kok)} | low score {r['knownlow']} nothing-words median {np.median(no):.3f} max {max(no):.3f} | {ms:.0f}ms")
        print('MM    wrong', r.get('newwrong'), (r.get('knownwrong') or [])[:20])

    # Whole sentences: the best phrase of each part of the sentence, by meaning alone.
    STOP = re.compile(r"\b(?:\d[\d:,.]*|am|pm|alas|tres|nuwebe|umaga|hapon|gabi|tanghali|bukas|ngayon|ako|ko|ng|sa|ang|at|na|muna|kami|namin|para|ni|kay|si|yung|mga|din|kung|kaya|may|oras|the|to|a|i|up|my|then|go|need|kailangan|pupunta|punta|dadaan|kukuha|bibili|lang)\b", re.I)
    def phrases(c):
        w = [x for x in re.findall(r"[\w&'-]+", c.lower())]
        out = []
        for n in (3, 2, 1):
            for i in range(len(w) - n + 1):
                g = w[i:i + n]
                if not STOP.fullmatch(g[0]) and not STOP.fullmatch(g[-1]): out.append((i, n, ' '.join(g)))
        return out
    memo = {}
    def score(ph):
        if ph not in memo:
            xs = [ph] + senses(ph) + ([y for w in ph.split() for y in senses(w)[:2]] if ' ' in ph else [])
            v = (enc(xs, q) @ K.T).max(0); i = int(v.argmax()); memo[ph] = (kinds[i][0], float(v[i]))
        return memo[ph]
    def read(text, t):
        got = []
        for c in re.split(r"[.,;]| tapos | then | and | at | bago | pagkatapos ", text):
            cand = sorted(((*score(p), i, n) for i, n, p in phrases(c)), key=lambda x: -x[1])
            if cand and cand[0][1] >= t: got.append(cand[0][0])
        return list(dict.fromkeys(got))
    def fits(got, want):
        left, extra = list(want), 0
        for g in got:
            i = next((i for i, w in enumerate(left) if g in w.split('|') or w == 'other'), None)
            if i is None: extra += 1
            else: left.pop(i)
        return len(left), extra
    for part, data in (('easy', EASY), ('hard', HARD)):
        rows = []
        for t in np.arange(.3, .98, .04):
            r = [fits(read(s, t), w) for s, w in data]; rows.append((sum(a + b for a, b in r), round(float(t), 2), sum(a for a, _ in r), sum(b for _, b in r), sum(a + b == 0 for a, b in r)))
        b = min(rows); print(f'MM    {part}: best at {b[1]}: missed {b[2]} extra {b[3]} right {b[4]}/{len(data)}')
