// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
import { requireDatabaseClient } from './database.js'; // DF-048: 업무 데이터는 DB 연결 필수
import { postEscapeOrFilter } from '../domain/validation.js';
export const POST_SORTABLE_FIELDS = ['title', 'created_at', 'views'];
export function createPostsService({ getClient, now = () => new Date() }) {
  function postBuildQuery(type, projectId, opts, from, to) {
    const { keyword, keywordField, dateFrom, dateTo, sortField, sortDir } = opts;
    const client = requireDatabaseClient(getClient);
    let q = client.from('wbs_gen_posts').select('id, title, views, created_at', { count: 'exact' })
      .eq('project_id', projectId).eq('board_type', type);
    if (keyword) {
      const k = postEscapeOrFilter(keyword);
      q = keywordField === 'title' ? q.ilike('title', `%${k}%`) : q.or(`title.ilike.%${k}%,body_text.ilike.%${k}%`);
    }
    if (dateFrom) q = q.gte('created_at', dateFrom + 'T00:00:00');
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59.999');
    const field = POST_SORTABLE_FIELDS.includes(sortField) ? sortField : 'created_at';
    const ascending = sortDir === 'asc';
    return q.order(field, { ascending }).order('id', { ascending }).range(from, to);
  }
  function get(id, type) { return requireDatabaseClient(getClient).from('wbs_gen_posts').select('*').eq('id', id).eq('board_type', type).maybeSingle(); }
  function updateViews(id, views) { return requireDatabaseClient(getClient).from('wbs_gen_posts').update({ views }).eq('id', id).select('views').maybeSingle(); }
  function add(projectId, type, title, bodyDelta, bodyText) {
    return requireDatabaseClient(getClient).from('wbs_gen_posts').insert({ project_id: projectId, board_type: type, title, body_delta: bodyDelta, body_text: bodyText }).select('*').single();
  }
  function update(id, title, bodyDelta, bodyText) {
    return requireDatabaseClient(getClient).from('wbs_gen_posts').update({ title, body_delta: bodyDelta, body_text: bodyText, updated_at: now().toISOString() }).eq('id', id).select('*').single();
  }
  function remove(id) { return requireDatabaseClient(getClient).from('wbs_gen_posts').delete().eq('id', id); }
  return { postBuildQuery, get, updateViews, add, update, remove, POST_SORTABLE_FIELDS };
}
