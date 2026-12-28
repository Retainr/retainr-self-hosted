import test from 'node:test';
import assert from 'node:assert/strict';
import { report } from '../extensions/care-plan/report.mjs';
test('reports overage separately and rejects invalid time',()=>{
  const input={format:'retainr-care-plan/1',includedMinutes:20,deliveries:[{title:'Delivered',recordedMinutes:25}]};
  assert.match(report(input),/Remaining: 0 min\nAbove allowance: 5 min/);
  input.deliveries[0].recordedMinutes=-1;
  assert.throws(()=>report(input),/minutes/);
});
