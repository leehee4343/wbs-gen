// COR-003 8단계: 모듈 소유자와 명시한 작업 포트를 조립합니다. 전역 연결은 만들지 않습니다.
import * as date from '../domain/date.js';
import * as schedule from '../domain/schedule.js';
import * as wbsParser from '../domain/wbs-parser.js';
import * as requirements from '../domain/requirements.js';
import * as report from '../domain/report.js';
import * as validation from '../domain/validation.js';
import { createAppState } from './app-state.js';
import { createRuntime } from './runtime.js';
import { createAnalysisWorkflow } from './analysis-workflow.js';
import { createProjectContext } from './project-context.js';
import { createStartupCoordinator } from './startup.js';
import { verifyAdministratorPassword } from './security.js';
import { getMailDefaults } from '../../config/mail-defaults.js';
import { createFormatUi } from '../ui/format.js';
import { createScheduleFeature, SCHEDULE_VIEWS } from '../features/schedule/controller.js';
import { createManagementFeature, MANAGEMENT_VIEWS, MANAGEMENT_FRAGMENTS } from '../features/management/controller.js';
import { createRequirementsFeature, REQUIREMENTS_VIEWS, REQUIREMENTS_FRAGMENTS } from '../features/requirements/controller.js';
import { createPostsFeature, POSTS_VIEWS } from '../features/posts/controller.js';
import { createSupabaseService } from '../services/supabase-client.js';
import { createIndexedDbService } from '../services/indexed-db.js';
import { createAnalysesService } from '../services/analyses.js';
import { createProjectsService } from '../services/projects.js';
import { createMembersService } from '../services/members.js';
import { createRequirementsService } from '../services/requirements.js';
import { createPostsService } from '../services/posts.js';
import { createAttachmentsService } from '../services/attachments.js';
import { createEmailService } from '../services/email.js';

