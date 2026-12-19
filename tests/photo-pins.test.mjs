import {test} from 'node:test';
import assert from 'node:assert/strict';
import {choosePhotoPins,PHOTO_PIN_LIMIT} from '../src/photo-pins.js';
test('wide photo groups use an actual representative position and avoid stacking cards',()=>{
 const groups=choosePhotoPins([
  {id:'edge',x:10,y:50,photo:true},
  {id:'normal',x:120,y:70,photo:false},
  {id:'near',x:130,y:160,photo:true},
  {id:'chosen',x:185,y:160,photo:true,selected:true},
  {id:'independent',x:280,y:160,photo:true},
  {id:'outside',x:480,y:160,photo:true},
 ],{width:400,height:200});
 assert.deepEqual(groups.map(p=>p.id),['chosen','independent']);
 assert.deepEqual(groups[0].members.map(m=>m.id),['chosen','near']);
 assert.equal(groups[0].x,185);
});
test('photo budget is capped and unique spots do not repeat across groups',()=>{
 const points=Array.from({length:22},(_,i)=>({id:String(i),x:45+i*81,y:45,photo:true}));
 points.push({id:'10',x:45,y:190,photo:true});
 const groups=choosePhotoPins(points,{width:1900,height:250});
 assert.equal(groups.length,PHOTO_PIN_LIMIT);
 const ids=groups.flatMap(g=>g.members.map(m=>m.id));
 assert.equal(new Set(ids).size,ids.length);
});
