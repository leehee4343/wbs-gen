// COR-003: 라우터·공통 UI·인증은 가상 DOM/브라우저/검증 포트로 시험합니다.
import { PAGE_ROUTES, NAV_ALIAS, PROTECTED_PAGES, createPageRegistry } from '../js/core/routes.js';
import { createRouter } from '../js/core/router.js';
import { createViewLoader } from '../js/core/view-loader.js';
import { createAppState } from '../js/core/app-state.js';
import { createAuth } from '../js/core/auth.js';
import { createDialogsUi } from '../js/ui/dialogs.js';
import { createPaginationUi } from '../js/ui/pagination.js';

function fakeDocument() {
  const nodes = new Map(), doc = {};
  function node(id) {
    if (nodes.has(id)) return nodes.get(id);
    const classes = new Set(), attrs = {};
    const el = { id, textContent: '', value: '', hidden: false, type: 'password', className: '',
      classList: { contains: s => classes.has(s), add: s => classes.add(s), remove: s => classes.delete(s),
        toggle: (s, force) => { const yes = force ?? !classes.has(s); if (yes) classes.add(s); else classes.delete(s); return yes; } },
      setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: k => attrs[k] ?? null,
      removeAttribute: k => { delete attrs[k]; }, focus: () => { doc.activeElement = el; }, select() {} };
    nodes.set(id, el); return el;
  }
  Object.assign(doc, { body: node('body'), activeElement: node('시작'),
    getElementById: node, querySelector: s => s === '.page.on' ? { id: 'p-members' } : s === '.auth-password-toggle' ? node('password-toggle') :
      s === '.modal-backdrop.open' ? [...nodes.values()].find(n => n.classList.contains('open')) : null,
    querySelectorAll: () => [] });
  return doc;
}
function browser(href = 'https://example.com/wbs-gen/?id=201#dashboard') {
  const w = new EventTarget(), log = [];
  let url = new URL(href);
  w.location = { get href() { return url.href; }, get hash() { return url.hash; }, set hash(v) { log.push('push'); url.hash = v; },
    get search() { return url.search; }, replace: v => { log.push('replace'); url = new URL(v, url); } };
  w.history = { replaceState: (_s, _t, v) => { url = new URL(v, url); } };
  return { window: w, log };
}
function routerHarness(options = {}) {
  const w = browser(options.href), calls = [], roots = { a: {}, b: {} }, signals = [];
  const registry = ['a', 'b'].map(pageId => ({ pageId, route: pageId, createController: () => ({
    mount: context => { calls.push('mount-' + pageId); signals.push(context.signal); },
    update: () => calls.push('update-' + pageId), unmount: () => calls.push('unmount-' + pageId)
  }) }));
  const router = createRouter({ ...w, registry, loader: options.loader || { ensure: id => roots[id] },
    activate: entry => calls.push('show-' + entry.pageId), getContext: () => ({ state: { project: 101 } }),
    requestNavigation: id => calls.push('request-' + id), onError: e => calls.push('error-' + e.message) });
  return { ...w, router, calls, signals };
}
function authHarness() {
  const document = fakeDocument(), w = browser(), values = new Map();
  const state = createAppState({ session: { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } });
  const calls = [], dialogs = createDialogsUi({ document });
  const auth = createAuth({ document, ...w, state, dialogs, routes: PAGE_ROUTES, protectedPages: PROTECTED_PAGES,
    navigation: { navigateTo: p => calls.push(p) }, verifyPassword: async v => v === '[TEST] 가상 확인',
    afterLogin: () => calls.push('login-hook'), showToast: message => calls.push(message), logger: { error() {} } });
  return { document, state, auth, calls, values, dialogs };
}
const entries = [];
function add(group, item, run, expected) {
  const id = `TC-${group}-${String(entries.filter(c => c.group === group).length + 1).padStart(3, '0')}`;
  entries.push({ id, group, item, run, exp: JSON.stringify(expected), code: `CoreContractRun('${id}')`, needF01: false });
}
add('U14', '화면 레지스트리는 기존 주소 18개를 중복 없이 보존', () => { const r = createPageRegistry(); return [r.length, new Set(r.map(x => x.pageId)).size, new Set(r.map(x => x.route)).size]; }, [18, 18, 18]);
add('U14', '하위 화면의 사이드바 별칭 유지', () => [NAV_ALIAS['p-req'], NAV_ALIAS['p-weekly-form'], NAV_ALIAS['p-minutes-view']], ['p-req-table', 'p-weekly', 'p-minutes']);
add('U14', '보호 범위는 기존 관리자 화면 6개이며 조회는 공개', () => [PROTECTED_PAGES.size, PROTECTED_PAGES.has('p-weekly-form'), PROTECTED_PAGES.has('p-history'), PROTECTED_PAGES.has('p-weekly-view')], [6, true, false, false]);
add('U14', '처음 빈 해시는 replace 이후 이동은 기록 추가', () => { const h = routerHarness({ href: 'https://example.com/wbs-gen/' }); h.router.setRouteHash('a'); h.router.setRouteHash('b'); return h.log; }, ['replace', 'push']);
add('U14', '최초 경로는 한 번만 인증 요청으로 전달', () => { const h = routerHarness({ href: 'https://example.com/#a' }); return [h.router.openStartRoute(), h.router.openStartRoute(), h.router.isStartPending(), h.calls]; }, [true, false, false, ['request-a']]);
add('U14', '같은 화면 재진입은 mount 대신 update', () => { const h = routerHarness(); h.router.navigateTo('a'); h.router.navigateTo('a'); return h.calls; }, ['show-a', 'mount-a', 'show-a', 'update-a']);
add('U14', '화면 이탈은 이전 signal 중단 후 unmount', () => { const h = routerHarness(); h.router.navigateTo('a'); h.router.navigateTo('b'); return [h.signals.map(s => s.aborted), h.calls]; }, [[true, false], ['show-a', 'mount-a', 'unmount-a', 'show-b', 'mount-b']]);
add('U14', 'dispose 반복 호출에도 unmount 한 번', () => { const h = routerHarness(); h.router.navigateTo('a'); h.router.dispose(); h.router.dispose(); return [h.signals[0].aborted, h.calls.filter(c => c === 'unmount-a').length]; }, [true, 1]);
add('U14', '미등록 화면 이동은 현재 화면 유지', () => { const h = routerHarness(); h.router.navigateTo('a'); return [h.router.navigateTo('unknown'), h.router.getCurrentPage(), h.calls.length]; }, [false, 'a', 2]);
add('U14', '로드 실패 시 이전 화면을 유지하고 오류 반환', async () => { const h = routerHarness({ loader: { ensure: id => id === 'a' ? {} : Promise.reject(Error('가상 실패')) } }); h.router.navigateTo('a'); await h.router.navigateTo('b'); return [h.router.getCurrentPage(), h.calls]; }, ['a', ['show-a', 'mount-a', 'error-가상 실패']]);
add('U14', '늦게 로드된 화면은 최신 화면을 덮지 않음', async () => { let release; const h = routerHarness({ loader: { ensure: id => id === 'a' ? new Promise(r => { release = r; }) : {} } }); const p = h.router.navigateTo('a'); h.router.navigateTo('b'); release({}); await p; return [h.router.getCurrentPage(), h.calls]; }, ['b', ['show-b', 'mount-b']]);
add('U14', '공유 항목 URL 수정은 분석 ID·해시를 보존', () => { const h = routerHarness(); h.router.updateShareLinkParams(101, 401); h.router.updateShareLinkParams(102, null); return h.window.location.href; }, 'https://example.com/wbs-gen/?id=201&project=102#dashboard');
add('U14', '화면 이탈 후 늦은 공유 항목은 선택하지 않음', async () => { let release; const h = routerHarness({ href: 'https://example.com/?item=401#a' }); h.router.navigateTo('a'); const p = h.router.applyLinkItemParam('a', () => new Promise(r => { release = r; }), id => h.calls.push('select-' + id)); h.router.navigateTo('b'); release({ id: 401 }); await p; return h.calls.includes('select-401'); }, false);
add('U14', '뷰 로더는 등록된 기존 DOM을 그대로 반환', () => { const root = { id: 'a', classList: { contains: () => true } }; const l = createViewLoader({ document: { getElementById: () => root, querySelectorAll: () => [root] }, registry: [{ pageId: 'a' }] }); return [l.validateExisting(), l.ensure('a') === root]; }, [1, true]);
add('U14', '뷰 로더는 잘못된 ID와 미등록 자원을 거부', () => { const l = createViewLoader({ document: { getElementById: () => null, querySelectorAll: () => [] }, registry: [{ pageId: 'a' }] }); const errors = []; for (const f of [() => l.validateExisting(), () => l.ensure('../가상')]) { try { f(); } catch (e) { errors.push(e.message); } } return errors; }, ['화면 ID 불일치: a', '등록되지 않은 화면: ../가상']);
add('U15', '공개 화면은 인증 없이 이동', () => { const h = authHarness(); h.auth.requireAuth('p-dash'); return h.calls; }, ['p-dash']);
add('U15', '보호 화면은 안내 모달을 열고 이동 보류', () => { const h = authHarness(); h.auth.requireAuth('p-members'); return [h.calls.length, h.document.getElementById('authOverlay').classList.contains('open'), h.document.getElementById('authCardDesc').textContent]; }, [0, true, '구성원 관리 메뉴는 관리자 확인 후 이용할 수 있습니다.']);
add('U15', '비활성 프로젝트의 공개 조회도 인증 요구', () => { const h = authHarness(); h.state.setProject({ id: 103, is_active: false }); h.auth.requireAuth('p-dash'); return [h.calls.length, h.document.getElementById('authCardDesc').textContent]; }, [0, '비활성 프로젝트의 자료는 관리자 확인 후 볼 수 있습니다.']);
add('U15', '인증 성공은 세션·표시·후속 작업·대상 화면 적용', async () => { const h = authHarness(); h.auth.requireAuth('p-members'); h.document.getElementById('authPwInput').value = '[TEST] 가상 확인'; await h.auth.submitAuth(); return [h.state.getSnapshot().authed, h.values.get('wbs_admin_authed'), h.calls]; }, [true, '1', ['login-hook', 'p-members']]);
add('U15', '인증 실패는 입력 지우기·오류·포커스 적용', async () => { const h = authHarness(); h.auth.onClickAdminLogin(); h.document.getElementById('authPwInput').value = '[TEST] 불일치'; await h.auth.submitAuth(); const n = h.document.getElementById('authPwInput'); return [h.state.getSnapshot().authed, n.value, n.getAttribute('aria-invalid'), h.document.activeElement.id]; }, [false, '', 'true', 'authPwInput']);
add('U15', '인증 취소한 콜백은 다음 로그인에서 실행하지 않음', async () => { const h = authHarness(); h.auth.requireAuthThen(() => h.calls.push('취소된 작업')); h.auth.closeAuthModal(); h.auth.onClickAdminLogin(); h.document.getElementById('authPwInput').value = '[TEST] 가상 확인'; await h.auth.submitAuth(); return h.calls; }, ['login-hook']);
add('U15', '재확인은 로그인 상태여도 검증을 다시 요구', () => { const h = authHarness(); h.state.setValue('authed', true); h.auth.reconfirm(() => h.calls.push('삭제'), '재확인'); return [h.calls.length, h.document.getElementById('authOverlay').classList.contains('open')]; }, [0, true]);
add('U15', '로그아웃은 세션 해제와 보호 화면 이탈', () => { const h = authHarness(); h.state.setValue('authed', true); h.auth.onClickAdminLogout(); return [h.state.getSnapshot().authed, h.values.has('wbs_admin_authed'), h.calls]; }, [false, false, ['로그아웃되었습니다.', 'p-dash']]);
add('U15', '비활성 상태는 관리자도 변경 차단', () => { const h = authHarness(); h.state.setProject({ id: 103, is_active: false }); h.state.setValue('authed', true); return [h.auth.blockIfInactive(), h.calls]; }, [true, ['비활성 프로젝트는 읽기 전용이라 이 작업을 할 수 없습니다.']]);
add('U15', '비밀번호 표시 토글은 입력 타입·접근성 동기화', () => { const h = authHarness(); h.auth.toggleAuthPassword(); return [h.document.getElementById('authPwInput').type, h.document.getElementById('password-toggle').getAttribute('aria-pressed')]; }, ['text', 'true']);
add('U15', '확인창 교체는 이전 요청을 false로 완료', async () => { const h = authHarness(), a = h.dialogs.confirmDialog('먼저'), b = h.dialogs.confirmDialog('나중'); h.dialogs.resolveConfirm(true); return [await a, await b]; }, [false, true]);
add('U15', '확인 취소는 모달 닫기와 원래 포커스 복원', async () => { const h = authHarness(); const first = h.document.activeElement, p = h.dialogs.confirmDialog('가상'); h.document.getElementById('confirmCancel').focus(); h.dialogs.resolveConfirm(false); return [await p, h.document.getElementById('confirmOverlay').getAttribute('aria-hidden'), h.document.activeElement === first]; }, [false, 'true', true]);
add('U15', '복사 대체창은 전달한 텍스트를 값으로 보존', () => { const h = authHarness(); h.dialogs.copyFallbackDialog('<b>가상</b>'); const value = h.document.getElementById('copyText').value; h.dialogs.closeCopyDialog(); return [value, h.document.getElementById('copyOverlay').getAttribute('aria-hidden')]; }, ['<b>가상</b>', 'true']);
add('U15', '페이징 크기 변경은 첫 페이지로 복귀', () => { const p = createPaginationUi({ document: {} }); let n = 0; p.listState('가상').rerender = () => { n++; }; p.changeListPage('가상', 3); p.changeListSize('가상', '30'); return [p.listState('가상').page, p.listState('가상').size, n]; }, [1, 30, 2]);
add('U15', '페이징은 범위를 제한하고 입력 목록을 보존', () => { const p = createPaginationUi({ document: {} }), a = Array.from({ length: 12 }, (_, i) => i); p.listState('가상').page = 10; return [p.listSlice('가상', a), p.listOffset('가상'), a.length, p.listPageCount('가상', 0)]; }, [[10, 11], 10, 12, 1]);

export const coreCases = entries.map(({ run, ...c }) => c);
export async function runCoreCase(id) {
  const c = entries.find(c => c.id === id);
  if (!c) throw Error('없는 공통 계약 사례: ' + id);
  return c.run();
}
