import test from 'node:test';
import assert from 'node:assert/strict';
import {databaseCases,runDatabaseCase} from './database-cases.mjs';
for(const c of databaseCases)test(`${c.id} ${c.item}`,async()=>assert.deepEqual(await runDatabaseCase(c.id),JSON.parse(c.exp)));
