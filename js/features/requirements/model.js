// COR-003 7단계: 요구사항의 기능별 공유 상태.
export function createRequirementsState({ domain, services }) {
  return {
    REQ_HEADER: domain.requirements.REQ_HEADER,
    REQ_COL_WIDTHS: [3.625, 8.75, 17.5, 26, 30, 60.625, 60.625, 50.625, 30],
    REQ_CATEGORY_EXTRA: domain.requirements.REQ_CATEGORY_EXTRA,
    _reqAll: [],
    _reqRevision: null,
    _reqLoadedProjectId: null,
    _reqLoadToken: 0,
    _reqCategoryFilter: '',
    _reqKeyword: '',
    _reqSelectedId: null,
    _reqMode: 'view',
    _reqOpenCats: new Set(),
    _reqPendingUpload: null,
    _reqTableSortField: null,
    _reqTableSortDir: 'asc',
    _reqGridColWidths: {}
  };
}
// COR-003 7단계: 공유 데이터·조회 보조 구현.
export function createRequirementsModel({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;

function reqRowFromDb(row) { return WbsServices.requirements.reqRowFromDb(row); }

function reqFindById(id) { return model._reqAll.find(r => r.id === id); }

function reqSafeFileName(name) { return WbsDomain.requirements.reqSafeFileName(name); }

function reqCategories() {
  const seen = []; const set = new Set();
  model._reqAll.slice().sort((a, b) => a.sort_order - b.sort_order).forEach(r => {
    if (!set.has(r.category)) { set.add(r.category); seen.push(r.category); }
  });
  return seen;
}

function reqMatchesKeyword(r, kw) { return WbsDomain.requirements.reqMatchesKeyword(r, kw); }

function reqFilteredList() {
  const kw = model._reqKeyword.trim();
  return model._reqAll.filter(r => (!model._reqCategoryFilter || r.category === model._reqCategoryFilter) && reqMatchesKeyword(r, kw));
}

function reqNextExrCode() { return WbsDomain.requirements.reqNextExrCode(model._reqAll); }

function reqBlankForm() { return WbsDomain.requirements.reqBlankForm(model._reqAll); }

function parseReqWorkbookRows(wb) { return WbsDomain.requirements.parseReqWorkbookRows(wb, window.XLSX.utils.sheet_to_json); }

function validateReqUploadRows(rows) { return WbsDomain.requirements.validateReqUploadRows(rows); }
  return { reqRowFromDb, reqFindById, reqSafeFileName, reqCategories, reqMatchesKeyword, reqFilteredList, reqNextExrCode, reqBlankForm, parseReqWorkbookRows, validateReqUploadRows };
}
