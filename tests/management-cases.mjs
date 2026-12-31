// COR-003 6단계: 관리 화면의 요청·타이머·DOM 범위·위임 이벤트 계약을 검증합니다.
import { createAppState } from '../js/core/app-state.js';
import { createManagementLifetime, waitForManagementTask } from '../js/features/management/lifecycle.js';
import { createManagementDom, bindManagementEvents } from '../js/features/management/dom.js';

const cases = [];
function add(group, item, run, expected = true) {
  const id = `TC-${group}-${String(cases.filter(c => c.group === group).length + 1).padStart(3, '0')}`;
  cases.push({ id, group, item, exp: JSON.stringify(expected), run });
}
function fixture() {
  const state = createAppState(); state.setProject({ id: 101 });
  let sequence = 0; const jobs = new Map();
  const timers = { setTimeout: fn => { jobs.set(++sequence, fn); return sequence; }, clearTimeout: id => jobs.delete(id) };
  const lifetime = createManagementLifetime({ state, scope: 'test', timers });
  return { state, timers, lifetime, jobs, tick: () => { const next = [...jobs.values()]; jobs.clear(); next.forEach(fn => fn()); } };
}
add('U18', '새 요청은 현재 문맥에서 유효', () => { const f = fixture(); return f.lifetime.isCurrent(f.lifetime.begin()); });
add('U18', '같은 채널은 최신 요청만 유효', () => { const f = fixture(), old = f.lifetime.begin(), next = f.lifetime.begin(); return !f.lifetime.isCurrent(old) && f.lifetime.isCurrent(next); });
add('U18', '서로 다른 작업 채널은 독립', () => { const f = fixture(), a = f.lifetime.begin('list'); f.lifetime.begin('form'); return f.lifetime.isCurrent(a); });
add('U18', '프로젝트 A에서 B를 거쳐 A로 돌아와도 이전 응답 폐기', () => { const f = fixture(), a = f.lifetime.begin(); f.state.setProject({ id: 102 }); f.state.setProject({ id: 101 }); return !f.lifetime.isCurrent(a); });
add('U18', '인증 상태가 바뀌면 이전 관리 요청 폐기', () => { const f = fixture(), a = f.lifetime.begin(); f.state.setValue('authed', true); return !f.lifetime.isCurrent(a); });
add('U18', '화면 이탈은 진행 중 요청을 무효화', () => { const f = fixture(), a = f.lifetime.begin(); f.lifetime.leave(); return !f.lifetime.isCurrent(a); });
add('U18', '이탈 후 새 요청은 다시 유효', () => { const f = fixture(); f.lifetime.leave(); return f.lifetime.isCurrent(f.lifetime.begin()); });
add('U18', '다른 관리 화면의 요청은 독립', () => { const f = fixture(), a = f.lifetime.begin(); createManagementLifetime({ state: f.state, scope: 'other' }).begin(); return f.lifetime.isCurrent(a); });
add('U18', '지연 포커스 작업은 한 번 실행', () => { const f = fixture(); let count = 0; f.lifetime.later(() => count++, 50); f.tick(); f.tick(); return count === 1; });
add('U18', '이탈한 화면의 지연 작업은 실행하지 않음', () => { const f = fixture(); let count = 0; f.lifetime.later(() => count++, 50); f.lifetime.leave(); f.tick(); return count === 0 && f.jobs.size === 0; });
add('U18', '실행된 지연 작업은 목록에서 제거', () => { const f = fixture(); f.lifetime.later(() => {}, 50); f.tick(); f.lifetime.leave(); return f.jobs.size === 0; });
add('U18', '연결 성공은 값을 전달하고 제한 타이머 정리', async () => { const f = fixture(); const value = await waitForManagementTask(Promise.resolve(7), { timers: f.timers }); return value === 7 && f.jobs.size === 0; });
add('U18', '연결 오류도 제한 타이머 정리', async () => { const f = fixture(); try { await waitForManagementTask(Promise.reject(Error('가상 오류')), { timers: f.timers }); } catch (e) { return e.message === '가상 오류' && f.jobs.size === 0; } return false; });
add('U18', '이탈 중단은 끝나지 않은 연결 시험을 종료', async () => { const f = fixture(), abort = new AbortController(); const p = waitForManagementTask(new Promise(() => {}), { signal: abort.signal, timers: f.timers }); abort.abort(); try { await p; } catch (e) { return e.message === '화면 작업 취소' && f.jobs.size === 0; } return false; });
add('U18', '응답 시간 초과는 기존 오류 문구로 종료', async () => { const f = fixture(); const p = waitForManagementTask(new Promise(() => {}), { timers: f.timers }); f.tick(); try { await p; } catch (e) { return e.message === '응답 시간 초과(10초)' && f.jobs.size === 0; } return false; });

