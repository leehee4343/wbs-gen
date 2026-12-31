// COR-003: 가상 포트만 사용하는 상태·서비스 계약 사례. 운영 연결과 실제 메일을 사용하지 않습니다.
import { createAppState } from '../js/core/app-state.js';
import { bindLegacyState } from '../js/core/legacy-state.js';
import { createSupabaseService } from '../js/services/supabase-client.js';
import { createIndexedDbService } from '../js/services/indexed-db.js';
import { createAnalysesService } from '../js/services/analyses.js';
import { createMembersService } from '../js/services/members.js';
import { createProjectsService } from '../js/services/projects.js';
import { createRequirementsService } from '../js/services/requirements.js';
import { createPostsService } from '../js/services/posts.js';
import { createAttachmentsService } from '../js/services/attachments.js';
import { createEmailService } from '../js/services/email.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null,
  setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const logger = { error() {} };
const state = () => createAppState({ baseline: '기준일', storage: storage(), session: storage() });
const A = { id: 101, name: '[TEST] A', is_active: true }, B = { id: 102, name: '[TEST] B', is_active: true };
// 쿼리 포트는 전달한 범위·payload를 기록하고 지정한 응답만 반환합니다.
function port(responses = []) {
  const calls = [];
  function query(table) {
    const entry = { table, steps: [] }; calls.push(entry);
    const q = {};
    for (const method of ['select', 'eq', 'order', 'limit', 'single', 'maybeSingle', 'insert', 'update', 'delete', 'in', 'or', 'ilike', 'gte', 'lte', 'range'])
      q[method] = (...args) => { entry.steps.push([method, ...args]); return q; };
    q.then = (ok, fail) => Promise.resolve(responses.shift() ?? { data: [], error: null }).then(ok, fail);
    return q;
  }
  const client = { from: query, rpc: (name, payload) => { calls.push({ rpc: name, payload }); return Promise.resolve(responses.shift() ?? { data: {}, error: null }); },
    storage: { from: bucket => Object.fromEntries(['upload', 'createSignedUrl', 'remove'].map(method => [method, (...args) => {
      calls.push({ bucket, method, args }); return Promise.resolve(responses.shift() ?? { data: { signedUrl: '가상주소' }, error: null });
    }])) } };
  return { client, calls, getClient: () => client };
}
const cache = (rows = []) => ({ genDbGetAll: async () => rows, genDbGet: async id => rows.find(r => r.id === id),
  genDbAdd: async r => { rows.push({ ...r, id: 9 }); return 9; },
  genDbUpdate: async (id, r) => { rows.push({ ...r, id }); return id; } });
