// COR-003: 등록된 정적 화면만 확보합니다. 기존 화면은 재생성하지 않습니다.
export function createViewLoader({ document, registry, host, fetchText, rootClass = 'page', slotAttribute = 'data-page-slot' }) {
  const entries = new Map(registry.map(entry => [entry.pageId, entry]));
  const pending = new Map();
  function validateExisting() {
    for (const entry of registry) {
      const matches = document.querySelectorAll('[id="' + entry.pageId + '"]');
      if (matches.length === 0 && entry.templateUrl) continue;
      if (matches.length !== 1 || !matches[0].classList.contains(rootClass)) {
        throw new Error('화면 ID 불일치: ' + entry.pageId);
      }
    }
    return registry.length;
  }
  function ensure(pageId) {
    const entry = entries.get(pageId);
    if (!entry) throw new Error('등록되지 않은 화면: ' + pageId);
    const existing = document.getElementById(pageId);
    if (existing) return existing;
    if (!entry.templateUrl) throw new Error('화면을 찾을 수 없습니다: ' + pageId);
    if (pending.has(pageId)) return pending.get(pageId);
    // templateUrl은 main이 고정 등록한 URL만 사용하며 해시·검색 문자열에서 만들지 않습니다.
    const request = Promise.resolve().then(() => fetchText(entry.templateUrl)).then(html => {
      const template = document.createElement('template');
      template.innerHTML = html;
      const roots = template.content.children;
      if (roots.length !== 1 || roots[0].id !== pageId || !roots[0].classList.contains(rootClass) ||
          template.content.querySelector('script') ||
          [...template.content.querySelectorAll('*')].some(el => [...el.attributes].some(a => /^on/i.test(a.name)))) {
        throw new Error('화면 템플릿 형식 불일치: ' + pageId);
      }
      const root = roots[0];
      const ids = [root, ...root.querySelectorAll('[id]')].filter(el => el.id).map(el => el.id);
      if (new Set(ids).size !== ids.length || ids.some(id => document.getElementById(id))) {
        throw new Error('화면 템플릿 ID 중복: ' + pageId);
      }
      const slot = host.querySelector?.('template[' + slotAttribute + '="' + pageId + '"]');
      if (slot) slot.replaceWith(root); else host.appendChild(root);
      return root;
    }).finally(() => pending.delete(pageId));
    pending.set(pageId, request);
    return request;
  }
  return { validateExisting, ensure };
}