export function createApplication({ document, window }) {
  const domain = Object.freeze({ date, schedule, wbsParser, requirements, report, validation });
  const state = createAppState({ baseline: date.startOfDay(new Date()), storage: window.localStorage, session: window.sessionStorage });
  state.setValue('authed', state.restoreAuth());
  const supabase = createSupabaseService({ storage: window.localStorage,
    getDeployment: () => window.WBS_SUPABASE_CONFIG, getSdk: () => window.supabase });
  const getClient = supabase.getSupabaseClient;
  const cache = createIndexedDbService({ getIndexedDB: () => window.indexedDB });
  const services = Object.freeze({ supabase, cache,
    analyses: createAnalysesService({ getClient, cache }), projects: createProjectsService({ getClient }),
    members: createMembersService({ getClient, cache }), requirements: createRequirementsService({ getClient }),
    posts: createPostsService({ getClient }), attachments: createAttachmentsService({ getClient }),
    email: createEmailService({ storage: window.localStorage, getDeployment: () => window.WBS_EMAILJS_CONFIG,
      getSdk: () => window.emailjs, getPageUrl: () => window.location.href }) });
  const features = {}, pages = {}, fragments = [];
  for (const [group, views] of Object.entries({ schedule: SCHEDULE_VIEWS, management: MANAGEMENT_VIEWS, requirements: REQUIREMENTS_VIEWS, posts: POSTS_VIEWS })) {
    for (const [pageId, name] of Object.entries(views)) pages[pageId] = {
      templateUrl: new URL('../../views/' + group + '/' + name + '.html', import.meta.url).href,
      createController: () => features[group].createController(pageId) };
  }
  for (const [group, views] of Object.entries({ management: MANAGEMENT_FRAGMENTS, requirements: REQUIREMENTS_FRAGMENTS })) {
    for (const [pageId, name] of Object.entries(views)) fragments.push({ pageId,
      templateUrl: new URL('../../views/' + group + '/' + name + '.html', import.meta.url).href });
  }
  const ui = createRuntime({ document, window, state, services, pages, fragments });
  let workflow, project, startup, initialization = null, disposed = false;
  const getFeatures = () => features;
  project = createProjectContext({ document, window, state, services, domain, ui, getFeatures, getWorkflow: () => workflow });
  const format = createFormatUi({ statusLabels: schedule.STATUS_LABEL });
  const actions = { ...date, ...validation, ...ui.auth, ...ui.dialogs, ...ui.pagination, ...ui.router, ...ui.toast, ...ui.print,
    ...supabase, ...cache, ...services.members, ...format, ...project,
    get mdbGetEveryMember() { return services.members.mdbGetEveryMember; },
    mdbGetProjects: services.projects.memberOptions,
    mdbGetAll: () => services.members.mdbGetAll(state.getSnapshot().project?.id),
    mdbAdd: record => services.members.mdbAdd(record, state.getSnapshot().project?.id),
    mdbPut: (id, record, ownerId) => services.members.mdbPut(id, record, ownerId),
    purgeProjectCache: id => cache.purgeProjectCache(id).catch(() => {}),
    getCombinedHistoryList: () => services.analyses.getCombinedHistoryList(state.getSnapshot().project?.id),
    calcPlanRate: () => schedule.calcPlanRate(state.getSnapshot().tasks, state.getSnapshot().baseline),
    calcActualRate: () => schedule.calcActualRate(state.getSnapshot().tasks),
    taskStatus: task => schedule.taskStatus(task, state.getSnapshot().baseline),
    buildNextWeekText: report.buildNextWeekText,
    mailDefaults: getMailDefaults,
    get parseWbsWorkbook() { return workflow.parseWbsWorkbook; },
    get populateFileSelect() { return workflow.populateFileSelect; },
    get updateHistoryCount() { return workflow.updateHistoryCount; },
    get updateUrlParam() { return workflow.updateUrlParam; },
    get initFilters() { return features.schedule.tree.initFilters; },
    get renderAll() { return features.schedule.renderAll; },
    get renderHistoryPage() { return features.schedule.history.renderHistoryPage; },
    get renderMembersPage() { return features.management.members.renderMembersPage; },
    get renderReqPage() { return features.requirements.api.renderReqPage; },
    get renderPostPage() { return features.posts.api.renderPostPage; },
    get toggleSettingsPanel() { return features.management.toggleSettingsPanel; } };
  function assemble() {
    workflow = createAnalysisWorkflow({ document, window, state, services, domain, ui, getFeatures, getProject: () => project });
    const ports = { document, window, state, services, domain, ui, actions };
    features.schedule = createScheduleFeature({ ...ports, actions: workflow });
    features.management = createManagementFeature(ports);
    // 다른 기능의 작업 포트는 필요한16개만 전달하고, 아직 조립 중인 기능은 getter로 읽습니다.
    const contentActions = {};
    for (const key of ['applyLinkItemParam','blockIfInactive','confirmDialog','esc','fmt','fmtSavedAt','getSupabaseClient',
      'listOffset','listState','printPage','renderListControls','requireAuth','resetListPage','setModalOpen','showToast','updateShareLinkParams'])
      Object.defineProperty(contentActions, key, { enumerable: true, get: () => actions[key] });
    features.requirements = createRequirementsFeature({ ...ports, actions: contentActions });
    features.posts = createPostsFeature({ ...ports, actions: contentActions });
    startup = createStartupCoordinator({ window, state, services, domain, ui, workflow, project, getFeatures });
    ui.configure({ verifyPassword: verifyAdministratorPassword, afterLogin: services.attachments.runFileJanitor,
      closeReqReplaceModal: features.requirements.api.closeReqReplaceModal,
      closeReqUploadErrorModal: features.requirements.api.closeReqUploadErrorModal });
  }
  async function initialize() {
    await ui.prepare();
    if (disposed) return;
    assemble();
    ui.init(); features.management.init(); features.requirements.init();
    const signal = new AbortController(); shellEvents = signal;
    document.querySelector('.proj-switch-btn').addEventListener('click', features.management.projects.onClickProjectSwitch, { signal: signal.signal });
    document.getElementById('fileSelect').addEventListener('change', event => workflow.onFileSelectChange(event.target.value), { signal: signal.signal });
    features.schedule.tree.initFilters(); project.updateProjectUI(); features.schedule.renderAll();
    await startup.start();
    if (disposed) return;
    ui.print.initPageTools(); ui.auth.updateAdminVisibility();
  }
  let shellEvents = null;
  function init() {
    if (disposed) return Promise.reject(new Error('종료된 프로그램은 새 인스턴스로 시작해 주세요.'));
    if (!initialization) initialization = initialize().catch(error => { initialization = null; throw error; });
    return initialization;
  }
  function dispose() {
    if (disposed) return;
    disposed = true; shellEvents?.abort(); state.invalidateRequests();
    Object.values(features).forEach(feature => feature.dispose()); ui.dispose();
  }
  return { state, services, domain, ui, features, project, get workflow() { return workflow; }, settings: { getMailDefaults }, init, dispose };
}
