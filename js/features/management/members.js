// COR-003 6단계: 구성원 화면의 상태·업무 이벤트·렌더 구현. 서비스·공통 작업 포트를 주입합니다.
import { createFeatureLifetime } from '../../core/feature-lifetime.js';
import { createFeatureDom, bindFeatureEvents } from '../../ui/feature-dom.js';
export function createMembersScreen({ browserDocument, window, state, services, domain, ui, actions }) {
  const roots = ["p-members", "memberFormPanel"] .map(id => browserDocument.getElementById(id));
  const document = createFeatureDom({ document: browserDocument, roots, sharedIds: ["navCountMembers"] });
  const lifetime = createFeatureLifetime({ state, scope: 'management-members', timers: window });
  const WbsState = state, WbsServices = services, WbsDomain = domain, WbsRuntime = ui;
  const location = window.location;
  let _memberImportCandidates = [];
  let _memberRows = [];
  let _memberProjects = [];
  let _memberFilterProject = null;
  let _memberKeyword = '';
  let memberRenderVersion = 0;
  let _memberReturnFocus = null;
  let _memberFormVersion = 0;
  const setModalOpen = (...args) => actions.setModalOpen(...args);
  const confirmDialog = (...args) => actions.confirmDialog(...args);
  const esc = (...args) => actions.esc(...args);
  const isValidEmail = (...args) => actions.isValidEmail(...args);
  const listOffset = (...args) => actions.listOffset(...args);
  const listSlice = (...args) => actions.listSlice(...args);
  const mdbAdd = (...args) => actions.mdbAdd(...args);
  const mdbDelete = (...args) => actions.mdbDelete(...args);
  const mdbGetAll = (...args) => actions.mdbGetAll(...args);
  const mdbGetEveryMember = (...args) => actions.mdbGetEveryMember(...args);
  const mdbGetProjects = (...args) => actions.mdbGetProjects(...args);
  function mdbPut(id, record) {
    return services.members.mdbPut(id, record,
      _memberRows.find(member => member.id === id)?.project_id ?? state.getSnapshot().project?.id);
  }
  const renderListControls = (...args) => actions.renderListControls(...args);
  const resetListPage = (...args) => actions.resetListPage(...args);
  const showToast = (...args) => actions.showToast(...args);
  function leave() { closeMemberForm(); lifetime.leave(); memberRenderVersion++; }

function projectIsActive(projectId) {
  if (projectId == null) return true;
  if (state.getSnapshot().project && state.getSnapshot().project.id === projectId) return state.getSnapshot().project.is_active !== false;
  const p = _memberProjects.find(x => x.id === projectId);
  return !p || p.is_active !== false;
}

function isValidMobile(value) { return WbsDomain.validation.isValidMobile(value); }

function formatMobile(value) { return WbsDomain.validation.formatMobile(value); }

function toggleMemberForm(editData) {
  const panel = document.getElementById('memberFormPanel');
  // UI-18: 목록을 확장하지 않는 구성원 입력 레이어.
  if (!panel.classList.contains('open')) _memberReturnFocus = browserDocument.activeElement;
  _memberFormVersion++;
  if (editData) {
    document.getElementById('memberFormTitle').textContent = '구성원 수정';
    document.getElementById('mfEditId').value = editData.id;
    document.getElementById('mfCreatedAt').value = editData.createdAt || '';
    document.getElementById('mfName').value = editData.name || '';
    document.getElementById('mfRole').value = editData.role || '';
    document.getElementById('mfEmail').value = editData.email || '';
    document.getElementById('mfPhone').value = formatMobile(editData.phone);
    document.getElementById('mfTitle').value = editData.title || '';
    setMemberImportVisible(false);
    setModalOpen(panel, true);
    document.getElementById('mfName').focus();
  } else {
    if (panel.classList.contains('open')) {
      closeMemberForm();
    } else {
      // 검색으로 다른 프로젝트를 보는 중이어도 추가는 상단 선택 프로젝트에 되므로 제목에 밝힘
      const viewingOther = _memberFilterProject !== null && _memberFilterProject !== state.getSnapshot().project?.id;
      document.getElementById('memberFormTitle').textContent = viewingOther && state.getSnapshot().project ? `구성원 추가 (${state.getSnapshot().project.name})` : '구성원 추가';
      document.getElementById('mfEditId').value = '';
      document.getElementById('mfCreatedAt').value = '';
      document.getElementById('mfName').value = '';
      document.getElementById('mfRole').value = '';
      document.getElementById('mfEmail').value = '';
      document.getElementById('mfPhone').value = '';
      document.getElementById('mfTitle').value = '';
      setMemberImportVisible(true);
      renderMemberImportOptions();
      setModalOpen(panel, true);
      document.getElementById('mfName').focus();
    }
  }
}

function setMemberImportVisible(visible) {
  document.getElementById('mfImportGroup').hidden = !visible;
}

function renderMemberImportOptions() {
  const token = lifetime.begin('import');
  const request = WbsState.beginRequest('member-import');
  const select = document.getElementById('mfImport');
  const projectId = state.getSnapshot().project?.id ?? null;
  Promise.all([mdbGetEveryMember(), mdbGetAll(), mdbGetProjects()]).then(([everyone, current, projects]) => {
    if (!lifetime.isCurrent(token)) return;
    if (!WbsState.isCurrent(request)) return;
    // 비활성 프로젝트의 구성원은 불러오기 후보에서 제외(2단계: 다른 프로젝트의 구성원 불러오기에서도 비활성 자료 노출 차단)
    const activeIds = new Set(projects.filter(pr => pr.is_active !== false).map(pr => pr.id));
    const emailKey = m => (m.email || '').trim().toLowerCase();
    const taken = new Set(current.map(emailKey));
    const byEmail = new Map();   // 같은 사람(이메일)이 여러 프로젝트에 있어도 한 번만 표시
    everyone.filter(m => m.project_id !== projectId && activeIds.has(m.project_id) && !taken.has(emailKey(m)))
      .forEach(m => byEmail.set(emailKey(m), m));
    _memberImportCandidates = [...byEmail.values()].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
    const hasCandidates = _memberImportCandidates.length > 0;
    select.innerHTML = `<option value="">${hasCandidates ? '다른 프로젝트의 구성원 선택' : '불러올 다른 프로젝트 구성원이 없습니다'}</option>`
      + _memberImportCandidates.map((m, i) => `<option value="${i}">${esc(m.name)}${m.title ? ' ' + esc(m.title) : ''} · ${esc(m.email)}</option>`).join('');
    select.disabled = !hasCandidates;
  }).catch(err => { if (lifetime.isCurrent(token) && WbsState.isCurrent(request)) showToast('구성원 불러오기 조회 오류: ' + err.message, 'err'); });
}

function applyMemberImport(index) {
  const m = _memberImportCandidates[Number(index)];
  if (index === '' || !m) return;
  document.getElementById('mfName').value = m.name || '';
  document.getElementById('mfTitle').value = m.title || '';
  document.getElementById('mfRole').value = m.role || '';
  document.getElementById('mfPhone').value = formatMobile(m.phone);
  document.getElementById('mfEmail').value = m.email || '';
  document.getElementById('mfRole').focus();   // 프로젝트마다 역할이 다를 수 있어 역할 칸으로 이동
}

function closeMemberForm() {
  lifetime.begin('import');
  _memberFormVersion++;
  const panel = document.getElementById('memberFormPanel');
  const restore = panel.classList.contains('open');
  setModalOpen(panel, false);
  if (restore && _memberReturnFocus?.isConnected && _memberReturnFocus.getClientRects().length) _memberReturnFocus.focus();
  _memberReturnFocus = null;
}

function saveMember() {
  const editIdForGuard = document.getElementById('mfEditId').value;
  const targetProjectId = editIdForGuard ? _memberRows.find(r => r.id === Number(editIdForGuard))?.project_id : state.getSnapshot().project?.id;
  if (!projectIsActive(targetProjectId)) {
    showToast('비활성 프로젝트는 읽기 전용이라 구성원 정보를 저장할 수 없습니다.', 'err');
    return;
  }
  const fields = [
    { id: 'mfName',  label: '이름' },
    { id: 'mfRole',  label: '역할' },
    { id: 'mfEmail', label: '이메일' },
    { id: 'mfPhone', label: '연락처' },
    { id: 'mfTitle', label: '직책' },
  ];
  for (const f of fields) {
    const el = document.getElementById(f.id);
    if (!el.value.trim()) {
      showToast(`${f.label}을(를) 입력하세요.`, 'err');
      el.focus();
      return;
    }
  }

  // 필수 입력 검사 뒤 형식 검사 — 'abc' 같은 이메일, 글자가 섞인 연락처는 저장하지 않음(IR-05)
  if (!isValidEmail(document.getElementById('mfEmail').value)) {
    showToast('이메일 형식을 확인하세요. (예: name@example.com)', 'err');
    document.getElementById('mfEmail').focus();
    return;
  }
  if (!isValidMobile(document.getElementById('mfPhone').value)) {
    showToast('연락처는 휴대폰 번호로 입력하세요. (예: 01012345678)', 'err');
    document.getElementById('mfPhone').focus();
    return;
  }

  const name  = document.getElementById('mfName').value.trim();
  const email = document.getElementById('mfEmail').value.trim();
  const editId = document.getElementById('mfEditId').value;
  const createdAt = document.getElementById('mfCreatedAt').value || new Date().toISOString();
  const rec = {
    name,
    role:  document.getElementById('mfRole').value.trim(),
    email,
    phone: formatMobile(document.getElementById('mfPhone').value),
    title: document.getElementById('mfTitle').value.trim(),
    createdAt
  };

  const formVersion = _memberFormVersion;
  const promise = editId ? mdbPut(Number(editId), rec) : mdbAdd(rec);
  promise.then(() => {
    showToast(editId ? `"${name}" 정보가 수정되었습니다.` : `"${name}" 구성원이 추가되었습니다.`, 'ok');
    if (formVersion === _memberFormVersion) closeMemberForm();
    renderMembersPage();
  }).catch(err => showToast('저장 오류: ' + err.message, 'err'));
}

function editMember(id) {
  const m = _memberRows.find(r => r.id === id);
  if (m) toggleMemberForm(m);
}

async function deleteMember(id) {
  const m = _memberRows.find(r => r.id === id);
  if (!m) return;
  if (!projectIsActive(m.project_id)) {
    showToast('비활성 프로젝트는 읽기 전용이라 구성원을 삭제할 수 없습니다.', 'err');
    return;
  }
  const owner = m.project_id !== state.getSnapshot().project?.id ? `[${memberProjectName(m.project_id)}] ` : '';
  if (!(await confirmDialog(`${owner}"${m.name}" (${m.email}) 구성원을 삭제하시겠습니까?`, { title: '구성원 삭제', okLabel: '삭제', okClass: 'btn-delete' }))) return;
  mdbDelete(id).then(() => {
    showToast('삭제되었습니다.', '');
    renderMembersPage();
  }).catch(err => showToast('삭제 오류: ' + err.message, 'err'));
}

function memberProjectName(projectId) {
  return _memberProjects.find(p => p.id === projectId)?.name || '-';
}

function resetMemberFilter() {
  _memberFilterProject = null;
  _memberKeyword = '';
  resetListPage('members');
  document.getElementById('memberFilterKeyword').value = '';
}

function onMemberSearchClick() {
  const value = document.getElementById('memberFilterProject').value;
  _memberFilterProject = value === 'all' ? 'all' : Number(value);
  _memberKeyword = document.getElementById('memberFilterKeyword').value;
  resetListPage('members');
  renderMemberTable();
}

function onMemberResetClick() {
  _memberFilterProject = null;
  _memberKeyword = '';
  resetListPage('members');
  renderMemberTable();
}

function renderMembersPage() {
  const token = lifetime.begin('list');
  const request = WbsState.beginRequest('members');
  if (!document.getElementById('memberTableBody')) return;
  const version = ++memberRenderVersion;
  Promise.all([mdbGetEveryMember(), mdbGetProjects()]).then(([everyone, projects]) => {
    if (!lifetime.isCurrent(token) || version !== memberRenderVersion || !WbsState.isCurrent(request)) return;
    _memberRows = everyone;
    _memberProjects = projects;
    if (state.getSnapshot().project && !projects.some(p => p.id === state.getSnapshot().project.id)) _memberProjects = [state.getSnapshot().project, ...projects];
    if (typeof _memberFilterProject === 'number' && !_memberProjects.some(p => p.id === _memberFilterProject)) _memberFilterProject = null;

    // 왼쪽 메뉴 숫자는 검색과 무관하게 상단 선택 프로젝트의 인원
    const navBadge = document.getElementById('navCountMembers');
    const currentCount = everyone.filter(m => m.project_id === (state.getSnapshot().project?.id ?? null)).length;
    if (navBadge) { navBadge.textContent = currentCount; navBadge.hidden = !(currentCount > 0); }
    renderMemberTable();
  }).catch(err => {
    if (!lifetime.isCurrent(token) || !WbsState.isCurrent(request) || version !== memberRenderVersion) return;
    _memberRows = []; // DF-048: 조회 실패 뒤 이전 목록을 업무 데이터로 사용하지 않습니다.
    const badge = document.getElementById('navCountMembers'); if (badge) badge.hidden = true;
    document.getElementById('memberTableBody').innerHTML = '<tr><td colspan="8" class="table-empty">DB에서 구성원 목록을 조회하지 못했습니다. 연결 상태를 확인하고 다시 조회하세요.</td></tr>';
    showToast('구성원 목록 조회 오류: ' + err.message, 'err');
  });
}

function renderMemberTable() {
  const tbody = document.getElementById('memberTableBody');
  const select = document.getElementById('memberFilterProject');
  const currentId = state.getSnapshot().project?.id ?? null;
  const filter = _memberFilterProject ?? currentId;
  const isAll = filter === 'all';
  select.innerHTML = `<option value="all">전체 프로젝트</option>`
    + _memberProjects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  select.value = isAll ? 'all' : String(filter ?? 'all');

  const kwInput = document.getElementById('memberFilterKeyword');
  if (kwInput) kwInput.value = _memberKeyword;
  const keyword = _memberKeyword.trim().toLowerCase();
  const digits = /^[0-9\- ]+$/.test(keyword) ? keyword.replace(/\D/g, '') : '';
  const matches = m => {
    const text = [memberProjectName(m.project_id), m.name, m.role, m.title, m.email, m.phone].map(v => (v || '').toLowerCase());
    return text.some(v => v.includes(keyword)) || (digits && (m.phone || '').replace(/\D/g, '').includes(digits));
  };
  const rows = _memberRows.filter(m => (isAll || m.project_id === filter) && (!keyword || matches(m)));

  document.getElementById('memberCountLabel').textContent = rows.length;
  renderListControls('members', tbody.closest('.table-wrap'), rows.length, renderMemberTable);

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="table-empty">${keyword ? '검색 결과가 없습니다. 검색어를 확인해 주세요.' : '등록된 구성원이 없습니다. 구성원 추가 버튼을 눌러 등록해 주세요.'}</td></tr>`;
    return;
  }

  const dash = '<span class="text-muted">-</span>';
  // 이름·직책·연락처는 짧은 값이라 줄바꿈하지 않음(DF-012)
  const offset = listOffset('members');
  tbody.innerHTML = listSlice('members', rows).map((m, i) => {
    const role = m.role ? `<span class="member-role-badge">${esc(m.role)}</span>` : dash;
    return `<tr>
        <td>${offset + i + 1}</td>
        <td>${esc(memberProjectName(m.project_id))}</td>
        <td class="cell-nowrap">${esc(m.name)}</td>
        <td>${role}</td>
        <td class="cell-nowrap">${m.title ? esc(m.title) : dash}</td>
        <td>${esc(m.email)}</td>
        <td class="cell-nowrap">${m.phone ? esc(formatMobile(m.phone)) : dash}</td>
        <td><div class="member-actions">${projectIsActive(m.project_id)
          ? `<button type="button" class="btn btn-secondary btn-row" data-management-action="editMember" data-management-args="[${m.id}]">수정</button>
          <button type="button" class="btn btn-delete btn-row" data-management-action="deleteMember" data-management-args="[${m.id}]">삭제</button>`
          : '<span class="text-muted">비활성 프로젝트</span>'
        }</div></td>
      </tr>`;
  }).join('');
}

  const handlers = { projectIsActive, isValidMobile, formatMobile, toggleMemberForm, setMemberImportVisible, renderMemberImportOptions, applyMemberImport, closeMemberForm, saveMember, editMember, deleteMember, memberProjectName, resetMemberFilter, onMemberSearchClick, onMemberResetClick, renderMembersPage, renderMemberTable, mdbPut };
  function bind({ signal }) { bindFeatureEvents({ roots, handlers, signal }); }
  return { ...handlers, bind, leave };
}
