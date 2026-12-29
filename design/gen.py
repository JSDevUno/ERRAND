import json
B="font-family: Bungee, Impact, sans-serif; font-weight: 400; line-height: 1.05"
BTN="box-sizing: border-box; min-height: 58px; display: flex; align-items: center; justify-content: center; padding: 14px 14px 10px; border: 4px solid #17155C; text-align: center; "+B
def page(fn,title,bg,head,body,script=None,props='',headcol='#17155C',back='Main.dc.html'):
    hd='' if head is None else f'''<div style="flex: none; display: flex; align-items: center; gap: 12px; padding: 18px 18px 12px">
<a href="{back}" aria-label="Bumalik" style="flex: none; width: 46px; height: 46px; box-sizing: border-box; background: #fff; border: 3px solid #17155C; display: flex; align-items: center; justify-content: center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#17155C" stroke-width="3" aria-hidden="true"><path d="M15 4l-8 8 8 8"></path></svg></a>
<h1 style="margin: 4px 0 0; {B}; font-size: 25px; color: {headcol}">{head}</h1>
</div>'''
    s=script or 'renderVals() { return {}; }'
    t=f'''<!doctype html>
<html lang="fil">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bungee&family=Overpass:wght@500;700;900&display=swap">
<style>
body{{margin:0}}
a{{color:#17155C;text-decoration:none}}a:hover{{color:#17155C}}
button{{font-family:Overpass,sans-serif;color:#17155C;cursor:pointer;border-radius:0}}
a:focus-visible,button:focus-visible,input:focus-visible{{outline:3px solid #D91E18;outline-offset:2px}}
</style>
</helmet>
<div style="position: relative; width: 390px; height: 844px; box-sizing: border-box; overflow: hidden; background: {bg}; color: #17155C; font-family: Overpass, sans-serif; font-size: 16px; line-height: 1.3; display: flex; flex-direction: column">
{hd}
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":844}}}}'>
class Component extends DCLogic {{
{s}
}}
</script>
</body>
</html>
'''
    if '<textarea' in body: t=t.replace('input:focus-visible{','input:focus-visible,textarea:focus-visible{')
    open('project/'+fn,'w').write(t)

# 2 PROMPT
def got(name,why,col):
    return f'''<div style="display: flex; align-items: center; gap: 12px; padding: 9px 14px 8px; background: {col}; border: 3px solid #17155C"><span style="flex: 1; {B}; font-size: 20px">{name}</span><span style="flex: none; width: 158px; font-size: 15px; font-weight: 700; line-height: 1.2">{why}</span></div>'''
page('Prompt.dc.html','Sabihin o i-type ang lakad','#2B2A86','Sabihin o i-type',f'''
<div style="margin: 4px 18px 0; background: #fff; border: 4px solid #17155C">
<label for="lakad" style="display: block; padding: 12px 16px 0; font-size: 16px; font-weight: 700">Saan ka pupunta?</label>
<textarea id="lakad" rows="4" value="{{{{ text }}}}" onChange="{{{{ type }}}}" placeholder="Hal. DFA ng 2 PM, tapos parcel" style="display: block; width: 100%; box-sizing: border-box; height: 136px; padding: 6px 16px 8px; border: 0; background: #fff; color: #17155C; resize: none; font-family: Overpass, sans-serif; font-size: 20px; line-height: 1.35; font-weight: 700"></textarea>
<div style="display: flex; border-top: 4px solid #17155C">
<button onClick="{{{{ talk }}}}" aria-pressed="{{{{ on }}}}" style="flex: 1; min-height: 60px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-right: 4px solid #17155C; background: {{{{ micBg }}}}; color: {{{{ micFg }}}}; font-size: 18px; font-weight: 900"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3"></path></svg><span>{{{{ micT }}}}</span></button>
<button onClick="{{{{ clear }}}}" style="flex: 1; min-height: 60px; border: 0; background: #fff; font-size: 18px; font-weight: 900">Burahin</button>
</div>
</div>
<p style="margin: 18px 18px 10px; font-size: 18px; font-weight: 700; color: #fff">Limang hinto ang naintindihan ng AI</p>
<div style="margin: 0 18px; display: flex; flex-direction: column; gap: 8px">
{got('DFA','2:00 PM, hindi puwedeng mahuli','#fff')}
{got('Parcel','Sinabi mo','#fff')}
{got('Kain','Sinabi mo','#fff')}
{got('PSA','Dagdag: hahanapin ng DFA','#FFD400')}
{got('ATM','Dagdag: cash para sa PSA','#FFD400')}
</div>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 18px 24px">
<a href="Build.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Baguhin</a>
<a href="Build.dc.html" style="flex: 1.5; {BTN}; background: #D91E18; color: #fff; font-size: 17px">Tama, tuloy</a>
</div>''','''state = { text: 'Kukuha ako ng passport, 2 PM ang appointment ko sa DFA. Dadaan din ako sa parcel, tapos kakain.', on: false };
renderVals() {
const s = this.state;
return { text: s.text, on: s.on, type: (e) => this.setState({ text: e.target.value }), clear: () => this.setState({ text: '', on: false }), talk: () => this.setState({ on: !s.on }),
micT: s.on ? 'Nakikinig' : 'Magsalita', micBg: s.on ? '#D91E18' : '#FFD400', micFg: s.on ? '#fff' : '#17155C' };
}''',headcol='#fff')

# 3 BUILD
page('Build.dc.html','Buuin ang lakad','#FFD400','Buuin ang lakad',f'''
<div style="margin: 0 18px; display: flex; border: 4px solid #17155C; background: #17155C; gap: 4px">
<div style="flex: 1; background: #fff; padding: 9px 10px 7px"><span style="display: block; font-size: 14px; font-weight: 700">Alis, Cubao</span><span style="{B}; font-size: 21px">8:00</span></div>
<div style="flex: 1; background: #fff; padding: 9px 10px 7px"><span style="display: block; font-size: 14px; font-weight: 700">Uwi bago</span><span style="{B}; font-size: 21px">4:30</span></div>
<div style="flex: 1.1; background: #fff; padding: 9px 10px 7px"><span style="display: block; font-size: 14px; font-weight: 700">Budget</span><span style="{B}; font-size: 21px">₱1,500</span></div>
</div>
<a href="Vehicle.dc.html" style="margin: 8px 18px 0; min-height: 46px; box-sizing: border-box; padding: 9px 12px 6px; background: #8FE0B0; border: 3px solid #17155C; display: flex; align-items: center; justify-content: space-between; font-weight: 900"><span>Motor, 155 cc</span><span>Iwas expressway</span></a>
<div style="margin: 8px 18px 0; display: flex; flex-direction: column; gap: 7px">
<sc-for list="{{{{ stops }}}}" as="s" hint-placeholder-count="6">
<div style="display: flex; align-items: stretch; background: #fff; border: 3px solid #17155C">
<a href="Stop.dc.html" style="flex: 1; padding: 8px 12px 6px"><span style="display: block; {B}; font-size: 20px">{{{{ s.name }}}}</span><span style="display: block; margin-top: 3px; font-size: 15px; line-height: 1.2; font-weight: 700">{{{{ s.note }}}}</span></a>
<button onClick="{{{{ s.flip }}}}" aria-pressed="{{{{ s.must }}}}" style="flex: none; width: 92px; border: 0; border-left: 3px solid #17155C; background: {{{{ s.bg }}}}; color: {{{{ s.fg }}}}; font-size: 15px; line-height: 1.15; font-weight: 900">{{{{ s.label }}}}</button>
</div>
</sc-for>
</div>
<div style="display: flex; gap: 10px; margin: 10px 18px 0"><a href="Stop.dc.html" style="flex: 1; min-height: 52px; box-sizing: border-box; border: 3px dashed #17155C; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 900">Magdagdag</a><a href="Days.dc.html" style="flex: 1.3; min-height: 52px; box-sizing: border-box; background: #2B2A86; color: #fff; border: 3px solid #17155C; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 900">Anong araw?</a></div>
<div style="flex: 1"></div>
<a href="Ticket.dc.html" style="margin: 0 18px 22px; {BTN}; min-height: 66px; background: #D91E18; color: #fff; font-size: 21px">Ayusin ang ruta</a>''','''state = { must: [true, true, true, true, true, false] };
renderVals() {
const d = [['DFA','2:00 PM. Kailangan: birth cert'],['Parcel','Bukas 10 hanggang 8. 15 minuto'],['PSA','Kailangan: cash. Bigay: birth cert'],['Kain','Kahit saan malapit. Mga 1 oras'],['ATM','Bukas lagi. Bigay: cash'],['Grocery','Bukas 9 hanggang 9. Mga 1 oras']];
return { stops: d.map((x, i) => { const m = this.state.must[i]; return { name: x[0], note: x[1], must: m, label: m ? 'Dapat' : 'Kung kaya', bg: m ? '#17155C' : '#FFB3CB', fg: m ? '#fff' : '#17155C', flip: () => this.setState({ must: this.state.must.map((v, j) => j === i ? !v : v) }) }; }) };
}''')

