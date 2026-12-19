"""Pack WhatFliesWhere airport and route CSV files for the flight explorer.
Sources: https://whatflieswhere.com/data and https://whatflieswhere.com/data/routes
CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
"""
import csv, io, json, re, unicodedata
from datetime import date
from pathlib import Path
from urllib.request import urlopen

DATA = Path(__file__).resolve().parents[1] / 'site/data'


def read(name):
    with urlopen('https://whatflieswhere.com/data/' + name + '.csv', timeout=12) as res:
        return list(csv.DictReader(io.StringIO(res.read(8000000).decode('utf-8-sig'))))


def norm(city):
    return ''.join(x for x in unicodedata.normalize('NFKD', city.lower()) if x.isalnum())


def pack(airports, routes):
    dates = {r['as_of'] for r in routes}
    if len(dates) != 1 or len(routes) < 40000:
        raise ValueError('Incomplete flight network')
    stamp = date.fromisoformat(dates.pop()).isoformat()
    names = {}
    for ru, en, lat, lon, country, *_ in json.loads((DATA/'cities.json').read_text()):
        names.setdefault((country, norm(en)), (ru, lat, lon))
    nodes = {}
    for a in airports:
        code = a['iata']
        city = a['city'].split(' (')[0].strip() or code
        cc = a['country_code']
        lat, lon = float(a['latitude']), float(a['longitude'])
        if not (re.fullmatch('[A-Z0-9]{3}', code) and -90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError(code)
        ru, y, x = names.get((cc, norm(city)), ('', lat, lon))
        if abs(lat-y)>1.3 or abs(lon-x)>2:
            ru = ''
        nodes[code] = dict(city=ru or city, en=city, cc=cc, xy=[round(lon,4),round(lat,4)], to=[])
    for r in routes:
        a, b = r['from_iata'], r['to_iata']
        if b not in nodes or a == b:
            raise ValueError(b)
        nodes[a]['to'].append(b)
    arrivals = {r['to_iata'] for r in routes}
    nodes = {k:v for k,v in nodes.items() if v['to'] or k in arrivals}
    for v in nodes.values():
        v['to'] = ''.join(sorted(set(v['to'])))
    return dict(date=stamp, nodes=nodes)


def refresh(target):
    data = pack(read('airports'), read('routes'))
    if target.exists() and json.loads(target.read_text())['date'] >= data['date']:
        return
    out = target.with_suffix('.tmp')
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':')), encoding='utf8')
    out.replace(target)


if __name__ == '__main__':
    refresh(DATA/'flights.json')
