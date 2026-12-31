// COR-003 7단계: 조회·편집·업로드·저장 구현.
export function createPostsActions({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;
  const blockIfInactive = (...args) => getApi().blockIfInactive(...args);
  const cleanupPendingAttachments = (...args) => getApi().cleanupPendingAttachments(...args);
  const confirmDialog = (...args) => getApi().confirmDialog(...args);
  const getSupabaseClient = (...args) => getApi().getSupabaseClient(...args);
  const listState = (...args) => getApi().listState(...args);
  const postEl = (...args) => getApi().postEl(...args);
  const postFetchAttachments = (...args) => getApi().postFetchAttachments(...args);
  const postFilterOpts = (...args) => getApi().postFilterOpts(...args);
  const postFormIsDirty = (...args) => getApi().postFormIsDirty(...args);
  const postResetFilterFields = (...args) => getApi().postResetFilterFields(...args);
  const renderPostForm = (...args) => getApi().renderPostForm(...args);
  const renderPostList = (...args) => getApi().renderPostList(...args);
  const renderPostView = (...args) => getApi().renderPostView(...args);
  const requireAuth = (...args) => getApi().requireAuth(...args);
  const resetListPage = (...args) => getApi().resetListPage(...args);
  const showToast = (...args) => getApi().showToast(...args);
  const updateShareLinkParams = (...args) => getApi().updateShareLinkParams(...args);
function postBuildQuery(type, opts, from, to) { return WbsServices.posts.postBuildQuery(type, state.getSnapshot().project?.id, opts, from, to); }

function onPostResetClick(type) {
  postResetFilterFields(type);
  onPostSearchClick(type);
}

async function postLoadList(type) {
  const lease = lives[type].begin('postLoadList');
  const request = WbsState.beginRequest('posts-' + type);
  const st = model._post[type];
  if (!state.getSnapshot().project) { st.rows = []; st.total = 0; st.err = false; return; }
  const client = getSupabaseClient();
  if (!client) { st.rows = []; st.total = 0; st.err = true; return; }
  const token = ++st.token;
  const opts = postFilterOpts(type);
  const ls = listState('post-' + type);
  let { data, error, count } = await postBuildQuery(type, opts, (ls.page - 1) * ls.size, ls.page * ls.size - 1);
  if (!lives[type].isCurrent(lease) || token !== st.token || !WbsState.isCurrent(request)) return;
  // 삭제 등으로 마지막 쪽이 비면 있는 마지막 쪽을 다시 받는다
  if (!error && (data || []).length === 0 && count > 0 && ls.page > 1) {
    ls.page = Math.max(1, Math.ceil(count / ls.size));
    ({ data, error, count } = await postBuildQuery(type, opts, (ls.page - 1) * ls.size, ls.page * ls.size - 1));
    if (!lives[type].isCurrent(lease) || token !== st.token || !WbsState.isCurrent(request)) return;
  }
  if (error) { console.error('게시글 목록 조회 오류:', error); st.rows = []; st.total = 0; st.err = true; return; }
  st.rows = data || []; st.total = count || 0; st.err = false;
  // 목록 "첨부파일" 칸의 개수 표시 — 행마다 따로 묻지 않고 이번 쪽 전체를 한 번에 조회
  if (st.rows.length) {
    const ids = st.rows.map(r => r.id);
    const { data: attRows } = await WbsServices.attachments.countsByPostIds(ids);
    const counts = {};
    (attRows || []).forEach(a => { counts[a.post_id] = (counts[a.post_id] || 0) + 1; });
    if (!lives[type].isCurrent(lease) || token !== st.token || !WbsState.isCurrent(request)) return;
    st.rows.forEach(r => { r.attach_count = counts[r.id] || 0; });
  }
}

async function renderPostPage(type) {
  const lease = lives[type].begin('renderPostPage');
  const st = model._post[type];
  const tbody = postEl(type, 'TableBody');
  if (!tbody) return; // 페이지가 아직 렌더링되지 않은 시점
  const projectId = state.getSnapshot().project ? state.getSnapshot().project.id : null;
  const isProjectChange = st.loadedProjectId !== projectId;
  if (isProjectChange) {
    cleanupPendingAttachments(type);
    resetListPage('post-' + type);
    st.selectedId = null; st.mode = 'list'; st.detail = null;
    st.sortField = 'created_at'; st.sortDir = 'desc';
    postResetFilterFields(type);
  }
  if (!projectId) {
    st.loadedProjectId = null; st.rows = []; st.total = 0;
    renderPostList(type);
    return;
  }
  renderPostList(type, true); // 불러오는 중 표시
  await postLoadList(type);
  if (!lives[type].isCurrent(lease)) return;
  if (!state.getSnapshot().project || state.getSnapshot().project.id !== projectId) return; // 그 사이 프로젝트 전환됨
  st.loadedProjectId = projectId;
  renderPostList(type);
}

function onPostSearchClick(type) {
  resetListPage('post-' + type);
  renderPostPage(type);
}

function onPostSortClick(type, field) {
  const st = model._post[type];
  if (st.sortField === field) st.sortDir = st.sortDir === 'asc' ? 'desc' : 'asc';
  else { st.sortField = field; st.sortDir = field === 'title' ? 'asc' : 'desc'; }
  resetListPage('post-' + type);
  renderPostPage(type);
}

function selectPost(type, id) {
  if (!Number.isInteger(id)) return;
  const st = model._post[type];
  if (st.selectedId !== id) { st.selectedId = id; st.detail = null; }
  requireAuth('p-' + type + '-view');
}

function backToPostList(type) {
  const st = model._post[type];
  st.mode = 'list'; st.selectedId = null; st.detail = null;
  updateShareLinkParams(state.getSnapshot().project ? state.getSnapshot().project.id : null, null);
  requireAuth('p-' + type); // 목록 페이지로 이동 — navigateTo가 renderPostPage를 다시 호출해 최신 상태로 불러옴
}

async function renderPostViewPage(type) {
  const lease = lives[type].begin('renderPostViewPage');
  const request = WbsState.beginRequest('post-detail-' + type);
  const st = model._post[type];
  if (!state.getSnapshot().project) { requireAuth('p-' + type); return; }
  const raw = new URLSearchParams(window.location.search).get('item');
  const itemId = /^\d+$/.test(raw || '') ? Number(raw) : null;
  const id = st.selectedId ?? itemId;
  if (id == null) { requireAuth('p-' + type); return; } // 선택된 항목 없이 상세 주소로 바로 들어오면 목록으로
  st.selectedId = id; st.mode = 'view';
  updateShareLinkParams(state.getSnapshot().project.id, id);
  if (st.detail && st.detail.id === id) { renderPostView(type, st.detail); return; } // 이미 불러온 항목 재표시(중복 조회수 증가 방지)
  const box = postEl(type, 'DetailBody');
  if (box) box.innerHTML = '<div class="post-detail-empty">불러오는 중…</div>';
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); backToPostList(type); return; }
  // board_type 비교 없이 id만 보면 주간보고서 id로 회의록 페이지를 열어도 내용이 보였다(DF-039)
  const { data, error } = await WbsServices.posts.get(id, type);
  if (!lives[type].isCurrent(lease) || st.selectedId !== id || !WbsState.isCurrent(request)) return; // 그 사이 다른 항목으로 이동
  if (error || !data) { showToast('해당 자료를 찾을 수 없습니다.', 'err'); backToPostList(type); return; }
  st.detail = data;
  st.detailAttachments = await postFetchAttachments(id);
  if (!lives[type].isCurrent(lease) || st.selectedId !== id || !WbsState.isCurrent(request)) return;
  const isActive = state.getSnapshot().project && state.getSnapshot().project.is_active !== false;
  if (isActive) {
    const { data: upd } = await WbsServices.posts.updateViews(id, data.views + 1);
    if (lives[type].isCurrent(lease) && upd && st.selectedId === id && WbsState.isCurrent(request)) {
      st.detail.views = upd.views;
      const row = st.rows.find(r => r.id === id); if (row) row.views = upd.views;
    }
  }
  if (lives[type].isCurrent(lease) && st.selectedId === id && WbsState.isCurrent(request)) renderPostView(type, st.detail);
}

