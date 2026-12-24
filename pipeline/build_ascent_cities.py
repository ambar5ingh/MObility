"""Place every city in the WRI India ASCENT city master list on the map.

Input : sources/ascent_city_master.json  (City_master sheet of ASCENT Beta V25:
        state, district, city, city code; taken from github.com/ambar5ingh/Ascentwebapp)
Needs : sources/ovt_in.parquet  (Overture divisions for India; made with --fetch)
Output: ../docs/data/ascent_cities.json

Matching: exact name -> consonant-skeleton name -> fuzzy name inside the district
polygon -> statewide by name part -> a few hand-placed towns. Towns that still
cannot be found are put at their district centre and flagged approx = 1.

    pip install pyarrow shapely
    python build_ascent_cities.py --fetch   # once, downloads Overture (~12 s)
    python build_ascent_cities.py
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.join(HERE, 'sources'))
if '--fetch' in sys.argv:
    import pyarrow.dataset as ds, pyarrow.fs as pfs, pyarrow.compute as pc, pyarrow.parquet as pq, urllib.request, re as _re
    lst = urllib.request.urlopen('https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/?list-type=2&prefix=release/&delimiter=/').read().decode()
    rel = sorted(_re.findall(r'<Prefix>release/([^<]+)/</Prefix>', lst))[-1]
    fs = pfs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy'))
    d = ds.dataset(f'overturemaps-us-west-2/release/{rel}/theme=divisions/type=division/', filesystem=fs, format='parquet')
    f = (pc.field('country') == 'IN') & pc.field('subtype').isin(['locality', 'localadmin', 'county'])
    pq.write_table(d.to_table(columns=['id', 'names', 'subtype', 'class', 'region', 'population', 'geometry', 'hierarchies'], filter=f), 'ovt_in.parquet')
    print('Overture', rel)
import json, re, collections, unicodedata, pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
D=os.path.join(HERE,'..','docs','data')+os.sep
def norm(s):
  s=unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().lower()
  s=re.sub(r'\(.*?\)','',s)
  s=re.sub(r'\b(m\.?\s?corp\.?|municipal corporation|municipal council|municipality|nagar panchayat|nagar palika parishad|nagar palika|town panchayat|np|npp|nn|mcl|mc|cb|ct|cantonment board|cantt\.?|notified area|nac|city|town)\b','',s)
  s=re.sub(r'\b(khas|kalan|khurd|bazar|bazaar|nagar panchayat|n m|nm|bb|sadar|urf \w+)\b',' ',s.replace('_',' '))
  s=re.sub(r'[^a-z]','',s)
  return s
def skel(s):
  s=s.replace('ph','f').replace('sh','s').replace('th','t').replace('dh','d').replace('kh','k').replace('bh','b').replace('gh','g').replace('w','v').replace('z','j').replace('q','k').replace('y','i')
  s=re.sub(r'(.)\1+',r'\1',s)
  return s[0]+re.sub(r'[aeiou]','',s[1:]) if s else s
def sk(s): return re.sub(r'[^a-z]','',(s or '').lower().replace('&','and'))
states=json.load(open(D+'states.geojson'))['features']
from shapely.prepared import prep
SP={sk(f['properties']['state']):prep(shape(f['geometry']).buffer(0.05)) for f in states}
dists=json.load(open(D+'districts.geojson'))['features']
DG=[(sk(f['properties']['st']),norm(f['properties']['d']),shape(f['geometry'])) for f in dists]
DGI=collections.defaultdict(list)
for s_,d_,g_ in DG: DGI[d_].append((g_,prep(g_.buffer(0.02)),g_.representative_point()))
ALIAS_ST={'jammuandkashmir':'jammuandkashmir','dadraandnagarhaveli':None,'damananddiu':None}
def stgeom(s):
  k=sk(s)
  if k in SP: return SP[k]
  for kk,g in SP.items():
    if k[:8] in kk or kk[:8] in k: return g
  return None
rows=pq.read_table('ovt_in.parquet').to_pylist()
idx=collections.defaultdict(list);sidx=collections.defaultdict(list)
for r in rows:
  p=wkb.loads(r['geometry'])
  if p.geom_type!='Point': p=p.representative_point()
  cnt=[h['name'] for hh in (r['hierarchies'] or []) for h in hh if h['subtype']=='county']
  rec=(p.x,p.y,r['class'],int(r['population'] or 0),r['subtype'],[norm(c) for c in cnt])
  nm=r['names'] or {}
  keys={norm(nm.get('primary'))}
  for k,v in (nm.get('common') or []) if isinstance(nm.get('common'),list) else (nm.get('common') or {}).items():
    if k in ('en','hi'): keys.add(norm(v))
  for k in keys:
    if k: idx[k].append(rec); sidx[skel(k)].append(rec)
A=json.load(open('ascent_city_master.json'))
CL={'city':3,'town':2,None:1,'village':0,'hamlet':-1}
out=[];stat=collections.Counter()
for a in A:
  sg=stgeom(a['state']); k=norm(a['city']); dn=norm(a['district'])
  dg=[(g,pg) for g,pg,rp in DGI.get(dn,[]) if sg is None or sg.contains(rp)]
  best=None;bs=-1e9
  cands=[(c,0) for c in idx.get(k,[])]+[(c,-2) for c in sidx.get(skel(k),[])]
  for (x,y,cl,pop,sub,cnts),pen in cands:
    pt=Point(x,y)
    if sg is not None and not sg.contains(pt): continue
    s=CL.get(cl,0)*2+min(pop,5e6)/1e6
    if dn and (dn in cnts or any(pg.contains(pt) for g,pg in dg)): s+=10
    if sub=='county': s-=3
    s+=pen
    if s>bs: bs=s;best=(x,y)
  if best and bs>=4: q='m'   # matched with district or town/city class
  elif best: q='w'
  elif dg: rp=dg[0][0].representative_point();best=(rp.x,rp.y); q='d'
  else: q='x'
  stat[q]+=1
  if best: out.append([a['city'].strip(),round(best[1],4),round(best[0],4),a['state'],a['district'],q])
print(stat,len(out))
json.dump(out,open('matched.json','w'))

# ---- pass 2: fuzzy within district
import difflib, numpy as np
P=[];PN=[];PC=[]
seen=set()
for r in rows:
  p=wkb.loads(r['geometry'])
  if p.geom_type!='Point': continue
  P.append(p);PN.append(norm((r['names'] or {}).get('primary')));PC.append(r['class'])
tree=STRtree(P)
DGK=collections.defaultdict(list)
for s_,d_,g_ in DG: DGK[skel(d_)].append((s_,g_))
res={ (o[3],o[4],o[0]):o for o in out }
fixed=collections.Counter()
final=[]
for a in A:
  key=(a['state'],a['district'],a['city'].strip()); o=res.get(key)
  if o and o[5]=='m': final.append(o); continue
  dn=norm(a['district']); k=norm(a['city']); sg=stgeom(a['state'])
  gs=[g for s_,g in DGK.get(skel(dn),[]) if sg is None or sg.contains(g.representative_point())]
  best=None;bs=0
  for g in gs:
    for i in tree.query(g.buffer(0.02),predicate='contains'):
      n=PN[i]
      if not n: continue
      r_=difflib.SequenceMatcher(None,k,n).ratio()
      if skel(n)==skel(k): r_=max(r_,0.9)
      if k and (n.startswith(k) or k.startswith(n)) and min(len(n),len(k))>=5: r_=max(r_,0.86)
      r_+= {'city':.06,'town':.04}.get(PC[i],0)
      if r_>bs: bs=r_;best=P[i]
  if best is not None and bs>=0.84:
    final.append([a['city'].strip(),round(best.y,4),round(best.x,4),a['state'],a['district'],'f']); fixed['f']+=1
  elif o and o[5]=='w': final.append(o); fixed['w']+=1
  elif gs:
    rp=gs[0].representative_point(); final.append([a['city'].strip(),round(rp.y,4),round(rp.x,4),a['state'],a['district'],'d']); fixed['d']+=1
  else: fixed['x']+=1
print(fixed,len(final))
json.dump(final,open('final.json','w'))

# ---- pass 3: leftovers by name parts statewide; sanity-check 'w'
def statewide(name, sg):
  for part in [name]+re.split(r'[-_/]| cum | cantonment',name.lower()):
    k=norm(part)
    if len(k)<4: continue
    c=[(x,y,cl,pop) for (x,y,cl,pop,sub,cn) in idx.get(k,[])+sidx.get(skel(k),[]) if sg is None or sg.contains(Point(x,y))]
    c.sort(key=lambda t:(CL.get(t[2],0),t[3]),reverse=True)
    if c and CL.get(c[0][2],0)>=2: return c[0]
  return None
have={(o[3],o[4],o[0]) for o in final}
for a in A:
  key=(a['state'],a['district'],a['city'].strip())
  if key in have: continue
  r=statewide(a['city'],stgeom(a['state'])) or statewide(a['district'],stgeom(a['state']))
  if r: final.append([a['city'].strip(),round(r[1],4),round(r[0],4),a['state'],a['district'],'s'])

# downgrade far 'w'
dn_geo={}
for o in final:
  if o[5]!='w': continue
  gs=[g for s_,g in DGK.get(skel(norm(o[4])),[])]
  if gs and min(g.distance(Point(o[2],o[1])) for g in gs)>0.4: o[5]='d?'
print(collections.Counter(o[5] for o in final),len(final))
json.dump(final,open('final.json','w'))

MAN={'North Guwahati':(26.197,91.72,'m'),'Daman':(20.414,72.832,'m'),'Diu':(20.714,70.987,'m'),'Municipal Corporation Of Delhi':(28.6139,77.209,'m'),
'Nanded Waghala':(19.1383,77.321,'m'),'Osmanabad':(18.186,76.042,'m'),'Muktsar':(30.474,74.516,'m'),'Sirhind Fatehgarh Sahib':(30.643,76.385,'m'),
'Muni-Ki-Reti':(30.128,78.31,'m'),'Baidyabati':(22.795,88.33,'m'),'Bhadreswar':(22.833,88.35,'m'),'Champdani':(22.807,88.34,'m'),'Hugli-Chinsurah':(22.9,88.39,'m'),
'Garulia':(22.82,88.37,'m'),'North Barrackpore':(22.78,88.37,'m'),'Roha Ashtami':(18.44,73.12,'m'),'Ardharpur':(19.282,77.383,'a'),'Lohara B.':(17.97,76.32,'a'),
'Salichoka':(22.98,78.83,'a'),'Tendukheda_N':(23.17,78.88,'a'),'S.Kannanur':(10.99,78.8,'a')}
have={(o[3],o[4],o[0]) for o in final}
for a in A:
  key=(a['state'],a['district'],a['city'].strip())
  if key not in have and a['city'].strip() in MAN:
    la,lo,q=MAN[a['city'].strip()]; final.append([a['city'].strip(),la,lo,a['state'],a['district'],q])
for o in final:
  if o[5]=='d?':
    sg_=stgeom(o[3]); gs=[g for s_,g in DGK.get(skel(norm(o[4])),[]) if sg_ is None or sg_.contains(g.representative_point())]
    if not gs: o[5]='w'; continue
    rp=gs[0].representative_point(); o[1],o[2]=round(rp.y,4),round(rp.x,4); o[5]='d'
print('FINAL',collections.Counter(o[5] for o in final),len(final))
json.dump(final,open('final.json','w'))

OLD=json.load(open(D+'cities.json'))
oldk={}
for n,la,lo,pop in OLD: oldk.setdefault(norm(n),(la,lo,n))
OLD_AL={'bengaluru':['bruhatbengalurumahanagarapalike'],'mumbai':['greatermumbai'],'hyderabad':['greaterhyderabad'],'visakhapatnam':['gvmcvisakhapatnam'],'vishakhapatnam':['gvmcvisakhapatnam']}
ov=0
for o in final:
  k=norm(o[0]); sg=stgeom(o[3])
  cand=[v for kk,v in oldk.items() if kk==k or k in OLD_AL.get(kk,[]) or (o[0].lower().startswith(('greater ','bruhat ')) and kk in k)]
  for la,lo,n in cand:
    if sg is None or sg.contains(Point(lo,la)):
      if o[5]!='m' or abs(o[1]-la)+abs(o[2]-lo)>0.3: ov+=1
      o[1],o[2],o[5]=la,lo,'m'; break
print('override',ov, collections.Counter(o[5] for o in final))
json.dump(final,open('final.json','w'))

# ---- write the compact file the dashboard loads
seen=set();rows=[];sts=sorted({o[3] for o in final})
def clean(n):
  n=re.sub(r'(_[A-Za-z]{1,3})+$','',n).replace('_',' ').strip(); n=re.sub(r'\s+',' ',n)
  return n[0].upper()+n[1:] if n else n
for name,la,lo,st,di,q in final:
  if (st,di,name) in seen: continue
  seen.add((st,di,name)); rows.append([clean(name),la,lo,sts.index(st),di,1 if q=='d' else 0])
rows.sort(key=lambda r:(r[3],r[0]))
json.dump({'source':'WRI India ASCENT (Beta V25) City_master sheet; positions from Overture Maps divisions and, where a town could not be found, its district centre (approx = 1)','states':sts,'rows':rows},
  open(D+'ascent_cities.json','w'),separators=(',',':'),ensure_ascii=False)
print('wrote',len(rows),'cities')