const steps = (p, method) => p.calls.flatMap(c => c.steps ?? []).filter(s => s[0] === method);
const entries = [];
function add(group, item, run, expected) {
  const id = `TC-${group}-${String(entries.filter(c => c.group === group).length + 1).padStart(3, '0')}`;
  entries.push({ id, group, item, run, exp: JSON.stringify(expected), code: `ServiceContractRun('${id}')`, needF01: false });
}
add('U12', '공통 상태의 초기값과 기준일', () => { const s = state().getSnapshot(); return [s.project, s.tasks.length, s.baseline, s.authed]; }, [null, 0, '기준일', false]);
add('U12', '프로젝트 선택은 분석 상태를 함께 초기화', () => { const s = state(); s.setAnalysis({ tasks: [1], fileBuffer: '가상', sourceName: 'a', analysisId: 7 }); s.selectProject(A, '새 기준일'); const v = s.getSnapshot(); return [v.project.id, v.tasks.length, v.sourceName, v.fileBuffer, v.analysisId, v.baseline]; }, [101, 0, '', null, null, '새 기준일']);
add('U12', '동일 프로젝트의 이름 갱신은 조회 문맥 유지', () => { const s = state(); s.setProject(A); const t = s.beginRequest('목록'); s.setProject({ ...A, name: '[TEST] 변경' }); return s.isCurrent(t); }, true);
add('U12', 'A에서 B를 거쳐 A로 돌아와도 이전 응답 폐기', () => { const s = state(); s.setProject(A); const t = s.beginRequest('목록'); s.setProject(B); s.setProject(A); return s.isCurrent(t); }, false);
add('U12', '같은 범위는 마지막 요청만 유효', () => { const s = state(), a = s.beginRequest('목록'), b = s.beginRequest('목록'); return [s.isCurrent(a), s.isCurrent(b)]; }, [false, true]);
add('U12', '서로 다른 요청 범위는 독립', () => { const s = state(), a = s.beginRequest('목록'); s.beginRequest('상세'); return s.isCurrent(a); }, true);
add('U12', '분석 저장 응답은 기준일 변경 후 폐기', () => { const s = state(), a = s.beginRequest('저장', { analysis: true }), b = s.beginRequest('목록'); s.setValue('baseline', '다음날'); return [s.isCurrent(a), s.isCurrent(b)]; }, [false, true]);
add('U12', '인증이 바뀌면 인증 문맥 요청만 폐기', () => { const s = state(), a = s.beginRequest('저장', { auth: true }), b = s.beginRequest('목록'); s.setValue('authed', true); return [s.isCurrent(a), s.isCurrent(b)]; }, [false, true]);
add('U12', '상태 스냅샷은 얕게 고정되고 저장 키 유지', () => { const s = state(); s.rememberProject(101); s.rememberAuth(); return [Object.isFrozen(s.getSnapshot()), s.getSavedProject(), s.restoreAuth()]; }, [true, '101', true]);
add('U12', '기존 전역 이름은 공통 상태 소유자에 양방향 연결', () => { const s = state(), t = {}; let client = null; bindLegacyState(t, s, { getCachedClient: () => client, setCachedClient: c => { client = c; } }); t.WBS_DATA = [1]; s.setProject(A); t._supabaseClient = '가상'; return [s.getSnapshot().tasks.length, t._currentProject.id, client]; }, [1, 101, '가상']);
add('U13', '배포 주소와 같은 브라우저 설정은 전용 스키마 유지', () => { const st = storage(); const p = createSupabaseService({ storage: st, getDeployment: () => ({ url: '가상주소', anonKey: '가상키', schema: 'wbs_gen' }), getSdk: () => null }); p.saveBrowserConfig('가상주소', '브라우저키'); return [p.getSupabaseConfig().schema, p.getSupabaseConfig().anonKey]; }, ['wbs_gen', '브라우저키']);
add('U13', '다른 주소에 배포 스키마를 적용하지 않음', () => { const p = createSupabaseService({ storage: storage(), getDeployment: () => ({ url: 'A', anonKey: '가상', schema: 'wbs_gen' }), getSdk: () => null }); p.saveBrowserConfig('B', '가상'); return p.getSupabaseConfig().schema ?? null; }, null);
add('U13', '클라이언트는 재사용하고 설정 변경 때 재생성', () => { let n = 0; const p = createSupabaseService({ storage: storage(), getDeployment: () => ({ url: 'A', anonKey: '가상' }), getSdk: () => ({ createClient: () => ++n }) }); const a = p.getSupabaseClient(); const b = p.getSupabaseClient(); p.clearBrowserConfig(); return [a, b, p.getSupabaseClient()]; }, [1, 1, 2]);
add('U13', 'SDK 초기화 예외와 미설정은 null로 처리', () => { const p = createSupabaseService({ storage: storage(), getDeployment: () => ({ url: 'A', anonKey: '가상' }), getSdk: () => { throw Error('가상'); }, logger }); return p.getSupabaseClient(); }, null);
add('U13', 'IndexedDB 이름·버전·두 저장소와 프로젝트 인덱스 유지', async () => { const names = [], indexes = [], opened = []; const db = { objectStoreNames: { contains: () => false }, createObjectStore: (name, opts) => { names.push([name, opts.keyPath, opts.autoIncrement]); return { createIndex: (...a) => indexes.push(a[0]) }; } }; const p = createIndexedDbService({ getIndexedDB: () => ({ open: (...args) => { opened.push(args); const r = {}; queueMicrotask(() => { r.onupgradeneeded({ target: { result: db } }); r.onsuccess({ target: { result: db } }); }); return r; } }) }); await p.initGenDB(); await p.initGenDB(); return [opened, names, indexes]; }, [[['WbsGenDB', 1]], [['gen_analyses', 'id', true], ['gen_members', 'id', true]], ['project_id', 'project_id']]);
add('U13', '분석 목록은 프로젝트별 메타데이터만 조회', async () => { const p = port([{ data: [{ id: 7, wbs_date: '2026-10-14', file_name: '가상' }] }]); const a = createAnalysesService({ ...p, cache: cache() }); const r = await a.getCombinedHistoryList(101); return [p.calls[0].table, steps(p, 'select')[0][1], steps(p, 'eq')[0], r[0].fileName]; }, ['wbs_gen_analyses', 'id, saved_at, wbs_date, file_name, summary', ['eq', 'project_id', 101], '가상']);
add('U13', '분석 조회 실패 시 요청한 프로젝트 캐시만 반환', async () => { const p = port([{ error: { message: '가상' } }]); const a = createAnalysesService({ ...p, cache: cache([{ id: 1, project_id: 101 }, { id: 2, project_id: 102 }]), logger }); return (await a.getCombinedHistoryList(101)).map(r => r.id); }, [1]);
add('U13', '업데이트 대상이 없으면 삽입하고 지정 프로젝트 유지', async () => { const p = port([{ data: [] }, { data: [{ id: 9 }] }]); const a = createAnalysesService({ ...p, cache: cache() }); const id = await a.supabaseAddOrUpdate({ fileName: '가상', tasks: [] }, 4, 101); return [id, steps(p, 'insert')[0][1].project_id, steps(p, 'eq')[0]]; }, [9, 101, ['eq', 'id', 4]]);
add('U13', '클라우드 저장 실패의 로컬 대체도 원래 프로젝트 유지', async () => { const p = port([{ error: { message: '가상' } }]), rows = []; const a = createAnalysesService({ ...p, cache: cache(rows), logger }); const r = await a.saveFinal({ fileName: '가상', tasks: [] }, 101, null, true); return [r.localOnly, rows[0].project_id, rows[0].localOnly, !!r.cloudError]; }, [true, 101, true, true]);
add('U13', '첨부 이진 데이터 Base64 왕복', () => { const a = createAnalysesService({ getClient: () => null, cache: cache() }); return [...new Uint8Array(a.base64ToArrayBuffer(a.arrayBufferToBase64(new Uint8Array([0, 128, 255]).buffer)))]; }, [0, 128, 255]);
add('U13', '다른 프로젝트 구성원 로컬 수정은 원래 소속 보존', async () => { let saved; const a = createMembersService({ getClient: () => null, cache: { genMemberDbPut: async (id, r) => { saved = [id, r.project_id]; } } }); await a.mdbPut(301, { name: '홍길동' }, 102); return saved; }, [301, 102]);
add('U13', '구성원 등록 payload의 프로젝트와 생성일 매핑', async () => { const p = port([{ data: [{ id: 301 }] }]), a = createMembersService({ ...p, cache: {} }); await a.mdbAdd({ name: '홍길동', createdAt: '가상시각' }, 101); const r = steps(p, 'insert')[0][1]; return [r.project_id, r.created_at]; }, [101, '가상시각']);
add('U13', '프로젝트 자동 선택은 활성·id 순서·한 건 조회', async () => { const p = port(); await createProjectsService(p).firstActive(); return p.calls[0].steps; }, [['select', '*'], ['eq', 'is_active', true], ['order', 'id'], ['limit', 1]]);
add('U13', '요구사항 전체 교체는 개정번호와 빈 행도 RPC 전달', async () => { const p = port(); await createRequirementsService(p).replace(101, 3, []); return p.calls[0]; }, { rpc: 'replace_requirements', payload: { p_project_id: 101, p_expected_revision: 3, p_rows: [] } });
add('U13', '게시판 목록은 프로젝트·유형·날짜·허용 정렬·페이징 보존', async () => { const p = port(); await createPostsService(p).postBuildQuery('weekly', 101, { keyword: '', dateFrom: '2026-10-01', dateTo: '2026-10-31', sortField: '잘못된필드', sortDir: 'asc' }, 10, 19); return [steps(p, 'eq'), steps(p, 'gte'), steps(p, 'lte'), steps(p, 'order'), steps(p, 'range')]; }, [[['eq', 'project_id', 101], ['eq', 'board_type', 'weekly']], [['gte', 'created_at', '2026-10-01T00:00:00']], [['lte', 'created_at', '2026-10-31T23:59:59.999']], [['order', 'created_at', { ascending: true }], ['order', 'id', { ascending: true }]], [['range', 10, 19]]]);
add('U13', '게시판 상세는 유형을 조건에 포함', async () => { const p = port(); await createPostsService(p).get(501, 'minutes'); return steps(p, 'eq'); }, [['eq', 'id', 501], ['eq', 'board_type', 'minutes']]);
add('U13', '첨부 키는 ASCII이며 서명 만료 60초·원본명 유지', async () => { const p = port(), a = createAttachmentsService({ ...p, randomUUID: () => 'fake-uuid' }); const key = await a.attachUploadFile(101, { name: '가상 문서.PDF', type: 'application/pdf' }); await a.attachSignedUrl(key, '가상 문서.PDF'); return [key, p.calls[0].bucket, p.calls[1].args]; }, ['101/fake-uuid.pdf', 'wbs-gen-attachments', ['101/fake-uuid.pdf', 60, { download: '가상 문서.PDF' }]]);
add('U13', '첨부 연결 RPC는 추가·삭제 ID 원형 유지', async () => { const p = port(); await createAttachmentsService(p).finalize(501, [], [601]); return p.calls[0]; }, { rpc: 'finalize_post_attachments', payload: { p_post_id: 501, p_add: [], p_remove_ids: [601] } });
add('U13', 'EmailJS 배포 설정 우선과 payload·mailto 인코딩 보존', () => { const a = createEmailService({ storage: storage(), getDeployment: () => ({ publicKey: '가상', serviceId: '가상', templateId: '가상' }), getSdk: () => null, getPageUrl: () => 'https://example.com/?id=1#mail', now: () => new Date('2026-10-14T00:00:00Z') }); const p = a.buildPayload(['pm@example.com'], [], '제목', '내용', '<p>내용</p>'); return [a.isEjsConfigured(), a.getEjsConfig().source, p.page_url, p.message_html, a.buildMailto(['pm@example.com'], [], '제목', '내용')]; }, [true, 'deployment', 'https://example.com/?id=1', '<p>내용</p>', 'mailto:pm@example.com?subject=%EC%A0%9C%EB%AA%A9&body=%EB%82%B4%EC%9A%A9']);
add('U13', 'EmailJS 동기 초기화 오류는 Promise 실패로 전달', async () => { const a = createEmailService({ storage: storage(), getDeployment: () => ({}), getSdk: () => ({ init: () => { throw Error('가상 오류'); } }), getPageUrl: () => '' }); try { await a.send({}, {}); return '실패 누락'; } catch (e) { return e.message; } }, '가상 오류');

export const serviceCases = entries.map(({ run, ...c }) => c);
export async function runServiceCase(id) {
  const c = entries.find(c => c.id === id);
  if (!c) throw Error('없는 계약 사례: ' + id);
  return c.run();
}
