"""Generate airport-to-city lookup using Aviasales public RU reference data."""
import json,re
from pathlib import Path
from urllib.request import urlopen


def pack(airports,cities):
    by_id={c['code']:c for c in cities}
    result={}
    for a in airports:
        c=by_id.get(a['city_code'])
        if not c or not a['flightable'] or a['iata_type']!='airport' or not re.fullmatch('[A-Z]{3}',a['code']):
            continue
        xy=a['coordinates']
        if not xy or None in (xy.get('lat'),xy.get('lon')) or not (xy['lat'] or xy['lon']):
            continue
        en=c['name_translations'].get('en') or c['name']
        if not en or not c['country_code']:
            continue
        result[a['code']]=[c['code'],c['country_code'],c['name'] or en,en,round(xy['lon'],4),round(xy['lat'],4)]
    if len(result)<3000:
        raise ValueError('Incomplete airport directory')
    return result


if __name__=='__main__':
    def get(name):
        with urlopen('https://api.travelpayouts.com/data/ru/'+name+'.json',timeout=15) as r:
            return json.load(r)
    path=Path(__file__).resolve().parents[1]/'site/data/flight-airports.json'
    path.write_text(json.dumps(pack(get('airports'),get('cities')),ensure_ascii=False,separators=(',',':')))
