// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
import { requireDatabaseClient } from './database.js'; // DF-048: 업무 데이터는 DB 연결 필수
export function createMembersService({ getClient, cache, logger = console }) {

  async function mdbGetAll(projectId) {
    if (projectId == null) return Promise.resolve([]);
    const client = requireDatabaseClient(getClient);
    return client.from('wbs_gen_members').select('*')
      .eq('project_id', projectId).order('name', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          throw error;
        }
        return (data || []).map(row => ({
          id: row.id, name: row.name, role: row.role, email: row.email,
          phone: row.phone, title: row.title, createdAt: row.created_at
        }));
      });
  }

  async function mdbGetEveryMember() {
    const client = requireDatabaseClient(getClient);
    return client.from('wbs_gen_members').select('*').order('name', { ascending: true })
      .then(({ data, error }) => {
        if (error) throw error;
        return (data || []).map(row => ({
          id: row.id, name: row.name, role: row.role, email: row.email,
          phone: row.phone, title: row.title, createdAt: row.created_at, project_id: row.project_id
        }));
      });
  }

  async function mdbAdd(record, projectId) {
    if (projectId == null) return Promise.reject(new Error('프로젝트를 먼저 선택하세요.'));
    const client = requireDatabaseClient(getClient);
    const dbRecord = {
      project_id: projectId,
      name: record.name, role: record.role, email: record.email,
      phone: record.phone, title: record.title, created_at: record.createdAt
    };
    return client.from('wbs_gen_members').insert(dbRecord).select('id')
      .then(({ data, error }) => { if (error) throw error; if (!data?.[0]?.id) throw new Error('DB에 저장된 구성원을 확인하지 못했습니다.'); return data[0].id; });
  }

  async function mdbPut(id, record, ownerProjectId) {
    const client = requireDatabaseClient(getClient);
    const dbRecord = {
      name: record.name, role: record.role, email: record.email,
      phone: record.phone, title: record.title, created_at: record.createdAt
    };
    return client.from('wbs_gen_members').update(dbRecord).eq('id', id).select('id')
      .then(({ data, error }) => { if (error) throw error; if (!data?.length) throw new Error('DB에서 수정할 구성원을 찾지 못했습니다.'); return id; });
  }

  async function mdbDelete(id) {
    const client = requireDatabaseClient(getClient);
    return client.from('wbs_gen_members').delete().eq('id', id)
      .then(({ error }) => { if (error) throw error; });
  }

    return { mdbGetAll, mdbGetEveryMember, mdbAdd, mdbPut, mdbDelete };
}
