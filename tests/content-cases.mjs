// COR-003 7단계: 요구사항/게시판 상태·엑셀 포트·첨부 소유권 계약.
import * as requirements from '../js/domain/requirements.js';
import * as validation from '../js/domain/validation.js';
import { createAppState } from '../js/core/app-state.js';
import { createFeatureLifetime } from '../js/core/feature-lifetime.js';
import { bindFeatureEvents } from '../js/ui/feature-dom.js';
import { createRequirementsState, createRequirementsModel } from '../js/features/requirements/model.js';
import { createRequirementsWorkbook } from '../js/features/requirements/workbook.js';
import { createPostsState, createPostsModel } from '../js/features/posts/model.js';
import { createAttachmentSession } from '../js/features/posts/attachment-session.js';

const cases = [], domain = { requirements, validation };
function add(group, item, run, expected = true) {
  const id = `TC-${group}-${String(cases.filter(c => c.group === group).length + 1).padStart(3, '0')}`;
  cases.push({ id, group, item, run, exp: JSON.stringify(expected) });
}
function req(rows = []) {
  const model = createRequirementsState({ domain }); model._reqAll = rows;
  const api = createRequirementsModel({ model, domain, services: {}, window: {} }); return { model, api };
}
function posts() {
  const services = { attachments: { ATTACH_BUCKET: '가상 버킷' }, posts: { POST_SORTABLE_FIELDS: ['title', 'created_at', 'views'] } };
  const model = createPostsState({ domain, services }); return { model, api: createPostsModel({ model, domain, services }) };
}
add('U20', '요구사항 상태의 검색·교체·열 너비 기본값', () => { const f = req(); return f.model._reqAll.length === 0 && f.model._reqPendingUpload === null && f.model._reqTableSortDir === 'asc' && Object.keys(f.model._reqGridColWidths).length === 0; });
add('U20', '별도 요구사항 상태는 행·펼침·열 너비를 공유하지 않음', () => { const a = req(), b = req(); a.model._reqAll.push({ id: 1 }); a.model._reqOpenCats.add('가상'); a.model._reqGridColWidths[0] = 120; return b.model._reqAll.length === 0 && b.model._reqOpenCats.size === 0 && !b.model._reqGridColWidths[0]; });
add('U20', '행 ID는 해당 기능 상태에서 찾음', () => { const f = req([{ id: 401, title: '가상' }]); return f.api.reqFindById(401).title === '가상' && !f.api.reqFindById('401'); });
add('U20', '분류는 정렬순 최초 등장이고 원본 순서는 보존', () => { const rows = [{ category: '나', sort_order: 2 }, { category: '가', sort_order: 1 }, { category: '가', sort_order: 3 }], f = req(rows); return JSON.stringify(f.api.reqCategories()) === '["가","나"]' && rows[0].category === '나'; });
add('U20', '분류·내용 통합검색은 교집합이며 원본을 바꾸지 않음', () => { const f = req([{ id: 1, code: 'REQ-001', category: '기능', title: '가상', details: 'Needle' }, { id: 2, category: '품질', title: 'needle' }]); f.model._reqKeyword = 'NEEDLE'; f.model._reqCategoryFilter = '기능'; return f.api.reqFilteredList().map(r => r.id).join() === '1' && f.model._reqAll.length === 2; });
add('U20', 'EXR 다음 번호는 현재 기능 목록에만 의존', () => req([{ code: 'exr-009' }]).api.reqNextExrCode() === 'EXR-010' && req().api.reqNextExrCode() === 'EXR-001');
add('U20', '추가 폼 분류와 제안 번호는 기존 업무 규칙 유지', () => { const f = req([{ code: 'EXR-002' }]), form = f.api.reqBlankForm(); return form.category === requirements.REQ_CATEGORY_EXTRA && form.code === 'EXR-003'; });
add('U20', '엑셀 파서는 주입한 SheetJS 옵션을 전달', () => { const f = req(); let seen; const api = createRequirementsModel({ model: f.model, domain, services: {}, window: { XLSX: { utils: { sheet_to_json: (sheet, options) => { seen = options; return []; } } } } }); api.parseReqWorkbookRows({ SheetNames: ['가상'], Sheets: { 가상: {} } }); return seen.header === 1 && seen.raw === false && seen.defval === ''; });
add('U20', '요구사항 헤더/중복 검증은 순수 업무 모듈 재사용', () => { const f = req(), rows = [requirements.REQ_HEADER, [1, 'EXR-001', '추가 요구사항', '가상'], [2, 'exr-001', '추가 요구사항', '가상2']]; return f.api.validateReqUploadRows(rows).errors.some(e => e.col === '고유번호'); });
add('U20', '요구사항 다운로드 파일명의 금지 문자는 제거', () => !/[\\/:*?"<>|]/.test(req().api.reqSafeFileName('가상/파일:*?"<>|')));
add('U20', '주간보고서와 회의록 상태는 행·선택·첨부를 공유하지 않음', () => { const f = posts(), a = f.model._post.weekly, b = f.model._post.minutes; a.rows.push({ id: 1 }); a.attachPending.push({}); a.attachRemovedIds.add(601); return b.rows.length === 0 && b.attachPending.length === 0 && b.attachRemovedIds.size === 0; });
add('U20', '게시판 새 상태를 만들 때마다 독립 컬렉션 생성', () => { const f = posts(), a = f.api.postBlankState(), b = f.api.postBlankState(); a.attachExisting.push({ id: 1 }); return b.attachExisting.length === 0 && a.attachRemovedIds !== b.attachRemovedIds; });
add('U20', '게시판 DOM 접두어는 유형별로 구분', () => { const f = posts(); return f.api.postCap('weekly') === 'Weekly' && f.api.postCap('minutes') === 'Minutes'; });
add('U20', '게시판 빈 본문 판정은 Delta 업무 규칙 유지', () => { const f = posts(); return f.api.postBodyIsEmpty({ ops: [{ insert: '\n' }] }) && !f.api.postBodyIsEmpty({ ops: [{ insert: '가상\n' }] }); });
add('U20', '첨부 개수·용량·확장자 설정은 기존 값 유지', () => { const f = posts(); return f.model.ATTACH_MAX_COUNT === 10 && f.model.ATTACH_MAX_BYTES === 20 * 1024 * 1024 && f.api.attachIsAllowed({ name: '가상.PDF' }) && !f.api.attachIsAllowed({ name: '가상.exe' }); });
add('U20', '인증 대기 작업은 정상 로그인 뒤에도 문맥 유지', () => { const state = createAppState(); state.setProject({ id: 101 }); const life = createFeatureLifetime({ state, scope: 'auth-test' }), token = life.begin('authorize', { auth: false }); state.setValue('authed', true); return life.isCurrent(token); });
add('U20', '인증 대기 중 프로젝트가 바뀌면 이전 작업 폐기', () => { const state = createAppState(); state.setProject({ id: 101 }); const life = createFeatureLifetime({ state, scope: 'auth-test' }), token = life.begin('authorize', { auth: false }); state.setProject({ id: 102 }); return !life.isCurrent(token); });
add('U20', 'feature 이벤트는 인증 포트 승인 뒤 지정 인자 실행', () => { const root = new EventTarget(); let run, called = 0, arg, message; const node = { tagName: 'BUTTON', dataset: { featureAction: 'edit', featureArgs: '[401]', featureAuth: '가상 인증 안내' }, closest: () => node, hasAttribute: () => false }; root.contains = n => n === node; bindFeatureEvents({ roots: [root], handlers: { edit: id => { called++; arg = id; } }, signal: new AbortController().signal, attribute: 'feature', authorize: (callback, text) => { run = callback; message = text; } }); const e = new Event('click'); Object.defineProperty(e, 'target', { value: node }); root.dispatchEvent(e); const before = called; run(); return before === 0 && called === 1 && arg === 401 && message === '가상 인증 안내'; });

class Sheet {
  constructor() { this.rows = new Map(); this.cells = new Map(); }
  getCell(address) { if (!this.cells.has(address)) this.cells.set(address, {}); return this.cells.get(address); }
  getRow(index) { if (!this.rows.has(index)) this.rows.set(index, { cells: new Map(), getCell(n) { if (!this.cells.has(n)) this.cells.set(n, {}); return this.cells.get(n); } }); return this.rows.get(index); }
  mergeCells(range) { this.merged = range; }
}
async function workbook() {
  let sheet, options, title;
  class Workbook { addWorksheet(name, opts) { title = name; options = opts; sheet = new Sheet(); return sheet; } }
  const f = req(), api = createRequirementsWorkbook({ model: f.model, window: { ExcelJS: { Workbook } }, state: { getSnapshot: () => ({ project: { name: '[TEST] 가상' } }) }, services: {}, domain, getApi: () => f.api });
  await api.buildReqWorkbook([{ code: 'REQ-001', category: '기능', title: '가상', definition: '', details: '', approach: '', change_note: '', change_basis: '' }]); return { sheet, options, title };
}
add('U20', '요구사항 엑셀의 시트·제목·고정 행·9열 서식 보존', async () => { const { sheet, options, title } = await workbook(); return title === '요구사항 명세서' && options.views[0].ySplit === 2 && sheet.columns.length === 9 && sheet.merged === 'A1:I1' && sheet.getCell('A1').font.size === 30 && sheet.getRow(1).height === 83.25; });
add('U20', '요구사항 엑셀 헤더·No·데이터 열 순서와 정렬 보존', async () => { const { sheet } = await workbook(); return sheet.getRow(2).getCell(2).value === requirements.REQ_HEADER[1] && sheet.getRow(3).getCell(1).value === 1 && sheet.getRow(3).getCell(4).value === '가상' && sheet.getRow(3).getCell(1).alignment.horizontal === 'center' && sheet.getRow(3).getCell(4).alignment.horizontal === 'left'; });

function attachmentFixture() {
  const entries = new Set(), calls = []; let mode = '';
  const session = createAttachmentSession({ contains: entry => entries.has(entry), removeKeys: async keys => { calls.push(keys); if (mode === 'throw') throw Error('가상 삭제 실패'); return { error: mode === 'value' ? { message: '가상 오류' } : null }; } });
  function entry(key = null) { const value = { object_key: key, status: 'uploading' }; entries.add(value); return value; }
  return { session, entries, calls, entry, setMode: value => { mode = value; } };
}
add('U21', '소유한 업로드 완료는 해당 임시 항목에만 연결', async () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); return await f.session.complete(e, t, '101/가상.pdf') && e.status === 'done' && e.object_key === '101/가상.pdf' && f.calls.length === 0; });
add('U21', '제거된 항목의 늦은 업로드 키는 즉시 정리', async () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); f.entries.delete(e); return !(await f.session.complete(e, t, '101/늦은.pdf')) && f.calls[0][0] === '101/늦은.pdf'; });
add('U21', '재시도 이전 요청의 완료는 현재 항목을 덮지 않음', async () => { const f = attachmentFixture(), e = f.entry(), old = f.session.begin(e), next = f.session.begin(e); await f.session.complete(e, next, '101/새.pdf'); await f.session.complete(e, old, '101/이전.pdf'); return e.object_key === '101/새.pdf' && f.calls[0][0] === '101/이전.pdf'; });
add('U21', '현재 업로드 오류는 재시도 가능한 상태로 표시', () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); return f.session.fail(e, t, Error('가상 실패')) && e.status === 'error' && e.error === '가상 실패'; });
add('U21', '제거 뒤 늦은 오류는 상태를 바꾸지 않음', () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); f.entries.delete(e); return !f.session.fail(e, t, Error('늦은 실패')) && e.status === 'uploading'; });
add('U21', '완료된 임시 파일 취소는 자기 키만 삭제', async () => { const f = attachmentFixture(), e = f.entry('101/가상.pdf'); f.session.begin(e); await f.session.cancel(e); return f.calls.length === 1 && f.calls[0].length === 1 && f.calls[0][0] === '101/가상.pdf'; });
add('U21', '읽기 중 취소된 파일도 나중에 완료되면 정리', async () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); await f.session.cancel(e); await f.session.complete(e, t, '101/지연.pdf'); return f.calls.length === 1; });
add('U21', '같은 임시 키의 중복 정리는 한 번만 요청', async () => { const f = attachmentFixture(); await Promise.all([f.session.discard('101/가상.pdf'), f.session.discard('101/가상.pdf')]); return f.calls.length === 1; });
add('U21', '저장 처리 중 예약한 파일은 이탈 정리에서 보존', async () => { const f = attachmentFixture(), e = f.entry('101/예약.pdf'); f.session.begin(e); e.committing = true; await f.session.cancel(e); return f.calls.length === 0; });
add('U21', '연결이 확정된 첨부는 후속 취소로 삭제하지 않음', async () => { const f = attachmentFixture(), e = f.entry('101/확정.pdf'); f.session.begin(e); f.session.commit([e]); await f.session.cancel(e); return f.calls.length === 0; });
add('U21', '저장 실패로 예약을 풀면 임시 파일을 정리', async () => { const f = attachmentFixture(), e = f.entry('101/실패.pdf'); f.session.begin(e); e.committing = true; await f.session.cancel(e); e.committing = false; await f.session.cancel(e); return f.calls.length === 1; });
add('U21', 'Storage 삭제 예외는 재시도 목록에 보관', async () => { const f = attachmentFixture(); f.setMode('throw'); await f.session.discard('101/실패.pdf'); return f.session.pendingCleanup()[0] === '101/실패.pdf'; });
add('U21', 'Storage error 응답도 정리 실패로 보관', async () => { const f = attachmentFixture(); f.setMode('value'); await f.session.discard('101/실패.pdf'); return f.session.pendingCleanup().length === 1; });
add('U21', '다음 진입의 정리 재시도 성공은 실패 목록을 비움', async () => { const f = attachmentFixture(); f.setMode('throw'); await f.session.discard('101/실패.pdf'); f.setMode(''); await f.session.retryCleanup(); return f.calls.length === 2 && f.session.pendingCleanup().length === 0; });
add('U21', '정리 재시도 실패는 다음 시도까지 유지', async () => { const f = attachmentFixture(); f.setMode('throw'); await f.session.discard('101/실패.pdf'); await f.session.retryCleanup(); return f.calls.length === 2 && f.session.pendingCleanup().length === 1; });
add('U21', '서로 다른 게시판의 첨부 세션은 독립', async () => { const a = attachmentFixture(), b = attachmentFixture(), e = a.entry(), t = a.session.begin(e); const other = b.entry('102/다른.pdf'); b.session.begin(other); await b.session.cancel(other); return a.session.current(e, t) && a.calls.length === 0 && b.calls.length === 1; });
add('U21', '소유한 적 없는 기존 첨부는 정리하지 않음', async () => { const f = attachmentFixture(); await f.session.cancel({ object_key: '101/기존.pdf' }); return f.calls.length === 0; });
add('U21', '완료 직후 이탈해도 후속 렌더 문맥은 무효', async () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); await f.session.complete(e, t, '101/가상.pdf'); f.entries.delete(e); return !f.session.current(e, t); });
add('U21', '비어 있는 키는 Storage 삭제를 요청하지 않음', async () => { const f = attachmentFixture(); await f.session.discard(null); await f.session.discard(''); return f.calls.length === 0; });
add('U21', '취소된 요청의 티켓은 다시 소유 항목에 넣어도 무효', async () => { const f = attachmentFixture(), e = f.entry(), t = f.session.begin(e); await f.session.cancel(e); return !f.session.current(e, t); });

export const contentCases = cases.map(({ run, ...metadata }) => metadata);
export async function runContentCase(id) { const c = cases.find(c => c.id === id); if (!c) throw Error('등록되지 않은 콘텐츠 계약'); return c.run(); }
