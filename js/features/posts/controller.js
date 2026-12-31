// COR-003 7단계: 주간보고서·회의록의 공통 목록/상세/작성 컨트롤러.
import { createScreenController } from '../../core/screen-controller.js';
import { createFeatureLifetime } from '../../core/feature-lifetime.js';
import { createFeatureDom, bindFeatureEvents } from '../../ui/feature-dom.js';
import { createPostsState, createPostsModel } from './model.js';
import { createPostsView } from './view.js';
import { createPostsActions } from './actions.js';
import { createPostsAttachments } from './attachments.js';
import { createAttachmentSession } from './attachment-session.js';

export const POSTS_VIEWS = Object.freeze({ 'p-weekly': 'weekly-list', 'p-weekly-view': 'weekly-detail', 'p-weekly-form': 'weekly-form',
  'p-minutes': 'minutes-list', 'p-minutes-view': 'minutes-detail', 'p-minutes-form': 'minutes-form' });

export function createPostsFeature({ document: browserDocument, window, state, services, domain, ui, actions }) {
  const roots = Object.keys(POSTS_VIEWS).map(id => browserDocument.getElementById(id));
  const document = createFeatureDom({ document: browserDocument, roots });
  const model = createPostsState({ domain, services }), lives = {}, attachmentSessions = {}, current = {};
  let api;
  for (const type of ['weekly', 'minutes']) {
    lives[type] = createFeatureLifetime({ state, scope: 'posts-ui-' + type, timers: window });
    attachmentSessions[type] = createAttachmentSession({
      contains: entry => model._post[type].attachPending.includes(entry) && entry.projectId === state.getSnapshot().project?.id,
      removeKeys: keys => services.attachments.removeKeys(keys)
    });
  }
  const ports = { model, document, window, state, services, domain, ui, lives, attachmentSessions, getApi: () => api };
  api = Object.assign({}, actions, createPostsModel(ports), createPostsView(ports), createPostsAttachments(ports), createPostsActions(ports));
  function pause(editor) { if (editor) { editor.blur(); editor.enable(false); } }
  function leave(type, kind) {
    current[type] = null; lives[type].leave(); model._post[type].token++;
    pause(model._post[type].editor); pause(model._post[type].viewEditor);
    if (kind === 'form') api.cleanupPendingAttachments(type);
  }
  const controllers = {};
  for (const [pageId, name] of Object.entries(POSTS_VIEWS)) {
    const [type, kind] = name.split('-');
    function authorize(run, message) {
      const token = lives[type].begin('authorize', { auth: false });
      return ui.auth.requireAuthThen(() => { if (lives[type].isCurrent(token)) run(); }, message);
    }
    function bind({ root, signal }) {
      current[type] = pageId;
      bindFeatureEvents({ roots: [root], handlers: api, signal, attribute: 'feature', authorize });
      attachmentSessions[type].retryCleanup();
      if (kind !== 'form') return;
      root.addEventListener('change', event => {
        if (event.target.dataset.featureFile === type) api.onPostFilesSelected(type, event.target.files);
      }, { signal });
      root.addEventListener('dragover', event => {
        const drop = event.target.closest?.('.post-attach-dropzone');
        if (drop) { event.preventDefault(); drop.classList.add('drag-over'); }
      }, { signal });
      root.addEventListener('dragleave', event => event.target.closest?.('.post-attach-dropzone')?.classList.remove('drag-over'), { signal });
      root.addEventListener('drop', event => {
        const drop = event.target.closest?.('.post-attach-dropzone');
        if (!drop) return;
        event.preventDefault(); drop.classList.remove('drag-over'); api.addPostFiles(type, Array.from(event.dataTransfer?.files || []));
      }, { signal });
    }
    controllers[pageId] = createScreenController({ bind, leave: () => leave(type, kind),
      render: () => (kind === 'list' ? api.renderPostPage : kind === 'detail' ? api.renderPostViewPage : api.renderPostFormPage)(type) });
  }
  function bindLegacy(target) {
    for (const name of Object.keys(model)) Object.defineProperty(target, name, { configurable: true, get: () => model[name] });
  }
  function dispose() {
    Object.values(controllers).forEach(c => c.unmount());
    for (const type of ['weekly', 'minutes']) { leave(type, 'form'); attachmentSessions[type].retryCleanup(); }
  }
  function createController(pageId) { return controllers[pageId]; }
  return { api, model, dispose, bindLegacy, createController };
}
