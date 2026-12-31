import test from 'node:test';
import assert from 'node:assert/strict';
import * as date from '../js/domain/date.js';
import * as schedule from '../js/domain/schedule.js';
import * as wbsParser from '../js/domain/wbs-parser.js';
import * as requirements from '../js/domain/requirements.js';
import * as report from '../js/domain/report.js';
import * as validation from '../js/domain/validation.js';
import { domainCases } from './domain-cases.mjs';

const WbsDomain = { date, schedule, wbsParser, requirements, report, validation };
const D = s => date.startOfDay(date.parseDate(s));
const T = o => Object.assign({ phase: '분석', activity: '설계', task: '가상 TASK', weight: 1,
  deliverable: '', progress: 0, actualProgress: 0, hasActual: true,
  status: 0, start: null, end: null, actual_end: null }, o);

for (const c of domainCases) {
  test(`${c.id} ${c.item}`, () => {
    // 브라우저·운영 DB 없이 공개 모듈 API의 결과를 독립된 기대값과 비교합니다.
    const result = Function('WbsDomain', 'D', 'T', `return (${c.code});`)(WbsDomain, D, T);
    assert.deepEqual(result, JSON.parse(c.exp));
  });
}
