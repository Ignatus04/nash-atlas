"""Generate one bounded monthly news search per mappable territory after catalog.py."""
from pathlib import Path
import json
root = Path(__file__).resolve().parents[2]
shapes = json.loads((root/'site/data/countries.json').read_text())['objects']['countries']['geometries']
meta = json.loads((root/'site/data/meta.json').read_text())
targets = {c['properties']['k']:c['properties']['en'] for c in shapes if c['properties']['k'] in meta}
aliases = dict(AG="Antigua and Barbuda", BA="Bosnia and Herzegovina", BL="Saint Barthelemy",
    CF="Central African Republic", CD="DR Congo|Democratic Republic of the Congo|DRC|Goma",
    CG="Republic of the Congo|Brazzaville", CI="Ivory Coast|Côte d'Ivoire", CK="Cook Islands",
    CV="Cape Verde|Cabo Verde", CZ="Czech Republic|Czechia", DO="Dominican Republic",
    EH="Western Sahara", FK="Falkland Islands", FO="Faroe Islands", GQ="Equatorial Guinea",
    GS="South Georgia and the South Sandwich Islands", HM="Heard Island and McDonald Islands",
    IO="British Indian Ocean Territory", KN="Saint Kitts and Nevis", KY="Cayman Islands",
    MH="Marshall Islands", MP="Northern Mariana Islands", PF="French Polynesia",
    PM="Saint Pierre and Miquelon", PN="Pitcairn Islands", PS="Gaza|West Bank|Palestine",
    SB="Solomon Islands", SS="South Sudan", TC="Turks and Caicos Islands",
    TF="French Southern and Antarctic Lands", VC="Saint Vincent and the Grenadines",
    VG="British Virgin Islands", VI="US Virgin Islands", WF="Wallis and Futuna",
    XN="Northern Cyprus", US="United States|California|Texas|Florida", GB="United Kingdom|Britain|England",
    MM="Myanmar|Burma", UA="Ukraine|Kyiv|Kharkiv|Odesa", SD="Sudan|Darfur", TR="Turkey|Türkiye",
    GE="Tbilisi|Georgia Caucasus", IL="Israel|Tel Aviv", PK="Pakistan|Balochistan", ML="Mali|Bamako")
assert set(aliases) <= targets.keys() and len(targets)>=249
def q(v):return "'"+v.replace("'","''")+"'"
print("insert into atlas_alerts.world_targets(iso,terms) values")
print(','.join("("+q(k)+","+q(aliases.get(k,v))+")" for k,v in sorted(targets.items())))
print("on conflict(iso) do update set terms=excluded.terms;")