# 4 STOP
def step(label,val,dn,up):
    b='flex: none; width: 58px; border: 0; background: #17155C; color: #fff; font-size: 28px; font-weight: 900'
    return f'''<div style="flex: 1"><p style="margin: 0 0 6px; font-weight: 700">{label}</p><div style="display: flex; height: 58px; box-sizing: border-box; border: 3px solid #17155C; background: #fff"><button onClick="{{{{ {dn} }}}}" aria-label="Bawasan" style="{b.replace('58px','44px')}">−</button><span style="flex: 1; display: flex; align-items: center; justify-content: center; {B}; font-size: 18px">{{{{ {val} }}}}</span><button onClick="{{{{ {up} }}}}" aria-label="Dagdagan" style="{b.replace('58px','44px')}">+</button></div></div>'''
page('Stop.dc.html','Detalye ng hinto','#8FE0B0','Isang hinto',f'''
<div style="margin: 0 18px; padding: 16px 16px 12px; background: #fff; border: 4px solid #17155C">
<label for="nm" style="font-weight: 700">Saan</label>
<input id="nm" value="PSA" style="display: block; width: 100%; box-sizing: border-box; padding: 0; border: 0; background: transparent; color: #D91E18; {B}; font-size: 56px">
<p style="margin: 0; font-size: 17px; font-weight: 700">PSA outlet, East Avenue, Quezon City</p>
</div>
<div style="margin: 16px 18px 0">
<p style="margin: 0 0 6px; font-weight: 700">Bukas</p>
<div style="position: relative; height: 58px; box-sizing: border-box; border: 3px solid #17155C; background: #fff">
<div style="position: absolute; left: 16.7%; right: 25%; top: 0; bottom: 0; background: #FFD400; border-left: 3px solid #17155C; border-right: 3px solid #17155C; display: flex; align-items: center; justify-content: center; {B}; font-size: 18px">8:00 – 5:00</div>
</div>
<div style="display: flex; justify-content: space-between; margin-top: 4px; font-size: 14px; font-weight: 700"><span>6 AM</span><span>Lunes hanggang Biyernes</span><span>8 PM</span></div>
</div>
<div style="display: flex; gap: 12px; margin: 16px 18px 0">
{step('Gaano katagal','mins','mdn','mup')}
{step('Magkano','cost','cdn','cup')}
</div>
<div style="display: flex; gap: 0; margin: 20px 18px 0; align-items: stretch">
<div style="flex: 1; padding: 12px 12px 10px; background: #FFB3CB; border: 3px solid #17155C"><p style="margin: 0; font-weight: 700">Kailangan muna</p><p style="margin: 4px 0 0; {B}; font-size: 21px">Cash</p></div>
<svg width="38" height="78" viewBox="0 0 38 78" aria-hidden="true" style="flex: none; align-self: center"><path d="M2 39h28M20 27l12 12-12 12" fill="none" stroke="#17155C" stroke-width="5"></path></svg>
<div style="flex: 1; padding: 12px 12px 10px; background: #FFD400; border: 3px solid #17155C"><p style="margin: 0; font-weight: 700">Makukuha mo</p><p style="margin: 4px 0 0; {B}; font-size: 21px">Birth cert</p></div>
</div>
<p style="margin: 14px 18px 0; font-size: 15px; line-height: 1.35; font-weight: 700">Huling tiningnan: 12 Disyembre, halimbawa lang. Karaniwang tagal mo rito: 90 minuto.</p>
<div style="flex: 1"></div>
<a href="Build.dc.html" style="margin: 0 18px 22px; {BTN}; min-height: 66px; background: #17155C; color: #fff; font-size: 21px">Ilagay sa lakad</a>''','''state = { m: 90, c: 155 };
renderVals() {
const s = this.state, set = (k, d, lo) => () => this.setState({ [k]: Math.max(lo, s[k] + d) });
return { mins: s.m + ' min', cost: '₱' + s.c, mdn: set('m', -15, 15), mup: set('m', 15, 15), cdn: set('c', -5, 0), cup: set('c', 5, 0) };
}''',back='Build.dc.html')

# 5 SOLVE
page('Solve.dc.html','Bakit ito ang ruta','#17155C','Bakit ito?',f'''
<p style="margin: 0 18px 14px; font-size: 18px; line-height: 1.35; font-weight: 700; color: #fff">Bawat butas: hinto na sinubukan ng A* sa puwestong iyon. Pula ang nanalo.</p>
<div style="position: relative; margin: 0 14px; background: #FFB3CB; padding: 16px 12px 14px">
<div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 3px solid #17155C; padding-bottom: 8px"><span style="{B}; font-size: 18px">Lakad ticket</span><span style="font-weight: 700">Oras ng uwi</span></div>
<div style="position: relative; margin-top: 10px">
<sc-if value="{{{{ done }}}}" hint-placeholder-val="{{{{ true }}}}">
<svg viewBox="0 0 338 386" aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 100%; height: 386px; pointer-events: none" preserveAspectRatio="none"><path d="M89.6 350 L144.8 206 L200 134 L255.2 278 L310.4 62" fill="none" stroke="#D91E18" stroke-width="7" stroke-linejoin="round"></path></svg>
</sc-if>
<div style="position: relative; display: grid; grid-template-columns: 62px repeat(5, minmax(0, 1fr)); font-size: 15px; font-weight: 900; text-align: center; height: 26px"><span></span><span>Una</span><span>2</span><span>3</span><span>4</span><span>5</span></div>
<sc-for list="{{{{ rows }}}}" as="r" hint-placeholder-count="5">
<div style="display: grid; grid-template-columns: 62px repeat(5, minmax(0, 1fr)); position: relative; height: 72px; align-items: center; border-top: 2px solid #17155C">
<span style="font-size: 16px; font-weight: 900">{{{{ r.name }}}}</span>
<sc-for list="{{{{ r.cells }}}}" as="c" hint-placeholder-count="5"><span style="justify-self: center; width: 48px; height: 48px; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 900; background: {{{{ c.bg }}}}; color: {{{{ c.fg }}}}; border: 2px solid {{{{ c.bd }}}}">{{{{ c.t }}}}</span></sc-for>
</div>
</sc-for>

</div>
</div>
<div style="margin: 16px 18px 0; display: flex; gap: 18px; color: #fff; align-items: baseline"><span style="{B}; font-size: 44px; color: #FFD400">{{{{ count }}}}</span><span style="flex: 1; font-size: 17px; font-weight: 700; line-height: 1.3">{{{{ msg }}}}</span></div>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 18px 22px">
<button onClick="{{{{ again }}}}" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Ulitin</button>
<a href="Ticket.dc.html" style="flex: 1.5; {BTN}; background: #FFD400; font-size: 17px">Balik sa ticket</a>
</div>''','''state = { n: 99 };
componentWillUnmount() { clearInterval(this.t); }
run() {
clearInterval(this.t);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.setState({ n: 99 }); return; }
this.setState({ n: 0 });
this.t = setInterval(() => { if (this.state.n >= 12) { clearInterval(this.t); this.setState({ n: 99 }); } else this.setState({ n: this.state.n + 1 }); }, 380);
}
renderVals() {
const names = ['DFA','Parcel','PSA','Kain','ATM'];
const order = ['4-0','1-0','2-1','3-1','1-1','1-2','3-2','2-2','3-3','1-3','2-3','0-4'];
const est = { '4-0':'4:15','1-0':'6:40','2-1':'4:15','3-1':'5:30','1-1':'4:50','1-2':'4:15','3-2':'4:35','2-2':'4:50','3-3':'4:15','1-3':'4:35','2-3':'5:30','0-4':'4:15' };
const win = ['4-0','2-1','1-2','3-3','0-4'];
const n = Math.min(this.state.n, order.length), done = this.state.n > 12;
return { done, count: String(n), msg: done ? 'butas lang, nahanap na. Paliwanag ng AI: nauna ang ATM dahil kailangan ng cash sa PSA.' : 'butas na ang nasubukan. Sandali lang.', again: () => this.run(),
rows: names.map((nm, r) => ({ name: nm, cells: [0,1,2,3,4].map((c) => { const k = r + '-' + c, i = order.indexOf(k), on = i >= 0 && i < n, w = done && win.includes(k);
return { t: on ? est[k] : '', bg: w ? '#D91E18' : on ? '#17155C' : '#FFB3CB', fg: '#fff', bd: w ? '#D91E18' : '#17155C' }; }) })) };
}''',headcol='#fff',back='Ticket.dc.html')

