// COR-003 7단계: 조회·편집·업로드·저장 구현.
export function createRequirementsActions({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;
  const blockIfInactive = (...args) => getApi().blockIfInactive(...args);
  const confirmDialog = (...args) => getApi().confirmDialog(...args);
  const esc = (...args) => getApi().esc(...args);
  const getSupabaseClient = (...args) => getApi().getSupabaseClient(...args);
  const parseReqWorkbookRows = (...args) => getApi().parseReqWorkbookRows(...args);
  const renderReqCategoryOptions = (...args) => getApi().renderReqCategoryOptions(...args);
  const renderReqDetail = (...args) => getApi().renderReqDetail(...args);
  const renderReqPage = (...args) => getApi().renderReqPage(...args);
  const renderReqTree = (...args) => getApi().renderReqTree(...args);
  const reqFindById = (...args) => getApi().reqFindById(...args);
  const reqFormIsDirty = (...args) => getApi().reqFormIsDirty(...args);
  const reqReadForm = (...args) => getApi().reqReadForm(...args);
  const reqRowFromDb = (...args) => getApi().reqRowFromDb(...args);
  const setModalOpen = (...args) => getApi().setModalOpen(...args);
  const showToast = (...args) => getApi().showToast(...args);
  const updateReqNavCount = (...args) => getApi().updateReqNavCount(...args);
  const validateReqUploadRows = (...args) => getApi().validateReqUploadRows(...args);
async function reqLoadForProject(projectId) {
  const lease = lifetime.begin('load');
  const token = ++model._reqLoadToken;
  const request = WbsState.beginRequest('requirements');
  const client = getSupabaseClient();
  if (!client) { model._reqAll = []; model._reqRevision = 0; return; }
  const { rowsRes, setRes } = await WbsServices.requirements.load(projectId);
  if (!lifetime.isCurrent(lease) || token !== model._reqLoadToken || !WbsState.isCurrent(request)) return; // 그 사이 다른 프로젝트로 전환됨
  if (rowsRes.error) { console.error('Supabase gen_requirements select error:', rowsRes.error); model._reqAll = []; }
  else model._reqAll = (rowsRes.data || []).map(reqRowFromDb);
  if (setRes.error) console.error('Supabase gen_requirement_sets select error:', setRes.error);
  model._reqRevision = setRes.data ? setRes.data.revision : 0;
}

function startReqEdit(id) {
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 수정할 수 없습니다.')) return;
  model._reqSelectedId = id; model._reqMode = 'edit';
  renderReqDetail();
}

function onClickReqAdd() {
  if (!state.getSnapshot().project) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 추가할 수 없습니다.')) return;
  model._reqMode = 'add'; model._reqSelectedId = null;
  renderReqDetail();
}

async function cancelReqForm() {
  const lease = lifetime.begin('cancel');
  const row = model._reqSelectedId != null ? reqFindById(model._reqSelectedId) : null;
  if (reqFormIsDirty(model._reqMode === 'add' ? null : row)) {
    const ok = await confirmDialog('저장하지 않은 변경 내용이 있습니다. 취소하시겠습니까?', { title: '변경 내용 취소', okLabel: '취소', okClass: 'btn-delete' });
    if (!ok || !lifetime.isCurrent(lease)) return;
  }
  model._reqMode = row ? 'view' : 'view';
  if (model._reqMode === 'view' && !row) model._reqSelectedId = null;
  renderReqDetail();
}

async function saveReqForm(id) {
  const lease = lifetime.begin('save');
  const v = reqReadForm();
  if (!v.title) { showToast('요구사항 명칭을 입력해 주세요.', 'err'); return; }
  if (!v.code) { showToast('고유번호를 입력해 주세요.', 'err'); return; }
  if (!v.category) { showToast('요구사항 분류를 입력해 주세요.', 'err'); return; }
  const isAdd = id == null;
  if (isAdd && !/^EXR-\d+$/i.test(v.code)) { showToast("추가 요구사항의 고유번호는 'EXR-숫자' 형식이어야 합니다. 예: EXR-001", 'err'); return; }
  const codeKey = v.code.toLowerCase();
  const dup = model._reqAll.some(r => r.id !== id && (r.code || '').trim().toLowerCase() === codeKey);
  if (dup) { showToast('이미 사용 중인 고유번호입니다.', 'err'); return; }

  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
  try {
    if (isAdd) {
      const sortOrder = model._reqAll.length ? Math.max(...model._reqAll.map(r => r.sort_order)) + 1 : 1;
      const { data, error } = await WbsServices.requirements.add(state.getSnapshot().project.id, v, sortOrder);
      if (!lifetime.isCurrent(lease)) return;
      if (error) throw error;
      model._reqAll.push(reqRowFromDb(data));
      model._reqSelectedId = data.id;
      showToast('요구사항을 추가했습니다.', 'ok');
    } else {
      const existing = reqFindById(id);
      const { data, error } = await WbsServices.requirements.update(id, existing, v);
      if (!lifetime.isCurrent(lease)) return;
      if (error) throw error;
      const idx = model._reqAll.findIndex(r => r.id === id);
      if (idx !== -1) model._reqAll[idx] = reqRowFromDb(data);
      showToast('요구사항을 수정했습니다.', 'ok');
    }
  } catch (e) {
    if (!lifetime.isCurrent(lease)) return;
    console.error('요구사항 저장 오류:', e);
    showToast('저장 중 오류가 발생했습니다.', 'err');
    return;
  }
  model._reqMode = 'view';
  renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
}

async function onClickReqDelete(id) {
  const lease = lifetime.begin('delete');
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 삭제할 수 없습니다.')) return;
  const row = reqFindById(id);
  if (!row) return;
  const ok = await confirmDialog(`'${row.title}'(${row.code})을(를) 삭제하시겠습니까? 삭제한 요구사항은 복구할 수 없습니다.`, { title: '요구사항 삭제', okLabel: '삭제', okClass: 'btn-delete' });
  if (!ok || !lifetime.isCurrent(lease)) return;
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
  try {
    const { error } = await WbsServices.requirements.remove(id);
    if (!lifetime.isCurrent(lease)) return;
    if (error) throw error;
  } catch (e) {
    if (!lifetime.isCurrent(lease)) return;
    console.error('요구사항 삭제 오류:', e);
    showToast('삭제 중 오류가 발생했습니다.', 'err');
    return;
  }
  model._reqAll = model._reqAll.filter(r => r.id !== id);
  if (model._reqSelectedId === id) { model._reqSelectedId = null; model._reqMode = 'view'; }
  showToast('요구사항을 삭제했습니다.', 'ok');
  renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
}

function onClickReqUpload() {
  if (!state.getSnapshot().project) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 업로드할 수 없습니다.')) return;
  const input = document.getElementById('reqFileInput');
  input.value = '';
  input.click();
}

async function onReqFileSelected(event) {
  const lease = lifetime.begin('file');
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  let wb;
  try { wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' }); }
  catch (e) { if (!lifetime.isCurrent(lease)) return; showToast('엑셀 파일을 읽을 수 없습니다.', 'err'); return; }
  if (!lifetime.isCurrent(lease)) return;
  const { errors, parsed } = validateReqUploadRows(parseReqWorkbookRows(wb));
  if (errors.length) { openReqUploadErrorModal(errors); return; }
  model._reqPendingUpload = parsed;
  openReqReplaceModal();
}

function openReqUploadErrorModal(errors) {
  document.getElementById('reqUploadErrorSummary').textContent = `오류 ${errors.length}건이 있어 업로드를 진행할 수 없습니다. 오류를 수정한 뒤 다시 업로드해 주세요.`;
  document.querySelector('#reqUploadErrorTable tbody').innerHTML =
    errors.map(e => `<tr><td>${esc(e.row)}</td><td>${esc(e.code)}</td><td>${esc(e.col)}</td><td>${esc(e.reason)}</td></tr>`).join('');
  setModalOpen(document.getElementById('reqUploadErrorOverlay'), true);
}

function closeReqUploadErrorModal() { setModalOpen(document.getElementById('reqUploadErrorOverlay'), false); }

function openReqReplaceModal() {
  const n = model._reqPendingUpload ? model._reqPendingUpload.length : 0;
  document.getElementById('reqReplaceMessage').textContent = model._reqAll.length
    ? `기존 요구사항 ${model._reqAll.length}건이 업로드한 ${n}건으로 교체됩니다.`
    : `요구사항 ${n}건을 새로 등록합니다.`;
  setModalOpen(document.getElementById('reqReplaceOverlay'), true);
}

function closeReqReplaceModal() {
  setModalOpen(document.getElementById('reqReplaceOverlay'), false);
  model._reqPendingUpload = null;
}

async function confirmReqReplace() {
  const lease = lifetime.begin('replace');
  if (!model._reqPendingUpload) return;
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
  try {
    const { data, error } = await WbsServices.requirements.replace(state.getSnapshot().project.id, model._reqRevision, model._reqPendingUpload);
      if (!lifetime.isCurrent(lease)) return;
    if (error) {
      if (String(error.message || '').includes('revision_conflict')) {
        showToast('다른 곳에서 먼저 저장해 반영되지 않았습니다. 새로고침 후 다시 시도해 주세요.', 'err');
      } else {
        console.error('요구사항 전체 교체 오류:', error);
        showToast('교체 중 오류가 발생했습니다.', 'err');
      }
      return;
    }
    showToast(`요구사항 ${data.count}건으로 교체했습니다.`, 'ok');
  } catch (e) {
    if (!lifetime.isCurrent(lease)) return;
    console.error('요구사항 전체 교체 오류:', e);
    showToast('교체 중 오류가 발생했습니다.', 'err');
    return;
  }
  closeReqReplaceModal();
  model._reqLoadedProjectId = null; // 강제로 다시 불러오도록
  // DF-044: 숨겨진 카드 대신 현재 요구사항 화면에 결과를 반영합니다.
  await getApi().refreshCurrent();
}

async function onClickReqDeleteAll() {
  const lease = lifetime.begin('delete-all');
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 삭제할 수 없습니다.')) return;
  if (!model._reqAll.length) { showToast('삭제할 요구사항이 없습니다.', ''); return; }
  const ok = await confirmDialog(
    `등록된 요구사항 ${model._reqAll.length}건을 모두 삭제합니다. 삭제한 요구사항은 복구할 수 없습니다.`,
    { title: '요구사항 전체 삭제', okLabel: '전체 삭제', okClass: 'btn-delete' }
  );
  if (!ok || !lifetime.isCurrent(lease)) return;
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
  try {
    const { error } = await WbsServices.requirements.replace(state.getSnapshot().project.id, model._reqRevision, []);
    if (!lifetime.isCurrent(lease)) return;
    if (error) {
      if (String(error.message || '').includes('revision_conflict')) {
        showToast('다른 곳에서 먼저 저장해 반영되지 않았습니다. 새로고침 후 다시 시도해 주세요.', 'err');
      } else {
        console.error('요구사항 전체 삭제 오류:', error);
        showToast('삭제 중 오류가 발생했습니다.', 'err');
      }
      return;
    }
  } catch (e) {
    if (!lifetime.isCurrent(lease)) return;
    console.error('요구사항 전체 삭제 오류:', e);
    showToast('삭제 중 오류가 발생했습니다.', 'err');
    return;
  }
  showToast('요구사항을 모두 삭제했습니다.', 'ok');
  model._reqLoadedProjectId = null; // 강제로 다시 불러오도록
  // DF-044: 숨겨진 카드 대신 현재 요구사항 화면에 결과를 반영합니다.
  await getApi().refreshCurrent();
}
  return { reqLoadForProject, startReqEdit, onClickReqAdd, cancelReqForm, saveReqForm, onClickReqDelete, onClickReqUpload, onReqFileSelected, openReqUploadErrorModal, closeReqUploadErrorModal, openReqReplaceModal, closeReqReplaceModal, confirmReqReplace, onClickReqDeleteAll };
}
