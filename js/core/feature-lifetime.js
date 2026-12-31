// COR-003 7단계: 화면/팝업의 요청 문맥과 지연 작업을 정리합니다.
export function createFeatureLifetime({ state, scope, timers = globalThis }) {
  let generation = 0;
  const pending = new Set();
  function begin(channel = 'read', options = {}) {
    return { generation, request: state.beginRequest(scope + ':' + channel, { auth: options.auth !== false }) };
  }
  function isCurrent(token) { return token.generation === generation && state.isCurrent(token.request); }
  function later(callback, delay) {
    const current = generation;
    const timer = timers.setTimeout(() => { pending.delete(timer); if (current === generation) callback(); }, delay);
    pending.add(timer);
    return timer;
  }
  function leave() {
    generation++;
    pending.forEach(timer => timers.clearTimeout(timer));
    pending.clear();
  }
  return { begin, isCurrent, later, leave };
}

export function waitForFeatureTask(task, { signal, timers = globalThis, timeout = 10000 } = {}) {
  let timer, stop;
  const deadline = new Promise((resolve, reject) => {
    stop = () => reject(new Error('화면 작업 취소'));
    if (signal?.aborted) { stop(); return; }
    timer = timers.setTimeout(() => reject(new Error('응답 시간 초과(10초)')), timeout);
    signal?.addEventListener('abort', stop, { once: true });
  });
  return Promise.race([task, deadline]).finally(() => {
    if (timer !== undefined) timers.clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  });
}
