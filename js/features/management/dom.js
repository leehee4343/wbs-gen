// COR-003 6단계: 화면 DOM과 명시한 공통 셸 요소만 사용합니다.
export function createManagementDom({ document, roots, sharedIds = [] }) {
  const shared = new Set(sharedIds);
  function getElementById(id) {
    for (const root of roots) {
      if (root.id === id) return root;
      const node = root.querySelector('#' + id);
      if (node) return node;
    }
    return shared.has(id) ? document.getElementById(id) : null;
  }
  function querySelector(selector) {
    for (const root of roots) { const node = root.querySelector(selector); if (node) return node; }
    return null;
  }
  function querySelectorAll(selector) { return roots.flatMap(root => [...root.querySelectorAll(selector)]); }
  return { getElementById, querySelector, querySelectorAll,
    createElement: tag => document.createElement(tag), body: document.body };
}

export function toggleManagementPanel(panel) {
  const open = panel.classList.toggle('open');
  const header = panel.querySelector('.ejs-panel-hd');
  if (header) header.setAttribute('aria-expanded', String(open));
}

export function bindManagementEvents({ roots, handlers, signal }) {
  function invoke(node, name, event) {
    if (!Object.prototype.hasOwnProperty.call(handlers, name)) return;
    if (node.tagName === 'A') event.preventDefault();
    let args = [];
    if (node.dataset.managementArgs) args = JSON.parse(node.dataset.managementArgs);
    else if (node.dataset.managementJson) args = [JSON.parse(node.dataset[node.dataset.managementJson])];
    else if (node.hasAttribute('data-management-value')) args = [node.dataset.managementValue];
    return handlers[name](...args);
  }
  for (const root of roots) {
    root.addEventListener('click', event => {
      const node = event.target.closest('[data-management-action],[data-management-backdrop]');
      if (!node || !root.contains(node)) return;
      if (node.dataset.managementBackdrop) {
        if (event.target === node) invoke(node, node.dataset.managementBackdrop, event);
      } else invoke(node, node.dataset.managementAction, event);
    }, { signal });
    root.addEventListener('change', event => {
      const node = event.target.closest('[data-management-change]');
      if (node && root.contains(node) && Object.prototype.hasOwnProperty.call(handlers, node.dataset.managementChange)) {
        handlers[node.dataset.managementChange](node.value);
      }
    }, { signal });
    root.addEventListener('blur', event => {
      const node = event.target;
      if (node.dataset.managementFormat && Object.prototype.hasOwnProperty.call(handlers, node.dataset.managementFormat)) {
        node.value = handlers[node.dataset.managementFormat](node.value);
      }
    }, { signal, capture: true });
    root.addEventListener('keydown', event => {
      const node = event.target;
      if (event.key === 'Enter' && node.dataset.managementEnter) {
        event.preventDefault(); invoke(node, node.dataset.managementEnter, event);
      } else if ((event.key === 'Enter' || event.key === ' ') && node.dataset.managementKeyboard) {
        event.preventDefault(); invoke(node, node.dataset.managementAction, event);
      }
    }, { signal });
  }
}
