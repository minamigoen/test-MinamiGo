import {test} from 'node:test';
import assert from 'node:assert/strict';
import {foodCampaignState} from '../src/food-campaign.js';
test('food vouchers move from active to archived at the exact JST boundary',()=>{
 assert.equal(foodCampaignState(NaN),'inactive');
 for(const [time,state] of [
  ['2026-09-30T14:59:59.999Z','inactive'],
  ['2026-09-30T15:00:00.000Z','active'],
  ['2026-12-31T14:59:59.999Z','active'],
  ['2026-12-31T15:00:00.000Z','archived'],
  ['2027-02-01T00:00:00.000Z','archived'],
 ])assert.equal(foodCampaignState(Date.parse(time)),state);
});

import {readFileSync} from 'node:fs';
import {couponTypeForSpot} from '../src/food-campaign-spots.js';
test('coupon tags fail closed on identifier, name, address or category changes',()=>{
 const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url))).spots;
 const verified=spots.filter(s=>couponTypeForSpot(s));
 assert.deepEqual(verified.map(couponTypeForSpot).sort(),['A','A','A','A','A','A','B','C']);
 const sample=verified[0];
 for(const change of [{name:'別店舗'},{address:'美波町別住所1-1'},{id:'other'},{category:'stay'}])assert.equal(couponTypeForSpot({...sample,...change}),'');
 assert.equal(couponTypeForSpot(spots.find(s=>s.id==='minamimeshi-0000000009')),''); // official address conflicts
 assert.equal(couponTypeForSpot(spots.find(s=>s.id==='minamimeshi-0000000038')),''); // same building is not same business
 assert.equal(couponTypeForSpot(spots.find(s=>s.id==='minamistay-0000000005')),''); // lodging is not dining
});