function renderPostFormPage(type) {
  const st = model._post[type];
  if (!state.getSnapshot().project) { requireAuth('p-' + type); return; }
  if (st.mode === 'add') { renderPostForm(type, null); return; }
  if (st.mode === 'edit' && st.detail) { renderPostForm(type, st.detail); return; }
  requireAuth('p-' + type);
}

function startPostEdit(type) {
  if (blockIfInactive(`비활성 프로젝트는 읽기 전용이라 ${model.POST_BOARD_LABEL[type]}을(를) 수정할 수 없습니다.`)) return;
  const st = model._post[type];
  st.saveTicket = null;
  st.attachExisting = st.detailAttachments || []; st.attachRemovedIds = new Set(); st.attachPending = [];
  st.mode = 'edit';
  requireAuth('p-' + type + '-form');
}

function onClickPostAdd(type) {
  if (!state.getSnapshot().project) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
  if (blockIfInactive(`비활성 프로젝트는 읽기 전용이라 ${model.POST_BOARD_LABEL[type]}을(를) 작성할 수 없습니다.`)) return;
  const st = model._post[type];
  st.saveTicket = null;
  st.mode = 'add'; st.selectedId = null; st.detail = null;
  st.attachExisting = []; st.attachRemovedIds = new Set(); st.attachPending = [];
  requireAuth('p-' + type + '-form');
}