# 6 TICKET
def row(t,n,d,g,first=False):
    return f'''<div style="display: flex; gap: 12px; align-items: center; min-height: 82px; box-sizing: border-box; border-top: 2px dashed #17155C; padding: 8px 0 6px">
<span style="flex: none; width: 72px; {B}; font-size: 21px">{t}</span>
<div style="flex: 1"><span style="display: block; {B}; font-size: 21px">{n}</span><span style="display: block; margin-top: 3px; font-size: 15px; line-height: 1.25; font-weight: 700">{d}</span></div>
<span style="flex: none; width: 74px; font-size: 15px; line-height: 1.15; font-weight: 900; text-align: right">{g}</span>
</div>'''
perf=lambda c,pos:f'<div aria-hidden="true" style="height: 9px; background: radial-gradient(circle at 10px {pos}, {c} 6px, transparent 6.5px) 0 0 / 20px 9px repeat-x, #FFB3CB"></div>'
page('Ticket.dc.html','Ticket ng lakad','#D91E18','Ito ang ruta mo',f'''
<div style="margin: 2px 16px 0">
{perf('#D91E18','0')}
<div style="background: #FFB3CB; padding: 10px 16px 10px">
<div style="display: flex; align-items: flex-end; justify-content: space-between; padding-bottom: 10px"><div><span style="display: block; font-weight: 700">Cubao 8:00, motor, iwas expressway</span><span style="display: block; {B}; font-size: 38px">Passport</span></div><div style="text-align: right"><span style="display: block; font-weight: 700">Uwi</span><span style="display: block; {B}; font-size: 26px">4:15</span></div></div>
{row('8:20','ATM','10 minuto','+ cash')}
{row('9:00','PSA','1 oras 30 minuto, ₱155','+ birth cert')}
{row('11:00','Parcel','15 minuto','+ parcel')}
{row('11:30','Kain','1 oras, mga ₱180','busog')}
{row('2:00','DFA','May 40 minutong palugit, ₱950','passport')}
<div style="border-top: 3px solid #17155C; padding-top: 10px; display: flex; justify-content: space-between; font-size: 17px; font-weight: 900"><span>Gas, parking ₱120</span><span>Kabuuan ₱1,405</span></div>
</div>
{perf('#D91E18','9px')}
</div>
<div style="margin: 14px 16px 0; padding: 11px 14px 9px; background: #fff; border: 3px solid #17155C; font-weight: 700; line-height: 1.3; display: flex; align-items: center; gap: 12px"><span style="flex: 1">Hindi kasya ang Grocery. Lalampas ka sa 4:30.</span><a href="Solve.dc.html" style="flex: none; min-height: 44px; box-sizing: border-box; padding: 11px 10px 6px; background: #FFD400; border: 3px solid #17155C; font-weight: 900">Bakit ito?</a></div>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 16px 22px">
<a href="Map.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 18px">Mapa</a>
<a href="Before.dc.html" style="flex: 1.5; {BTN}; background: #FFD400; font-size: 18px">Lakad na</a>
</div>''',headcol='#fff',back='Build.dc.html')

# 7 MAP 3D
F='position: absolute; box-sizing: border-box; border: 1.5px solid #17155C'
page('Map.dc.html','Mapa sa 3D','#8FD3F4',None,f'''
<div onPointerDown="{{{{ down }}}}" onPointerMove="{{{{ move }}}}" onPointerUp="{{{{ up }}}}" onPointerLeave="{{{{ up }}}}" style="position: absolute; left: 0; top: 0; width: 390px; height: 610px; overflow: hidden; perspective: 900px; touch-action: none; cursor: grab">
<div style="position: absolute; left: -65px; top: 72px; width: 520px; height: 520px; transform-style: preserve-3d; transform: {{{{ scene }}}}">
<div style="position: absolute; inset: 0; background: #FFB3CB; border: 6px solid #17155C; box-sizing: border-box"></div>
<sc-for list="{{{{ roads }}}}" as="d" hint-placeholder-count="6"><div style="position: absolute; left: {{{{ d.x }}}}; top: {{{{ d.y }}}}; width: {{{{ d.w }}}}; height: {{{{ d.h }}}}; background: #fff; transform: translateZ(0.5px)"></div></sc-for>
<sc-for list="{{{{ legs }}}}" as="d" hint-placeholder-count="8"><div style="position: absolute; left: {{{{ d.x }}}}; top: {{{{ d.y }}}}; width: {{{{ d.w }}}}; height: {{{{ d.h }}}}; background: #D91E18; transform: translateZ(2px)"></div></sc-for>
<sc-for list="{{{{ blds }}}}" as="b" hint-placeholder-count="20">
<div style="position: absolute; left: {{{{ b.x }}}}; top: {{{{ b.y }}}}; width: {{{{ b.w }}}}; height: {{{{ b.d }}}}; transform-style: preserve-3d">
<div style="{F}; left: 0; top: 100%; width: 100%; height: {{{{ b.h }}}}; background: {{{{ b.side }}}}; transform-origin: 0 0; transform: rotateX(90deg)"></div>
<div style="{F}; left: 0; top: 0; width: 100%; height: {{{{ b.h }}}}; background: {{{{ b.side }}}}; transform-origin: 0 0; transform: rotateX(90deg)"></div>
<div style="{F}; left: 100%; top: 0; width: {{{{ b.h }}}}; height: 100%; background: {{{{ b.dark }}}}; transform-origin: 0 0; transform: rotateY(-90deg)"></div>
<div style="{F}; left: 0; top: 0; width: {{{{ b.h }}}}; height: 100%; background: {{{{ b.dark }}}}; transform-origin: 0 0; transform: rotateY(-90deg)"></div>
<div style="{F}; inset: 0; background: {{{{ b.top }}}}; transform: {{{{ b.lift }}}}"></div>
</div>
</sc-for>
<sc-for list="{{{{ pins }}}}" as="p" hint-placeholder-count="6">
<div style="position: absolute; left: {{{{ p.x }}}}; top: {{{{ p.y }}}}; width: 0; height: 0; transform-style: preserve-3d; transform: {{{{ face }}}}">
<div style="position: absolute; left: -2.5px; bottom: 0; width: 5px; height: 126px; background: #17155C"></div>
<div style="position: absolute; left: 0; bottom: 120px; transform: translateX(-50%); white-space: nowrap; padding: 6px 9px 4px; background: {{{{ p.bg }}}}; color: {{{{ p.fg }}}}; border: 3px solid #17155C; {B}; font-size: 18px">{{{{ p.t }}}}</div>
</div>
</sc-for>
</div>
</div>
<div style="position: absolute; left: 18px; top: 18px; right: 18px; display: flex; gap: 12px; align-items: center">
<a href="Ticket.dc.html" aria-label="Bumalik" style="flex: none; width: 46px; height: 46px; box-sizing: border-box; background: #fff; border: 3px solid #17155C; display: flex; align-items: center; justify-content: center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#17155C" stroke-width="3" aria-hidden="true"><path d="M15 4l-8 8 8 8"></path></svg></a>
<h1 style="flex: 1; margin: 4px 0 0; {B}; font-size: 25px">Passport</h1>
<div style="flex: none; display: flex; border: 3px solid #17155C"><button onClick="{{{{ to3 }}}}" aria-pressed="{{{{ is3 }}}}" style="width: 52px; min-height: 44px; border: 0; background: {{{{ b3 }}}}; color: {{{{ f3 }}}}; font-size: 17px; font-weight: 900">3D</button><button onClick="{{{{ to2 }}}}" aria-pressed="{{{{ is2 }}}}" style="width: 52px; min-height: 44px; border: 0; background: {{{{ b2 }}}}; color: {{{{ f2 }}}}; font-size: 17px; font-weight: 900">2D</button></div>
</div>
<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 236px; box-sizing: border-box; background: #FFD400; border-top: 5px solid #17155C; padding: 14px 18px 22px; display: flex; flex-direction: column">
<label for="ikot" style="display: flex; align-items: center; gap: 12px; font-weight: 700">Ikutin<input id="ikot" type="range" min="-80" max="80" value="{{{{ rot }}}}" onInput="{{{{ turn }}}}" onChange="{{{{ turn }}}}" style="flex: 1; height: 32px; accent-color: #D91E18"></label>
<div style="display: flex; align-items: flex-end; justify-content: space-between; margin-top: 6px"><div><span style="display: block; font-weight: 700">Susunod, 9:00 AM</span><span style="display: block; {B}; font-size: 36px">PSA</span></div><span style="font-size: 16px; line-height: 1.3; font-weight: 700; text-align: right">Bukas hanggang 5:00<br>Mga 30 minuto ang biyahe</span></div>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px">
<a href="Go.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Lakad na</a>
<a href="https://www.google.com/maps/dir/?api=1&amp;destination=PSA+East+Avenue+Quezon+City&amp;travelmode=two-wheeler" style="flex: 1.3; {BTN}; background: #D91E18; color: #fff; font-size: 17px">Google Maps</a>
</div>
</div>''','''state = { rot: -32, flat: false };
renderVals() {
const px = (v) => v + 'px', r = this.state.rot, cl = (v) => Math.max(-80, Math.min(80, v));
const box = (x, y, w, h) => ({ x: px(x), y: px(y), w: px(w), h: px(h) });
const pal = [['#ffffff','#C9CCDA','#A9ADC4'],['#FFD400','#E0B400','#BD9600'],['#8FE0B0','#62C08A','#46A06D'],['#6E6CD9','#4A48B5','#36348F']];
const B = [[26,26,44,40,70,0],[84,30,34,60,40,1],[28,84,36,36,30,2],[176,26,60,38,60,3],[180,84,42,36,34,0],[250,28,40,90,56,1],[348,28,60,50,46,0],[424,30,60,40,74,3],[350,92,50,30,28,2],[28,182,50,50,54,1],[90,190,30,90,34,0],[30,250,40,36,84,3],[182,184,44,96,42,0],[244,184,48,40,46,3],[246,244,46,38,36,1],[350,186,52,42,64,2],[420,188,66,94,38,0],[28,350,92,40,34,0],[34,410,40,70,62,3],[90,412,30,60,30,1],[182,352,40,60,36,0],[240,352,52,40,40,2],[186,430,104,50,30,3],[352,352,60,60,50,1],[430,354,56,44,40,0],[354,432,130,44,36,3]];
return { rot: r, is3: !this.state.flat, is2: this.state.flat, b3: this.state.flat ? '#fff' : '#17155C', f3: this.state.flat ? '#17155C' : '#fff', b2: this.state.flat ? '#17155C' : '#fff', f2: this.state.flat ? '#fff' : '#17155C', to3: () => this.setState({ flat: false }), to2: () => this.setState({ flat: true }),
scene: 'scale3d(0.8,0.8,0.8) rotateX(' + (this.state.flat ? 0 : 56) + 'deg) rotateZ(' + r + 'deg)', face: 'rotateZ(' + (-r) + 'deg) rotateX(' + (this.state.flat ? 0 : -56) + 'deg)',
turn: (e) => this.setState({ rot: cl(Number(e.target.value)) }),
down: (e) => { this.sx = e.clientX; this.sr = this.state.rot; }, move: (e) => { if (this.sx != null) this.setState({ rot: cl(this.sr - (e.clientX - this.sx) * 0.35) }); }, up: () => { this.sx = null; },
roads: [box(134,6,30,508), box(306,6,30,508), box(6,142,508,30), box(6,304,508,30)],
legs: [box(145,315,8,160), box(145,153,8,170), box(145,153,176,8), box(317,60,8,101), box(317,153,8,170), box(317,315,150,8)],
blds: B.map((b) => ({ x: px(b[0]), y: px(b[1]), w: px(b[2]), d: px(b[3]), h: px(this.state.flat ? 1 : b[4]), top: pal[b[5]][0], side: pal[b[5]][1], dark: pal[b[5]][2], lift: 'translateZ(' + (this.state.flat ? 1 : b[4]) + 'px)' })),
pins: [['Ikaw',149,470,'#D91E18','#fff'],['1 ATM',149,372,'#fff','#17155C'],['2 PSA',149,157,'#FFD400','#17155C'],['3 Parcel',321,66,'#fff','#17155C'],['4 Kain',321,240,'#fff','#17155C'],['5 DFA',462,319,'#fff','#17155C']].map((p) => ({ t: p[0], x: px(p[1]), y: px(p[2]), bg: p[3], fg: p[4] })) };
}''')

