// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
export function createProjectsService({ getClient, logger = console }) {
  function list(activeOnly = false) {
    let q = getClient().from('wbs_gen_projects').select('*');
    if (activeOnly) q = q.eq('is_active', true);
    return q.order('name');
  }
  function firstActive() { return getClient().from('wbs_gen_projects').select('*').eq('is_active', true).order('id').limit(1); }
  function get(id, required = false) {
    const q = getClient().from('wbs_gen_projects').select('*').eq('id', Number(id));
    return required ? q.single() : q.maybeSingle();
  }
  function save(record, id) {
    return id ? getClient().from('wbs_gen_projects').update(record).eq('id', Number(id)).select().single()
      : getClient().from('wbs_gen_projects').insert(record).select().single();
  }
  function patch(id, value) { return getClient().from('wbs_gen_projects').update(value).eq('id', id).select().single(); }
  function remove(id) { return getClient().from('wbs_gen_projects').delete().eq('id', id); }
  function memberOptions() {
    const client = getClient();
    if (!client) return Promise.resolve([]);
    return client.from('wbs_gen_projects').select('id, name, is_active').order('name').then(({ data, error }) => {
      if (error) { logger.error('Supabase gen_projects select error:', error); return []; }
      return data || [];
    });
  }
  return { list, firstActive, get, save, patch, remove, memberOptions };
}
