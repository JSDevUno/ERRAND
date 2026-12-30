"""One model sorts dictionary words into the app's kinds and the map's categories."""
import json, sys, time, urllib.request, collections, re
sys.path.insert(0, 'live')
from cases import *
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)'}), timeout=300)
D = json.load(get('https://cdn.jsdelivr.net/npm/@openstreetmap/id-tagging-schema@7/dist/translations/en.json'))['en']['presets']['presets']
G = collections.defaultdict(list)
for line in get('https://kaikki.org/dictionary/Tagalog/kaikki.org-dictionary-Tagalog.jsonl'):
    e = json.loads(line)
    for s in e.get('senses', []):
        for g in s.get('glosses', [])[-1:]: G[e['word'].lower()].append(('=' + s['form_of'][0]['word']) if s.get('form_of') else g)
def senses(w):
    out = []
    for g in G.get(w, []): out += [x for x in G.get(g[1:], []) if x[0] != '='] if g[0] == '=' else [g]
    return [g[:90] for g in dict.fromkeys(out)][:5]
want = sorted(w for w in set().union(*[s for _, s in WORDS + NEW]) if w in D)
name = sys.argv[1]
KINDS = {k['id']: k['name']['en'] + (' (' + ', '.join(s['name']['en'] for s in k['services']) + ')' if k.get('services') else '') for k in rules['kinds'] if k['id'] != 'other'}
MAP = {k: D[k]['name'] for k in want}
def sort(words, labels, what):
    keys = [*labels, 'none']; lines = '\n'.join(f'{i + 1}. {w}' + (f' = {"; ".join(senses(w))}' if senses(w) else '') for i, w in enumerate(words))
    sys_ = f'''You sort Filipino, Taglish, and English words by {what}. Each word may come with its dictionary meanings.
For each numbered word give the one label it points to when someone in the Philippines says where they want to go. Names of shops and brands count as what they sell. Give "none" when no label clearly fits.
Labels:\n''' + '\n'.join(f'{k}: {v}' for k, v in labels.items())
    schema = {'type': 'object', 'additionalProperties': False, 'required': [str(i + 1) for i in range(len(words))], 'properties': {str(i + 1): {'type': 'string', 'enum': keys} for i in range(len(words))}}
    body = {'messages': [{'role': 'system', 'content': sys_}, {'role': 'user', 'content': lines}], 'temperature': 0, 'max_tokens': 900, 'chat_template_kwargs': {'enable_thinking': False}, 'response_format': {'type': 'json_schema', 'json_schema': {'name': 'e', 'strict': True, 'schema': schema}}}
    r = urllib.request.Request('http://127.0.0.1:8080/v1/chat/completions', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    try: a = json.loads(json.load(urllib.request.urlopen(r, timeout=600))['choices'][0]['message']['content']); return [a.get(str(i + 1), 'none') for i in range(len(words))]
    except Exception as x: print('WW error', str(x)[:200]); return ['none'] * len(words)
kw = [(w, {k['id']}) for k in rules['kinds'] for w in k['words'] if '*' not in w]
for part, data, labels, what in (('explore known', WORDS, MAP, 'the kind of place on a map'), ('explore new', NEW, MAP, 'the kind of place on a map'), ('errands', kw, KINDS, 'errand')):
    ok = 0; bad = []; t = time.time(); none = 0
    for i in range(0, len(data), 15):
        part_ = data[i:i + 15]
        for (w, good), a in zip(part_, sort([w for w, _ in part_], labels, what)):
            if a in good: ok += 1
            else: bad.append(f'{w}>{a}'); none += a == 'none'
    print(f'WW {name} {part}: {ok}/{len(data)} right, {none} left out, {len(bad) - none} wrong, {(time.time() - t) / len(data):.2f}s a word'); print('WW    ', bad[:45])
print('WW', name, 'nothing words', dict(zip(NOTHING, sort(NOTHING, MAP, 'the kind of place on a map'))), dict(zip(NOTHING, sort(NOTHING, KINDS, 'errand'))))