# 8 GO
def done(n,on):
    c='#17155C' if on else 'transparent'
    return f'<div style="flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px"><span aria-hidden="true" style="width: 26px; height: 26px; box-sizing: border-box; border-radius: 50%; border: 3px solid #17155C; background: {c}"></span><span style="font-size: 15px; font-weight: 900">{n}</span></div>'
page('Go.dc.html','Nasa lakad ngayon','#FFD400','Nasa lakad',f'''
<div style="margin: 0 18px; padding: 12px 6px 9px; background: #FFB3CB; border: 3px solid #17155C; display: flex">{done('ATM',1)}{done('PSA',0)}{done('Parcel',0)}{done('Kain',0)}{done('DFA',0)}</div>
<div style="margin: 20px 18px 0; padding: 18px 18px 16px; background: #fff; border: 5px solid #17155C; transform: rotate(-1.2deg)">
<span style="display: block; font-size: 18px; font-weight: 700">Papunta sa</span>
<span style="display: block; {B}; font-size: 104px; line-height: 0.95; color: #D91E18">PSA</span>
<span style="display: block; margin-top: 8px; font-size: 19px; font-weight: 700">via East Avenue, Quezon City</span>
</div>
<div style="display: flex; margin: 24px 18px 0; gap: 18px">
<div style="flex: 1"><span style="display: block; font-weight: 700">Dating</span><span style="{B}; font-size: 40px">9:00</span></div>
<div style="flex: 1"><span style="display: block; font-weight: 700">Sara</span><span style="{B}; font-size: 40px">5:00</span></div>
</div>
<div style="margin: 14px 18px 0; border-top: 3px solid #17155C; padding-top: 12px; font-size: 18px; line-height: 1.4; font-weight: 700">Dala mo na ang cash. Kunin ang birth certificate, hahanapin ito ng DFA mamaya.</div>
<div style="margin: 18px 18px 0; padding: 10px 14px 8px; background: #8FE0B0; border: 3px solid #17155C; display: flex; align-items: center; justify-content: space-between"><div><span style="display: block; font-weight: 700">Pagkatapos</span><span style="{B}; font-size: 22px">Parcel</span></div><span style="{B}; font-size: 22px">11:00</span></div>
<div style="flex: 1"></div>
<a href="https://www.google.com/maps/dir/?api=1&amp;destination=PSA+East+Avenue+Quezon+City&amp;travelmode=two-wheeler" style="margin: 0 18px; {BTN}; min-height: 66px; background: #17155C; color: #fff; font-size: 20px">Buksan ang daan</a>
<div style="display: flex; gap: 10px; padding: 10px 18px 22px">
<a href="Problem.dc.html" style="flex: 1.25; {BTN}; background: #D91E18; color: #fff; font-size: 17px">May problema</a>
<a href="Map.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Tapos na</a>
</div>''')

# 9 PROBLEM
def opt(t,d,c,r,fg='#17155C'):
    return f'''<a href="Replan.dc.html" style="display: block; flex: 1; box-sizing: border-box; padding: 20px 18px 13px; background: {c}; border: 4px solid #17155C; transform: rotate({r}deg); color: {fg}"><span style="display: block; {B}; font-size: 36px">{t}</span><span style="display: block; margin-top: 6px; font-size: 18px; font-weight: 700">{d}</span></a>'''
page('Problem.dc.html','May problema','#D91E18','Ano ang nangyari?',f'''
<p style="margin: 0 18px 20px; font-size: 18px; line-height: 1.4; font-weight: 700; color: #fff">Nasa PSA ka, 9:05 AM. Pumili ng isa, aayusin agad ang natitirang lakad.</p>
<div style="flex: 1; margin: 0 18px 26px; display: flex; flex-direction: column; gap: 18px">
{opt('Sarado','Hanap ng ibang sangay','#fff',-1)}
{opt('Offline','Lumipat o bumalik mamaya','#FFD400',0.8)}
{opt('Puno na','Ilipat sa ibang araw','#8FE0B0',-0.6)}
{opt('Kulang papel','Idagdag kung saan kukunin','#FFB3CB',1)}
</div>
<a href="Go.dc.html" style="margin: 0 18px 22px; {BTN}; background: #17155C; color: #fff; font-size: 18px">Wala, tuloy lang</a>''',headcol='#fff',back='Go.dc.html')

# 10 REPLAN
def nr(t,n,d,new=False):
    bg='#FFD400' if new else '#fff'
    return f'''<div style="display: flex; align-items: center; gap: 12px; padding: 10px 14px 8px; background: {bg}; border: 3px solid #17155C"><span style="flex: none; width: 74px; {B}; font-size: 21px">{t}</span><div style="flex: 1"><span style="display: block; {B}; font-size: 20px">{n}</span><span style="display: block; margin-top: 2px; font-size: 15px; line-height: 1.2; font-weight: 700">{d}</span></div></div>'''
