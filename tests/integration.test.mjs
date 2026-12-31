import test from 'node:test';
import assert from 'node:assert/strict';
import {integrationCases,runIntegrationCase} from './integration-cases.mjs';
for(const c of integrationCases)test(`${c.id} ${c.item}`,async()=>assert.deepEqual(await runIntegrationCase(c.id),JSON.parse(c.exp)));
