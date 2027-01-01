// COR-003 6단계: 프로젝트 화면의 상태·업무 이벤트·렌더 구현. 서비스·공통 작업 포트를 주입합니다.
import { createFeatureLifetime } from '../../core/feature-lifetime.js';
import { createFeatureDom, bindFeatureEvents } from '../../ui/feature-dom.js';
export function createProjectsScreen({ browserDocument, window, state, services, domain, ui, actions }) {
  const roots = ["p-projects", "projSwitchOverlay", "projAddForm"] .map(id => browserDocument.getElementById(id));
  const document = createFeatureDom({ document: browserDocument, roots, sharedIds: ["saveBar"] });
  const lifetime = createFeatureLifetime({ state, scope: 'management-projects', timers: window });
  const WbsState = state, WbsServices = services, WbsDomain = domain, WbsRuntime = ui;
  const location = window.location;
  let _projStatusFilter = 'active';
  let _projKeyword = '';
  let _projYear = '';
  let _projDateFrom = '';
  let _projDateTo = '';
  let _projFormEditData = null;
  let _projFormReturnFocus = null;
  const confirmDialog = (...args) => actions.confirmDialog(...args);
  const esc = (...args) => actions.esc(...args);
  const fmtDot = (...args) => actions.fmtDot(...args);
  const getSupabaseClient = (...args) => actions.getSupabaseClient(...args);
  const initFilters = (...args) => actions.initFilters(...args);
  const listOffset = (...args) => actions.listOffset(...args);
  const listSlice = (...args) => actions.listSlice(...args);
  const populateFileSelect = (...args) => actions.populateFileSelect(...args);
  const purgeProjectCache = (...args) => actions.purgeProjectCache(...args);
  const renderAll = (...args) => actions.renderAll(...args);
  const renderListControls = (...args) => actions.renderListControls(...args);
  const renderMembersPage = (...args) => actions.renderMembersPage(...args);
  const renderPostPage = (...args) => actions.renderPostPage(...args);
  const renderReqPage = (...args) => actions.renderReqPage(...args);
  const requireAuthThen = (...args) => actions.requireAuthThen(...args);
  const resetListPage = (...args) => actions.resetListPage(...args);
  const selectProject = (...args) => actions.selectProject(...args);
  const setModalOpen = (...args) => actions.setModalOpen(...args);
  const showToast = (...args) => actions.showToast(...args);
  const startOfDay = (...args) => actions.startOfDay(...args);
  const updateHistoryCount = (...args) => actions.updateHistoryCount(...args);
  const updateProjectUI = (...args) => actions.updateProjectUI(...args);
  const updateShareLinkParams = (...args) => actions.updateShareLinkParams(...args);
  const updateUrlParam = (...args) => actions.updateUrlParam(...args);
  const switchLifetime = createFeatureLifetime({ state, scope: 'project-switch', timers: window });
  function leave() { lifetime.leave(); closeProjAddForm(); }

function onClickProjectSwitch() {
  requireAuthThen(openProjectSwitchModal, '프로젝트 전환은 관리자만 가능합니다.');
}

function openProjectSwitchModal() {
  setModalOpen(document.getElementById('projSwitchOverlay'), true);
  renderProjectSwitchList();
}

function closeProjSwitchModal() {
  switchLifetime.leave();
  setModalOpen(document.getElementById('projSwitchOverlay'), false);
}

function renderProjectSwitchList() {
  const token = switchLifetime.begin();
  const box = document.getElementById('projSwitchList');
  const client = getSupabaseClient();
  if (!client) { box.innerHTML = '<div class="proj-empty">Supabase 연결이 필요합니다.</div>'; return; }
  box.innerHTML = '<div class="proj-empty">불러오는 중…</div>';
  WbsServices.projects.list(true).then(({ data, error }) => {
    if (!switchLifetime.isCurrent(token)) return;
    if (error) { showToast('프로젝트 목록 오류: ' + (error?.message || String(error)), 'err'); return; }
    const list = data || [];
    if (list.length === 0) { box.innerHTML = '<div class="proj-empty">등록된 프로젝트가 없습니다.</div>'; return; }
    box.innerHTML = list.map(p => {
      const isCurrent = state.getSnapshot().project && state.getSnapshot().project.id === p.id;
      const escapedP = esc(JSON.stringify(p));
      return `<button type="button" class="proj-switch-item${isCurrent ? ' current' : ''}" data-p="${escapedP}" ${isCurrent ? 'disabled' : "data-management-action=\"selectProject\" data-management-json=\"p\""}>
        <span class="proj-switch-name">${esc(p.name)}</span>
        ${isCurrent ? '<span class="badge-info">현재 선택</span>' : ''}
      </button>`;
    }).join('');
  });
}

function setProjStatusFilter(status) {
  _projStatusFilter = status;
  resetListPage('projects');
  document.querySelectorAll('.proj-filter-tab').forEach(b => {
    const on = b.dataset.status === status;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  renderProjectList();
}

function onProjSearchClick() {
  _projKeyword = document.getElementById('projSearchKeyword').value;
  _projYear = document.getElementById('projSearchYear').value;
  _projDateFrom = document.getElementById('projSearchDateFrom').value;
  _projDateTo = document.getElementById('projSearchDateTo').value;
  resetListPage('projects');
  renderProjectList();
}

function onProjResetClick() {
  _projKeyword = ''; _projYear = ''; _projDateFrom = ''; _projDateTo = '';
  resetListPage('projects');
  renderProjectList();
}

function renderProjectsPage() {
  closeProjAddForm();
  setProjStatusFilter('active');
}

function openProjAddForm(editData) {
  // UI-17: 목록 높이를 바꾸지 않는 별도 레이어에서 추가·수정을 처리한다.
  const panel = document.getElementById('projAddForm');
  if (!panel.classList.contains('open')) _projFormReturnFocus = browserDocument.activeElement;
  _projFormEditData = editData || null;
  document.getElementById('projAddFormTitle').textContent = editData ? '프로젝트 수정' : '새 프로젝트 추가';
  document.getElementById('pfEditId').value = editData ? editData.id : '';
  document.getElementById('pfName').value = editData ? (editData.name || '') : '';
  document.getElementById('pfYear').value = editData && editData.year ? editData.year : '';
  document.getElementById('pfStartDate').value = editData ? (editData.start_date || '') : '';
  document.getElementById('pfEndDate').value = editData ? (editData.end_date || '') : '';
  const statusRow = document.getElementById('pfStatusRow');
  if (editData) {
    const isActive = editData.is_active !== false;
    const badge = document.getElementById('pfStatusBadge');
    badge.textContent = isActive ? '활성' : '비활성';
    badge.className = isActive ? 'badge-success' : 'badge-warning';
    document.getElementById('pfToggleStatusBtn').textContent = isActive ? '비활성화' : '재활성화';
    statusRow.hidden = false;
  } else {
    statusRow.hidden = true;
  }
  setModalOpen(panel, true);
  lifetime.later(() => { if (document.getElementById('projAddForm').classList.contains('open')) document.getElementById('pfName').focus(); }, 50);
}

function closeProjAddForm() {
  _projFormEditData = null;
  const panel = document.getElementById('projAddForm');
  const restore = panel.classList.contains('open');
  setModalOpen(panel, false);
  if (restore && _projFormReturnFocus?.isConnected && _projFormReturnFocus.getClientRects().length) _projFormReturnFocus.focus();
  _projFormReturnFocus = null;
}

async function onProjFormToggleStatus() {
  if (!_projFormEditData) return;
  const makeActive = _projFormEditData.is_active === false;
  const ok = await toggleProjectActive(_projFormEditData, makeActive);
  if (ok) closeProjAddForm();
}

function saveProjForm() {
  const name = document.getElementById('pfName').value.trim();
  if (!name) { showToast('프로젝트명을 입력하세요.', 'err'); document.getElementById('pfName').focus(); return; }
  const yearRaw = document.getElementById('pfYear').value.trim();
  const year = yearRaw ? Number(yearRaw) : null;
  if (yearRaw && (!Number.isInteger(year) || year < 2000 || year > 2099)) {
    showToast('수행연도는 2000~2099 사이의 숫자로 입력하세요.', 'err');
    document.getElementById('pfYear').focus();
    return;
  }
  const startDate = document.getElementById('pfStartDate').value || null;
  const endDate = document.getElementById('pfEndDate').value || null;
  if (startDate && endDate && endDate < startDate) {
    showToast('종료일은 시작일 이후여야 합니다.', 'err');
    document.getElementById('pfEndDate').focus();
    return;
  }
  const editId = document.getElementById('pfEditId').value;
  const record = { name, start_date: startDate, end_date: endDate };
  // DF-047: 기존 연도를 지운 수정은 null로 저장한다. 컬럼 없는 구형 설치의 빈 값 추가는 유지한다.
  if (year !== null || (_projFormEditData && Object.hasOwn(_projFormEditData, 'year'))) record.year = year;
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요합니다.', 'err'); return; }

  const promise = WbsServices.projects.save(record, editId);

  promise.then(({ data, error }) => {
    if (error) throw error;
    if (!data) throw new Error('저장된 데이터를 가져오지 못했습니다.');
    showToast(editId ? '프로젝트가 수정되었습니다.' : '프로젝트가 추가되었습니다.', 'ok');
    closeProjAddForm();
    if (!editId) {
      selectProject(Array.isArray(data) ? data[0] : data);
    } else {
      const row = Array.isArray(data) ? data[0] : data;
      if (state.getSnapshot().project && row && state.getSnapshot().project.id === row.id) {
        state.setValue('project', row);
        updateProjectUI();
      }
    }
    // 추가·수정 모두 목록을 바로 새로고침 — 새 프로젝트 추가 시 selectProject()는 목록을 다시 그리지 않아 방금 만든 항목이 보이지 않는 문제가 있었음(DF-신규)
    renderProjectList();
  }).catch(err => {
    const msg = err?.message || String(err);
    // DF-047: 누락 컬럼/스키마 캐시 오류를 테이블 미존재와 구분하고 입력을 유지한다.
    if (['PGRST204', '42703'].includes(err?.code) && /\byear\b/.test(msg)) {
      showToast('수행연도 저장 항목이 DB에 없습니다. 관리자에게 sql/migrate_project_year.sql 적용을 요청하세요. 입력값은 유지됩니다.', 'err');
    } else if (msg.includes('does not exist') || msg.includes('relation')) {
      showToast('Supabase 테이블이 없습니다. sql/supabase_setup_wbs_gen.sql 을 실행하세요.', 'err');   // 현행 wbs_gen 스키마 생성 파일 안내(DF-028)
    } else {
      showToast('저장 오류: ' + msg, 'err');
    }
  });
}

function renderProjectList() {
  const token = lifetime.begin('list');
  const tbody = document.getElementById('projTableBody');
  const client = getSupabaseClient();
  if (!client) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Supabase 연결이 필요합니다.</td></tr>';
    return;
  }
  tbody.innerHTML = '<tr><td colspan="6" class="table-empty">불러오는 중…</td></tr>';
  WbsServices.projects.list().then(({ data, error }) => {
    if (!lifetime.isCurrent(token)) return;
    if (error) {
      const m = error?.message || String(error);
      if (m.includes('does not exist') || m.includes('relation')) {
        tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Supabase 테이블이 없습니다.<br>Supabase SQL Editor에서 sql/supabase_setup_wbs_gen.sql을 실행해 주세요.</td></tr>';
      } else {
        showToast('프로젝트 목록 오류: ' + m, 'err');
      }
      return;
    }
    const all = data || [];
    const kwInput = document.getElementById('projSearchKeyword');
    if (kwInput) kwInput.value = _projKeyword;
    const fromInput = document.getElementById('projSearchDateFrom');
    if (fromInput) fromInput.value = _projDateFrom;
    const toInput = document.getElementById('projSearchDateTo');
    if (toInput) toInput.value = _projDateTo;
    // 수행연도 검색 select는 실제 등록된 값만 보기 좋게 최신순으로 제공
    const yearSelect = document.getElementById('projSearchYear');
    if (yearSelect) {
      const years = Array.from(new Set(all.map(p => p.year).filter(Boolean))).sort((a, b) => b - a);
      yearSelect.innerHTML = '<option value="">전체</option>' + years.map(y => `<option value="${y}">${y}년</option>`).join('');
      yearSelect.value = _projYear;
    }
    const keyword = _projKeyword.trim().toLowerCase();
    // 기본 필터는 '활성 프로젝트', '비활성 프로젝트'·'전체'도 제공(2단계 P행). 검색어는 프로젝트명 포함 검색(2026-12-29 화면 전환)
    // 수행연도·기간 검색 추가(2026-12-31) — 기간은 검색 범위와 프로젝트 기간이 겹치면 일치로 본다. 기간 정보가 전혀 없는 프로젝트는 기간 검색 시 제외
    const list = all.filter(p => {
      const statusOk = _projStatusFilter === 'inactive' ? p.is_active === false
        : _projStatusFilter === 'all' ? true
        : p.is_active !== false;
      const yearOk = !_projYear || String(p.year || '') === _projYear;
      const periodOk = (!_projDateFrom && !_projDateTo) || (
        (p.start_date || p.end_date) &&
        (!_projDateTo || !p.start_date || p.start_date <= _projDateTo) &&
        (!_projDateFrom || !p.end_date || p.end_date >= _projDateFrom)
      );
      return statusOk && yearOk && periodOk && (!keyword || (p.name || '').toLowerCase().includes(keyword));
    });
    renderListControls('projects', tbody.closest('.table-wrap'), list.length, renderProjectList);
    if (list.length === 0) {
      const searched = keyword || _projYear || _projDateFrom || _projDateTo;
      const emptyMsg = searched
        ? '검색 결과가 없습니다. 검색 조건을 확인해 주세요.'
        : (_projStatusFilter === 'active'
          ? '등록된 프로젝트가 없습니다. 새 프로젝트 추가를 눌러 시작해 주세요.'
          : '해당하는 프로젝트가 없습니다.');
      tbody.innerHTML = `<tr><td colspan="6" class="table-empty">${emptyMsg}</td></tr>`;
      return;
    }
    const dash = '<span class="text-muted">-</span>';
    const offset = listOffset('projects');
    tbody.innerHTML = listSlice('projects', list).map((p, i) => {
      const isCurrent = state.getSnapshot().project && state.getSnapshot().project.id === p.id;
      const isActive = p.is_active !== false;
      const period = (p.start_date || p.end_date) ? `${fmtDot(p.start_date)} ~ ${fmtDot(p.end_date)}` : dash;
      const escapedP = esc(JSON.stringify(p));
      const statusCell = isActive
        ? '<span class="badge-success">활성</span>'
        : `<span class="badge-warning">비활성${p.deactivated_at ? '<br>' + esc(fmtDot(String(p.deactivated_at).slice(0, 10))) : ''}</span>`;
      return `<tr${isCurrent ? ' class="current-proj-row"' : ''}>
        <td>${offset + i + 1}</td>
        <td>${esc(p.name)}</td>
        <td>${p.year ? esc(String(p.year)) + '년' : dash}</td>
        <td class="cell-nowrap">${period}</td>
        <td>${statusCell}</td>
        <td><div class="proj-table-actions">
          <button type="button" class="btn btn-secondary btn-row" data-management-action="openProjAddForm" data-management-json="p" data-p="${escapedP}">수정</button>
          <button type="button" class="btn btn-delete btn-row" data-management-action="deleteProjConfirm" data-management-json="p" data-p="${escapedP}">삭제</button>
        </div></td>
      </tr>`;
    }).join('');
  });
}

async function toggleProjectActive(p, makeActive) {
  const verb = makeActive ? '재활성화' : '비활성화';
  const extra = makeActive ? '' : ' 비활성화해도 저장된 WBS·구성원 자료는 삭제되지 않고 그대로 보존됩니다. 일반 사용자 접근은 관리자 확인 후로 제한됩니다.';
  if (!(await confirmDialog(`"${p.name}" 프로젝트를 ${verb}하시겠습니까?${extra}`, { title: `프로젝트 ${verb}`, okLabel: verb }))) return false;
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요합니다.', 'err'); return false; }
  const patch = makeActive ? { is_active: true, deactivated_at: null } : { is_active: false, deactivated_at: new Date().toISOString() };
  const { data, error } = await WbsServices.projects.patch(p.id, patch);
  if (error) { showToast('상태 변경 오류: ' + error.message, 'err'); return false; }
  showToast(`"${p.name}" 프로젝트가 ${verb}되었습니다.`, 'ok');
  if (state.getSnapshot().project && state.getSnapshot().project.id === p.id) { state.setValue('project', data); updateProjectUI(); }
  renderProjectList();
  return true;
}

async function deleteProjConfirm(p) {
  if (!(await confirmDialog(`"${p.name}" 프로젝트를 삭제하면 저장된 WBS 분석 결과, 구성원, 요구사항 명세서, 주간보고서·회의록(첨부파일 포함) 정보가 모두 사라지며 복구할 수 없습니다. 진행하시겠습니까?`, { title: '프로젝트 삭제', okLabel: '삭제', okClass: 'btn-delete' }))) return;
  // 로그인 상태여도 삭제 직전에 비밀번호를 다시 확인 — 실수 방지
  WbsRuntime.auth.reconfirm(() => doDeleteProject(p.id), '프로젝트를 삭제하려면 비밀번호를 한 번 더 입력해 주세요.');
}

function doDeleteProject(id) {
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요합니다.', 'err'); return; }
  WbsServices.projects.remove(id).then(({ error }) => {
    if (error) { showToast('삭제 오류: ' + error.message, 'err'); return; }
    purgeProjectCache(id);   // 브라우저 캐시까지 정리(2단계 캐시 무효화)
    showToast('프로젝트가 삭제되었습니다.', '');
    if (state.getSnapshot().project && state.getSnapshot().project.id === id) {
      // 삭제한 프로젝트의 데이터가 화면에 남지 않도록 비우고, 팝업은 열어 둬 다른 프로젝트를 고르게 함(DF-007)
      state.setValue('project', null);
      WbsState.forgetProject();
      updateProjectUI();
      updateUrlParam(null);
      updateShareLinkParams(null, null);
      state.setValue('tasks', []); state.setValue('sourceName', ''); state.setValue('fileBuffer', null);
      state.setValue('baseline', startOfDay(new Date()));
      document.getElementById('saveBar').classList.remove('visible');
      initFilters(); renderAll();
      updateHistoryCount(); populateFileSelect(); renderMembersPage(); renderReqPage(); renderPostPage('weekly'); renderPostPage('minutes');
    }
    renderProjectList();
  });
}

  const handlers = { onClickProjectSwitch, openProjectSwitchModal, closeProjSwitchModal, renderProjectSwitchList, setProjStatusFilter, onProjSearchClick, onProjResetClick, renderProjectsPage, openProjAddForm, closeProjAddForm, onProjFormToggleStatus, saveProjForm, renderProjectList, toggleProjectActive, deleteProjConfirm, doDeleteProject, selectProject };
  function bind({ signal }) { bindFeatureEvents({ roots: [roots[0]], handlers, signal }); }
  return { ...handlers, bind, leave };
}
