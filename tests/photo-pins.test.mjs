import {test} from 'node:test';
import assert from 'node:assert/strict';
import {choosePhotoPins,PHOTO_PIN_LIMIT} from '../src/photo-pins.js';
test('photo pins prioritize selected, allow room for normal pins, and omit offscreen or overlapping sleeves',()=>{
 const shown=choosePhotoPins([
  {id:'edge',x:10,y:50,photo:true},
  {id:'blocked',x:100,y:70,photo:true},
  {id:'normal',x:120,y:70,photo:false},
  {id:'near',x:180,y:160,photo:true},
  {id:'chosen',x:210,y:160,photo:true,selected:true},
  {id:'independent',x:280,y:160,photo:true},
  {id:'outside',x:480,y:160,photo:true},
 ],{width:400,height:200});
 assert.deepEqual(shown.map(p=>p.id),['chosen','independent']);
});
test('photo pin budget and unique id guard are enforced',()=>{
 const points=Array.from({length:20},(_,i)=>({id:String(i),x:45+i*55,y:45,photo:true}));
 points.push({id:'10',x:45,y:120,photo:true});
 const ids=choosePhotoPins(points,{width:1200,height:200}).map(p=>p.id);
 assert.equal(ids.length,PHOTO_PIN_LIMIT);
 assert.equal(new Set(ids).size,ids.length);
});
