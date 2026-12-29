import json,urllib.request,urllib.parse,collections
q='''[out:json][timeout:60];(
nwr["tourism"~"^(attraction|viewpoint|museum|theme_park|zoo|gallery|picnic_site)$"]["name"](14.05,120.86,14.17,121.04);
nwr["leisure"~"^(park|garden|nature_reserve)$"]["name"](14.05,120.86,14.17,121.04);
nwr["amenity"~"^(restaurant|cafe|place_of_worship)$"]["name"](14.05,120.86,14.17,121.04);
);out center tags;'''
r=urllib.request.Request('https://overpass-api.de/api/interpreter',data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)'})
e=json.load(urllib.request.urlopen(r,timeout=90))['elements']
kind=lambda t:t.get('tourism') or t.get('leisure') or t.get('amenity')
c=collections.Counter(kind(x['tags']) for x in e); h=collections.Counter(kind(x['tags']) for x in e if 'opening_hours' in x['tags'])
print('EX total',len(e),'hours',sum(h.values()),'known',sum('wikidata' in x['tags'] or 'wikipedia' in x['tags'] for x in e))
for k,n in c.most_common(): print('EX',k,n,'hours',h[k],[x['tags']['name'] for x in e if kind(x['tags'])==k][:14])
print('EX wellknown',[x['tags']['name'] for x in e if 'wikidata' in x['tags']][:30])
