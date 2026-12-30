"""Sentences and what a person means. Alternatives are split by |."""
import re, json
HARD = [
 ('DFA ng 2 PM, tapos parcel, tapos kain', ['dfa','parcel','meal']),
 ('Bukas, botika tapos grocery', ['pharmacy','grocery']),
 ('Kailangan ko magbayad ng kuryente at tubig tapos sunduin si Ana sa school ng 4 PM', ['bills','school']),
 ('Magpapagupit muna ako bago magsimba ng 5 PM, kung kaya kape', ['haircut','church','coffee']),
 ('May date kami ng jowa ko, sine tapos dinner', ['mall|other','meal']),
 ('Kukuha ako ng NBI at barangay clearance, 500 lang budget ko', ['nbi','barangay']),
 ('I need to renew my passport tomorrow at 10 and drop by the mall', ['dfa','mall']),
 ('Dadalhin ko ang aso sa vet tapos bibili ng dog food', ['other|hospital','grocery|mall|other|market']),
 ('Mamamasyal kami sa museum tapos meryenda', ['sights|park','meal|coffee']),
 ('Maghahatid ng pagkain kay lola bago pumasok sa opisina', ['friend|other','work']),
 ('Bibili ako ng sapatos tapos magpapa-xerox', ['mall|market','other|bills|mall']),
 ('Sasagot ako ng job interview sa Makati ng 10 AM, tapos bili ng damit', ['work|other','mall|market']),
 ('Magpapabunot ako ng ngipin tapos bibili ng gamot', ['dentist','pharmacy']),
 ('Maglalaba ako sa labahan tapos magpapamasahe', ['laundry','other|haircut']),
 ('Padala ng pera kay mama tapos bili ng bigas', ['remittance','grocery|market']),
 ('Papalitan ko ang gulong ng motor, tapos tambay sa kapehan', ['repair','coffee']),
]
src = open('live/reader.test.ts').read()
block = src[src.index('const SENTENCES'):src.index("describe('readErrands'")]
EASY = []
for m in re.finditer(r"\[\s*'((?:[^'\\]|\\.)*)',\s*\[([^\]]*)\]", block):
    EASY.append((m[1].replace("\\'", "'"), re.findall(r"[`']([a-z]+)", m[2])))
EASY = [(s, k) for s, k in EASY if s]
# Single words: what a person wants, and the map categories that would be right.
rules = json.load(open('rules.json'))
WORDS = [(w, set(i['presets'] + i['ifKnown'])) for i in rules['explore']['interests'] if i['id'] != 'pasyalan' for w in i['words']]
B, F, N, C, H = [next(set(i['presets'] + i['ifKnown']) for i in rules['explore']['interests'] if i['id'] == x) for x in ('dagat','kainan','kalikasan','kapehan','akyat')]
NEW = [('ihawan',F),('samgyupsal',F),('lutong bahay',F),('merienda',F|C),('bulalo',F),('lechon',F),('dalampasigan',B),('tabing dagat',B),('ilog',{'waterway/river','natural/water/river'}),('lawa',{'natural/water/lake'}),('bukal',{'natural/hot_spring','natural/spring'}),('tiangge',{'amenity/marketplace','shop/mall'}),('ukay',{'amenity/marketplace','shop/mall','shop/second_hand'}),('yungib',{'natural/cave_entrance'}),('aklatan',{'amenity/library'}),('sinehan',{'amenity/cinema'}),('inuman',{'amenity/bar','amenity/pub'}),('parola',{'man_made/lighthouse'}),('kampo',{'tourism/camp_site'}),('hayop',{'tourism/zoo'}),('isda',{'tourism/aquarium','shop/seafood','leisure/fishing'}),('milktea',C|{'shop/bubble_tea','amenity/cafe'}),('snorkeling',B|{'amenity/dive_centre'}),('surfing',B),('sunset',{'tourism/viewpoint'}|B),('simbahan na luma',{'amenity/place_of_worship'})]
NOTHING = ['gala','lakwatsa','barkada','pamilya','mura','malapit','bakasyon','gimik','kasama','chill','bukas','masaya','weekend','budget','lang','maganda','tahimik']
