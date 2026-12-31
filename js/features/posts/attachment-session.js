// COR-003 7단계: 저장 전 첨부만 소유하며, 늦게 완료된 업로드도 정리합니다.
export function createAttachmentSession({ contains, removeKeys }) {
  const tickets = new WeakMap(), committed = new WeakSet(), owned = new WeakSet();
  const removed = new Set(), failed = new Set();
  async function discard(key) {
    if (!key || removed.has(key)) return;
    removed.add(key);
    try {
      const result = await removeKeys([key]);
      if (result?.error) throw result.error;
      failed.delete(key);
    } catch (error) { failed.add(key); }
  }
  function begin(entry) { const ticket = {}; owned.add(entry); tickets.set(entry, ticket); return ticket; }
  function current(entry, ticket) { return !!ticket && tickets.get(entry) === ticket && contains(entry); }
  async function complete(entry, ticket, key) {
    if (!current(entry, ticket)) { await discard(key); return false; }
    entry.object_key = key; entry.status = 'done'; return true;
  }
  function fail(entry, ticket, error) {
    if (!current(entry, ticket)) return false;
    entry.status = 'error'; entry.error = error?.message || String(error); return true;
  }
  async function cancel(entry) {
    tickets.delete(entry);
    if (owned.has(entry) && !entry.committing && !committed.has(entry)) await discard(entry.object_key);
  }
  function commit(entries) { entries.forEach(entry => { committed.add(entry); tickets.delete(entry); }); }
  async function retryCleanup() {
    for (const key of [...failed]) { removed.delete(key); await discard(key); }
  }
  function pendingCleanup() { return [...failed]; }
  return { begin, current, complete, fail, cancel, commit, discard, retryCleanup, pendingCleanup };
}
