// COR-003: 해시와 화면 생명주기를 소유하며 기능 모듈을 직접 import하지 않습니다.
export function createRouter({ registry, loader, window, activate, getContext, requestNavigation, onError }) {
  const entries = new Map(registry.map(entry => [entry.pageId, entry]));
  let startPending = true, sequence = 0, current = null, events = null;
  function pageFromHash() {
    return registry.find(entry => entry.route === window.location.hash.slice(1))?.pageId || null;
  }
  function setRouteHash(pageId) {
    const entry = entries.get(pageId);
    if (!entry || window.location.hash === '#' + entry.route) return;
    if (window.location.hash) window.location.hash = '#' + entry.route;
    else window.location.replace('#' + entry.route);
  }
  function updateShareLinkParams(projectId, itemId) {
    try {
      const url = new URL(window.location.href);
      if (projectId) url.searchParams.set('project', projectId); else url.searchParams.delete('project');
      if (itemId) url.searchParams.set('item', itemId); else url.searchParams.delete('item');
      window.history.replaceState(null, '', url.toString());
    } catch (e) {}
  }
  async function applyLinkItemParam(pageId, findFn, selectFn) {
    if (current?.entry.pageId !== pageId) return;
    const raw = new URLSearchParams(window.location.search).get('item');
    const itemId = /^\d+$/.test(raw || '') ? Number(raw) : null;
    if (itemId == null) return;
    const token = sequence;
    const found = await findFn(itemId);
    if (token !== sequence || current?.entry.pageId !== pageId) return;
    if (found) selectFn(found.id ?? itemId);
    else onError(new Error('해당 자료를 찾을 수 없습니다.'));
  }
  function contextFor(entry, root, signal) {
    return Object.assign({}, getContext(), { pageId: entry.pageId, root, signal });
  }
  function navigateTo(pageId) {
    const entry = entries.get(pageId);
    if (!entry) return false;
    const token = ++sequence;
    function apply(root) {
      if (token !== sequence) return false;
      if (current?.entry.pageId === pageId) {
        activate(entry, root);
        setRouteHash(pageId);
        return current.controller.update?.(contextFor(entry, root, current.abort.signal));
      }
      const controller = entry.createController();
      if (current) { current.abort.abort(); current.controller.unmount?.(); }
      const abort = new AbortController();
      current = { entry, controller, abort };
      activate(entry, root);
      setRouteHash(pageId);
      const mounted = controller.mount?.(contextFor(entry, root, abort.signal));
      if (mounted?.catch) mounted.catch(error => { if (token === sequence) onError(error); });
      return true;
    }
    try {
      const root = loader.ensure(pageId);
      if (root?.then) return root.then(apply).catch(error => { if (token === sequence) onError(error); return false; });
      return apply(root);
    } catch (error) { onError(error); return false; }
  }
  function openStartRoute() {
    if (!startPending) return false;
    startPending = false;
    const pageId = pageFromHash();
    if (!pageId) return false;
    requestNavigation(pageId);
    return true;
  }
  function init() {
    if (events) return;
    events = new AbortController();
    window.addEventListener('hashchange', () => {
      const pageId = pageFromHash();
      if (!startPending && pageId && pageId !== current?.entry.pageId) requestNavigation(pageId);
    }, { signal: events.signal });
  }
  function dispose() {
    sequence++;
    events?.abort(); events = null;
    if (current) { current.abort.abort(); current.controller.unmount?.(); current = null; }
  }
  return { pageFromHash, setRouteHash, updateShareLinkParams, applyLinkItemParam, openStartRoute, navigateTo, init, dispose,
    isStartPending: () => startPending, getCurrentPage: () => current?.entry.pageId || null };
}