page('Replan.dc.html','Bagong ruta','#8FE0B0','Bagong ruta',f'''
<div style="margin: 0 18px; position: relative; padding: 12px 14px 9px; background: #C9CCDA; border: 3px solid #17155C; display: flex; align-items: center; gap: 12px"><span style="flex: none; width: 74px; {B}; font-size: 21px">9:00</span><div style="flex: 1"><span style="display: block; {B}; font-size: 20px; text-decoration: line-through; text-decoration-thickness: 4px; text-decoration-color: #D91E18">PSA East Ave</span><span style="display: block; margin-top: 2px; font-size: 15px; font-weight: 700">Offline, sabi mo ng 9:05</span></div></div>
<div style="margin: 20px 18px 0"><span style="display: block; font-size: 18px; font-weight: 700">Uwi mo pa rin</span><span style="display: block; {B}; font-size: 74px; line-height: 1">4:15</span><span style="display: block; font-size: 18px; line-height: 1.4; font-weight: 700">Ito ang Plan B mo. Inuna ang Parcel habang papunta sa ibang PSA.</span></div>
<div style="margin: 20px 18px 0; display: flex; flex-direction: column; gap: 8px">
{nr('10:00','Parcel','Inuna, bukas na pagdating mo',True)}
{nr('10:30','PSA, sangay 2','Bagong sangay, 1 oras 30 minuto',True)}
{nr('12:10','Kain','50 minuto, umikli nang 10')}
{nr('2:00','DFA','10 minuto na lang ang palugit')}
</div>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 18px 22px">
<a href="Problem.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Iba pa</a>
<a href="Go.dc.html" style="flex: 1.5; {BTN}; background: #17155C; color: #fff; font-size: 17px">Sundan ito</a>
</div>''',back='Problem.dc.html')

# 12 VEHICLE
def vb(k,l):
    return f'''<button onClick="{{{{ {k}.pick }}}}" aria-pressed="{{{{ {k}.on }}}}" style="flex: 1; min-height: 60px; padding: 8px 4px 4px; border: 4px solid #17155C; background: {{{{ {k}.bg }}}}; color: {{{{ {k}.fg }}}}; {B}; font-size: 16px">{l}</button>'''
page('Vehicle.dc.html','Sasakyan ko','#8FE0B0','Ano ang sakay mo?',f'''
<div style="display: flex; gap: 8px; margin: 0 18px">{vb('a','Commute')}{vb('b','Motor')}{vb('c','Kotse')}</div>
<div style="position: relative; margin: 16px 18px 0; height: 142px; box-sizing: border-box; background: #fff; border: 6px solid #17155C; border-radius: 16px; display: flex; flex-direction: column; align-items: center; justify-content: center">
<span aria-hidden="true" style="position: absolute; left: 14px; top: 12px; width: 12px; height: 12px; border-radius: 50%; background: #17155C"></span><span aria-hidden="true" style="position: absolute; right: 14px; top: 12px; width: 12px; height: 12px; border-radius: 50%; background: #17155C"></span>
<span style="{B}; font-size: 52px">{{{{ plate }}}}</span><span style="margin-top: 4px; font-size: 16px; font-weight: 700">{{{{ sub }}}}</span>
</div>
<div style="min-height: 88px; display: flex; gap: 12px; margin: 14px 18px 0">
<sc-if value="{{{{ isMotor }}}}" hint-placeholder-val="{{{{ true }}}}">{step('Makina, ayon sa OR/CR','ccs','cdn','cup')}</sc-if>
<sc-if value="{{{{ hasPlate }}}}" hint-placeholder-val="{{{{ true }}}}">{step('Dulo ng plaka','end','edn','eup')}</sc-if>
<sc-if value="{{{{ isCom }}}}" hint-placeholder-val="{{{{ false }}}}"><p style="margin: 0; font-size: 18px; line-height: 1.4; font-weight: 700">Isasama sa oras ang lakad papunta sa sakayan, paghihintay at pamasahe.</p></sc-if>
</div>
<div style="margin: 14px 18px 0; display: flex; flex-direction: column; gap: 8px">
<sc-for list="{{{{ rules }}}}" as="r" hint-placeholder-count="3"><div style="padding: 11px 14px 8px; background: {{{{ r.bg }}}}; color: {{{{ r.fg }}}}; border: 3px solid #17155C"><span style="display: block; {B}; font-size: 18px">{{{{ r.t }}}}</span><span style="display: block; margin-top: 3px; font-size: 16px; line-height: 1.25; font-weight: 700">{{{{ r.d }}}}</span></div></sc-for>
</div>
<div style="flex: 1"></div>
<a href="{{{{ go }}}}" style="margin: 0 18px 22px; {BTN}; min-height: 62px; background: #17155C; color: #fff; font-size: 20px">Ito ang gamit ko</a>''','''state = { v: 'b', i: 2, e: 4 };
renderVals() {
const s = this.state, ccl = [110,125,155,250,399,400,500,650], cc = ccl[s.i], legal = cc >= 400;
const day = { 1:'Lunes',2:'Lunes',3:'Martes',4:'Martes',5:'Miyerkoles',6:'Miyerkoles',7:'Huwebes',8:'Huwebes',9:'Biyernes',0:'Biyernes' }[s.e];
const b = (k) => ({ on: s.v === k, bg: s.v === k ? '#D91E18' : '#fff', fg: s.v === k ? '#fff' : '#17155C', pick: () => this.setState({ v: k }) });
const W = { bg: '#fff', fg: '#17155C' }, Y = { bg: '#FFD400', fg: '#17155C' }, R = { bg: '#D91E18', fg: '#fff' };
const rules = s.v === 'a' ? [{ t: 'Huling biyahe', d: 'Uuwi ka bago magsara ang tren at bus.', ...Y }, { t: 'Tantiya muna', d: 'Tantiya ang oras at pamasahe. Nasa Google Maps ang aktuwal na sakay.', ...W }, { t: 'Walang coding', d: 'Hindi kailangan ng parking o toll.', ...W }]
: s.v === 'b' ? [legal ? { t: 'Puwede sa expressway', d: 'Class 1 ang toll, kapareho ng kotse. Kasama sa budget.', ...W } : { t: 'Bawal sa expressway', d: 'Kulang sa 400 cc. Hindi ka dadaan doon, kahit mas mabilis.', ...R }, { t: 'Coding', d: 'Exempt sa MMDA. Sa Makati, tingnan muna: iba-iba ang sabi.', ...Y }, { t: 'Parking ng motor', d: 'Dagdag 5 minuto bawat hinto.', ...W }]
: [{ t: 'Puwede sa expressway', d: 'Kasama ang toll sa budget. May RFID ka dapat.', ...W }, { t: 'Coding tuwing ' + day, d: '7 hanggang 10 AM at 5 hanggang 8 PM. Makati, buong araw.', ...R }, { t: 'Parking', d: 'Dagdag 10 minuto at bayad bawat hinto.', ...Y }];
return { a: b('a'), b: b('b'), c: b('c'), rules, isMotor: s.v === 'b', hasPlate: s.v === 'c', isCom: s.v === 'a', go: s.v === 'a' ? 'TicketC.dc.html' : 'Build.dc.html', ccs: cc + ' cc', end: String(s.e),
plate: s.v === 'a' ? 'Commute' : s.v === 'b' ? cc + ' cc' : 'Dulo ' + s.e, sub: s.v === 'a' ? 'Jeep, bus, tren, lakad' : s.v === 'b' ? (legal ? 'Motor, puwede sa expressway' : 'Motor, hindi pang-expressway') : 'Kotse, coding tuwing ' + day,
cdn: () => this.setState({ i: Math.max(0, s.i - 1) }), cup: () => this.setState({ i: Math.min(7, s.i + 1) }), edn: () => this.setState({ e: (s.e + 9) % 10 }), eup: () => this.setState({ e: (s.e + 1) % 10 }) };
}''',back='Build.dc.html')

