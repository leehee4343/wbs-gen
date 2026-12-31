// COR-003 3단계: 공통 상태와 응답 유효성의 단일 소유자입니다.
export const PROJECT_STORAGE_KEY = 'WBS_GEN_CURRENT_PROJECT_ID';
export const AUTH_SESSION_KEY = 'wbs_admin_authed';

export function createAppState({ baseline, storage, session } = {}) {
  const value = { project: null, tasks: [], baseline, sourceName: '', fileBuffer: null, analysisId: null, authed: false };
  const requests = new Map();
  let projectRevision = 0, analysisRevision = 0, authRevision = 0;

  function getSnapshot() { return Object.freeze(Object.assign({}, value)); }
  function setProject(project) {
    const before = value.project;
    if ((before && before.id) !== (project && project.id) ||
        (before && before.is_active) !== (project && project.is_active)) projectRevision++;
    value.project = project;
  }
  function setValue(key, next) {
    if (key === 'project') { setProject(next); return; }
    if (!Object.prototype.hasOwnProperty.call(value, key)) throw new Error('알 수 없는 공통 상태: ' + key);
    if (key === 'authed' && value.authed !== next) authRevision++;
    if (['tasks', 'baseline', 'sourceName', 'fileBuffer', 'analysisId'].includes(key) && value[key] !== next) analysisRevision++;
    value[key] = next;
  }
  function setAnalysis(analysis) {
    for (const key of ['tasks', 'baseline', 'sourceName', 'fileBuffer', 'analysisId']) {
      if (Object.prototype.hasOwnProperty.call(analysis, key)) value[key] = analysis[key];
    }
    analysisRevision++;
  }
  function selectProject(project, nextBaseline) {
    setProject(project);
    setAnalysis({ tasks: [], baseline: nextBaseline, sourceName: '', fileBuffer: null, analysisId: null });
  }
  function beginRequest(scope, options = {}) {
    const sequence = (requests.get(scope) || 0) + 1;
    requests.set(scope, sequence);
    return Object.freeze({ scope, sequence, projectRevision,
      analysisRevision: options.analysis ? analysisRevision : null,
      authRevision: options.auth ? authRevision : null });
  }
  function isCurrent(token) {
    return token.projectRevision === projectRevision && requests.get(token.scope) === token.sequence &&
      (token.analysisRevision === null || token.analysisRevision === analysisRevision) &&
      (token.authRevision === null || token.authRevision === authRevision);
  }
  function invalidateRequests() { for (const [scope, sequence] of requests) requests.set(scope, sequence + 1); }
  function getSavedProject() { return storage.getItem(PROJECT_STORAGE_KEY); }
  function rememberProject(id) { storage.setItem(PROJECT_STORAGE_KEY, String(id)); }
  function forgetProject() { storage.removeItem(PROJECT_STORAGE_KEY); }
  function restoreAuth() { try { return session.getItem(AUTH_SESSION_KEY) === '1'; } catch (e) { return false; } }
  function rememberAuth() { try { session.setItem(AUTH_SESSION_KEY, '1'); } catch (e) {} }
  function forgetAuth() { try { session.removeItem(AUTH_SESSION_KEY); } catch (e) {} }
  return { getSnapshot, setProject, setValue, setAnalysis, selectProject, beginRequest, isCurrent,
    invalidateRequests, getSavedProject, rememberProject, forgetProject, restoreAuth, rememberAuth, forgetAuth };
}
