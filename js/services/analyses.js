// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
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
    const client = getClient();
    if (!client) return Promise.reject(new Error('Supabase not connected'));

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
      if (data && data.length > 0) return data[0].id;
      return client.from('wbs_gen_analyses').insert(dbRecord).select('id').then(({ data: inserted, error: insertError }) => {
        if (insertError) throw insertError;
        return inserted[0].id;
      });
    });
  }

  function getCombinedHistoryList(projectId) {
    if (projectId == null) return Promise.resolve([]);
    const client = getClient();
    if (!client) {
      return cache.genDbGetAll().then(all => all.filter(r => r.project_id === projectId));
    }
    return client.from('wbs_gen_analyses')
      .select('id, saved_at, wbs_date, file_name, summary')
      .eq('project_id', projectId)
      .order('id', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          logger.error('Supabase gen_analyses select error:', error);
          return cache.genDbGetAll().then(all => all.filter(r => r.project_id === projectId));
        }
        return (data || []).map(row => ({
          id: row.id, savedAt: row.saved_at, wbsDate: row.wbs_date,
          fileName: row.file_name, summary: row.summary
        }));
      });
  }

  function fetchFullRecord(id) {
    return cache.genDbGet(id).then(local => {
      if (local && local.tasks) return local;
      const client = getClient();
      if (!client) return local || null;
      return client.from('wbs_gen_analyses').select('*').eq('id', id).maybeSingle()
        .then(({ data, error }) => {
          if (error || !data) return local || null;
          return {
            id: data.id, savedAt: data.saved_at, wbsDate: data.wbs_date,
            fileName: data.file_name, tasks: data.tasks, summary: data.summary
          };
        });
    });
  }
  function getCloudRecord(id) { return getClient().from('wbs_gen_analyses').select('*').eq('id', id).maybeSingle(); }
  function getCloudFile(id) { return getClient().from('wbs_gen_analyses').select('file_name, file_data').eq('id', id).maybeSingle(); }
  function getProjectRef(id) { return getClient().from('wbs_gen_analyses').select('id, project_id').eq('id', Number(id)).maybeSingle(); }
  function remove(id) { return getClient().from('wbs_gen_analyses').delete().eq('id', id); }
  async function saveLocal(record, projectId) {
    const all = await cache.genDbGetAll();
    const existing = all.find(r => r.fileName === record.fileName && (r.project_id ?? null) === projectId);
    const value = Object.assign({}, record, { project_id: projectId, localOnly: true });
    const id = existing ? await cache.genDbUpdate(existing.id, value) : await cache.genDbAdd(value);
    return { id, localOnly: true };
  }
  async function saveFinal(record, projectId, existingId, cloudRequested) {
    if (!cloudRequested) return saveLocal(record, projectId);
    try {
      const id = await supabaseAddOrUpdate(record, existingId, projectId);
      await cache.genDbUpdate(id, Object.assign({}, record, { project_id: projectId })).catch(() => {});
      return { id, localOnly: false };
    } catch (error) {
      logger.error('클라우드 저장 오류:', error);
      const result = await saveLocal(record, projectId);
      result.cloudError = error;
      return result;
    }
  }
    return { arrayBufferToBase64, base64ToArrayBuffer, supabaseAddOrUpdate, getCombinedHistoryList, fetchFullRecord, getCloudRecord, getCloudFile, getProjectRef, remove, saveFinal };
}
