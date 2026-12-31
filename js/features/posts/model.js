// COR-003 7단계: 게시판의 기능별 공유 상태.
function postBlankState() {
  return {
    rows: [], total: 0, loadedProjectId: null, selectedId: null, mode: 'list', detail: null, err: false, token: 0, editor: null, viewEditor: null,
    detailAttachments: [], attachExisting: [], attachRemovedIds: new Set(), attachPending: [],
    sortField: 'created_at', sortDir: 'desc'
  };
}
export function createPostsState({ domain, services }) {
  return {
    POST_BOARD_LABEL: { weekly: '주간보고서', minutes: '회의록' },
    ATTACH_BUCKET: services.attachments.ATTACH_BUCKET,
    ATTACH_MAX_BYTES: 20 * 1024 * 1024,
    ATTACH_MAX_COUNT: 10,
    ATTACH_ALLOWED_EXT: domain.validation.ATTACH_ALLOWED_EXT,
    _post: { weekly: postBlankState(), minutes: postBlankState() },
    POST_SORTABLE_FIELDS: services.posts.POST_SORTABLE_FIELDS
  };
}
// COR-003 7단계: 공유 데이터·조회 보조 구현.
export function createPostsModel({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;

function postCap(type) { return type === 'weekly' ? 'Weekly' : 'Minutes'; }

function postEscapeOrFilter(s) { return WbsDomain.validation.postEscapeOrFilter(s); }

function attachExt(name) { return WbsDomain.validation.attachExt(name); }

function attachIsAllowed(file) { return WbsDomain.validation.attachIsAllowed(file); }

function formatBytes(n) { return WbsDomain.validation.formatBytes(n); }

function postBodyIsEmpty(delta) { return WbsDomain.validation.postBodyIsEmpty(delta); }
  return { postCap, postEscapeOrFilter, attachExt, attachIsAllowed, formatBytes, postBodyIsEmpty, postBlankState };
}
