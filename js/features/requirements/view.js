// COR-003 7단계: 화면 표시·입력·편집기 구현.
export function createRequirementsView({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, getSignal, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;
  const applyLinkItemParam = (...args) => getApi().applyLinkItemParam(...args);
  const buildReqWorkbook = (...args) => getApi().buildReqWorkbook(...args);
  const cancelReqForm = (...args) => getApi().cancelReqForm(...args);
  const esc = (...args) => getApi().esc(...args);
  const onClickReqDelete = (...args) => getApi().onClickReqDelete(...args);
  const reqBlankForm = (...args) => getApi().reqBlankForm(...args);
  const reqCategories = (...args) => getApi().reqCategories(...args);
  const reqFilteredList = (...args) => getApi().reqFilteredList(...args);
  const reqFindById = (...args) => getApi().reqFindById(...args);
  const reqLoadForProject = (...args) => getApi().reqLoadForProject(...args);
  const saveReqForm = (...args) => getApi().saveReqForm(...args);
  const startReqEdit = (...args) => getApi().startReqEdit(...args);
function reqHighlight(text, kw) {
  const raw = text || '';
  if (!kw) return esc(raw);
  const lowerRaw = raw.toLowerCase(); const lowerKw = kw.toLowerCase();
  let out = '', i = 0;
  while (i < raw.length) {
    const idx = lowerRaw.indexOf(lowerKw, i);
    if (idx === -1) { out += esc(raw.slice(i)); break; }
    out += esc(raw.slice(i, idx)) + '<mark>' + esc(raw.slice(idx, idx + kw.length)) + '</mark>';
    i = idx + kw.length;
  }
  return out;
}

async function renderReqPage() {
  const viewToken = lifetime.begin('renderReqPage');
  const treeEl = document.getElementById('reqTree');
  if (!treeEl) return; // 페이지가 아직 렌더링되지 않은 시점(초기 로드 순서) 방지
  if (!state.getSnapshot().project) {
    model._reqAll = []; model._reqRevision = null; model._reqLoadedProjectId = null; model._reqSelectedId = null; model._reqMode = 'view';
    renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
    return;
  }
  const projectId = state.getSnapshot().project.id;
  const isProjectChange = model._reqLoadedProjectId !== projectId;
  if (isProjectChange) {
    model._reqCategoryFilter = ''; model._reqKeyword = ''; model._reqSelectedId = null; model._reqMode = 'view'; model._reqOpenCats = new Set(); model._reqTableSortField = null; model._reqTableSortDir = 'asc';
  }
  treeEl.innerHTML = '<div class="req-tree-empty">불러오는 중…</div>';
  await reqLoadForProject(projectId);
  if (!lifetime.isCurrent(viewToken)) return;
  if (!state.getSnapshot().project || state.getSnapshot().project.id !== projectId) return; // 전환됨(DF-034 패턴 방지)
  model._reqLoadedProjectId = projectId;
  renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
  if (isProjectChange) await applyLinkItemParam('p-req', id => reqFindById(id), selectReqItem);
}

async function renderReqTablePage() {
  const viewToken = lifetime.begin('renderReqTablePage');
  const wrap = document.getElementById('reqTableWrap');
  if (!wrap) return;
  if (!state.getSnapshot().project) {
    model._reqAll = []; model._reqRevision = null; model._reqLoadedProjectId = null;
    renderReqCategoryOptions(); renderReqTable(); updateReqNavCount();
    return;
  }
  const projectId = state.getSnapshot().project.id;
  const isProjectChange = model._reqLoadedProjectId !== projectId;
  if (isProjectChange) {
    model._reqCategoryFilter = ''; model._reqKeyword = ''; model._reqSelectedId = null; model._reqMode = 'view'; model._reqOpenCats = new Set(); model._reqTableSortField = null; model._reqTableSortDir = 'asc';
  }
  wrap.innerHTML = '<div class="req-tree-empty">불러오는 중…</div>';
  await reqLoadForProject(projectId);
  if (!lifetime.isCurrent(viewToken)) return;
  if (!state.getSnapshot().project || state.getSnapshot().project.id !== projectId) return; // 전환됨(DF-034 패턴 방지)
  model._reqLoadedProjectId = projectId;
  renderReqCategoryOptions(); renderReqTable(); updateReqNavCount();
}

function updateReqNavCount() {
  const badge = document.getElementById('navCountReq');
  if (!badge) return;
  if (model._reqAll.length > 0) { badge.textContent = model._reqAll.length; badge.hidden = false; }
  else badge.hidden = true;
}

function renderReqCategoryOptions() {
  const cats = reqCategories();
  const current = model._reqCategoryFilter;
  const optionsHtml = '<option value="">전체 분류</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  ['reqFilterCategory', 'reqTableFilterCategory'].forEach(id => {
    const sel = document.getElementById(id);
    if (sel) sel.innerHTML = optionsHtml;
  });
  model._reqCategoryFilter = cats.includes(current) ? current : '';
  syncReqFilterInputs();
}