# 11 DALA KO
page('Papers.dc.html','Mga dala ko','#FFB3CB','Dala ko',f"""
<p style="margin: 0 18px 12px; font-size: 18px; line-height: 1.35; font-weight: 700">I-tap ang meron ka na. Hindi na isasama sa ruta ang hinto na para lang doon.</p>
<div style="margin: 0 18px; display: flex; flex-direction: column; gap: 8px">
<sc-for list="{{{{ items }}}}" as="t" hint-placeholder-count="7">
<button onClick="{{{{ t.flip }}}}" aria-pressed="{{{{ t.on }}}}" style="display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 12px 6px; background: {{{{ t.bg }}}}; border: 3px solid #17155C; text-align: left">
<span aria-hidden="true" style="flex: none; width: 34px; height: 34px; box-sizing: border-box; border: 4px solid #17155C; border-radius: 50%; background: {{{{ t.dot }}}}"></span>
<span style="flex: 1"><span style="display: block; {B}; font-size: 19px">{{{{ t.n }}}}</span><span style="display: block; margin-top: 2px; font-size: 15px; font-weight: 700">{{{{ t.d }}}}</span></span>
<span style="flex: none; font-size: 15px; font-weight: 900">{{{{ t.s }}}}</span></button>
</sc-for>
</div>
<div style="flex: 1"></div>
<a href="Prompt.dc.html" style="margin: 0 18px 22px; {BTN}; min-height: 64px; background: #17155C; color: #fff; font-size: 18px">Sabihin sa AI</a>""","""state = { on: [true, true, false, true, true, true, false] };
renderVals() {
const d = [['Valid ID','Papel'],['Cash','₱1,500'],['Birth cert','Kukunin sa PSA'],['Appointment','DFA, 2:00 PM'],['OR/CR','Papel ng motor'],['Helmet','Gamit'],['Eco bag','Para sa grocery']];
return { items: d.map((x, i) => { const o = this.state.on[i]; return { n: x[0], d: i === 2 && o ? 'Hindi na dadaan sa PSA' : x[1], on: o, s: o ? 'Meron' : 'Wala pa', bg: o ? '#8FE0B0' : '#fff', dot: o ? '#17155C' : 'transparent', flip: () => this.setState({ on: this.state.on.map((v, j) => j === i ? !v : v) }) }; }) };
}""")

# 13 DAYS
page('Days.dc.html','Anong araw','#2B2A86','Anong araw?',f"""
<p style="margin: 0 18px 14px; font-size: 18px; line-height: 1.35; font-weight: 700; color: #fff">Sinubukan ng A* ang lakad mo sa susunod na 8 araw.</p>
<div style="margin: 0 18px; display: flex; flex-direction: column; gap: 7px">
<sc-for list="{{{{ days }}}}" as="d" hint-placeholder-count="8">
<button onClick="{{{{ d.pick }}}}" aria-pressed="{{{{ d.on }}}}" style="display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 12px 4px; background: {{{{ d.bg }}}}; color: {{{{ d.fg }}}}; border: 3px solid {{{{ d.bd }}}}; text-align: left">
<span style="flex: none; width: 92px; {B}; font-size: 20px">{{{{ d.n }}}}</span><span style="flex: 1; font-size: 16px; line-height: 1.2; font-weight: 700">{{{{ d.w }}}}</span><span style="flex: none; {B}; font-size: 20px">{{{{ d.t }}}}</span></button>
</sc-for>
</div>
<div style="margin: 14px 18px 0; padding: 13px 16px 11px; background: #fff; border: 4px solid #17155C; min-height: 92px; box-sizing: border-box"><span style="display: block; font-size: 15px; font-weight: 900; color: #B3140F">Paliwanag ng AI</span><span style="display: block; margin-top: 3px; font-size: 17px; line-height: 1.35; font-weight: 700">{{{{ why }}}}</span></div>
<div style="flex: 1"></div>
<a href="{{{{ go }}}}" style="margin: 0 18px 22px; {BTN}; min-height: 62px; background: #FFD400; font-size: 19px">{{{{ cta }}}}</a>""","""state = { p: 6 };
renderVals() {
const D = [['Mar 29','Ngayon, kaya pa','4:15',1,'Kaya pa ngayon, pero 40 minuto lang ang palugit mo bago ang DFA.'],['Miy 30','Rizal Day','',0,'Sarado ang mga opisina ng gobyerno.'],['Huw 31','Tumawag muna','?',2,'Huling araw ng taon. Tawagan muna kung bukas sila.'],['Biy 1','Bagong Taon','',0,'Sarado ang mga opisina ng gobyerno.'],['Sab, Lin','Sarado ang opisina','',0,'Walang pasok ang PSA at DFA sa plano mo.'],['Lun 4','Mahaba ang pila','5:10',3,'Malamang mahaba ang pila. Lampas ka sa 4:30.'],['Mar 5','Pinakamabilis','3:55',4,'Pinakamaaga ang uwi. Ilipat mo muna ang DFA appointment sa araw na ito.']];
const s = this.state;
return { why: D[s.p][4], cta: D[s.p][3] === 3 ? 'Bakit hindi kasya' : D[s.p][3] === 0 ? 'Pumili ng iba' : 'Gamitin ang araw na ito', go: D[s.p][3] === 3 ? 'NoFit.dc.html' : D[s.p][3] === 0 ? 'Days.dc.html' : 'Ticket.dc.html',
days: D.map((d, i) => { const off = d[3] === 0, on = i === s.p; return { n: d[0], w: d[1], t: d[2], on, bg: on ? '#FFD400' : off ? '#17155C' : '#fff', fg: off && !on ? '#fff' : '#17155C', bd: on ? '#fff' : '#17155C', pick: () => this.setState({ p: i }) }; }) };
}""",headcol='#fff',back='Build.dc.html')

# 14 NO FIT
page('NoFit.dc.html','Hindi kasya lahat','#D91E18','Hindi kasya lahat',f"""
<div style="margin: 0 18px; padding: 14px 16px 12px; background: #fff; border: 4px solid #17155C">
<span style="display: block; font-size: 17px; font-weight: 700">Sa Grocery, lampas ka ng</span><span style="display: block; {B}; font-size: 54px; color: #D91E18">55 min</span>
<div style="position: relative; height: 40px; margin-top: 8px; border: 3px solid #17155C; background: #C9CCDA"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: 90%; background: #8FE0B0"></div><div style="position: absolute; left: 90%; right: 0; top: 0; bottom: 0; background: #D91E18; border-left: 3px solid #17155C"></div></div>
<div style="display: flex; justify-content: space-between; margin-top: 5px; font-size: 15px; font-weight: 900"><span>8:00 alis</span><span>4:30 gusto mo, 5:25 abot</span></div>
</div>
<p style="margin: 20px 18px 10px; font-size: 18px; font-weight: 700; color: #fff">Tatlong paraan para kumasya</p>
<div style="margin: 0 18px; display: flex; flex-direction: column; gap: 10px">
<sc-for list="{{{{ opts }}}}" as="o" hint-placeholder-count="3">
<button onClick="{{{{ o.pick }}}}" aria-pressed="{{{{ o.on }}}}" style="padding: 14px 16px 11px; background: {{{{ o.bg }}}}; border: 4px solid #17155C; text-align: left"><span style="display: block; {B}; font-size: 21px">{{{{ o.t }}}}</span><span style="display: block; margin-top: 4px; font-size: 17px; line-height: 1.3; font-weight: 700">{{{{ o.d }}}}</span></button>
</sc-for>
</div>
<p style="margin: 14px 18px 0; font-size: 17px; line-height: 1.4; font-weight: 700; color: #fff">Payo ng AI: alisin ang Grocery. Puwede itong gawin sa ibang araw, ang DFA hindi.</p>
<div style="flex: 1"></div>
<a href="Ticket.dc.html" style="margin: 0 18px 22px; {BTN}; min-height: 62px; background: #17155C; color: #fff; font-size: 20px">Ayusin ang ruta</a>""","""state = { p: 0 };
renderVals() {
const O = [['Alisin ang Grocery','Uwi 4:15. May 40 minutong palugit bago ang DFA.'],['Uwi nang 5:30','Kasya lahat. Mas gagabihin ka ng isang oras.'],['Kumain nang 30 min','Uwi 4:15 pa rin, pero wala nang palugit sa DFA.']];
return { opts: O.map((o, i) => ({ t: o[0], d: o[1], on: i === this.state.p, bg: i === this.state.p ? '#FFD400' : '#fff', pick: () => this.setState({ p: i }) })) };
}""",headcol='#fff',back='Build.dc.html')

# 15 BEFORE
def ck(k,t,d):
    return f"""<button onClick="{{{{ {k}.flip }}}}" aria-pressed="{{{{ {k}.on }}}}" style="display: flex; align-items: center; gap: 14px; width: 100%; min-height: 68px; padding: 9px 14px 6px; background: {{{{ {k}.bg }}}}; border: 3px solid #17155C; text-align: left"><span aria-hidden="true" style="flex: none; width: 34px; height: 34px; box-sizing: border-box; border: 4px solid #17155C; border-radius: 50%; background: {{{{ {k}.dot }}}}"></span><span style="flex: 1"><span style="display: block; {B}; font-size: 19px">{t}</span><span style="display: block; margin-top: 2px; font-size: 16px; line-height: 1.2; font-weight: 700">{d}</span></span></button>"""
