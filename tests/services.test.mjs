import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceCases, runServiceCase } from './service-cases.mjs';

for (const c of serviceCases) {
  test(`${c.id} ${c.item}`, async () => {
    assert.deepEqual(await runServiceCase(c.id), JSON.parse(c.exp));
  });
}
