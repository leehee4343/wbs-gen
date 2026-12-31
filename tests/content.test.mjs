import test from 'node:test';
import assert from 'node:assert/strict';
import { contentCases, runContentCase } from './content-cases.mjs';
for (const c of contentCases) test(`${c.id} ${c.item}`, async () => {
  assert.deepEqual(await runContentCase(c.id), JSON.parse(c.exp));
});