page('Before.dc.html','Bago umalis','#FFD400','Bago umalis',f"""
<div style="margin: 0 18px; display: flex; align-items: flex-end; justify-content: space-between"><div><span style="display: block; font-size: 18px; font-weight: 700">Umalis nang</span><span style="display: block; {B}; font-size: 76px; line-height: 0.95">8:00</span></div><span style="width: 132px; padding-bottom: 6px; font-size: 16px; line-height: 1.3; font-weight: 700; text-align: right">Pinakahuli na ang 8:40 para abot sa DFA</span></div>
<div style="margin: 18px 18px 0; display: flex; flex-direction: column; gap: 9px">
{ck('a','Valid ID','Hahanapin sa PSA at DFA')}
{ck('b','₱1,500 na cash','Kasama ang gas at parking')}
{ck('c','OR/CR at helmet','Para sa motor')}
{ck('d','Tawagan ang PSA','Luma na ang oras na naka-save')}
</div>
<a href="PlanB.dc.html" style="margin: 14px 18px 0; padding: 14px 16px 11px; background: #17155C; color: #fff; display: flex; align-items: center; justify-content: space-between"><span><span style="display: block; {B}; font-size: 22px; color: #FFD400">May Plan B ka</span><span style="display: block; margin-top: 3px; font-size: 16px; font-weight: 700">Kung mag-offline ang PSA</span></span><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFD400" stroke-width="3.5" aria-hidden="true"><path d="M8 4l8 8-8 8"></path></svg></a>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 18px 22px">
<a href="Share.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Ibahagi</a>
<a href="Go.dc.html" style="flex: 1.6; {BTN}; background: #D91E18; color: #fff; font-size: 19px">{{{{ cta }}}}</a>
</div>""","""state = { a: true, b: true, c: false, d: false };
renderVals() {
const s = this.state, f = (k) => ({ on: s[k], bg: s[k] ? '#8FE0B0' : '#fff', dot: s[k] ? '#17155C' : 'transparent', flip: () => this.setState({ [k]: !s[k] }) });
const left = ['a','b','c','d'].filter((k) => !s[k]).length;
return { a: f('a'), b: f('b'), c: f('c'), d: f('d'), cta: left ? 'Alis, kulang ' + left : 'Handa na, alis' };
}""",back='Ticket.dc.html')

# 16 PLAN B
def leg(t,n):
    return f'<div style="border-top: 2px dashed #17155C; padding: 8px 0 5px"><span style="display: block; font-size: 15px; font-weight: 900">{t}</span><span style="display: block; {B}; font-size: 17px">{n}</span></div>'
page('PlanB.dc.html','Plan B','#8FE0B0','Plan B',f"""
<div style="margin: 0 18px; padding: 13px 16px 10px; background: #fff; border: 4px solid #17155C"><span style="display: block; font-size: 17px; font-weight: 700">Pinakamadaling pumalya</span><span style="display: block; {B}; font-size: 40px; color: #D91E18">PSA, 9:00</span><span style="display: block; margin-top: 4px; font-size: 17px; line-height: 1.3; font-weight: 700">Hindi ka makakapasok sa DFA kung wala ang birth certificate.</span></div>
<svg width="354" height="96" viewBox="0 0 354 96" aria-hidden="true" style="flex: none; margin: 0 18px; display: block"><path d="M177 0V34C177 60 88 44 88 96M177 34C177 60 266 44 266 96" fill="none" stroke="#17155C" stroke-width="34"></path><path d="M177 0V34C177 60 88 44 88 96M177 34C177 60 266 44 266 96" fill="none" stroke="#FFD400" stroke-width="4" stroke-dasharray="12 9"></path></svg>
<div style="display: flex; gap: 12px; margin: 0 18px">
<div style="flex: 1; padding: 12px 12px 6px; background: #fff; border: 4px solid #17155C"><span style="display: block; font-size: 15px; font-weight: 700">Kung bukas</span><span style="display: block; {B}; font-size: 24px; margin-bottom: 9px">Plan A</span>{leg('9:00','PSA')}{leg('11:00','Parcel')}{leg('11:30','Kain')}{leg('2:00','DFA')}</div>
<div style="flex: 1; padding: 12px 12px 6px; background: #FFD400; border: 4px solid #17155C"><span style="display: block; font-size: 15px; font-weight: 700">Kung offline</span><span style="display: block; {B}; font-size: 24px; margin-bottom: 9px">Plan B</span>{leg('10:00','Parcel')}{leg('10:30','PSA, sangay 2')}{leg('12:10','Kain')}{leg('2:00','DFA')}</div>
</div>
<div style="margin: 14px 18px 0; padding: 13px 16px 10px; background: #17155C; color: #fff"><span style="display: block; {B}; font-size: 19px; color: #FFD400">Magpasya bago mag-9:15</span><span style="display: block; margin-top: 4px; font-size: 17px; line-height: 1.35; font-weight: 700">Uwi pa rin ng 4:15, pero 10 minuto na lang ang palugit sa DFA.</span></div>
<div style="flex: 1"></div>
<a href="Before.dc.html" style="margin: 0 18px 22px; {BTN}; min-height: 62px; background: #D91E18; color: #fff; font-size: 20px">Sige, itabi ito</a>""",back='Before.dc.html')

# 17 SHARE
page('Share.dc.html','Ibahagi ang lakad','#D91E18','Ibahagi',f"""
<div style="margin: 4px 26px 0; transform: rotate(-2deg)">
{perf('#D91E18','0')}
<div style="background: #FFB3CB; padding: 12px 18px 14px"><span style="display: block; font-size: 16px; font-weight: 700">Lakad na puwedeng kopyahin</span><span style="display: block; {B}; font-size: 40px">Passport</span>
<div style="margin-top: 10px; border-top: 2px dashed #17155C; padding-top: 10px; font-size: 18px; line-height: 1.5; font-weight: 900">ATM, PSA, Parcel, Kain, DFA</div>
<div style="display: flex; justify-content: space-between; margin-top: 8px; font-size: 16px; font-weight: 700"><span>5 hinto, ₱1,405</span><span>{{{{ from }}}}</span></div></div>
{perf('#D91E18','9px')}
</div>
<p style="margin: 28px 18px 10px; font-size: 18px; font-weight: 700; color: #fff">Ano ang isasama?</p>
<div style="margin: 0 18px; display: flex; flex-direction: column; gap: 9px">
{ck('a','Oras at bayad','Para may basehan sila')}
{ck('b','Saan ka manggagaling','Mas ligtas kung hindi')}
{ck('c','Uri ng sasakyan mo','Hindi kasama ang plaka')}
</div>
<p style="margin: 14px 18px 0; font-size: 17px; line-height: 1.4; font-weight: 700; color: #fff">Ilalagay ng kaibigan mo ang sarili niyang simula at sasakyan. Aayusin ulit ng A* ang ruta para sa kanya.</p>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 18px 22px">
<button style="flex: 1; {BTN}; background: #fff; font-size: 17px">QR</button>
<button style="flex: 1.8; {BTN}; background: #FFD400; font-size: 18px">Ipadala</button>
</div>""","""state = { a: true, b: false, c: true };
renderVals() {
const s = this.state, f = (k) => ({ on: s[k], bg: s[k] ? '#8FE0B0' : '#fff', dot: s[k] ? '#17155C' : 'transparent', flip: () => this.setState({ [k]: !s[k] }) });
return { a: f('a'), b: f('b'), c: f('c'), from: s.b ? 'Mula Cubao' : 'Nakatago ang simula' };
}""",headcol='#fff',back='Before.dc.html')

# 18 SETTINGS
def st(k,t,d,rec=False,c='#fff'):
    tag='<span style="display: inline-block; margin-top: 6px; padding: 4px 8px 2px; background: #FFD400; border: 2px solid #17155C; font-size: 14px; font-weight: 900">Rekomendado</span>' if rec else ''
    return f"""<button onClick="{{{{ {k}.flip }}}}" aria-pressed="{{{{ {k}.on }}}}" style="display: flex; align-items: center; gap: 14px; width: 100%; padding: 13px 14px 11px; background: {c}; border: 3px solid #17155C; text-align: left"><span style="flex: 1"><span style="display: block; {B}; font-size: 20px">{t}</span><span style="display: block; margin-top: 3px; font-size: 16px; line-height: 1.25; font-weight: 700">{d}</span>{tag}</span><span aria-hidden="true" style="flex: none; width: 64px; height: 36px; box-sizing: border-box; border: 4px solid #17155C; border-radius: 18px; background: {{{{ {k}.tr }}}}; display: flex; justify-content: {{{{ {k}.side }}}}; padding: 2px"><span style="width: 24px; height: 24px; border-radius: 50%; background: #17155C"></span></span></button>"""
