// COR-003: 일정 화면의 명시적 모델·이벤트 수명·비동기 표시 계약을 가상 포트로 검증합니다.
import * as date from '../js/domain/date.js';
import * as schedule from '../js/domain/schedule.js';
import * as report from '../js/domain/report.js';
import { createAppState } from '../js/core/app-state.js';
import { createFormatUi } from '../js/ui/format.js';
import { createScheduleModel } from '../js/features/schedule/model.js';
import { createScreenController } from '../js/features/schedule/lifecycle.js';
import { createScheduleShared } from '../js/features/schedule/shared.js';
import { createNextWeekScreen } from '../js/features/schedule/next-week.js';
import { createHistoryScreen } from '../js/features/schedule/history.js';

const domain = { date, schedule, report };
const baseline = () => date.parseDate('2026-10-14');
const task = o => Object.assign({ phase: '가상 단계', activity: '가상 활동', task: '가상 TASK',
  start: '2026-10-12', end: '2026-10-16', progress: 0, actualProgress: 0, hasActual: true, weight: 1 }, o);
function stateWith(tasks = []) {
  const state = createAppState({ baseline: baseline() });
  state.setProject({ id: 101, is_active: true });
  state.setAnalysis({ tasks, sourceName: '[TEST] 가상 WBS.xlsx' });
  return state;
}
function sharedWith(state) { return createScheduleShared({ state, domain, format: createFormatUi({ statusLabels: schedule.STATUS_LABEL }) }); }
function lifecycle(options = {}) {
  const calls = [], signals = [], root = new EventTarget();
  const controller = createScreenController({ render: () => calls.push('표시'),
    bind: ({ signal }) => { signals.push(signal); root.addEventListener('change', () => calls.push('이벤트'), { signal }); },
    leave: () => calls.push('이탈'), ...options });
  return { controller, calls, signals, root };
}
function copyHarness(tasks) {
  const state = stateWith(tasks), calls = [], root = new EventTarget();
  let complete, reject;
  const clipboard = { writeText: text => { calls.push(text); return new Promise((a, b) => { complete = a; reject = b; }); } };
  const screen = createNextWeekScreen({ root, state, domain, shared: sharedWith(state), window: { navigator: { clipboard } },
    ui: { toast: { showToast: text => calls.push(text) }, dialogs: { copyFallbackDialog: text => calls.push('대체:' + text) } } });
  const abort = new AbortController(); screen.bind({ signal: abort.signal });
  return { screen, calls, abort, complete: () => complete?.(), reject: () => reject?.(Error('가상 거부')) };
}
function historyHarness() {
  const state = stateWith(), root = new EventTarget(), nodes = new Map();
  root.querySelector = id => { if (!nodes.has(id)) nodes.set(id, { value: '', innerHTML: '유지', textContent: '' }); return nodes.get(id); };
  let release;
  const screen = createHistoryScreen({ root, state, shared: sharedWith(state),
    services: { analyses: { getCombinedHistoryList: () => new Promise(resolve => { release = resolve; }) } },
    ui: { pagination: {}, toast: { showToast() {} } }, actions: { historyBadge: () => null } });
  const abort = new AbortController(); screen.bind({ signal: abort.signal });
  return { screen, state, root, release: value => release(value) };
}
const entries = [];
function add(group, item, run, expected) {
  const id = `TC-${group}-${String(entries.filter(c => c.group === group).length + 1).padStart(3, '0')}`;
  entries.push({ id, group, item, run, exp: JSON.stringify(expected), code: `ScheduleContractRun('${id}')`, needF01: false });
}
add('U16', '일정 모델의 금주·차주 범위는 기존 날짜 규칙 사용', () => { const m = createScheduleModel(stateWith().getSnapshot(), domain); return [m.wMon, m.wSun, m.nMon, m.nFri].map(date.fmt); }, ['2026-10-12', '2026-10-18', '2026-10-19', '2026-10-23']);
add('U16', '모델 생성은 입력 TASK와 기준일을 변경하지 않음', () => { const tasks = [task({})], state = stateWith(tasks), s = state.getSnapshot(), before = JSON.stringify(s); const m = createScheduleModel(s, domain); return [m.tasks === tasks, before === JSON.stringify(s), date.fmt(s.baseline)]; }, [true, true, '2026-10-14']);
add('U16', '빈 모델은 공정율 0과 빈 목록', () => { const m = createScheduleModel(stateWith().getSnapshot(), domain); return [m.thisWeekTasks.length, m.nextWeekTasks.length, m.delayTasks.length, m.planRate, m.actualRate]; }, [0, 0, 0, 0, 0]);
add('U16', '지연과 차주 목록은 다른 기준으로 분리', () => { const m = createScheduleModel(stateWith([task({ task: '마감', start: '2026-10-01', end: '2026-10-12' }), task({ task: '차주', start: '2026-10-19', end: '2026-10-23' })]).getSnapshot(), domain); return [m.delayTasks.map(t => t.task), m.nextWeekTasks.map(t => t.task)]; }, [['마감'], ['차주']]);
add('U16', '모델의 원본명과 가중 실적 공정율 유지', () => { const m = createScheduleModel(stateWith([task({ weight: 1, actualProgress: 20 }), task({ weight: 3, actualProgress: 100 })]).getSnapshot(), domain); return [m.sourceName, m.actualRate]; }, ['[TEST] 가상 WBS.xlsx', 80]);
add('U16', '기준일 변경은 다음 모델의 업무 판정에 반영', () => { const state = stateWith([task({ end: '2026-10-14' })]); const a = createScheduleModel(state.getSnapshot(), domain); state.setValue('baseline', date.parseDate('2026-10-15')); const b = createScheduleModel(state.getSnapshot(), domain); return [a.delayTasks.length, b.delayTasks.length]; }, [0, 1]);
add('U16', '연말의 차주 범위도 연도를 넘어 계산', () => { const state = stateWith(); state.setValue('baseline', date.parseDate('2026-12-30')); const m = createScheduleModel(state.getSnapshot(), domain); return [date.fmt(m.nMon), date.fmt(m.nFri)]; }, ['2027-01-04', '2027-01-08']);
add('U16', 'mount와 update는 이벤트를 중복 등록하지 않음', () => { const h = lifecycle(); h.controller.mount({ root: h.root }); h.controller.update(); h.root.dispatchEvent(new Event('change')); return h.calls; }, ['표시', '표시', '이벤트']);
add('U16', '같은 컨트롤러 재 mount는 이전 이벤트를 해제', () => { const h = lifecycle(); h.controller.mount({ root: h.root }); h.controller.mount({ root: h.root }); h.root.dispatchEvent(new Event('change')); return [h.signals.map(s => s.aborted), h.calls]; }, [[true, false], ['표시', '이탈', '표시', '이벤트']]);
add('U16', '라우터 signal 중단 뒤 이벤트와 update 무시', () => { const h = lifecycle(), a = new AbortController(); h.controller.mount({ root: h.root, signal: a.signal }); a.abort(); h.root.dispatchEvent(new Event('change')); h.controller.update(); return h.calls; }, ['표시']);
add('U16', '이미 중단된 signal은 mount하지 않음', () => { const h = lifecycle(), a = new AbortController(); a.abort(); h.controller.mount({ root: h.root, signal: a.signal }); return h.calls.length; }, 0);
add('U16', 'unmount 반복 호출은 정리를 한 번만 수행', () => { const h = lifecycle(); h.controller.mount({ root: h.root }); h.controller.unmount(); h.controller.unmount(); h.root.dispatchEvent(new Event('change')); return h.calls; }, ['표시', '이탈']);
add('U16', '트리 재진입 계약은 표시를 다시 그리지 않음', () => { const h = lifecycle({ renderOnEntry: false }); h.controller.mount({ root: h.root }); h.controller.update(); h.root.dispatchEvent(new Event('change')); return h.calls; }, ['이벤트']);
add('U16', '서로 다른 화면의 이벤트 수명은 독립', () => { const a = lifecycle(), b = lifecycle(); a.controller.mount({ root: a.root }); b.controller.mount({ root: b.root }); a.controller.unmount(); b.root.dispatchEvent(new Event('change')); return [a.calls, b.calls]; }, [['표시', '이탈'], ['표시', '이벤트']]);
add('U16', 'unmount 뒤 재진입은 새로운 signal로 연결', () => { const h = lifecycle(); h.controller.mount({ root: h.root }); h.controller.unmount(); h.controller.mount({ root: h.root }); return [h.signals.length, h.signals[0].aborted, h.signals[1].aborted]; }, [2, true, false]);
add('U17', '공통 표시의 이스케이프·예정 색·상태명 유지', () => { const s = sharedWith(stateWith()); return [s.esc('<가상&>'), s.statusBarTone('upcoming'), s.badgeHtml('delay')]; }, ['&lt;가상&amp;&gt;', 'is-upcoming', '<span class="badge delay">지연</span>']);
add('U17', 'TASK 표시는 실적 누락과 계획값을 구분', () => { const s = sharedWith(stateWith()); const html = s.taskRowHtml(task({ task: '<가상>', end: '2026-10-12', progress: 50, actualProgress: 50, hasActual: false })); return [html.includes('&lt;가상&gt;'), html.includes('실적 미입력'), html.includes('2일 지연')]; }, [true, true, true]);
add('U17', '업무 빈 목록의 안내와 정상 색 유지', () => { const s = sharedWith(stateWith()), c = {}; s.renderTaskGroup(c, [], '가상 안내', true); return c.innerHTML; }, '<div class="empty-msg good">가상 안내</div>');
add('U17', '업무 그룹 정렬은 입력 목록을 변경하지 않음', () => { const s = sharedWith(stateWith()), c = {}, a = [task({ task: '나중', start: '2026-10-13' }), task({ task: '먼저', start: '2026-10-12' })]; s.renderTaskGroup(c, a, '', false); return [a.map(t => t.task), c.innerHTML.indexOf('먼저') < c.innerHTML.indexOf('나중')]; }, [['나중', '먼저'], true]);
add('U17', '대시보드 미리보기 한도와 나머지 건수 유지', () => { const s = sharedWith(stateWith()), c = {}, a = [1,2,3,4,5].map(n => task({ task: '가상' + n })); s.renderDashboardPreview(c, a, 4, ''); return [c.innerHTML.includes('외 1건이 더 있습니다.'), c.innerHTML.includes('가상5'), a.length]; }, [true, false, 5]);
add('U17', '빈 보고 복사는 클립보드 호출 없이 안내', () => { const h = copyHarness([]); h.screen.copyNextWeekText(); return h.calls; }, ['복사할 금주 한 일, 차주 할 일 또는 지연 업무가 없습니다.']);
add('U17', '보고 복사는 현재 TASK·기준일과 건수 사용', async () => { const h = copyHarness([task({})]); h.screen.copyNextWeekText(); h.complete(); await Promise.resolve(); return [h.calls[0].includes('가상 TASK'), h.calls[1]]; }, [true, '금주 한 일 1건 · 차주 할 일 0건 · 지연 업무 0건 복사 완료']);
add('U17', '이탈 후 늦은 복사 거부는 대체 모달을 열지 않음', async () => { const h = copyHarness([task({})]); h.screen.copyNextWeekText(); h.abort.abort(); h.reject(); await Promise.resolve(); await Promise.resolve(); return h.calls.length; }, 1);
add('U17', '이력 응답은 프로젝트 전환 후 반영하지 않음', async () => { const h = historyHarness(); const p = h.screen.renderHistoryPage(); h.state.setProject({ id: 102 }); h.release([]); await p; return h.root.querySelector('#historyList').innerHTML; }, '유지');
add('U17', '이력 응답은 화면 이탈 후 반영하지 않음', async () => { const h = historyHarness(); const p = h.screen.renderHistoryPage(); h.screen.leave(); h.release([]); await p; return h.root.querySelector('#historyList').innerHTML; }, '유지');

export const scheduleCases = entries.map(({ run, ...c }) => c);
export async function runScheduleCase(id) {
  const c = entries.find(c => c.id === id);
  if (!c) throw Error('없는 일정 화면 계약: ' + id);
  return c.run();
}
