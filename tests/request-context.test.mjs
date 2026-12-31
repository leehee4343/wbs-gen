import test from 'node:test';
import assert from 'node:assert/strict';
import { requestContextCases,runRequestContextCase } from './request-context-cases.mjs';
for(const c of requestContextCases)test(`${c.id} ${c.item}`,async()=>assert.deepEqual(await runRequestContextCase(c.id),JSON.parse(c.exp)));