async function cancelPostForm(type) {
  const lease = lives[type].begin('cancelPostForm');
  const st = model._post[type];
  const row = st.mode === 'edit' ? st.detail : null;
  if (postFormIsDirty(type, row)) {
    const ok = await confirmDialog('저장하지 않은 변경 내용이 있습니다. 취소하시겠습니까?', { title: '변경 내용 취소', okLabel: '취소', okClass: 'btn-delete' });
    if (!ok || !lives[type].isCurrent(lease)) return;
  }
  await cleanupPendingAttachments(type);
  if (!lives[type].isCurrent(lease)) return;
  if (row) { st.mode = 'view'; requireAuth('p-' + type + '-view'); }
  else { st.mode = 'list'; st.selectedId = null; requireAuth('p-' + type); }
}

async function savePostForm(type, id) {
  const st = model._post[type];
  if (st.saveTicket) return;
  if (st.attachPending.some(p => p.status === 'uploading')) { showToast('첨부파일 업로드가 끝날 때까지 기다려 주세요.', 'err'); return; }
  if (st.attachPending.some(p => p.status === 'error')) { showToast('업로드 실패한 첨부파일을 재시도하거나 제거한 뒤 저장해 주세요.', 'err'); return; }
  const title = (postEl(type, 'FormTitle')?.value || '').trim();
  if (!title) { showToast('제목을 입력해 주세요.', 'err'); return; }
  const editor = st.editor, bodyDelta = editor ? editor.getContents() : { ops: [] }, bodyText = editor ? editor.getText().trim() : '';
  if (!getSupabaseClient()) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
  const projectId = state.getSnapshot().project.id, isAdd = id == null;
  const lease = lives[type].begin('save'), ticket = {}, pending = st.attachPending, removeIds = Array.from(st.attachRemovedIds);
  const addList = pending.filter(p => p.status === 'done').map(p => ({ object_key: p.object_key, original_name: p.original_name, byte_size: p.byte_size, content_type: p.content_type }));
  st.saveTicket = ticket; pending.forEach(entry => { entry.committing = true; });
  let connected = false, savedId = id;
  try {
    const result = isAdd ? await WbsServices.posts.add(projectId, type, title, bodyDelta, bodyText)
      : await WbsServices.posts.update(id, title, bodyDelta, bodyText);
    if (result.error) throw result.error;
    const row = result.data; savedId = row.id;
    let message = `${model.POST_BOARD_LABEL[type]}을(를) ${isAdd ? '등록' : '수정'}했습니다.`, kind = 'ok';
    if (addList.length || removeIds.length) {
      let attachErr;
      try { ({ error: attachErr } = await WbsServices.attachments.finalize(savedId, addList, removeIds)); }
      catch (error) { attachErr = error; }
      if (attachErr) {
        console.error('첨부파일 연결 오류:', attachErr);
        await Promise.all(addList.map(entry => attachmentSessions[type].discard(entry.object_key)));
        message = String(attachErr.message || '').includes('attachment_limit_exceeded')
          ? `첨부파일은 최대 ${model.ATTACH_MAX_COUNT}개까지만 저장할 수 있습니다. 게시글 내용만 저장되었습니다.`
          : '첨부파일 저장 중 오류가 발생했습니다. 게시글 내용만 저장되었습니다.';
        kind = 'err';
      }
    }
    connected = true; attachmentSessions[type].commit(pending);
    if (st.attachPending === pending) { st.attachPending = []; st.attachRemovedIds = new Set(); }
    if (!lives[type].isCurrent(lease)) return;
    st.selectedId = savedId; st.detail = row; st.mode = 'view';
    showToast(message, kind);
    const attachments = await postFetchAttachments(savedId);
    if (!lives[type].isCurrent(lease)) return;
    st.detailAttachments = attachments;
    updateShareLinkParams(projectId, savedId);
    requireAuth('p-' + type + '-view');
  } catch (error) {
    console.error('게시글 저장 오류:', error);
    if (lives[type].isCurrent(lease)) showToast('저장 중 오류가 발생했습니다.', 'err');
  } finally {
    pending.forEach(entry => { entry.committing = false; });
    if (st.saveTicket === ticket) st.saveTicket = null;
    if (!connected && !lives[type].isCurrent(lease)) await Promise.all(pending.map(entry => attachmentSessions[type].cancel(entry)));
  }
}