page('Settings.dc.html','Mga setting','#8FD3F4','Ayos ng app',f"""
<div style="margin: 0 18px; display: flex; flex-direction: column; gap: 10px">
{st('ai','AI','Sabihin mo lang ang lakad, siya ang maglilista at magpapaliwanag. Mga 1 GB, isang beses sa Wi-Fi.',True)}
{st('d3','3D na mapa','Mas madaling makilala ang lugar. Lilipat sa 2D kung mabagal ang phone.',True)}
{st('vo','Boses sa biyahe','Babasahin ang susunod na hinto para hindi ka titingin sa phone.')}
{st('en','English','Palitan ang wika ng app.')}
</div>
<div style="margin: 16px 18px 0; border-top: 4px solid #17155C; padding-top: 14px; font-size: 17px; line-height: 1.4; font-weight: 700">Nasa phone mo lang ang mga lakad, lokasyon at sasakyan mo. Walang login. Bukas pa rin ang plano kahit walang signal.</div>
<div style="flex: 1"></div>
<button style="margin: 0 18px 22px; {BTN}; min-height: 62px; background: #D91E18; color: #fff; font-size: 18px">Burahin lahat ng data</button>""","""state = { ai: true, d3: true, vo: true, en: false };
renderVals() {
const s = this.state, f = (k) => ({ on: s[k], tr: s[k] ? '#8FE0B0' : '#C9CCDA', side: s[k] ? 'flex-end' : 'flex-start', flip: () => this.setState({ [k]: !s[k] }) });
return { ai: f('ai'), d3: f('d3'), vo: f('vo'), en: f('en') };
}""")

# 19 COMMUTER TICKET
page('TicketC.dc.html','Ticket ng commuter','#D91E18','Ito ang ruta mo',f'''
<div style="margin: 2px 16px 0">
{perf('#D91E18','0')}
<div style="background: #FFB3CB; padding: 10px 16px 10px">
<div style="display: flex; align-items: flex-end; justify-content: space-between; padding-bottom: 10px"><div><span style="display: block; font-weight: 700">Cubao 8:00, commute</span><span style="display: block; {B}; font-size: 38px">Passport</span></div><div style="text-align: right"><span style="display: block; font-weight: 700">Uwi</span><span style="display: block; {B}; font-size: 26px">4:50</span></div></div>
{row('8:10','ATM','Lakad lang, 10 minuto','+ cash')}
{row('8:50','PSA','Tren, jeep. 1 oras 30 minuto, ₱155','+ birth cert')}
{row('10:55','Parcel','Jeep, 15 minuto','+ parcel')}
{row('11:20','Kain','Lakad lang. 1 oras, mga ₱180','busog')}
{row('1:30','DFA','Tren, bus. 30 minutong palugit, ₱950','passport')}
<div style="border-top: 3px solid #17155C; padding-top: 10px; display: flex; justify-content: space-between; font-size: 17px; font-weight: 900"><span>Pamasahe mga ₱110</span><span>Kabuuan ₱1,395</span></div>
</div>
{perf('#D91E18','9px')}
</div>
<div style="margin: 14px 16px 0; padding: 11px 14px 9px; background: #fff; border: 3px solid #17155C; font-weight: 700; line-height: 1.3; display: flex; align-items: center; gap: 12px"><span style="flex: 1">Kasama na ang paghihintay at paglakad sa oras.</span><a href="Vehicle.dc.html" style="flex: none; min-height: 44px; box-sizing: border-box; padding: 11px 10px 6px; background: #FFD400; border: 3px solid #17155C; font-weight: 900">Ibang sakay</a></div>
<div style="flex: 1"></div>
<div style="display: flex; gap: 10px; padding: 0 16px 22px">
<a href="Map.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 18px">Mapa</a>
<a href="Ride.dc.html" style="flex: 1.5; {BTN}; background: #FFD400; font-size: 18px">Mga sakay</a>
</div>''',headcol='#fff',back='Vehicle.dc.html')

# 20 RIDE
def ride(kind,sign,off,t,fare,col,last=False):
    line='' if last else '<span aria-hidden="true" style="position: absolute; left: 13px; top: 30px; bottom: -44px; width: 8px; background: #17155C"></span>'
    return f'''<div style="position: relative; display: flex; gap: 14px; align-items: stretch">
<div style="position: relative; flex: none; width: 34px">{line}<span aria-hidden="true" style="position: absolute; left: 0; top: 22px; width: 34px; height: 34px; box-sizing: border-box; border: 6px solid #17155C; border-radius: 50%; background: {col}"></span></div>
<div style="flex: 1; background: {col}; border: 4px solid #17155C; padding: 10px 14px 8px">
<div style="display: flex; justify-content: space-between; gap: 10px; font-size: 16px; font-weight: 700"><span>{kind}</span><span>{t}</span></div>
<span style="display: block; margin-top: 3px; {B}; font-size: 23px">{sign}</span>
<div style="display: flex; justify-content: space-between; gap: 10px; margin-top: 4px; font-size: 16px; line-height: 1.25; font-weight: 700"><span>{off}</span><span style="flex: none; font-weight: 900">{fare}</span></div>
</div>
</div>'''
page('Ride.dc.html','Mga sakay papunta sa PSA','#8FD3F4','Papunta sa PSA',f'''
<div style="margin: 0 18px; display: flex; align-items: flex-end; justify-content: space-between"><div><span style="display: block; font-size: 17px; font-weight: 700">Dating</span><span style="display: block; {B}; font-size: 54px">8:50</span></div><div style="text-align: right; padding-bottom: 6px; font-size: 17px; line-height: 1.35; font-weight: 700">30 minuto<br>Mga ₱28, tantiya</div></div>
<div style="margin: 12px 18px 0; display: flex; flex-direction: column; gap: 12px">
{ride('Lakad','MRT Cubao','Mula sa ATM','5 min','Libre','#fff')}
{ride('Tren, pa-North Avenue','GMA Kamuning','Baba pagkatapos ng 1 estasyon','10 min','₱13','#8FE0B0')}
{ride('Jeep, dumadaan sa East Ave','PSA','Sabihin: “Para po sa PSA”','15 min','₱15','#FFD400',True)}
</div>
<div style="margin: 16px 18px 0; padding: 12px 14px 9px; background: #17155C; color: #fff"><span style="display: block; {B}; font-size: 18px; color: #FFD400">Huling biyahe pauwi: 9:30</span><span style="display: block; margin-top: 3px; font-size: 16px; line-height: 1.3; font-weight: 700">4:50 ang uwi mo, kaya abot ka. Halimbawa lang ang oras na ito.</span></div>
<div style="flex: 1"></div>
<a href="Problem.dc.html" style="margin: 0 18px 10px; min-height: 48px; box-sizing: border-box; border: 3px solid #17155C; background: #FFB3CB; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 900">Walang masakyan</a>
<div style="display: flex; gap: 10px; padding: 0 18px 22px">
<a href="Go.dc.html" style="flex: 1; {BTN}; background: #fff; font-size: 17px">Nakasakay</a>
<a href="https://www.google.com/maps/dir/?api=1&amp;destination=PSA+East+Avenue+Quezon+City&amp;travelmode=transit" target="_blank" rel="noopener" style="flex: 1.15; {BTN}; background: #D91E18; color: #fff; font-size: 17px">Google Maps</a>
</div>''',back='TicketC.dc.html')


names=[('Main','1 Home'),('Prompt','2 Sabihin mo (AI)'),('Build','3 Buuin ang lakad'),('Stop','4 Isang hinto'),('Ticket','5 Ticket, ang plano'),('Solve','6 Bakit ito? (A*)'),('Map','7 Mapa 3D'),('Go','8 Nasa lakad'),('Problem','9 May problema'),('Replan','10 Bagong ruta'),('Papers','11 Dala ko'),('Vehicle','12 Sasakyan ko'),('Days','13 Anong araw?'),('NoFit','14 Hindi kasya lahat'),('Before','15 Bago umalis'),('PlanB','16 Plan B'),('Share','17 Ibahagi'),('Settings','18 Ayos ng app'),('TicketC','19 Ticket ng commuter'),('Ride','20 Mga sakay')]
c=json.load(open('project/canvas.json'));c['boards']={};c['order']=[]
for i,(n,t) in enumerate(names):
    c['boards'][n+'.dc.html']={"x":(i%6)*470,"y":(i//6)*964,"w":390,"h":844,"title":t,"is_interactive":True};c['order'].append(n+'.dc.html')
json.dump(c,open('project/canvas.json','w'),ensure_ascii=False)
