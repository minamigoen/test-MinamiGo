import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterCouponShops,directionsURL} from '../src/prefecture-coupons.js';
const data=JSON.parse(readFileSync(new URL('../data/tokushima-coupons.json',import.meta.url)));
test('official map counts and municipality filters, original spots are independent',()=>{
 assert.equal(data.sourceCount,1152);assert.equal(data.shops.length,1151);
 assert.deepEqual(data.counts,{A:675,B:343,C:133});
 assert.equal(new Set(data.shops.map(s=>JSON.stringify([s.name,s.address,s.phone,s.coupon]))).size,data.shops.length);
 assert.equal(new Set(data.shops.map(s=>s.city)).size,24);
 assert.equal(filterCouponShops(data.shops,{type:'drink'}).length,476);
 const matches=filterCouponShops(data.shops,{city:'海陽町',type:'A',query:'豚皇 那佐'});
 assert.equal(matches.length,1);
 assert.equal(matches[0].address,'徳島県海部郡海陽町宍喰浦字那佐281-14');
 assert.equal(new URL(directionsURL(matches[0])).hostname,'www.google.com');
 assert.ok(new URL(directionsURL(matches[0])).searchParams.get('query').includes('豚皇'));
 assert.equal(filterCouponShops(data.shops,{city:'美波町',query:'豚皇'}).length,0);
 assert.equal(filterCouponShops(data.shops,{query:'<script>'}).length,0);
});

import {verifiedPositions,positionSummary} from '../src/coupon-map.js';
test('native map binds a separate location overlay to exact original snapshot and excludes mismatched rows',async ()=>{
 const raw=readFileSync(new URL('../data/tokushima-coupons.json',import.meta.url));
 const overlay=JSON.parse(readFileSync(new URL('../data/tokushima-coupon-positions.json',import.meta.url)));
 const positions=await verifiedPositions(raw,overlay,data.shops.length);
 assert.ok(positions);assert.deepEqual(positionSummary(data.shops,s=>positions[data.shops.indexOf(s)]),{facility:80,block:343,area:598,unplaced:130});
 const shop=filterCouponShops(data.shops,{city:'海陽町',type:'A',query:'豚皇'})[0];
 assert.deepEqual(positions[data.shops.indexOf(shop)],[33.581485,134.316572,'facility']);
 assert.equal(filterCouponShops(data.shops,{city:'海陽町',type:'drink',query:'豚皇'}).length,0);
 assert.equal(await verifiedPositions(Buffer.from(raw.toString()+' '),overlay,data.shops.length),null);
 assert.equal(await verifiedPositions(raw,overlay,1),null);
});
