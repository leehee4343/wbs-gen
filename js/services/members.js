// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
export function createMembersService({ getClient, cache, logger = console }) {

  function mdbGetAll(projectId) {
    if (projectId == null) return Promise.resolve([]);
    const client = getClient();
    if (!client) {
      return cache.genMembersDbGetAll().then(all => all.filter(r => r.project_id === projectId));
    }
    return client.from('wbs_gen_members').select('*')
      .eq('project_id', projectId).order('name', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          logger.error('Supabase gen_members select error:', error);
          return cache.genMembersDbGetAll().then(all => all.filter(r => r.project_id === projectId));
        }
        return (data || []).map(row => ({
          id: row.id, name: row.name, role: row.role, email: row.email,
          phone: row.phone, title: row.title, createdAt: row.created_at
        }));
      });
  }

  function mdbGetEveryMember() {
    const client = getClient();
    if (!client) return cache.genMembersDbGetAll();
    return client.from('wbs_gen_members').select('*').order('name', { ascending: true })
      .then(({ data, error }) => {
        if (error) { logger.error('Supabase gen_members select error:', error); return cache.genMembersDbGetAll(); }
        return (data || []).map(row => ({
          id: row.id, name: row.name, role: row.role, email: row.email,
          phone: row.phone, title: row.title, createdAt: row.created_at, project_id: row.project_id
        }));
      });
  }

  function mdbAdd(record, projectId) {
    if (projectId == null) return Promise.reject(new Error('프로젝트를 먼저 선택하세요.'));
    const client = getClient();
    const dbRecord = {
      project_id: projectId,
      name: record.name, role: record.role, email: record.email,
      phone: record.phone, title: record.title, created_at: record.createdAt
    };
    if (!client) {
      return cache.genMembersDbAdd(Object.assign({}, record, { project_id: projectId }));
    }
    return client.from('wbs_gen_members').insert(dbRecord).select('id')
      .then(({ data, error }) => { if (error) throw error; return data[0].id; });
  }

  function mdbPut(id, record, ownerProjectId) {
    const client = getClient();
    const dbRecord = {
      name: record.name, role: record.role, email: record.email,
      phone: record.phone, title: record.title, created_at: record.createdAt
    };
    if (!client) {
      // 다른 프로젝트 구성원을 검색해 수정해도 소속 프로젝트는 그대로 유지
    
      return cache.genMemberDbPut(id, Object.assign({}, record, { project_id: ownerProjectId }));
    }
    return client.from('wbs_gen_members').update(dbRecord).eq('id', id).select('id')
      .then(({ data, error }) => { if (error) throw error; return id; });
  }

  function mdbDelete(id) {
    const client = getClient();
    if (!client) {
      return cache.genMemberDbDelete(id);
    }
    return client.from('wbs_gen_members').delete().eq('id', id)
      .then(({ error }) => { if (error) throw error; });
  }

    return { mdbGetAll, mdbGetEveryMember, mdbAdd, mdbPut, mdbDelete };
}
