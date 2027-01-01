// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
import { requireDatabaseClient } from './database.js'; // DF-048: 업무 데이터는 DB 연결 필수
import { attachExt } from '../domain/validation.js';
export const ATTACH_BUCKET = 'wbs-gen-attachments';
export function createAttachmentsService({ getClient, randomUUID = () => crypto.randomUUID(), now = () => new Date(), logger = console }) {

  async function postFetchAttachments(postId) {
    const client = requireDatabaseClient(getClient);
    const { data, error } = await client.from('wbs_gen_attachments').select('*').eq('post_id', postId).order('sort_order', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function attachUploadFile(projectId, file) {
    const client = requireDatabaseClient(getClient);
    // 원본 파일명(한글·공백·괄호 등)을 그대로 object key에 쓰면 Storage가 "Invalid key"로 거부한다.
    // 키는 ASCII(UUID+확장자)만 쓰고, 원본 파일명은 DB의 original_name에 따로 저장해 화면·다운로드에 쓴다(DF-040)
    const ext = attachExt(file.name);
    const key = `${projectId}/${randomUUID()}${ext ? '.' + ext : ''}`;
    const { error } = await client.storage.from(ATTACH_BUCKET).upload(key, file, { contentType: file.type || undefined, upsert: false });
    if (error) throw error;
    return key;
  }

  async function attachSignedUrl(objectKey, downloadName) {
    const client = requireDatabaseClient(getClient);
    const { data, error } = await client.storage.from(ATTACH_BUCKET).createSignedUrl(objectKey, 60, downloadName ? { download: downloadName } : undefined);
    if (error) throw error;
    return data.signedUrl;
  }

  async function runFileJanitor() {
    const client = getClient();
    if (!client) return;
    try {
      const { data: jobs } = await client.from('wbs_gen_file_jobs').select('*').eq('status', 'pending').order('id', { ascending: true }).limit(20);
      for (const job of (jobs || [])) {
        const { error } = await client.storage.from(ATTACH_BUCKET).remove([job.object_key]);
        await client.from('wbs_gen_file_jobs').update({
          status: error ? 'failed' : 'done', attempts: job.attempts + 1, processed_at: now().toISOString()
        }).eq('id', job.id);
      }
    } catch (e) { logger.error('첨부파일 정리 작업 오류:', e); }
  }
  function countsByPostIds(ids) { return requireDatabaseClient(getClient).from('wbs_gen_attachments').select('post_id').in('post_id', ids); }
  function removeKeys(keys) { return requireDatabaseClient(getClient).storage.from(ATTACH_BUCKET).remove(keys); }
  function finalize(postId, add, removeIds) {
    return requireDatabaseClient(getClient).rpc('finalize_post_attachments', { p_post_id: postId, p_add: add, p_remove_ids: removeIds });
  }
    return { postFetchAttachments, attachUploadFile, attachSignedUrl, runFileJanitor, countsByPostIds, removeKeys, finalize, ATTACH_BUCKET };
}
