"""Generate site/data/compare-climate.json from NOAA PSL climatologies.
Requires numpy and netCDF4. Supply air.mon.ltm.1991-2020.nc from
https://psl.noaa.gov/thredds/fileServer/Datasets/ghcncams/Derived/ and
precip.mon.ltm.1991-2020.nc from https://psl.noaa.gov/thredds/fileServer/Datasets/gpcp/.
"""
import json, sys, math
from pathlib import Path
import numpy as np
from netCDF4 import Dataset

root = Path(__file__).resolve().parents[1] / 'site/data'
cities = json.loads((root / 'cities.json').read_text())
output = {}
with Dataset(sys.argv[1]) as a, Dataset(sys.argv[2]) as p:
    air = a['air'][:].filled(np.nan) - 273.15
    rain = p['precip'][:].filled(np.nan)
    for name, _, lat, lon, key, *_ in sorted(cities, key=lambda row: not row[8]):
        options = output.setdefault(key, [])
        if len(options) >= 5 or any(row[0] == name for row in options):
            continue
        # Nearest land grid centre within 55 km. Never substitute distant mainland for small islands.
        y, x = int((90-lat)*2), int((lon%360)*2)
        points = []
        for i in range(max(0,y-1), min(360,y+2)):
            for j in range(x-2,x+3):
                d = 111.2*math.hypot(89.75-i*.5-lat,(.25+j*.5-lon%360)*math.cos(math.radians(lat)))
                if d <= 55 and np.isfinite(air[:,i,j%720]).all():
                    points.append((d,i,j%720))
        if not points:
            continue
        _, i, j = min(points)
        r = rain[:,int((lat+90)/2.5),int((lon%360)/2.5)]
        if not np.isfinite(r).all() or (r<0).any():
            continue
        options.append([name, np.rint(air[:,i,j]).astype(int).tolist(),
                        np.rint(r*[31,28.25,31,30,31,30,31,31,30,31,30,31]).astype(int).tolist()])
output = {k:v for k,v in output.items() if v}
(root / 'compare-climate.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
print(len(output),sum(map(len,output.values())),output['ES'][0],output['PT'][0])
