import test from 'node:test';
import assert from 'node:assert/strict';
import { managementCases, runManagementCase } from './management-cases.mjs';
for (const c of managementCases) test(`${c.id} ${c.item}`, async () => {
  assert.deepEqual(await runManagementCase(c.id), JSON.parse(c.exp));
});
