"""Pack only airport facts from FlightsFrom via Jonty/airline-route-data.
Run python3 scripts/flight_world.py to reproduce the pinned snapshot.
"""
import json, re, sys
from pathlib import Path
from urllib.request import urlopen
from flight_data import DATA, norm

REV = 'ff16a0749fd642e469a5f561a984e77ae3740b7f'
URL = f'https://raw.githubusercontent.com/Jonty/airline-route-data/{REV}/airline_routes.json'


def pack(raw):
    cities = {}
    for ru,en,y,x,cc,_,pop,rank,cap,*_ in json.loads((DATA/'cities.json').read_text()):
        for name in (ru,en):
            cities.setdefault((cc,norm(name)),(ru,en,x,y,rank,cap))
    nodes=json.loads((DATA/'flights.json').read_text())['nodes']
    directory=json.loads((DATA/'flight-airports.json').read_text())
    for k,(_,cc,ru,en,x,y) in directory.items():
        if k not in nodes or nodes[k]['cc']==cc:
            nodes[k]=dict(city=ru,en=en,cc=cc,xy=[x,y])
    edges,extra,ranks={},{},{}
    for k,a in raw.items():
        if not re.fullmatch('[A-Z]{3}',k) or k!=a['iata']:
            raise ValueError(k)
        if k in nodes:
            continue
        if a['latitude'] is None or a['longitude'] is None:
            continue
        x,y=float(a['longitude']),float(a['latitude'])
        if not (-180<=x<=180 and -90<=y<=90):
            raise ValueError(k)
        cc,en=a['country_code'],a['city_name']
        ru=cities.get((cc,norm(en)),(en,))[0]
        extra[k]=[k,cc,ru,en,round(x,4),round(y,4)]
        nodes[k]=dict(city=ru,en=en,cc=cc,xy=[x,y])
    for k,a in raw.items():
        if k in nodes:
            targets={r['iata'] for r in a['routes'] if r['iata']!=k and r['iata'] in nodes}
            if targets:
                edges[k]=''.join(sorted(targets))
    for k,a in nodes.items():
        for name in (a['city'],a['en']):
            row=cities.get((a['cc'],norm(name)))
            if row and abs(row[2]-a['xy'][0])<2 and abs(row[3]-a['xy'][1])<1.4:
                ranks[k]=[row[4],row[5],row[1]]
                break
    return dict(date='2026-09-25',links=edges,ranks=ranks),extra


if __name__=='__main__':
    with (open(sys.argv[1],'rb') if len(sys.argv)>1 else urlopen(URL,timeout=45)) as source:
        world,extra=pack(json.load(source))
    for name,obj in [('world',world),('extra',extra)]:
        (DATA/f'flight-{name}.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf8')
