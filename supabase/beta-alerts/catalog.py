from pathlib import Path
import json,re,urllib.parse
from collections import defaultdict
base=Path(__file__).resolve().parent
data=base.parents[1]/'site/data'
meta=json.loads((data/'meta.json').read_text())
countries=json.loads((data/'countries.json').read_text())['objects']['countries']['geometries']
lookup=defaultdict(set)
def add(k,label):
 name=re.sub(r'[^\w]+',' ',label.lower()).strip()
 if len(name)>3 and name not in ['victoria','georgia','washington','san jose','jordan','turkey','male','nice','reading','roseau','georgetown','kingston','congo','guinea','niger','dominica','china taiwan','luxembourg city','panama city']:lookup[name].add(k)
for c in countries:
 p=c['properties'];k=p['k']
 if k not in meta:continue
 for name in [p['en'],p['ru'],*meta[k].get('cap',[])]:add(k,name)
for k,words in dict(UA="kharkiv|odesa|odessa|kherson|dnipro|kyiv|kiev|zaporizhzhia|lviv|украине|украину|киев|киеве|харькове|одессе|украины|украина|ukraine|ucraina|ucrania|ucrânia",PS="gaza|west bank|rafah|khan younis|газа|газе",IL="tel aviv",PK="balochistan|karachi|lahore|peshawar",IN="mumbai|kashmir india|kolkata",RU="belgorod|kursk|москве|белгороде|россии",US="united states|california|florida|texas|new york city",TR="türkiye|istanbul",GB="britain|england",MM="burma",SY="syrie|siria",HT="haïti",MX="méxico",BR="brasil",ES="españa",SD="darfur|soudan",CD="dr congo|drc|goma",PH="cebu",LB="liban|líbano").items():
 for w in words.split('|'):add(k,w)
langs=dict(en=('en-US','US','killed injured earthquake evacuation outbreak floods airstrike missile gunmen'),ru=('ru','RU','погибли ранены эвакуация обстрел землетрясение'),es=('es','ES','muertos evacuación terremoto inundaciones'),fr=('fr','FR','morts évacuation séisme inondations'),pt=('pt-BR','BR','mortos evacuação enchentes'),de=('de','DE','Tote Evakuierung Hochwasser'),it=('it','IT','morti evacuazione terremoto'))
def q(v):return "'"+v.replace("'","''")+"'"
feeds=[]
for url,domain in [('https://nypost.com/world-news/feed/','nypost.com'),('https://feeds.bbci.co.uk/news/world/rss.xml','bbc.com'),('https://www.aljazeera.com/xml/rss/all.xml','aljazeera.com')]:
 feeds.append((url,[domain],q(domain)))
for line in (base/'press.txt').read_text().splitlines():
 lang,*domains=line.split()
 domains=[v.split(':')[1] for v in domains]
 hl,gl,words=langs[lang]
 query='('+' OR '.join('site:'+d for d in domains)+') ('+' OR '.join(words.split())+') when:3d'
 feeds.append(('https://news.google.com/rss/search?q='+urllib.parse.quote(query,safe='')+'&hl='+hl+'&gl='+gl+'&ceid='+gl+':'+hl.split('-')[0],domains,'null'))

print('insert into atlas_alerts.locations values '+','.join('('+q(k)+','+q(next(iter(v)))+')' for k,v in lookup.items() if len(v)==1)+' on conflict(label) do update set iso=excluded.iso;')
print('insert into atlas_alerts.press_feeds values '+','.join("('f%02d',%s,array[%s],%s)"%(i,q(u),','.join(map(q,ds)),d) for i,(u,ds,d) in enumerate(feeds))+' on conflict(id) do update set url=excluded.url,domains=excluded.domains,edition=excluded.edition;')
