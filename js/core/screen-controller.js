// COR-003: 화면의 이벤트는 자체 signal과 라우터 signal 양쪽의 수명에 묶습니다.
export function createScreenController({ render, bind, leave, renderOnEntry = true }) {
  let abort = null;
  function mount(context) {
    unmount();
    if (context.signal?.aborted) return;
    abort = new AbortController();
    const ownAbort = abort;
    context.signal?.addEventListener('abort', () => ownAbort.abort(), { once: true, signal: ownAbort.signal });
    bind?.({ root: context.root, signal: ownAbort.signal });
    if (renderOnEntry) return render();
  }
  function update() { if (renderOnEntry && abort && !abort.signal.aborted) return render(); }
  function unmount() {
    if (!abort) return;
    abort.abort(); abort = null;
    leave?.();
  }
  return { mount, update, unmount };
}
