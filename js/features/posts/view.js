// COR-003 7단계: 화면 표시·입력·편집기 구현.
export function createPostsView({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;
  const backToPostList = (...args) => getApi().backToPostList(...args);
  const cancelPostForm = (...args) => getApi().cancelPostForm(...args);
  const esc = (...args) => getApi().esc(...args);
  const fmt = (...args) => getApi().fmt(...args);
  const fmtSavedAt = (...args) => getApi().fmtSavedAt(...args);
  const listOffset = (...args) => getApi().listOffset(...args);
  const onClickPostDelete = (...args) => getApi().onClickPostDelete(...args);
  const postBodyIsEmpty = (...args) => getApi().postBodyIsEmpty(...args);
  const postCap = (...args) => getApi().postCap(...args);
  const printPage = (...args) => getApi().printPage(...args);
  const renderListControls = (...args) => getApi().renderListControls(...args);
  const renderPostAttachEditor = (...args) => getApi().renderPostAttachEditor(...args);
  const renderPostAttachViewList = (...args) => getApi().renderPostAttachViewList(...args);
  const renderPostPage = (...args) => getApi().renderPostPage(...args);
  const savePostForm = (...args) => getApi().savePostForm(...args);
  const selectPost = (...args) => getApi().selectPost(...args);
  const startPostEdit = (...args) => getApi().startPostEdit(...args);
  const pauseEditor = editor => { if (editor) { editor.blur(); editor.enable(false); } };
function postEl(type, suffix) { return document.getElementById('post' + postCap(type) + suffix); }

function postFilterOpts(type) {
  const st = model._post[type];
  return {
    keyword: (postEl(type, 'SearchKeyword')?.value || '').trim(),
    keywordField: postEl(type, 'SearchField')?.value || 'all',
    dateFrom: postEl(type, 'DateFrom')?.value || '',
    dateTo: postEl(type, 'DateTo')?.value || '',
    sortField: st.sortField, sortDir: st.sortDir
  };
}

function postResetFilterFields(type) {
  const kwEl = postEl(type, 'SearchKeyword'); if (kwEl) kwEl.value = '';
  const fieldEl = postEl(type, 'SearchField'); if (fieldEl) fieldEl.value = 'all';
  const fromEl = postEl(type, 'DateFrom'); if (fromEl) fromEl.value = '';
  const toEl = postEl(type, 'DateTo'); if (toEl) toEl.value = '';
  const group = postEl(type, 'QuickRange');
  if (group) group.querySelectorAll('.btn-quick-range').forEach(b => b.classList.remove('active'));
}

function onPostQuickRange(type, key) {
  const to = new Date(); const from = new Date(to);
  if (key === 'day') from.setDate(from.getDate() - 1);
  else if (key === 'week') from.setDate(from.getDate() - 7);
  else if (key === 'month') from.setMonth(from.getMonth() - 1);
  else if (key === '3month') from.setMonth(from.getMonth() - 3);
  else if (key === '6month') from.setMonth(from.getMonth() - 6);
  else if (key === 'year') from.setFullYear(from.getFullYear() - 1);
  const fromEl = postEl(type, 'DateFrom'); if (fromEl) fromEl.value = fmt(from);
  const toEl = postEl(type, 'DateTo'); if (toEl) toEl.value = fmt(to);
  const group = postEl(type, 'QuickRange');
  if (group) group.querySelectorAll('.btn-quick-range').forEach(b => b.classList.toggle('active', b.dataset.range === key));
}

function postRenderSortIndicators(type) {
  const st = model._post[type];
  model.POST_SORTABLE_FIELDS.forEach(field => {
    const th = postEl(type, 'Sort-' + field);
    if (!th) return;
    const active = st.sortField === field;
    th.classList.toggle('sorted-asc', active && st.sortDir === 'asc');
    th.classList.toggle('sorted-desc', active && st.sortDir === 'desc');
    th.setAttribute('aria-sort', active ? (st.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
  });
}

function renderPostList(type, loading) {
  const st = model._post[type];
  const tbody = postEl(type, 'TableBody');
  postRenderSortIndicators(type);
  if (!state.getSnapshot().project) {
    tbody.innerHTML = '<tr><td colspan="5" class="table-empty">프로젝트를 먼저 선택해 주세요.</td></tr>';
    return;
  }
  if (loading) {
    tbody.innerHTML = '<tr><td colspan="5" class="table-empty">불러오는 중…</td></tr>';
    return;
  }
  if (st.err) {
    tbody.innerHTML = '<tr><td colspan="5" class="table-empty">목록을 불러오지 못했습니다. 다시 시도해 주세요.</td></tr>';
    return;
  }
  const keyword = (postEl(type, 'SearchKeyword')?.value || '').trim();
  renderListControls('post-' + type, tbody.closest('.table-wrap'), st.total, () => renderPostPage(type));
  if (st.rows.length === 0) {
    const emptyMsg = keyword ? '검색 결과가 없습니다. 검색어를 확인해 주세요.'
      : ('등록된 ' + model.POST_BOARD_LABEL[type] + '이(가) 없습니다.' + (state.getSnapshot().authed ? ' 작성 버튼을 눌러 등록해 주세요.' : ' 관리자 확인 후 등록할 수 있습니다.'));
    tbody.innerHTML = `<tr><td colspan="5" class="table-empty">${emptyMsg}</td></tr>`;
    return;
  }
  const offset = listOffset('post-' + type);
  tbody.innerHTML = st.rows.map((r, i) => `
    <tr>
      <td>${st.total - offset - i}</td>
      <td class="post-title-cell" data-feature-action="selectPost" data-feature-args="[&quot;${type}&quot;, ${r.id}]">${esc(r.title)}</td>
      <td>${r.attach_count ? r.attach_count : '-'}</td>
      <td>${fmtSavedAt(r.created_at)}</td>
      <td>${r.views}</td>
    </tr>`).join('');
}

function postEnsureEditor(type) {
  const st = model._post[type];
  if (st.editor) return st.editor;
  const el = postEl(type, 'FormBody');
  if (!el || !window.Quill) return null;
  st.editor = new window.Quill(el, {
    theme: 'snow',
    placeholder: '내용을 입력해 주세요',
    modules: {
      toolbar: [
        [{ header: [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ color: [] }, { background: [] }],
        [{ list: 'ordered' }, { list: 'bullet' }],
        [{ align: [] }],
        ['link', 'clean']
      ]
    }
  });
  return st.editor;
}

function postEnsureViewEditor(type) {
  const st = model._post[type];
  if (st.viewEditor) return st.viewEditor;
  const el = postEl(type, 'ViewBody');
  if (!el || !window.Quill) return null;
  st.viewEditor = new window.Quill(el, { theme: 'snow', readOnly: true, modules: { toolbar: false } });
  return st.viewEditor;
}

function renderPostView(type, row) {
  const st = model._post[type];
  pauseEditor(st.viewEditor);
  st.viewEditor = null; // 이전 화면의 window.Quill 인스턴스는 DOM과 함께 버려지므로 새로 만든다
  const box = postEl(type, 'DetailBody');
  const bodyEmpty = postBodyIsEmpty(row.body_delta);
  box.innerHTML = `
    <div class="post-detail-kv">
      <div class="post-detail-kv-row">
        <div class="kv-label">제목</div>
        <div class="kv-value">${esc(row.title)}</div>
      </div>
      <div class="post-detail-kv-row">
        <div class="kv-label">등록일</div>
        <div class="kv-value">${fmtSavedAt(row.created_at)}</div>
      </div>
      <div class="post-detail-kv-row">
        <div class="kv-label">조회수</div>
        <div class="kv-value">${row.views}</div>
      </div>
    </div>
    <div class="post-detail-body">
      <div class="post-view-body-box">
        ${bodyEmpty ? '<div class="post-view-body-empty">본문의 내용 없음</div>' : `<div class="post-view-body" id="post${postCap(type)}ViewBody"></div>`}
      </div>
      <div class="post-attach-section">
        ${renderPostAttachViewList(type)}
      </div>
    </div>
    <div class="post-detail-actions">
      <button class="btn btn-secondary" type="button" data-feature-action="backToPostList" data-feature-args="[&quot;${type}&quot;]">목록</button>
      <div class="post-detail-actions-right">
        <button class="btn btn-secondary" type="button" data-feature-action="printPage" data-feature-args="[false]">인쇄</button>
        <button class="btn btn-secondary admin-only" type="button" data-feature-action="startPostEdit" data-feature-args="[&quot;${type}&quot;]" data-feature-auth="${model.POST_BOARD_LABEL[type]} 수정은 관리자 확인 후 이용할 수 있습니다.">수정</button>
        <button class="btn btn-delete admin-only" type="button" data-feature-action="onClickPostDelete" data-feature-args="[&quot;${type}&quot;]" data-feature-auth="${model.POST_BOARD_LABEL[type]} 삭제는 관리자 확인 후 이용할 수 있습니다.">삭제</button>
      </div>
    </div>`;
  if (!bodyEmpty) {
    const editor = postEnsureViewEditor(type);
    if (editor) editor.setContents(row.body_delta);
  }
}

function renderPostForm(type, row) {
  const st = model._post[type];
  pauseEditor(st.editor);
  st.editor = null; // 이전 화면의 window.Quill 인스턴스는 DOM과 함께 버려지므로 새로 만든다
  const box = postEl(type, 'FormPanel');
  const isAdd = !row;
  const crumb = postEl(type, 'FormCrumb'); if (crumb) crumb.textContent = isAdd ? '작성' : '수정';
  box.innerHTML = `
    <h2 class="post-detail-title">${isAdd ? (model.POST_BOARD_LABEL[type] + ' 작성') : (model.POST_BOARD_LABEL[type] + ' 수정')}</h2>
    <div class="form-table">
    <div class="post-form-field form-row">
      <label class="post-form-label form-row-label" for="post${postCap(type)}FormTitle">제목<span class="required">*</span></label>
      <div class="form-row-value"><input class="form-control" id="post${postCap(type)}FormTitle" value="${esc(isAdd ? '' : row.title)}" placeholder="제목을 입력하세요"></div>
    </div>
    <div class="post-form-field form-row">
      <span class="form-row-label" id="post${postCap(type)}BodyLabel">내용</span>
      <div class="form-row-value">
        <div class="post-edit-body-editor" id="post${postCap(type)}FormBody" aria-labelledby="post${postCap(type)}BodyLabel"></div>
      </div>
    </div>
    <div class="form-row">
      <span class="form-row-label" id="post${postCap(type)}AttachLabel">첨부파일</span>
      <div class="form-row-value" id="post${postCap(type)}AttachBox" role="group" aria-labelledby="post${postCap(type)}AttachLabel"></div>
    </div>
    </div>
    <div class="post-edit-actions">
      <button class="btn btn-secondary" type="button" data-feature-action="cancelPostForm" data-feature-args="[&quot;${type}&quot;]">취소</button>
      <button class="btn btn-critical-primary" type="button" data-feature-action="savePostForm" data-feature-args="[&quot;${type}&quot;, ${isAdd ? 'null' : row.id}]">저장</button>
    </div>`;
  const editor = postEnsureEditor(type);
  if (editor) editor.setContents(row && row.body_delta && row.body_delta.ops ? row.body_delta : { ops: [{ insert: '\n' }] });
  renderPostAttachEditor(type);
  lives[type].later(() => postEl(type, 'FormTitle')?.focus(), 30);
}

function postFormIsDirty(type, row) {
  const st = model._post[type];
  if (st.attachPending.length > 0 || st.attachRemovedIds.size > 0) return true;
  const baseTitle = row ? row.title : '';
  const curTitle = (postEl(type, 'FormTitle')?.value || '').trim();
  if (curTitle !== (baseTitle || '').trim()) return true;
  const editor = st.editor;
  const baseText = (row ? (row.body_text || '') : '').trim();
  const curText = editor ? editor.getText().trim() : '';
  return curText !== baseText;
}
  return { postEl, postFilterOpts, postResetFilterFields, onPostQuickRange, postRenderSortIndicators, renderPostList, postEnsureEditor, postEnsureViewEditor, renderPostView, renderPostForm, postFormIsDirty };
}
