import {pagedRows} from '../src/lib/pagedRows.js';
import assert from 'node:assert/strict';
import {brigadeBalances,brigadeMaterials} from '../src/lib/materialBalances.js';
const m=(brigadier_id,item_id,kind,quantity)=>({brigadier_id,item_id,kind,quantity});
const result=brigadeBalances([m(null,'a','receipt',100),m('one','a','issue','0.1'),m('one','a','issue','0.2'),m('one','a','return','0.3'),m('one','b','issue',30),m('one','b','return',10),m('one','b','usage',7),m('two','b','issue',5)]);
assert.deepEqual(result,[{brigadierId:'one',itemId:'b',quantity:13},{brigadierId:'two',itemId:'b',quantity:5}]);
assert.deepEqual(brigadeBalances([]),[]);
console.log('Brigade balances verified: grouped materials/recipients, returns deducted, no zero holdings and decimal precision.');

const ledger=Array.from({length:1001},(_,i)=>({...m('one','x',i===1000?'issue':'return',i===1000?1001:1),id:String(i)}));
const full=await pagedRows(async(from,to)=>({data:ledger.slice(from,to+1)}));
assert.equal(full.data.length,1001);assert.equal(brigadeBalances(full.data)[0].quantity,1,'Older issues beyond the API default limit must be counted');
const failure={error:{message:'Access denied'}};assert.equal(await pagedRows(async()=>failure),failure);

const costs=[{receipt_id:'first',total:100},{receipt_id:'second',total:200},{receipt_id:'third',total:300}];
const pagedCosts=await pagedRows(async(from,to)=>({data:costs.slice(from,to+1)}),2,'receipt_id');
assert.deepEqual(pagedCosts.data,costs,'Receipt costs without id must retain every record across pages');

assert.deepEqual(brigadeBalances([m('one','a','issue',3),m('one','a','usage',3)]),[],'Fully used material disappears from current holdings, not history');

// Per brigadier: taken, returned, used and left; month borders follow Tashkent time.
const at=(brigadier,kind,quantity,created_at,project_id='p')=>({...m(brigadier,'c',kind,quantity),created_at,project_id});
const history=[at('one','issue','10.1','2026-11-10T08:00:00Z'),at('one','usage','4','2026-11-30T18:59:00Z'),at('one','issue','0.2','2026-11-30T19:00:00Z'),at('one','usage','6.3','2026-12-05T08:00:00Z'),at('one','return','0','2026-12-06T08:00:00Z'),at('two','issue',5,'2026-12-01T08:00:00Z','q'),{...at(null,'receipt',99,'2026-12-01T08:00:00Z')}];
const pick=({brigadierId,issued,returned,used,left})=>({brigadierId,issued,returned,used,left});
assert.deepEqual(brigadeMaterials(history).map(pick),[{brigadierId:'one',issued:10300,returned:0,used:10300,left:0},{brigadierId:'two',issued:5000,returned:0,used:0,left:5000}],'Used up material stays visible');
assert.deepEqual(brigadeMaterials(history,{month:'2026-11'}).map(pick),[{brigadierId:'one',issued:10100,returned:0,used:4000,left:6100}],'23:59 in Tashkent belongs to November');
assert.deepEqual(brigadeMaterials(history,{month:'2026-12',brigadierId:'one'}).map(pick),[{brigadierId:'one',issued:200,returned:0,used:6300,left:0}]);
assert.deepEqual(brigadeMaterials(history,{projectId:'q'}).map(r=>r.brigadierId),['two']);
assert.deepEqual(brigadeMaterials(history,{month:'2026-10'}),[]);
console.log('Brigadier material totals verified: taken/returned/used/left, Tashkent month borders, object and brigadier filters.');