class Root extends EventTarget {
  constructor(id) { super(); this.id = id; this.nodes = []; }
  contains(node) { return node === this || this.nodes.includes(node); }
  querySelector(selector) { return this.nodes.find(n => '#' + n.id === selector) || null; }
  querySelectorAll() { return this.nodes; }
}
function node(root, dataset = {}, extra = {}) {
  const n = { dataset, tagName: 'BUTTON', value: '', hasAttribute: a => a === 'data-management-value' && Object.hasOwn(dataset, 'managementValue'),
    closest: selector => selector.split(',').some(s => { const key = s.slice(1, -1).replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase()); return Object.hasOwn(dataset, key); }) ? n : null, ...extra };
  root.nodes.push(n); return n;
}
function event(root, type, target, key) {
  const e = new Event(type, { cancelable: true }); Object.defineProperty(e, 'target', { value: target });
  if (key) Object.defineProperty(e, 'key', { value: key }); root.dispatchEvent(e); return e;
}
function binding() {
  const root = new Root('view'), abort = new AbortController(), calls = [];
  const handlers = { action: (...args) => calls.push(args), format: v => v.trim() };
  bindManagementEvents({ roots: [root], handlers, signal: abort.signal });
  return { root, abort, calls, handlers };
}
add('U19', '요소 ID 조회는 소유 화면 안에서 해결', () => { const root = new Root('view'), n = node(root, {}, { id: 'input' }); const dom = createManagementDom({ document: { getElementById: () => null }, roots: [root] }); return dom.getElementById('input') === n; });
add('U19', '명시한 공통 셸 요소는 포트로 조회', () => { const n = {}; const dom = createManagementDom({ document: { getElementById: () => n }, roots: [new Root('view')], sharedIds: ['badge'] }); return dom.getElementById('badge') === n; });
add('U19', '다른 화면 요소는 전역에서 찾아 사용하지 않음', () => { let count = 0; const dom = createManagementDom({ document: { getElementById: () => { count++; return {}; } }, roots: [] }); return dom.getElementById('other') === null && count === 0; });
add('U19', '복수 소유 루트의 목록 조회 범위를 보존', () => { const a = new Root('a'), b = new Root('b'); node(a); node(b); return createManagementDom({ document: {}, roots: [a, b] }).querySelectorAll('*').length === 2; });
add('U19', '위임 클릭은 JSON 인자를 한 번 전달', () => { const f = binding(); event(f.root, 'click', node(f.root, { managementAction: 'action', managementArgs: '[101,"가상"]' })); return JSON.stringify(f.calls) === '[[101,"가상"]]'; });
add('U19', '프로젝트 행의 JSON 데이터 포트 전달', () => { const f = binding(); event(f.root, 'click', node(f.root, { managementAction: 'action', managementJson: 'p', p: '{"id":101}' })); return f.calls[0][0].id === 101; });
add('U19', '기준일 선택의 문자열 ID를 그대로 전달', () => { const f = binding(); event(f.root, 'click', node(f.root, { managementAction: 'action', managementValue: 'current' })); return f.calls[0][0] === 'current'; });
add('U19', '등록하지 않은 함수 이름은 실행 차단', () => { const f = binding(); event(f.root, 'click', node(f.root, { managementAction: 'toString' })); return f.calls.length === 0; });
add('U19', '화면 이동 링크는 기본 해시 이동 중복 방지', () => { const f = binding(); const e = event(f.root, 'click', node(f.root, { managementAction: 'action' }, { tagName: 'A' })); return e.defaultPrevented && f.calls.length === 1; });
add('U19', '모달 내부 클릭은 배경 닫기로 처리하지 않음', () => { const f = binding(), backdrop = node(f.root, { managementBackdrop: 'action' }), child = { closest: () => backdrop }; f.root.nodes.push(child); event(f.root, 'click', child); event(f.root, 'click', backdrop); return f.calls.length === 1; });
add('U19', '선택 변경은 현재 입력값 전달', () => { const f = binding(); event(f.root, 'change', node(f.root, { managementChange: 'action' }, { value: '102' })); return f.calls[0][0] === '102'; });
add('U19', '입력 이탈은 지정한 표시 함수로 보정', () => { const f = binding(), n = node(f.root, { managementFormat: 'format' }, { value: ' 가상 ' }); event(f.root, 'blur', n); return n.value === '가상'; });
add('U19', '검색 Enter는 한 번 실행하고 기본 동작 중단', () => { const f = binding(); const e = event(f.root, 'keydown', node(f.root, { managementEnter: 'action' }), 'Enter'); return e.defaultPrevented && f.calls.length === 1; });
add('U19', '설정 패널의 Enter와 Space 키 접근성', () => { const f = binding(), n = node(f.root, { managementAction: 'action', managementKeyboard: 'true' }); event(f.root, 'keydown', n, 'Enter'); event(f.root, 'keydown', n, ' '); return f.calls.length === 2; });
add('U19', '이탈 후 리스너 해제와 재진입 단일 등록', () => { const f = binding(), n = node(f.root, { managementAction: 'action' }); f.abort.abort(); event(f.root, 'click', n); bindManagementEvents({ roots: [f.root], handlers: f.handlers, signal: new AbortController().signal }); event(f.root, 'click', n); return f.calls.length === 1; });

export const managementCases = cases.map(({ run, ...metadata }) => metadata);
export async function runManagementCase(id) {
  const c = cases.find(c => c.id === id); if (!c) throw Error('등록되지 않은 관리 계약'); return c.run();
}
