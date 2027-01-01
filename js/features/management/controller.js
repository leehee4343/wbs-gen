// COR-003 6단계: 관리 화면·공통 팝업을 조립합니다.
import { createScreenController } from '../../core/screen-controller.js';
import { bindFeatureEvents } from '../../ui/feature-dom.js';
import { createProjectsScreen } from './projects.js';
import { createMembersScreen } from './members.js';
import { createUploadScreen } from './upload.js';
import { createMailScreen } from './mail.js';

export const MANAGEMENT_VIEWS = Object.freeze({ 'p-projects': 'projects', 'p-members': 'members', 'p-upload': 'upload', 'p-mail': 'mail' });
export const MANAGEMENT_FRAGMENTS = Object.freeze({ memberFormPanel: 'member-form', wbsUploadOverlay: 'wbs-upload', sbPanel: 'supabase-settings', projAddForm: 'project-form', projSwitchOverlay: 'project-switch', mailBaselineOverlay: 'mail-baseline', mailPreviewOverlay: 'mail-preview' });

export function createManagementFeature({ document, window, state, services, domain, ui, actions }) {
  const ports = { browserDocument: document, window, state, services, domain, ui, actions };
  const projects = createProjectsScreen(ports), members = createMembersScreen(ports);
  const upload = createUploadScreen(ports), mail = createMailScreen(ports);
  const controllers = {
    'p-projects': createScreenController({ render: projects.renderProjectsPage, bind: projects.bind, leave: projects.leave }),
    'p-members': createScreenController({ render: () => { members.resetMemberFilter(); return members.renderMembersPage(); }, bind: members.bind, leave: members.leave }),
    'p-upload': createScreenController({ render: () => { upload.updateSupabaseStatus(); return upload.renderUploadHistory(); }, bind: upload.bind, leave: upload.leave }),
    'p-mail': createScreenController({ render: mail.renderMailPage, bind: mail.bind, leave: mail.leave })
  };
  let dialogs = null;
  function init() {
    if (dialogs) return;
    dialogs = new AbortController();
    const signal = dialogs.signal;
    bindFeatureEvents({ roots: [document.getElementById('projSwitchOverlay'), document.getElementById('projAddForm')], handlers: { ...projects, selectProject: actions.selectProject }, signal });
    bindFeatureEvents({ roots: [document.getElementById('mailBaselineOverlay'), document.getElementById('mailPreviewOverlay')], handlers: mail, signal });
    document.addEventListener('keydown', event => {
      // UI-18: 상위 확인창이 없으면 현재 입력 레이어 안에서 Tab을 순환한다.
      const form = ['projAddForm','memberFormPanel','wbsUploadOverlay','sbPanel'].map(id => document.getElementById(id)).find(node => node.classList.contains('open'));
      if (event.key === 'Tab' && form && !document.querySelector('.modal-backdrop.modal-top.open')) {
        const fields = [...form.querySelectorAll('button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')]
          .filter(node => node.getClientRects().length);
        const first = fields[0], last = fields[fields.length - 1];
        if (event.shiftKey && (document.activeElement === first || !form.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !form.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
      }
      if (event.key !== 'Escape') return;
      if (document.getElementById('mailPreviewOverlay').classList.contains('open')) mail.closeMailPreviewModal();
      else if (document.getElementById('mailBaselineOverlay').classList.contains('open')) mail.closeMailBaselineModal();
      else if (form?.id === 'projAddForm') projects.closeProjAddForm();
      else if (form?.id === 'memberFormPanel') members.closeMemberForm();
      else if (form?.id === 'wbsUploadOverlay') upload.closeUploadDialog();
      else if (form?.id === 'sbPanel') upload.closeSupabaseDialog();
      else if (document.getElementById('projSwitchOverlay').classList.contains('open')) projects.closeProjSwitchModal();
    }, { signal });
  }
  function dispose() {
    dialogs?.abort(); dialogs = null;
    Object.values(controllers).forEach(controller => controller.unmount());
    members.closeMemberForm(); upload.closeUploadDialog(); upload.closeSupabaseDialog();
    projects.closeProjAddForm(); projects.closeProjSwitchModal(); mail.closeMailBaselineModal(); mail.closeMailPreviewModal();
  }
  function createController(pageId) { return controllers[pageId]; }
  function toggleSettingsPanel(panelId) {
    return (panelId === 'sbPanel' ? upload : mail).toggleSettingsPanel(panelId);
  }
  return { projects, members, upload, mail, init, dispose, createController, toggleSettingsPanel };
}
