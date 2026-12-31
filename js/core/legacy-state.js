// COR-003: 기존 전역 호출을 실제 소유자에 연결하는 임시 어댑터입니다. 8단계에서 제거합니다.
export function bindLegacyState(target, state, cloud) {
  const fields = { _currentProject: 'project', WBS_DATA: 'tasks', TODAY: 'baseline',
    CURRENT_SOURCE_NAME: 'sourceName', CURRENT_FILE_BUFFER: 'fileBuffer', _authed: 'authed' };
  for (const name of Object.keys(fields)) {
    const key = fields[name];
    Object.defineProperty(target, name, { configurable: true, enumerable: false,
      get: () => state.getSnapshot()[key], set: value => state.setValue(key, value) });
  }
  Object.defineProperty(target, '_supabaseClient', { configurable: true, enumerable: false,
    get: () => cloud.getCachedClient(), set: value => cloud.setCachedClient(value) });
}
