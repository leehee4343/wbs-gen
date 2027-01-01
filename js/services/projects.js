// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
import { requireDatabaseClient } from './database.js'; // DF-048: 업무 데이터는 DB 연결 필수
export function createProjectsService({ getClient, logger = console }) {
  function list(activeOnly = false) {
    let q = requireDatabaseClient(getClient).from('wbs_gen_projects').select('*');
    if (activeOnly) q = q.eq('is_active', true);
    return q.order('name');
  }
  function firstActive() { return requireDatabaseClient(getClient).from('wbs_gen_projects').select('*').eq('is_active', true).order('id').limit(1); }
  function get(id, required = false) {
    const q = requireDatabaseClient(getClient).from('wbs_gen_projects').select('*').eq('id', Number(id));
    return required ? q.single() : q.maybeSingle();
  }
  function save(record, id) {
    return id ? requireDatabaseClient(getClient).from('wbs_gen_projects').update(record).eq('id', Number(id)).select().single()
      : requireDatabaseClient(getClient).from('wbs_gen_projects').insert(record).select().single();
  }
  function patch(id, value) { return requireDatabaseClient(getClient).from('wbs_gen_projects').update(value).eq('id', id).select().single(); }
  function remove(id) { return requireDatabaseClient(getClient).from('wbs_gen_projects').delete().eq('id', id); }
  async function memberOptions() {
    const client = requireDatabaseClient(getClient);
    return client.from('wbs_gen_projects').select('id, name, is_active').order('name').then(({ data, error }) => {
      if (error) throw error;
      return data || [];
    });
  }
  return { list, firstActive, get, save, patch, remove, memberOptions };
}