async function onClickPostDelete(type) {
  const lease = lives[type].begin('onClickPostDelete');
  if (blockIfInactive(`비활성 프로젝트는 읽기 전용이라 ${model.POST_BOARD_LABEL[type]}을(를) 삭제할 수 없습니다.`)) return;
  const st = model._post[type];
  const row = st.detail;
  if (!row) return;
  const ok = await confirmDialog(`'${row.title}'을(를) 삭제하시겠습니까? 첨부파일이 있으면 함께 삭제되며 복구할 수 없습니다.`, { title: model.POST_BOARD_LABEL[type] + ' 삭제', okLabel: '삭제', okClass: 'btn-delete' });
  if (!ok || !lives[type].isCurrent(lease)) return;
  const client = getSupabaseClient();
  if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
  try {
    const { error } = await WbsServices.posts.remove(row.id);
    if (!lives[type].isCurrent(lease)) return;
    if (error) throw error;
  } catch (e) {
    console.error('게시글 삭제 오류:', e);
    showToast('삭제 중 오류가 발생했습니다.', 'err');
    return;
  }
  showToast(`${model.POST_BOARD_LABEL[type]}을(를) 삭제했습니다.`, 'ok');
  backToPostList(type);
}
  return { postBuildQuery, onPostResetClick, postLoadList, renderPostPage, onPostSearchClick, onPostSortClick, selectPost, backToPostList, renderPostViewPage, renderPostFormPage, startPostEdit, onClickPostAdd, cancelPostForm, savePostForm, onClickPostDelete };
}
