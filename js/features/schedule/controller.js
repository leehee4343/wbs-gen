// COR-003: 일정 화면의 조립과 갱신. 공통 서비스·UI는 입력 포트로만 받습니다.
import { createFormatUi } from '../../ui/format.js';
import { createScheduleShared } from './shared.js';
import { createScheduleModel } from './model.js';
import { createScreenController } from '../../core/screen-controller.js';
import { createDashboardScreen } from './dashboard.js';
import { createThisWeekScreen } from './this-week.js';
import { createNextWeekScreen } from './next-week.js';
import { createDelayScreen } from './delay.js';
import { createTreeScreen } from './tree.js';
import { createHistoryScreen } from './history.js';

export const SCHEDULE_VIEWS = Object.freeze({ 'p-dash': 'dashboard', 'p-this': 'this-week',
  'p-next': 'next-week', 'p-delay': 'delay', 'p-all': 'schedule', 'p-history': 'history' });

export function createScheduleFeature({ document, window, state, domain, services, ui, actions }) {
  const shared = createScheduleShared({ state, domain, format: createFormatUi({ statusLabels: domain.schedule.STATUS_LABEL }) });
  const rootFor = id => document.getElementById(id);
  const dashboard = createDashboardScreen({ root: rootFor('p-dash'), shared });
  const thisWeek = createThisWeekScreen({ root: rootFor('p-this'), shared });
  const nextWeek = createNextWeekScreen({ root: rootFor('p-next'), shared, state, domain, window, ui });
  const delay = createDelayScreen({ root: rootFor('p-delay'), shared });
  const tree = createTreeScreen({ root: rootFor('p-all'), document, state, shared });
  const history = createHistoryScreen({ root: rootFor('p-history'), state, services, shared, ui,
    actions: { restoreAnalysis: actions.restoreAnalysis, downloadAnalysisFile: actions.downloadAnalysisFile,
      historyBadge: ui.shell.historyBadge } });
  const getModel = () => createScheduleModel(state.getSnapshot(), domain);
  const screens = { 'p-dash': dashboard, 'p-this': thisWeek, 'p-next': nextWeek, 'p-delay': delay };
  const controllers = Object.fromEntries(Object.entries(screens).map(([id, screen]) => [id,
    createScreenController({ render: () => screen.render(getModel()), bind: screen.bind })]));
  // 트리의 검색·직접 펼침 상태는 화면 재진입 때 다시 그리지 않고 보존합니다.
  controllers['p-all'] = createScreenController({ render: tree.renderWbsTree, bind: tree.bind, renderOnEntry: false });
  controllers['p-history'] = createScreenController({ render: history.renderHistoryPage, bind: history.bind, leave: history.leave });
  function renderAll() {
    const model = getModel();
    ui.shell.updateScheduleSummary({ date: shared.fmtDot(model.baseline) + ' (' + ['일','월','화','수','목','금','토'][model.baseline.getDay()] + ')',
      thisCount: model.thisWeekTasks.length, nextCount: model.nextWeekTasks.length, delayCount: model.delayTasks.length });
    Object.values(screens).forEach(screen => screen.render(model));
    tree.renderWbsTree();
  }
  function createController(pageId) { return controllers[pageId]; }
  function dispose() { Object.values(controllers).forEach(controller => controller.unmount()); }
  return { dispose, shared, renderAll, createController, tree, history, nextWeek };
}
