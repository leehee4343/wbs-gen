// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
import { requireDatabaseClient } from './database.js'; // DF-048: 업무 데이터는 DB 연결 필수
export function createAnalysesService({ getClient, cache, logger = console }) {

  function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToArrayBuffer(base64) {
    const binary_string = atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes.buffer;
  }

  function supabaseAddOrUpdate(record, existingId = null, projectId) {
    if (projectId == null) return Promise.reject(new Error('프로젝트를 먼저 선택하세요.'));
    const client = requireDatabaseClient(getClient);

    const dbRecord = {
      project_id: projectId,
      wbs_date: record.wbsDate,
      file_name: record.fileName,
      file_data: record.fileData ? arrayBufferToBase64(record.fileData) : null,
      tasks: record.tasks,
      summary: record.summary,
      saved_at: record.savedAt
    };

    const save = existingId
      ? client.from('wbs_gen_analyses').update(dbRecord).eq('id', existingId).select('id')
      : client.from('wbs_gen_analyses').insert(dbRecord).select('id');

    return save.then(({ data, error }) => {
      if (error) throw error;
      if (data?.[0]?.id != null) return data[0].id;
      // DF-048: 수정 대상 없음이나 저장 응답 누락을 성공/재삽입으로 바꾸지 않습니다.
      throw new Error('DB에 저장된 분석 결과를 확인하지 못했습니다. 목록을 새로 조회한 뒤 다시 시도하세요.');
    });
  }

  async function getCombinedHistoryList(projectId) {
    if (projectId == null) return Promise.resolve([]);
    const client = requireDatabaseClient(getClient);
    return client.from('wbs_gen_analyses')
      .select('id, saved_at, wbs_date, file_name, summary')
      .eq('project_id', projectId)
      .order('id', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          throw error;
        }
        return (data || []).map(row => ({
          id: row.id, savedAt: row.saved_at, wbsDate: row.wbs_date,
          fileName: row.file_name, summary: row.summary
        }));
      });
  }

  async function fetchFullRecord(id) {
      const client = requireDatabaseClient(getClient);
      return client.from('wbs_gen_analyses').select('*').eq('id', id).maybeSingle()
        .then(({ data, error }) => {
          if (error) throw error;
          if (!data) return null;
          return {
            id: data.id, project_id: data.project_id, savedAt: data.saved_at, wbsDate: data.wbs_date,
            fileName: data.file_name, fileData: data.file_data ? base64ToArrayBuffer(data.file_data) : null,
            tasks: data.tasks, summary: data.summary
          };
        });
  }
  function getCloudRecord(id) { return requireDatabaseClient(getClient).from('wbs_gen_analyses').select('*').eq('id', id).maybeSingle(); }
  function getCloudFile(id) { return requireDatabaseClient(getClient).from('wbs_gen_analyses').select('file_name, file_data').eq('id', id).maybeSingle(); }
  function getProjectRef(id) { return requireDatabaseClient(getClient).from('wbs_gen_analyses').select('id, project_id').eq('id', Number(id)).maybeSingle(); }
  function remove(id) { return requireDatabaseClient(getClient).from('wbs_gen_analyses').delete().eq('id', id); }
  async function saveFinal(record, projectId, existingId) {
      // DF-048: DB 저장 확인 후의 사본만 캐시에 남깁니다. 캐시 실패는 DB 성공을 취소하지 않습니다.
      const id = await supabaseAddOrUpdate(record, existingId, projectId);
      await Promise.resolve().then(() => cache.genDbUpdate(id, Object.assign({}, record, { project_id: projectId, localOnly: false }))).catch(() => {});
      return { id, localOnly: false };
  }
    return { arrayBufferToBase64, base64ToArrayBuffer, supabaseAddOrUpdate, getCombinedHistoryList, fetchFullRecord, getCloudRecord, getCloudFile, getProjectRef, remove, saveFinal };
}
