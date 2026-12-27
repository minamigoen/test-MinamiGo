"""Produce a separate, source-hash-bound location overlay; no per-user geocoding."""
import argparse,csv,collections,hashlib,json,math,re,unicodedata
from pathlib import Path
KANJI=dict(zip('一二三四五六七八九','123456789'))
def norm(s):
 s=unicodedata.normalize('NFKC',s or '').lower()
 return re.sub(r'\s+','',s).translate(str.maketrans({'−':'-','‐':'-','―':'-','－':'-'}))
def address(s):
 s=norm(s)
 s=re.sub(r'([一二三四五六七八九十]+)丁目',lambda m: number(m[1])+'丁目',s)
 s=s.replace('丁目','-').replace('番地の','-').replace('番地','-').replace('番','-').replace('号','-')
 return s.replace('大字','').replace('字','').rstrip('-')
def number(s):
 if '十' in s:
  a,b=s.split('十',1);return str((int(KANJI[a]) if a else 1)*10+(int(KANJI[b]) if b else 0))
 return ''.join(KANJI.get(c,c) for c in s)
def nname(s):return re.sub(r'[・･\-‐ー]','',norm(s))
def phone(s):return re.sub(r'\D','',norm(s))
def point(lat,lng):
 try:
  la,lo=float(lat),float(lng)
  if 33.40<la<34.45 and 133.50<lo<134.95:return (round(la,6),round(lo,6))
 except (TypeError,ValueError):pass
 return None
def near(a,b):return math.hypot((a[0]-b[0])*111000,(a[1]-b[1])*92000)
def same_addr(a,b):
 if a==b:return True
 shorter,longer=sorted((a,b),key=len)
 # Only a complete numeric address followed by a named building is safe.
 return bool(re.search(r'\d$',shorter) and longer.startswith(shorter) and re.match(r'[^0-9-]',longer[len(shorter):]))
def get_permits(path):
 byname=collections.defaultdict(list);byphone=collections.defaultdict(list)
 with open(path,encoding='utf-8-sig') as f:
  for r in csv.DictReader(f):
   pt=point(r['緯度'],r['経度'])
   if not pt or r.get('廃業年月日','').strip():continue
   a=address(r['営業施設所在地']);name=nname(r['営業施設名称、屋号又は商号']);tel=phone(r['営業施設電話番号'])
   if not a or not name:continue
   rec=(a,pt,name,tel)
   byname[name].append(rec)
   if len(tel)>=10:byphone[tel].append(rec)
 return byname,byphone
def get_towns(path):
 towns=collections.defaultdict(list)
 with open(path,encoding='utf-8-sig') as f:
  for r in csv.DictReader(f):
   if r['都道府県コード']!='36':continue
   pt=point(r['緯度'],r['経度'])
   if not pt:continue
   city=r['市区町村名'];town=r['大字町丁目名'];koaza=r['小字・通称名']
   if not town:continue
   # Both variants for an explicit sub-area, no municipal-centroid fallback.
   key=address(city+town+koaza)
   if key:towns[city].append((key,pt,town+koaza,bool(koaza)))
 return towns
def get_blocks(path):
 blocks=collections.defaultdict(lambda:collections.defaultdict(list))
 with open(path,encoding='cp932') as f:
  for r in csv.DictReader(f):
   if r['都道府県名']!='徳島県' or '3' in (r['更新前履歴フラグ'],r['更新後履歴フラグ']) or r['代表フラグ']!='1':continue
   pt=point(r['緯度'],r['経度'])
   if not pt:continue
   city=r['市区町村名'];town=r['大字・丁目名'];koaza=r['小字・通称名'];key=address(city+town+koaza)
   block=address(r['街区符号・地番'])
   if key and block:blocks[city][key].append((block,r['住居表示フラグ'],pt,town+koaza))
 return blocks
def match_block(a,city,blocks):
 matched=[]
 for full,keys in blocks.items():
  if not full.endswith(city):continue
  tail=a
  for prefix in ['徳島県'+full,full,'徳島県'+city,city]:
   if tail.startswith(prefix):tail=tail[len(prefix):];break
  else:continue
  for k,records in keys.items():
   sub=k[len(address(full)):]
   if not sub or not tail.startswith(sub):continue
   rest=tail[len(sub):]
   if sub[-1:].isdigit() and not rest.startswith('-'):continue
   m=re.match(r'^-?(\d+(?:-\d+)*)(?![\d-])',rest)
   if not m:continue
   num=m[1]
   for block,flag,pt,label in records:
    if (flag=='1' and block==num.split('-')[0]) or (flag=='0' and block==num):
     matched.append((len(sub),pt,label+' '+block))
 if not matched:return None
 longest=max(x[0] for x in matched);best=[x for x in matched if x[0]==longest]
 if len({x[1] for x in best})==1:return [*best[0][1],'block',best[0][2]]
 return None
def match(shop,permits,towns,blocks):
 a=address(shop['address']);n=nname(shop['name']);tel=phone(shop.get('phone',''))
 candidates=permits[0].get(n,[])+ (permits[1].get(tel,[]) if len(tel)>=10 else [])
 exact=[r for r in candidates if same_addr(a,r[0]) and (r[2]==n or (tel and tel==r[3]))]
 unique=sorted(set(r[1] for r in exact))
 # Don't pick among contradictory locations or synthesize a precise point.
 if unique and all(near(unique[0],x)<70 for x in unique):return [*unique[0],'facility']
 # 2 public address typos are known from prefecture register; only derived filter is touched.
 a=a.replace('阿南氏','阿南市').replace('北島長','北島町')
 city=shop['city']
 block=match_block(a,city,blocks)
 if block:return block
 options=[]
 for full,rs in towns.items():
  if not full.endswith(city):continue
  if not a.startswith('徳島県'+full) and not a.startswith(full) and not a.startswith('徳島県'+city) and not a.startswith(city):continue
  tail=a
  for prefix in ['徳島県'+full,full,'徳島県'+city,city]:
   if tail.startswith(prefix):tail=tail[len(prefix):];break
  for key,pt,label,koaza in rs:
   sub=key[len(address(full)):]
   if not sub or not tail.startswith(sub):continue
   # A town match with no separator must not match a different longer named area.
   rest=tail[len(sub):]
   if rest and not re.match(r'[-0-9]',rest):continue
   options.append((len(sub),pt,label))
 if options:
  longest=max(x[0] for x in options); best=[x for x in options if x[0]==longest]
  if len({x[1] for x in best})==1:return [*best[0][1],'area',best[0][2]]
 return None
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('shops');ap.add_argument('permits');ap.add_argument('towns');ap.add_argument('blocks');ap.add_argument('out'); args=ap.parse_args()
 b=Path(args.shops).read_bytes(); rows=json.loads(b)['shops']; pp=get_permits(args.permits); tt=get_towns(args.towns);bb=get_blocks(args.blocks)
 positions=[match(s,pp,tt,bb) for s in rows]
 summary=collections.Counter(p[2] if p else 'unplaced' for p in positions)
 output=dict(sourceSha256=hashlib.sha256(b).hexdigest(),snapshot='2026-12-27',sources={'facility':'https://opendata.pref.tokushima.lg.jp/dataset/4615.html','area':'https://github.com/geolonia/japanese-addresses','block':'https://nlftp.mlit.go.jp/isj/'},counts=dict(summary),positions=positions)
 Path(args.out).write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
 print(summary)
 print('Target',[(s['name'],p) for s,p in zip(rows,positions) if '豚皇' in s['name']])
