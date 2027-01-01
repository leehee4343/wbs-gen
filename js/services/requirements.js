// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
import { requireDatabaseClient } from './database.js'; // DF-048: 업무 데이터는 DB 연결 필수
import { REQ_CATEGORY_EXTRA } from '../domain/requirements.js';
export function createRequirementsService({ getClient, now = () => new Date() }) {
  function reqRowFromDb(row) {
    return {
      id: row.id, code: row.code, category: row.category, title: row.title,
      definition: row.definition || '', details: row.details || '', approach: row.approach || '',
      change_note: row.change_note || '', change_basis: row.change_basis || '',
      sort_order: row.sort_order, is_extra: !!row.is_extra, updated_at: row.updated_at
    };
  }
  async function load(projectId) {
    const client = requireDatabaseClient(getClient);
    const results = await Promise.all([
      client.from('wbs_gen_requirements').select('*').eq('project_id', projectId).order('sort_order', { ascending: true }),
      client.from('wbs_gen_requirement_sets').select('revision').eq('project_id', projectId).maybeSingle()
    ]);
    return { rowsRes: results[0], setRes: results[1] };
  }
  function add(projectId, v, sortOrder) {
    return requireDatabaseClient(getClient).from('wbs_gen_requirements').insert({
      project_id: projectId, code: v.code, category: REQ_CATEGORY_EXTRA, title: v.title,
      definition: v.definition || null, details: v.details || null, approach: v.approach || null,
      change_note: v.change_note || null, change_basis: v.change_basis || null,
      sort_order: sortOrder, is_extra: true
    }).select('*').single();
  }
  function update(id, existing, v) {
    return requireDatabaseClient(getClient).from('wbs_gen_requirements').update({
      code: existing.is_extra ? v.code : existing.code, category: v.category, title: v.title,
      definition: v.definition || null, details: v.details || null, approach: v.approach || null,
      change_note: v.change_note || null, change_basis: v.change_basis || null, updated_at: now().toISOString()
    }).eq('id', id).select('*').single();
  }
  function remove(id) { return requireDatabaseClient(getClient).from('wbs_gen_requirements').delete().eq('id', id); }
  function replace(projectId, revision, rows) {
    return requireDatabaseClient(getClient).rpc('replace_requirements', { p_project_id: projectId, p_expected_revision: revision, p_rows: rows });
  }
  return { reqRowFromDb, load, add, update, remove, replace };
}
