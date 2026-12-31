// COR-003 7단계: 요구사항 카드·표와 엑셀 확인 팝업의 조립·수명.
import { createScreenController } from '../../core/screen-controller.js';
import { createFeatureLifetime } from '../../core/feature-lifetime.js';
import { createFeatureDom, bindFeatureEvents } from '../../ui/feature-dom.js';
import { createRequirementsState, createRequirementsModel } from './model.js';
import { createRequirementsView } from './view.js';
import { createRequirementsActions } from './actions.js';
import { createRequirementsWorkbook } from './workbook.js';

export const REQUIREMENTS_VIEWS = Object.freeze({ 'p-req': 'card', 'p-req-table': 'table' });
export const REQUIREMENTS_FRAGMENTS = Object.freeze({ reqUploadErrorOverlay: 'upload-error', reqReplaceOverlay: 'replace' });

export function createRequirementsFeature({ document: browserDocument, window, state, services, domain, ui, actions }) {
  const roots = ['p-req', 'p-req-table', 'reqUploadErrorOverlay', 'reqReplaceOverlay'].map(id => browserDocument.getElementById(id));
  const document = createFeatureDom({ document: browserDocument, roots, sharedIds: ['navCountReq'] });
  const model = createRequirementsState({ domain, services });
  const lifetime = createFeatureLifetime({ state, scope: 'requirements-ui', timers: window });
  let api, currentPage = null, resizeStop = null, dialogs = null, currentSignal;
  function stopResize() { const stop = resizeStop; resizeStop = null; stop?.(); }
  function setResizeStop(stop) { resizeStop = stop; }
  function getSignal() { return currentSignal; }
  const ports = { model, document, window, state, services, domain, ui, lifetime, getApi: () => api, stopResize, setResizeStop, getSignal };
  api = Object.assign({}, actions, createRequirementsModel(ports), createRequirementsView(ports),
    createRequirementsActions(ports), createRequirementsWorkbook(ports), { refreshCurrent });
  // DF-044: 전체 교체·삭제 뒤 현재 보이는 카드 또는 표를 갱신합니다.
  function refreshCurrent() { return currentPage === 'p-req-table' ? api.renderReqTablePage() : api.renderReqPage(); }
  function authorize(run, message) {
    const token = lifetime.begin('authorize', { auth: false });
    return ui.auth.requireAuthThen(() => { if (lifetime.isCurrent(token)) run(); }, message);
  }
  function bind({ root, signal }) {
    currentPage = root.id; currentSignal = signal;
    bindFeatureEvents({ roots: [root], handlers: api, signal, attribute: 'feature', authorize });
  }
  function leave() {
    currentPage = null; currentSignal = undefined; lifetime.leave(); model._reqLoadToken++;
    stopResize(); api.closeReqUploadErrorModal(); api.closeReqReplaceModal();
  }
  const controllers = {
    'p-req': createScreenController({ bind, leave, render: api.renderReqPage }),
    'p-req-table': createScreenController({ bind, leave, render: api.renderReqTablePage })
  };
  function init() {
    if (dialogs) return;
    dialogs = new AbortController();
    bindFeatureEvents({ roots: roots.slice(2), handlers: api, signal: dialogs.signal, attribute: 'feature', authorize });
    // 표 화면에서도 카드에 속한 공용 파일 입력을 사용합니다.
    document.getElementById('reqFileInput').addEventListener('change', event => {
      if (currentPage) api.onReqFileSelected(event);
    }, { signal: dialogs.signal });
  }
  function bindLegacy(target) {
    for (const name of Object.keys(model)) Object.defineProperty(target, name, { configurable: true,
      get: () => model[name], set: name.startsWith('_') ? value => { model[name] = value; } : undefined });
  }
  function dispose() { dialogs?.abort(); dialogs = null; Object.values(controllers).forEach(c => c.unmount()); leave(); }
  function createController(pageId) { return controllers[pageId]; }
  return { api, model, init, dispose, bindLegacy, createController };
}
