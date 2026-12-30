import json, sys, time, urllib.request
sys.path.insert(0, 'live')
from cases import *
kinds = rules['kinds']
EX = [('Gala kami sa Baguio bukas, gusto ko ng ilog at ihawan', {'place': 'Baguio', 'likes': ['river', 'restaurant']}, []), ('Kape tapos kuha ng passport ng 2 PM', {'place': '', 'likes': []}, [('Kape', 'coffee'), ('passport', 'dfa')])]
SYS = '''You read a Filipino, English, or Taglish sentence about where someone will go. Answer in JSON.
- "errands": each errand or stop, once, in order. "words" is copied exactly from the sentence. "kind" is the closest kind, or "other".
- "explore": only when they want to look around or have a holiday somewhere. "place" is the town, province, or island. "likes" is what they want to find there, translated to simple English. Those are not errands.
- "Dictionary" gives meanings of Filipino words. Pick the meaning that fits the sentence.
- One stop for one errand: paying two bills is one stop, and an item and the office that gives it are one stop.
- A day, a time, a budget, going home, or how they travel is not an errand.
- Never add anything the person did not say. Leave "place" empty when they only have errands.
Kinds: ''' + ', '.join(f"{k['id']} ({k['name']['en']}, {k['name']['fil']}" + ((': ' + ', '.join(x['name']['en'] for x in k['services'])) if k.get('services') else '') + ')' for k in kinds) + '.\n' + '\n'.join(f'Example: "{t}"\n' + json.dumps({'errands': [{'words': w, 'kind': k} for w, k in e], 'explore': x}) for t, x, e in EX)
SCHEMA = {'type':'object','additionalProperties':False,'required':['errands','explore'],'properties':{'errands':{'type':'array','maxItems':10,'items':{'type':'object','additionalProperties':False,'required':['words','kind'],'properties':{'words':{'type':'string','maxLength':60},'kind':{'type':'string','enum':[k['id'] for k in kinds]}}}},'explore':{'type':'object','additionalProperties':False,'required':['place','likes'],'properties':{'place':{'type':'string','maxLength':60},'likes':{'type':'array','maxItems':5,'items':{'type':'string','maxLength':30}}}}}}
def ask(user):
    body = {'messages':[{'role':'system','content':SYS},{'role':'user','content':user}],'temperature':0,'max_tokens':300,'chat_template_kwargs':{'enable_thinking':False},'response_format':{'type':'json_schema','json_schema':{'name':'e','strict':True,'schema':SCHEMA}}}
    r = urllib.request.Request('http://127.0.0.1:8080/v1/chat/completions', json.dumps(body).encode(), {'Content-Type':'application/json'})
    try: return json.loads(json.load(urllib.request.urlopen(r, timeout=200))['choices'][0]['message']['content'])
    except Exception as x: print('LL error', str(x)[:150]); return {'errands':[],'explore':{'place':'','likes':[]}}
def fits(got, want):
    left, extra = list(want), 0
    for g in got:
        i = next((i for i, w in enumerate(left) if g in w.split('|')), None)
        if i is None: extra += 1
        else: left.pop(i)
    return len(left), extra
TRIPS = [('Gala sa Tagaytay','tagaytay',[]),('Lakwatsa sa Vigan sa Sabado','vigan',[]),('Gala sa Batangas, gusto ko sa ilog','batangas',['river']),('Gala sa Batangas, beach at kainan','batangas',['beach','food|restaurant|eat']),('Explore Sagada, caves and falls','sagada',['cave','fall']),('Tara Baler, surfing!','baler',['surf|beach']),('Bakasyon kami sa Bohol, yung may simbahan na luma','bohol',['church']),('Gimik sa Tagaytay tapos bulalo','tagaytay',['bulalo|food|restaurant|soup|beef']),('Saan maganda sa Ilocos Norte?','ilocos norte',[]),('Roadtrip pa-Baguio, view deck at strawberry farm','baguio',['view','farm|strawberr'])]
import re, collections
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)'}), timeout=300)
G = collections.defaultdict(list)
for line in get('https://kaikki.org/dictionary/Tagalog/kaikki.org-dictionary-Tagalog.jsonl'):
    e = json.loads(line)
    for x in e.get('senses', []):
        for g in x.get('glosses', [])[-1:]: G[e['word'].lower()].append(('=' + x['form_of'][0]['word']) if x.get('form_of') else g)
AREAS = {n.lower() for a in json.load(get('https://raw.githubusercontent.com/JSDevUno/ERRAND/explore-data/index.json'))['areas'] for n in [a[1], *a[2]]}
def senses(w):
    out = []
    for g in G.get(w, []): out += [x for x in G.get(g[1:], []) if x[0] != '='] if g[0] == '=' else [g]
    return [re.sub(r'\s*\([^)]*\)', '', g)[:60] for g in dict.fromkeys(out)][:3]
def freq(): # the commonest short words explain nothing
    return {'ako','ko','ng','sa','ang','at','na','mga','kami','ni','si','kay','ay','yung','lang','din','muna','para','tapos','kung'}
SKIP = freq()
def with_facts(s):
    words = list(dict.fromkeys(re.findall(r"[a-zñ][a-zñ'&-]+", s.lower())))
    facts = [f'{w} = ' + '; '.join(senses(w)) for w in words if w not in SKIP and senses(w)]
    toks = re.findall(r"[\wñ'-]+", s.lower()); towns = {' '.join(toks[i:i+n]) for n in (3,2,1) for i in range(len(toks)-n+1)} & AREAS
    return s + ('\nDictionary: ' + ' | '.join(facts) if facts else '') + ('\nTowns or provinces: ' + ', '.join(towns) if towns else '')
plain_ask = ask
MODE = sys.argv[2] if len(sys.argv) > 2 else 'facts'
if MODE == 'facts':
    print('LL sample', with_facts('Gala sa Batangas, gusto ko sa ilog').replace('\n', ' / '))
    def ask(user): return plain_ask(with_facts(user))
name = sys.argv[1] + ' ' + MODE; ask('Kape'); T = []
for part, data in (('easy', EASY), ('hard', HARD)):
    miss = extra = right = 0; bad = []
    for s, want in data:
        t = time.time(); a = ask(s); T.append(time.time() - t)
        m, e = fits([x['kind'] for x in a['errands']], want); miss += m; extra += e; right += not (m or e)
        if a['explore']['place'] and part == 'easy' and 'trip' not in s: extra += 0; bad.append(f"[{s[:40]} explore={a['explore']['place']}]")
        if m or e: bad.append(f"{s[:60]} => {[x['kind'] for x in a['errands']]}")
    print(f'LL {name} {part}: {right}/{len(data)} sentences right, stops {sum(len(w) for _, w in data)}, missed {miss}, extra {extra}'); print('LL    ', bad[:14])
ok = 0; bad = []
for s, place, likes in TRIPS:
    t = time.time(); a = ask(s); T.append(time.time() - t); x = a['explore']; got = ' '.join(x['likes']).lower()
    good = place in x['place'].lower() and all(any(o in got for o in l.split('|')) for l in likes) and not a['errands']
    ok += good
    if not good: bad.append(f"{s} => {x} {[e['kind'] for e in a['errands']]}")
T.sort(); print(f'LL {name} trips: {ok}/{len(TRIPS)} | seconds median {T[len(T)//2]:.1f} max {T[-1]:.1f}'); print('LL    ', bad)
