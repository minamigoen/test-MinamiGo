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