function syncReqFilterInputs() {
  const catSel = document.getElementById('reqFilterCategory'); if (catSel) catSel.value = model._reqCategoryFilter;
  const kwInput = document.getElementById('reqSearchKeyword'); if (kwInput) kwInput.value = model._reqKeyword;
  const catSel2 = document.getElementById('reqTableFilterCategory'); if (catSel2) catSel2.value = model._reqCategoryFilter;
  const kwInput2 = document.getElementById('reqTableSearchKeyword'); if (kwInput2) kwInput2.value = model._reqKeyword;
}

function renderReqCountSummary() {
  const text = (!state.getSnapshot().project || !model._reqAll.length) ? ''
    : (() => {
      const list = reqFilteredList();
      const filtered = !!(model._reqKeyword.trim() || model._reqCategoryFilter);
      return filtered ? `전체 ${model._reqAll.length}건 중 검색 결과 ${list.length}건` : `전체 ${model._reqAll.length}건`;
    })();
  ['reqCountSummary', 'reqTableCountSummary'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  });
}

function updateReqToolbarVisibility() {
  const empty = !model._reqAll.length;
  ['reqSearchCard', 'reqTableSearchCard', 'reqTreeTools',
    'reqBtnDownloadAll', 'reqBtnDownloadSearch', 'reqBtnDeleteAll', 'reqBtnAdd',
    'reqTableBtnDownloadAll', 'reqTableBtnDownloadSearch'
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.hidden = empty;
  });
  const layout = document.getElementById('reqLayout');
  if (layout) layout.classList.toggle('is-empty', empty);
}

function renderReqTree() {
  const treeEl = document.getElementById('reqTree');
  if (!treeEl) return;
  renderReqCountSummary();
  updateReqToolbarVisibility();
  if (!state.getSnapshot().project) { treeEl.innerHTML = '<div class="req-tree-empty">프로젝트를 먼저 선택해 주세요.</div>'; return; }
  if (!model._reqAll.length) {
    treeEl.innerHTML = '<div class="req-tree-empty">등록된 요구사항이 없습니다.<br>관리자 확인 후 엑셀로 업로드해 주세요.</div>';
    return;
  }
  const kw = model._reqKeyword.trim();
  const list = reqFilteredList();
  if (!list.length) { treeEl.innerHTML = '<div class="req-tree-empty">검색 결과가 없습니다.</div>'; return; }
  const forceOpen = !!(kw || model._reqCategoryFilter);
  const cats = reqCategories().filter(c => list.some(r => r.category === c));
  // 분류 내 정렬(2026-12-28 추가) — 기본은 업로드 순서(고유번호순), 가나다순 선택 시 명칭 기준 재정렬
  const sortMode = document.getElementById('reqSortOrder')?.value;
  treeEl.innerHTML = cats.map(cat => {
    const items = list.filter(r => r.category === cat);
    if (sortMode === 'title') items.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ko'));
    const open = forceOpen || model._reqOpenCats.has(cat);
    return `<div class="req-tree-group ${open ? 'open' : ''}" data-cat="${esc(cat)}">
      <button type="button" class="req-tree-group-hd" data-feature-action="toggleReqCategory" data-feature-node="true">
        <svg class="req-tree-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        <span class="req-tree-cat-name">${esc(cat)}</span>
        <span class="req-tree-cat-count">${items.length}</span>
      </button>
      <div class="req-tree-group-body">
        ${items.map(r => `<div class="req-tree-item ${r.id === model._reqSelectedId ? 'selected' : ''}" data-feature-action="selectReqItem" data-feature-args="[${r.id}]">
            <span class="req-tree-item-code">${reqHighlight(r.code, kw)}</span>
            <span class="req-tree-item-title">${reqHighlight(r.title, kw)}</span>
          </div>`).join('')}
      </div>
    </div>`;
  }).join('');
}

function toggleReqCategory(btn) {
  const group = btn.closest('.req-tree-group');
  const cat = group.dataset.cat;
  if (model._reqOpenCats.has(cat)) model._reqOpenCats.delete(cat); else model._reqOpenCats.add(cat);
  group.classList.toggle('open');
}

