import test from 'node:test';
import assert from 'node:assert/strict';
import { coreCases, runCoreCase } from './core-cases.mjs';
for (const c of coreCases) {
  test(`${c.id} ${c.item}`, async () => {
    assert.deepEqual(await runCoreCase(c.id), JSON.parse(c.exp));
  });
}
