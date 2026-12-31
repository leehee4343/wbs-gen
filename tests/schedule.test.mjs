import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleCases, runScheduleCase } from './schedule-cases.mjs';
for (const c of scheduleCases) {
  test(`${c.id} ${c.item}`, async () => {
    assert.deepEqual(await runScheduleCase(c.id), JSON.parse(c.exp));
  });
}