function toggleReqTreeAll(open) {
  model._reqOpenCats = open ? new Set(reqCategories()) : new Set();
  renderReqTree();
}

function toggleReqTreeHidden() {
  const layout = document.getElementById('reqLayout');
  layout.classList.toggle('tree-hidden');
}

function onReqSearchClick() {
  model._reqCategoryFilter = document.getElementById('reqFilterCategory').value;
  model._reqKeyword = document.getElementById('reqSearchKeyword').value;
  syncReqFilterInputs();
  renderReqTree();
}

function onReqTableSearchClick() {
  model._reqCategoryFilter = document.getElementById('reqTableFilterCategory').value;
  model._reqKeyword = document.getElementById('reqTableSearchKeyword').value;
  syncReqFilterInputs();
  renderReqTable();
}

function renderReqTable() {
  const wrap = document.getElementById('reqTableWrap');
  if (!wrap) return;
  renderReqCountSummary();
  updateReqToolbarVisibility();
  if (!state.getSnapshot().project) { wrap.innerHTML = '<div class="req-tree-empty">프로젝트를 먼저 선택해 주세요.</div>'; return; }
  if (!model._reqAll.length) {
    wrap.innerHTML = '<div class="req-tree-empty">등록된 요구사항이 없습니다.<br>관리자 확인 후 엑셀로 업로드해 주세요.</div>';
    return;
  }
  const list = reqFilteredList();
  if (!list.length) { wrap.innerHTML = '<div class="req-tree-empty">검색 결과가 없습니다.</div>'; return; }
  // 짧고 구조화된 열(고유번호·분류·명칭)만 정렬 가능 — 긴 서술형 열(정의·세부내용·수행방안 등)은 정렬 의미가 작아 제외(게시판 목록과 같은 기준, 2026-12-28)
  if (model._reqTableSortField) {
    const field = model._reqTableSortField; const dir = model._reqTableSortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => String(a[field] || '').localeCompare(String(b[field] || ''), 'ko') * dir);
  }
  const kw = model._reqKeyword.trim();
  // No·고유번호는 짧은 코드값이라 줄바꿈 없이(nowrap), 나머지는 내용에 맞춰 자연스럽게 줄바꿈(디자인 가이드 5.3.3 "자연 너비")
  // 정렬은 buildReqWorkbook()의 엑셀 서식과 동일 기준(No·고유번호 가운데, 나머지 왼쪽) — "표는 전 칸 가운데 정렬" 기본 규칙의 예외(2026-12-28 사용자 결정)
  const cols = [
    ['No', null, true, 'center', false], ['고유번호', 'code', true, 'center', true], ['요구사항 분류', 'category', false, 'left', true],
    ['요구사항 명칭', 'title', false, 'left', true], ['요구사항 정의', 'definition', false, 'left', false], ['세부내용', 'details', false, 'left', false],
    ['수행방안(개발방안)', 'approach', false, 'left', false], ['변경내역', 'change_note', false, 'left', false], ['변경근거(회의록 등)', 'change_basis', false, 'left', false]
  ];
  wrap.innerHTML = `
    <div class="data-grid-scroll">
      <table class="data-grid-table">
        <colgroup>${cols.map(() => '<col>').join('')}</colgroup>
        <thead><tr>${cols.map(([label, key, , align, sortable]) => {
          const activeSort = sortable && model._reqTableSortField === key;
          const sortCls = activeSort ? (model._reqTableSortDir === 'asc' ? ' sorted-asc' : ' sorted-desc') : '';
          const labelHtml = sortable
            ? `<span class="th-label sortable-th${sortCls}" data-feature-action="onReqTableSortClick" data-feature-args="[&quot;${key}&quot;]">${esc(label)}</span>`
            : esc(label);
          return `<th class="align-${align}">${labelHtml}<span class="data-grid-resize-handle" aria-hidden="true"></span></th>`;
        }).join('')}</tr></thead>
        <tbody>
          ${list.map((r, i) => `<tr>${cols.map(([, key, nowrap, align]) => {
            const cls = `align-${align}${nowrap ? ' nowrap' : ''}${key && !r[key] ? ' empty' : ''}`;
            const html = key ? (r[key] ? reqHighlight(r[key], kw) : '-') : String(i + 1);
            return `<td class="${cls}">${html}</td>`;
          }).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  applyReqGridColWidths(wrap.querySelector('table'));
  setupReqGridResize(wrap.querySelector('table'));
}

