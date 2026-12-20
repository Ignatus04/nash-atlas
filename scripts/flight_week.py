"""Weekly FlightsFrom departure boards via omaxim/airline-route-data. Only store airport pairs."""
import datetime as dt
import gzip
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen


def download(url, limit):
    with urlopen(url, timeout=14) as r:
        raw = r.read(limit+1)
    if len(raw)>limit:
        raise ValueError('File limit exceeded')
    return raw


def board(name):
    try:
        raw = download('https://raw.githubusercontent.com/omaxim/airline-route-data/main/days/'+name, 6000000)
        import io
        with gzip.GzipFile(fileobj=io.BytesIO(raw)) as stream:
            block = json.loads(stream.read(32000000))
        if block['date'] != name[:10] or block['format'] != 'flightsfrom-departures-2026-10':
            raise ValueError('Unexpected departure board')
        return name[:10],{(a,row[0]) for a,rows in block['flights'].items() for row in rows if row and row[0]!=a}
    except Exception as e:
        print('Skipped',name,str(e)[:90])
        return name[:10],set()


def pack(days):
    # Three letters followed by a seven-bit mask of the actual departure days.
    dates=sorted(days)
    masks={}
    for i,day in enumerate(dates):
        for a,items in days[day].items():
            targets=masks.setdefault(a,{})
            for b in items:
                targets[b]=targets.get(b,0)|(1<<i)
    return {'dates':dates,'service':{a:''.join(b+format(v,'02x') for b,v in sorted(items.items())) for a,items in sorted(masks.items())}}


def refresh_week(folder):
    target=folder/'flight-week.json'
    known=set()
    for key in ('flight-airports','flight-extra','flights'):
        obj=json.loads((folder/(key+'.json')).read_text())
        known.update(obj.get('nodes',obj))
    today=dt.datetime.now(dt.timezone.utc).date()
    listing=json.loads(download('https://api.github.com/repos/omaxim/airline-route-data/contents/days',1000000))
    dates={}
    for item in listing:
        name=item['name']
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}(?:\.partial)?\.json\.gz',name):
            continue
        if -13<=(dt.date.fromisoformat(name[:10])-today).days<=8:
            if name[:10] not in dates or '.partial' not in name:
                dates[name[:10]]=name
    # Prefer the most recent board for each weekday.
    week={}
    for stamp in sorted(dates):
        week[dt.date.fromisoformat(stamp).weekday()]=dates[stamp]
    edges={}
    days={}
    valid=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for stamp,pairs in pool.map(board,week.values()):
            if len(pairs)<5000:
                continue
            valid.append(stamp)
            daily=days[stamp]={}
            for a,b in pairs:
                if a in known and b in known:
                    edges.setdefault(a,set()).add(b)
                    daily.setdefault(a,set()).add(b)
    if len(valid)<4 or len(edges)<1000 or sum(map(len,edges.values()))<15000:
        raise ValueError('Incomplete weekly data')
    result=pack(days)
    temp=target.with_suffix('.tmp')
    temp.write_text(json.dumps(result,separators=(',',':')))
    temp.replace(target)
    print('FlightsFrom:',sorted(valid),len(edges),sum(map(len,edges.values())))


if __name__=='__main__':
    refresh_week(Path(__file__).resolve().parents[1]/'site/data')
