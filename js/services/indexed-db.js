// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
export const GEN_DB_NAME = 'WbsGenDB';
export const GEN_DB_VER = 1;
export function createIndexedDbService({ getIndexedDB }) {
  let _genDb = null;
  function initGenDB() {
    return new Promise((resolve, reject) => {
      if (_genDb) { resolve(_genDb); return; }
      const req = getIndexedDB().open(GEN_DB_NAME, GEN_DB_VER);
      req.onupgradeneeded = e => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains('gen_analyses')) {
          const s = d.createObjectStore('gen_analyses', { keyPath: 'id', autoIncrement: true });
          s.createIndex('project_id', 'project_id', { unique: false });
        }
        if (!d.objectStoreNames.contains('gen_members')) {
          const s = d.createObjectStore('gen_members', { keyPath: 'id', autoIncrement: true });
          s.createIndex('project_id', 'project_id', { unique: false });
        }
      };
      req.onsuccess = e => { _genDb = e.target.result; resolve(_genDb); };
      req.onerror = e => reject(e.target.error);
    });
  }

  function genDbGet(id) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_analyses', 'readonly').objectStore('gen_analyses').get(id);
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genDbGetAll() {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_analyses', 'readonly').objectStore('gen_analyses').getAll();
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genDbAdd(record) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_analyses', 'readwrite').objectStore('gen_analyses').add(record);
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genDbUpdate(id, record) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const rec = Object.assign({}, record, { id });
      const req = d.transaction('gen_analyses', 'readwrite').objectStore('gen_analyses').put(rec);
      req.onsuccess = () => resolve(id);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genDbDelete(id) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_analyses', 'readwrite').objectStore('gen_analyses').delete(id);
      req.onsuccess = () => resolve();
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genMembersDbGetAll() {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_members', 'readonly').objectStore('gen_members').getAll();
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genMembersDbAdd(record) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_members', 'readwrite').objectStore('gen_members').add(record);
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genMemberDbPut(id, record) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const rec = Object.assign({}, record, { id });
      const req = d.transaction('gen_members', 'readwrite').objectStore('gen_members').put(rec);
      req.onsuccess = () => resolve(id);
      req.onerror = e => reject(e.target.error);
    }));
  }

  function genMemberDbDelete(id) {
    return initGenDB().then(d => new Promise((resolve, reject) => {
      const req = d.transaction('gen_members', 'readwrite').objectStore('gen_members').delete(id);
      req.onsuccess = () => resolve();
      req.onerror = e => reject(e.target.error);
    }));
  }
  async function purgeProjectCache(projectId) {
    const all = await Promise.all([genDbGetAll().catch(() => []), genMembersDbGetAll().catch(() => [])]);
    await Promise.all(all[0].filter(r => r.project_id === projectId).map(r => genDbDelete(r.id).catch(() => {}))
      .concat(all[1].filter(r => r.project_id === projectId).map(r => genMemberDbDelete(r.id).catch(() => {}))));
  }
    return { initGenDB, genDbGet, genDbGetAll, genDbAdd, genDbUpdate, genDbDelete, genMembersDbGetAll, genMembersDbAdd, genMemberDbPut, genMemberDbDelete, purgeProjectCache, GEN_DB_NAME, GEN_DB_VER };
}