function onReqTableSortClick(field) {
  if (model._reqTableSortField === field) model._reqTableSortDir = model._reqTableSortDir === 'asc' ? 'desc' : 'asc';
  else { model._reqTableSortField = field; model._reqTableSortDir = 'asc'; }
  renderReqTable();
}

function applyReqGridColWidths(table) {
  if (!table || !Object.keys(model._reqGridColWidths).length) return;
  table.style.tableLayout = 'fixed';
  table.querySelectorAll('colgroup col').forEach((col, i) => {
    if (model._reqGridColWidths[i] != null) col.style.width = model._reqGridColWidths[i] + 'px';
  });
}

function setupReqGridResize(table) {
  if (!table) return;
  table.querySelectorAll('thead th').forEach((th, i) => {
    const handle = th.querySelector('.data-grid-resize-handle');
    if (handle) handle.addEventListener('mousedown', e => startReqGridResize(e, table, i), { signal: getSignal() });
  });
}

function startReqGridResize(e, table, colIndex) {
  stopResize();
  e.preventDefault();
  e.stopPropagation();
  const startX = e.clientX;
  if (!Object.keys(model._reqGridColWidths).length) {
    table.querySelectorAll('thead th').forEach((th, i) => { model._reqGridColWidths[i] = Math.round(th.getBoundingClientRect().width); });
    applyReqGridColWidths(table);
  }
  const col = table.querySelectorAll('colgroup col')[colIndex];
  const startWidth = model._reqGridColWidths[colIndex];
  const handle = e.currentTarget;
  handle.classList.add('resizing');
  const prevCursor = document.body.style.cursor;
  document.body.style.cursor = 'col-resize';
  function onMove(ev) {
    const newWidth = Math.max(80, Math.round(startWidth + (ev.clientX - startX)));
    model._reqGridColWidths[colIndex] = newWidth;
    col.style.width = newWidth + 'px';
  }
  function onUp() {
    setResizeStop(null);
    handle.classList.remove('resizing');
    document.body.style.cursor = prevCursor;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }
  setResizeStop(onUp);
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

function selectReqItem(id) {
  model._reqSelectedId = id; model._reqMode = 'view';
  renderReqTree();
  renderReqDetail();
}

function renderReqDetail() {
  const el = document.getElementById('reqDetail');
  if (!el) return;
  if (!state.getSnapshot().project) { el.innerHTML = '<div class="req-detail-empty">프로젝트를 먼저 선택해 주세요.</div>'; return; }
  if (model._reqMode === 'add') { renderReqDetailForm(null); return; }
  const row = model._reqSelectedId != null ? reqFindById(model._reqSelectedId) : null;
  if (!row) {
    el.innerHTML = `<div class="req-detail-empty">${model._reqAll.length ? '왼쪽 목록에서 요구사항을 선택해 주세요.' : '등록된 요구사항이 없습니다.'}</div>`;
    return;
  }
  if (model._reqMode === 'edit') { renderReqDetailForm(row); return; }
  const kw = model._reqKeyword.trim();
  const fieldRows = [
    ['요구사항 정의', 'definition'], ['세부내용', 'details'], ['수행방안', 'approach'],
    ['변경내역', 'change_note'], ['변경근거', 'change_basis']
  ];
  el.innerHTML = `
    <div class="req-detail-head">
      <div class="req-detail-head-info">
        <div class="req-detail-code-row">
          <span class="req-detail-code">${reqHighlight(row.code, kw)}</span>
          <span class="badge-tag">${esc(row.category)}</span>
          ${row.is_extra ? '<span class="badge-success">추가</span>' : ''}
        </div>
        <h2 class="req-detail-title">${reqHighlight(row.title, kw)}</h2>
      </div>
      <div class="req-detail-actions">
        <button class="btn btn-secondary btn-row admin-only" type="button" data-feature-action="startReqEdit" data-feature-args="[${row.id}]" data-feature-auth="요구사항 수정은 관리자 확인 후 이용할 수 있습니다.">수정</button>
        <button class="btn btn-delete btn-row admin-only" type="button" data-feature-action="onClickReqDelete" data-feature-args="[${row.id}]" data-feature-auth="요구사항 삭제는 관리자 확인 후 이용할 수 있습니다.">삭제</button>
      </div>
    </div>
    <div class="req-field-list">
      ${fieldRows.map(([label, key]) => `
        <div class="req-field">
          <span class="req-field-label">${label}</span>
          <span class="req-field-value ${row[key] ? '' : 'empty'}">${row[key] ? reqHighlight(row[key], kw) : '내용 없음'}</span>
        </div>`).join('')}
    </div>`;
}

function reqReadForm() {
  return {
    code: document.getElementById('reqFormCode').value.trim(),
    category: document.getElementById('reqFormCategory').value.trim(),
    title: document.getElementById('reqFormTitle').value.trim(),
    definition: document.getElementById('reqFormDefinition').value.trim(),
    details: document.getElementById('reqFormDetails').value.trim(),
    approach: document.getElementById('reqFormApproach').value.trim(),
    change_note: document.getElementById('reqFormChangeNote').value.trim(),
    change_basis: document.getElementById('reqFormChangeBasis').value.trim()
  };
}

function reqFormIsDirty(row) {
  const base = row || reqBlankForm();
  const cur = reqReadForm();
  return ['code', 'category', 'title', 'definition', 'details', 'approach', 'change_note', 'change_basis']
    .some(k => (cur[k] || '') !== (base[k] || ''));
}

function renderReqDetailForm(row) {
  const el = document.getElementById('reqDetail');
  const isAdd = !row;
  const isExtra = isAdd ? true : row.is_extra;
  const codeLocked = !isAdd && !isExtra;
  const v = isAdd ? reqBlankForm() : row;
  el.innerHTML = `
    <div class="req-field-list form-table">
      <div class="req-field form-row">
        <label class="form-row-label" for="reqFormCode">고유번호</label>
        <div class="form-row-value">
          <input class="form-control form-control-short" id="reqFormCode" value="${esc(v.code)}" ${codeLocked ? 'readonly' : ''} placeholder="EXR-001">
          ${codeLocked ? '<span class="form-hint">원본 요구사항의 고유번호는 바꿀 수 없습니다.</span>' : ''}
        </div>
      </div>
      <div class="req-field form-row">
        <label class="form-row-label" for="reqFormCategory">분류</label>
        <div class="form-row-value">
          <input class="form-control" id="reqFormCategory" value="${esc(v.category)}" ${isAdd ? 'readonly' : ''} placeholder="요구사항 분류">
          ${isAdd ? '<span class="form-hint">새 요구사항의 분류는 \'추가 요구사항\'으로 고정됩니다.</span>' : ''}
        </div>
      </div>
      <div class="req-field form-row"><label class="form-row-label" for="reqFormTitle">요구사항 명칭</label><div class="form-row-value"><input class="form-control" id="reqFormTitle" value="${esc(v.title)}" placeholder="요구사항 명칭을 입력하세요"></div></div>
      <div class="req-field form-row"><label class="form-row-label" for="reqFormDefinition">요구사항 정의</label><div class="form-row-value"><textarea class="form-control" id="reqFormDefinition">${esc(v.definition)}</textarea></div></div>
      <div class="req-field form-row"><label class="form-row-label" for="reqFormDetails">세부내용</label><div class="form-row-value"><textarea class="form-control" id="reqFormDetails">${esc(v.details)}</textarea></div></div>
      <div class="req-field form-row"><label class="form-row-label" for="reqFormApproach">수행방안</label><div class="form-row-value"><textarea class="form-control" id="reqFormApproach">${esc(v.approach)}</textarea></div></div>
      <div class="req-field form-row"><label class="form-row-label" for="reqFormChangeNote">변경내역</label><div class="form-row-value"><textarea class="form-control" id="reqFormChangeNote">${esc(v.change_note)}</textarea></div></div>
      <div class="req-field form-row"><label class="form-row-label" for="reqFormChangeBasis">변경근거</label><div class="form-row-value"><textarea class="form-control" id="reqFormChangeBasis">${esc(v.change_basis)}</textarea></div></div>
    </div>
    <div class="req-edit-actions">
      <button class="btn btn-critical-primary" type="button" data-feature-action="saveReqForm" data-feature-args="[${isAdd ? 'null' : row.id}]">저장</button>
      <button class="btn btn-secondary" type="button" data-feature-action="cancelReqForm">취소</button>
    </div>`;
  lifetime.later(() => document.getElementById('reqFormTitle')?.focus(), 30);
}
  return { reqHighlight, renderReqPage, renderReqTablePage, updateReqNavCount, renderReqCategoryOptions, syncReqFilterInputs, renderReqCountSummary, updateReqToolbarVisibility, renderReqTree, toggleReqCategory, toggleReqTreeAll, toggleReqTreeHidden, onReqSearchClick, onReqTableSearchClick, renderReqTable, onReqTableSortClick, applyReqGridColWidths, setupReqGridResize, startReqGridResize, selectReqItem, renderReqDetail, reqReadForm, reqFormIsDirty, renderReqDetailForm };
}
