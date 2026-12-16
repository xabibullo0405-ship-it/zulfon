import assert from 'node:assert/strict';
import {usageEntries,inPeriod,names} from '../src/lib/consumption.js';
import {buildAlerts} from '../src/lib/alerts.js';

const m=(id,kind,quantity,extra={})=>({id,kind,item_id:'c',quantity,project_id:'p',brigadier_id:'br',created_at:'2026-11-10T08:00:00Z',...extra});
// One usage split over two deliveries, plus records on both sides of midnight in Tashkent.
const entries=usageEntries([m('i','issue',60),m('u1','usage','60',{operation_id:'o1',block_label:'A blok'}),m('u2','usage','30',{operation_id:'o1',block_label:'A blok'}),m('u3','usage','15.5',{operation_id:'o2',created_at:'2026-10-31T18:00:00Z'}),m('u4','usage',5,{operation_id:'o3',created_at:'2026-10-31T19:00:00Z'})]);
assert.equal(entries.length,3);assert.equal(entries.find(e=>e.id==='o1').quantity,90000,'Split usage shown once');
assert.deepEqual(inPeriod(entries,'2026-11').map(e=>e.id).sort(),['o1','o3'],'Month edges follow Tashkent time');assert.equal(inPeriod(entries,'').length,3);
const n=names({items:[{id:'c',name:'Sement',unit:'qop'}],people:[{id:'br',name:'Ali'}]});assert.deepEqual([n.item('c'),n.unit('c'),n.person('br'),n.person('x')],['Sement','qop','Ali','—']);

// Alerts for the request flow. There are no norm alerts any more.
const requests=[{status:'pending'},{status:'approved'},{status:'approved'}],ids=role=>buildAlerts({role,today:'2026-11-10',requests}).map(a=>a.id+':'+a.count);
assert.deepEqual(ids('director'),['requests:1']);assert.deepEqual(ids('foreman'),['requests:1']);assert.deepEqual(ids('warehouse'),['requests:2']);assert.deepEqual(ids('brigadier'),['requests:2']);assert.deepEqual(ids('employee'),[]);
console.log('Material usage logic verified: split usage, Tashkent month edges, names and request alerts.');
