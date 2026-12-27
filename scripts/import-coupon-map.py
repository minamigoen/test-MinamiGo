"""Import a saved KML export of the map linked by the official campaign.
No in-place change to the source catalog, no geocoding and no user data."""
from pathlib import Path
import argparse, collections, json, re, unicodedata, xml.etree.ElementTree as ET
NS={'k':'http://www.opengis.net/kml/2.2'}
CITIES='徳島市 鳴門市 小松島市 阿南市 吉野川市 阿波市 美馬市 三好市 勝浦町 上勝町 佐那河内村 石井町 神山町 那賀町 牟岐町 美波町 海陽町 松茂町 北島町 藍住町 板野町 上板町 つるぎ町 東みよし町'.split()
TYPE={'食べてく？クーポン（A：食事）':'A','呑んでく？クーポン（B：お酒と食事）':'B','呑んでく？クーポン（C：お酒と軽食）':'C'}
def compact(v):
 return re.sub(r'\s','',unicodedata.normalize('NFKC',v))
def municipality(name,address):
 # Official address strings remain unchanged. Two source typos in the selected
 # municipality are resolved only in the derived filter, using store identity.
 m=next((x for x in CITIES if x in address),None)
 if not m:
  m={('マクドナルド徳島阿南店','徳島県阿南氏日開野町南居内３４８'):'阿南市',
     ('モスバーガーフジグラン北島店','徳島県板野郡北島長鯛浜字西ノ須174フジグラン北島店１F'):'北島町'}.get((name,address),'市町村未確認')
 return m
def parse(path):
 root=ET.parse(path)
 points=root.findall('.//k:Placemark',NS)
 if not points:raise ValueError('empty official map')
 shops=[]; seen=set()
 for p in points:
  name=p.findtext('k:name','',NS).strip()
  v={d.attrib['name']:d.findtext('k:value','',NS).strip() for d in p.findall('.//k:Data',NS)}
  address=v.get('住所','')
  coupon=TYPE.get(v.get('説明',''))
  phone=v.get('電話番号','')
  if not name or not address or coupon not in ('A','B','C'):raise ValueError('unrecognized record: '+name)
  if phone and not re.fullmatch(r'[\d\s()+−ｰ-]+',phone):phone=''  # never interpret a source field as a URL
  city=municipality(name,address)
  row=(name,address,phone,coupon)
  if row in seen:continue
  seen.add(row)
  shops.append(dict(name=name,address=address,phone=phone,city=city,coupon=coupon))
 return len(points),shops
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('kml');ap.add_argument('--date',required=True);ap.add_argument('--output',default='data/tokushima-coupons.json');args=ap.parse_args()
 source_count,shops=parse(args.kml);counts=dict(sorted(collections.Counter(x['coupon'] for x in shops).items()))
 out=dict(snapshot=args.date,source='https://tokushima-tabenomi.com/searchresult/',register='https://www.pref.tokushima.lg.jp/ippannokata/kurashi/shokunoanzen/7316115/',mapId='1l-DrtPGHx4UgBfi7eCX5SU-bMCaGrNs',sourceCount=source_count,counts=counts,shops=shops)
 Path(args.output).write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
 print(source_count,len(shops),counts)
