// COR-003 7단계: 첨부 표시·입력·전송 구현.
export function createPostsAttachments({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;
  const attachIsAllowed = (...args) => getApi().attachIsAllowed(...args);
  const esc = (...args) => getApi().esc(...args);
  const formatBytes = (...args) => getApi().formatBytes(...args);
  const getSupabaseClient = (...args) => getApi().getSupabaseClient(...args);
  const postCap = (...args) => getApi().postCap(...args);
  const postEl = (...args) => getApi().postEl(...args);
  const showToast = (...args) => getApi().showToast(...args);
function postFetchAttachments(postId) { return WbsServices.attachments.postFetchAttachments(postId); }

function attachUploadFile(projectId, file) { return WbsServices.attachments.attachUploadFile(projectId, file); }

function attachSignedUrl(objectKey, downloadName) { return WbsServices.attachments.attachSignedUrl(objectKey, downloadName); }

function runFileJanitor() { return WbsServices.attachments.runFileJanitor(); }

function renderPostAttachViewList(type) {
  const list = model._post[type].detailAttachments || [];
  if (!list.length) return '<div class="post-attach-empty">첨부파일이 없습니다.</div>';
  return `
    <div class="post-attach-actions"><button class="btn btn-secondary btn-row" type="button" data-feature-action="downloadAllAttachments" data-feature-args="[&quot;${type}&quot;]">전체 다운로드</button></div>
    <ul class="post-attach-list">
      ${list.map(a => `<li>
          <span class="post-attach-name">${esc(a.original_name)}</span>
          <button type="button" class="btn btn-secondary btn-row" data-feature-action="downloadOneAttachment" data-feature-args="[&quot;${type}&quot;, ${a.id}]">다운로드</button>
        </li>`).join('')}
    </ul>`;
}

async function downloadOneAttachment(type, attachId) {
  const lease = lives[type].begin('download');
  const att = (model._post[type].detailAttachments || []).find(a => a.id === attachId);
  if (!att) return;
  try {
    const url = await attachSignedUrl(att.object_key, att.original_name);
    if (!lives[type].isCurrent(lease)) return;
    const a = document.createElement('a');
    a.href = url; a.download = att.original_name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  } catch (e) {
    console.error('첨부 다운로드 오류:', e);
    showToast(`다운로드 중 오류가 발생했습니다: ${att.original_name}`, 'err');
  }
}

async function downloadAllAttachments(type) {
  const lease = lives[type].begin('download-all');
  const list = model._post[type].detailAttachments || [];
  for (const att of list) {
    if (!lives[type].isCurrent(lease)) return;
    await downloadOneAttachment(type, att.id);
    await new Promise(r => setTimeout(r, 400));
  }
}

function renderPostAttachEditor(type) {
  const st = model._post[type];
  const box = postEl(type, 'AttachBox');
  if (!box) return;
  const kept = st.attachExisting.filter(a => !st.attachRemovedIds.has(a.id));
  const total = kept.length + st.attachPending.length;
  box.innerHTML = `
    <div class="post-attach-dropzone" id="post${postCap(type)}Dropzone">
      파일을 끌어다 놓거나 <button type="button" class="link-btn" data-feature-action="choosePostFiles" data-feature-args="[&quot;${type}&quot;]">선택</button>하세요
      <div class="form-hint">HWP·HWPX·DOCX·XLSX·PPTX·PDF·ZIP·JPG·JPEG·PNG, 파일당 ${formatBytes(model.ATTACH_MAX_BYTES)} 이하, 최대 ${model.ATTACH_MAX_COUNT}개(현재 ${total}개)</div>
    </div>
    <input type="file" id="post${postCap(type)}FileInput" multiple hidden data-feature-file="${type}">
    ${(kept.length || st.attachPending.length) ? `<ul class="post-attach-edit-list">
      ${kept.map(a => `<li>
          <span class="post-attach-name">${esc(a.original_name)}</span>
          <span class="post-attach-size">${formatBytes(a.byte_size)}</span>
          <button type="button" class="btn btn-secondary btn-row" data-feature-action="removeExistingAttachment" data-feature-args="[&quot;${type}&quot;, ${a.id}]">제거</button>
        </li>`).join('')}
      ${st.attachPending.map((p, i) => `<li>
          <span class="post-attach-name">${esc(p.original_name)}</span>
          <span class="post-attach-size">${formatBytes(p.byte_size)}</span>
          <span class="post-attach-status">${p.status === 'uploading' ? '업로드 중…' : p.status === 'error' ? ('실패: ' + esc(p.error || '')) : '완료'}</span>
          ${p.status === 'error' ? `<button type="button" class="btn btn-secondary btn-row" data-feature-action="retryPendingAttachment" data-feature-args="[&quot;${type}&quot;, ${i}]">다시 시도</button>` : ''}
          <button type="button" class="btn btn-secondary btn-row" data-feature-action="removePendingAttachment" data-feature-args="[&quot;${type}&quot;, ${i}]">제거</button>
        </li>`).join('')}
    </ul>` : ''}`;
}

function onPostFilesSelected(type, fileList) {
  addPostFiles(type, Array.from(fileList || []));
  const input = postEl(type, 'FileInput'); if (input) input.value = '';
}

function addPostFiles(type, files) {
  const st = model._post[type];
  const kept = st.attachExisting.filter(a => !st.attachRemovedIds.has(a.id)).length;
  let total = kept + st.attachPending.length;
  for (const file of files) {
    if (total >= model.ATTACH_MAX_COUNT) { showToast(`첨부파일은 최대 ${model.ATTACH_MAX_COUNT}개까지 올릴 수 있습니다.`, 'err'); break; }
    if (!attachIsAllowed(file)) { showToast(`허용하지 않는 형식입니다: ${file.name}`, 'err'); continue; }
    if (file.size > model.ATTACH_MAX_BYTES) { showToast(`${file.name} 파일이 ${formatBytes(model.ATTACH_MAX_BYTES)}를 넘습니다.`, 'err'); continue; }
    const entry = { file, original_name: file.name, byte_size: file.size, content_type: file.type || null, status: 'uploading', object_key: null, error: null, projectId: state.getSnapshot().project?.id };
    st.attachPending.push(entry);
    total++;
    uploadPendingAttachment(type, entry);
  }
  renderPostAttachEditor(type);
}

async function uploadPendingAttachment(type, entry) {
  const session = attachmentSessions[type];
  const ticket = session.begin(entry);
  entry.projectId = entry.projectId ?? state.getSnapshot().project?.id;
  try {
    const key = await attachUploadFile(entry.projectId, entry.file);
    if (!(await session.complete(entry, ticket, key))) return;
  } catch (error) { if (!session.fail(entry, ticket, error)) return; }
  if (session.current(entry, ticket)) renderPostAttachEditor(type);
}

function retryPendingAttachment(type, idx) {
  const entry = model._post[type].attachPending[idx];
  if (!entry) return;
  entry.status = 'uploading'; entry.error = null;
  renderPostAttachEditor(type);
  uploadPendingAttachment(type, entry);
}

async function removePendingAttachment(type, idx) {
  const st = model._post[type], entry = st.attachPending[idx];
  if (!entry) return;
  st.attachPending = st.attachPending.filter(item => item !== entry);
  renderPostAttachEditor(type);
  await attachmentSessions[type].cancel(entry);
}

function removeExistingAttachment(type, id) {
  model._post[type].attachRemovedIds.add(id);
  renderPostAttachEditor(type);
}

async function cleanupPendingAttachments(type) {
  const st = model._post[type], entries = st.attachPending;
  st.attachPending = []; st.attachRemovedIds = new Set();
  await Promise.all(entries.map(entry => attachmentSessions[type].cancel(entry)));
}

function choosePostFiles(type) { postEl(type, "FileInput")?.click(); }
  return { postFetchAttachments, attachUploadFile, attachSignedUrl, runFileJanitor, renderPostAttachViewList, downloadOneAttachment, downloadAllAttachments, renderPostAttachEditor, onPostFilesSelected, addPostFiles, uploadPendingAttachment, retryPendingAttachment, removePendingAttachment, removeExistingAttachment, cleanupPendingAttachments, choosePostFiles };
}
