// COR-003: 공통 모듈 조립. 기존 화면 포트는 configure로 주입하며 단계별로 컨트롤러로 교체합니다.
import { PAGE_ROUTES, NAV_ALIAS, PROTECTED_PAGES, createPageRegistry } from './routes.js';
import { createRouter } from './router.js';
import { createViewLoader } from './view-loader.js';
import { createAuth } from './auth.js';
import { createDialogsUi } from '../ui/dialogs.js';
import { createPaginationUi } from '../ui/pagination.js';
import { createPrintUi } from '../ui/print.js';
import { createToastUi } from '../ui/toast.js';
import { createShellUi } from '../ui/shell.js';

export function createRuntime({ document, window, state, services, pages = {}, fragments = [] }) {
  const dialogs = createDialogsUi({ document });
  const toast = createToastUi({ document });
  const pagination = createPaginationUi({ document });
  const print = createPrintUi({ document, window, showToast: toast.showToast });
  const shell = createShellUi({ document });
  let ports, events;
  const controllers = Object.fromEntries(Object.keys(PAGE_ROUTES).map(pageId => [pageId, () => ({
    // 레거시 화면은 DOM·편집기를 그대로 유지합니다. 기능별 정리는 5~7단계에서 구현합니다.
    mount: context => ports.renderPage(pageId, context),
    update: context => ports.renderPage(pageId, context),
    unmount() {}
  })]));
  const registry = createPageRegistry(controllers, pages);
  const loader = createViewLoader({ document, registry, host: document.querySelector('main'),
    fetchText: url => window.fetch(url).then(response => { if (!response.ok) throw new Error('화면 로드 실패'); return response.text(); }) });
  const fragmentLoader = createViewLoader({ document, registry: fragments, host: document.body,
    rootClass: 'modal-backdrop', slotAttribute: 'data-fragment-slot',
    fetchText: url => window.fetch(url).then(response => { if (!response.ok) throw new Error('팝업 로드 실패'); return response.text(); }) });
  const router = createRouter({ registry, loader, window,
    activate(entry, root) {
      document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.page').forEach(el => el.classList.remove('on'));
      const nav = document.querySelector('.nav-item[data-page="' + entry.navPageId + '"]');
      if (nav) { nav.classList.add('active'); shell.expandNavSectionFor(nav); }
      root.classList.add('on'); window.scrollTo(0, 0);
      print.initPageTools();
    },
    getContext: () => ({ state: state.getSnapshot(), services, navigation: { navigateTo: page => auth.requireAuth(page) }, dialogs }),
    requestNavigation: page => auth.requireAuth(page),
    onError: error => { console.error('화면 전환 오류:', error); toast.showToast('해당 자료를 찾을 수 없습니다.', 'err'); }
  });
  const auth = createAuth({ document, window, state, dialogs, navigation: router,
    verifyPassword: value => ports.verifyPassword(value), afterLogin: () => ports.afterLogin(),
    showToast: toast.showToast, routes: PAGE_ROUTES, protectedPages: PROTECTED_PAGES });
  function configure(next) { ports = next; }
  async function prepare() {
    loader.validateExisting();
    fragmentLoader.validateExisting();
    await Promise.all([...registry.filter(entry => entry.templateUrl).map(entry => loader.ensure(entry.pageId)),
      ...fragments.map(entry => fragmentLoader.ensure(entry.pageId))]);
  }
  function init() {
    if (events) return;
    loader.validateExisting();
    events = new AbortController();
    const opts = { signal: events.signal };
    router.init(); pagination.init(); print.initPageTools();
    const actions = {
      'sidebar-toggle': shell.toggleSidebar, 'admin-login': auth.onClickAdminLogin,
      'admin-logout': auth.onClickAdminLogout, 'auth-submit': auth.submitAuth,
      'auth-close': auth.closeAuthModal, 'auth-password': auth.toggleAuthPassword,
      'confirm-yes': () => dialogs.resolveConfirm(true), 'confirm-no': () => dialogs.resolveConfirm(false),
      'copy-close': dialogs.closeCopyDialog, print: () => print.printPage(false), pdf: () => print.printPage(true)
    };
    document.querySelectorAll('.nav-item').forEach(item => {
      item.setAttribute('role', item.dataset.action ? 'button' : 'link'); item.setAttribute('tabindex', '0');
    });
    document.addEventListener('click', e => {
      const action = e.target.closest('[data-ui-action]');
      if (action) { actions[action.dataset.uiAction]?.(); return; }
      const backdrop = e.target.closest('[data-ui-backdrop]');
      if (backdrop && backdrop === e.target) { actions[backdrop.dataset.uiBackdrop]?.(); return; }
      const nav = e.target.closest('.nav-item');
      if (nav) { auth.requireAuth(nav.dataset.page); return; }
      const toggle = e.target.closest('.nav-section-toggle');
      if (toggle) { const open = toggle.closest('.nav-section').classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); return; }
      const link = e.target.closest('[data-nav]');
      if (link) { e.preventDefault(); auth.requireAuth(link.dataset.nav); }
    }, opts);
    document.addEventListener('keydown', e => {
      if (e.target.id === 'authPwInput' && e.key === 'Enter') { auth.submitAuth(); return; }
      const nav = e.target.closest('.nav-item');
      if (nav && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); auth.requireAuth(nav.dataset.page); }
    }, opts);
    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (document.getElementById('confirmOverlay').classList.contains('open')) { e.stopPropagation(); dialogs.resolveConfirm(false); }
      else if (document.getElementById('copyOverlay').classList.contains('open')) { e.stopPropagation(); dialogs.closeCopyDialog(); }
      else if (document.getElementById('reqReplaceOverlay').classList.contains('open')) { e.stopPropagation(); ports.closeReqReplaceModal(); }
      else if (document.getElementById('reqUploadErrorOverlay').classList.contains('open')) { e.stopPropagation(); ports.closeReqUploadErrorModal(); }
      // 레거시 프로젝트 창의 document 이벤트보다 먼저 인증창만 닫습니다.
      else if (document.getElementById('authOverlay').classList.contains('open')) { e.stopPropagation(); auth.closeAuthModal(); }
    }, { ...opts, capture: true });
  }
  function dispose() { events?.abort(); events = null; router.dispose(); pagination.dispose(); auth.dispose(); }
  return { configure, prepare, init, dispose, router, auth, dialogs, toast, pagination, print, shell, registry, loader,
    fragmentLoader, routes: PAGE_ROUTES, aliases: NAV_ALIAS, protectedPages: PROTECTED_PAGES };
}
