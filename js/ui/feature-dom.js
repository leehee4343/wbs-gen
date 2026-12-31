// COR-003 7단계: 화면 DOM과 명시한 공통 셸 요소만 사용합니다.
export function createFeatureDom({ document, roots, sharedIds = [] }) {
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
    createElement: tag => document.createElement(tag), body: document.body,
    addEventListener: (...args) => document.addEventListener(...args),
    removeEventListener: (...args) => document.removeEventListener(...args) };
}

export function toggleFeaturePanel(panel) {
  const open = panel.classList.toggle('open');
  const header = panel.querySelector('.ejs-panel-hd');
  if (header) header.setAttribute('aria-expanded', String(open));
}

export function bindFeatureEvents({ roots, handlers, signal, attribute = 'management', authorize }) {
  const prefix = attribute.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const data = (node, key) => node.dataset[prefix + key];
  function invoke(node, name, event) {
    if (!Object.prototype.hasOwnProperty.call(handlers, name)) return;
    if (node.tagName === 'A') event.preventDefault();
    let args = [];
    if (data(node, 'Args')) args = JSON.parse(data(node, 'Args'));
    else if (data(node, 'Json')) args = [JSON.parse(node.dataset[data(node, 'Json')])];
    else if (node.hasAttribute('data-' + attribute + '-value')) args = [data(node, 'Value')];
    if (data(node, 'Node')) args = [node, ...args];
    const run = () => handlers[name](...args);
    if (data(node, 'Auth') && authorize) return authorize(run, data(node, 'Auth'));
    return run();
  }
  for (const root of roots) {
    root.addEventListener('click', event => {
      const node = event.target.closest?.('[data-' + attribute + '-action],[data-' + attribute + '-backdrop]');
      if (!node || !root.contains(node)) return;
      if (data(node, 'Backdrop')) {
        if (event.target === node) invoke(node, data(node, 'Backdrop'), event);
      } else invoke(node, data(node, 'Action'), event);
    }, { signal });
    root.addEventListener('change', event => {
      const node = event.target.closest?.('[data-' + attribute + '-change]');
      if (node && root.contains(node) && Object.prototype.hasOwnProperty.call(handlers, data(node, 'Change'))) {
        handlers[data(node, 'Change')](node.value);
      }
    }, { signal });
    root.addEventListener('blur', event => {
      const node = event.target;
      if (data(node, 'Format') && Object.prototype.hasOwnProperty.call(handlers, data(node, 'Format'))) {
        node.value = handlers[data(node, 'Format')](node.value);
      }
    }, { signal, capture: true });
    root.addEventListener('keydown', event => {
      const node = event.target;
      if (event.key === 'Enter' && data(node, 'Enter')) {
        event.preventDefault(); invoke(node, data(node, 'Enter'), event);
      } else if ((event.key === 'Enter' || event.key === ' ') && data(node, 'Keyboard')) {
        event.preventDefault(); invoke(node, data(node, 'Action'), event);
      }
    }, { signal });
  }
}
