// COR-003 4단계: 공통 책임의 실제 소유 모듈입니다. DOM·브라우저·호출 포트를 주입합니다.
export function createToastUi({ document }) {
  const TOAST_ICONS = {
    success: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>',
    info:    '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    danger:  '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>'
  };
  function showToast(msg, type) {
    const kind = type === 'ok' ? 'success' : (type === 'err' ? 'danger' : 'info');
    const stack = document.getElementById('toastStack');
    // 진행 안내(정보)·오류 토스트는 다음 알림으로 교체합니다(오류가 쌓여 버튼을 가리지 않도록, DF-011).
    // 성공 토스트도 다음 성공 알림으로 교체 — 연속 저장 시 쌓여 [구성원 추가] 등을 가리지 않게. 오류는 성공 알림으로 지우지 않음(IR-07)
    stack.querySelectorAll(kind === 'success' ? '.toast.info, .toast.success' : '.toast.info, .toast.danger').forEach(t => t.remove());
    const toast = document.createElement('div');
    toast.className = 'toast ' + kind;
    toast.setAttribute('role', kind === 'danger' ? 'alert' : 'status');
    toast.innerHTML = `<svg class="toast-icon" viewBox="0 0 24 24" aria-hidden="true">${TOAST_ICONS[kind]}</svg>
      <span class="toast-message"></span>
      <button type="button" class="toast-close" aria-label="알림 닫기">&times;</button>`;
    toast.querySelector('.toast-message').textContent = msg;
    const close = () => {
      if (!toast.isConnected) return;
      toast.classList.add('leaving');
      setTimeout(() => toast.remove(), 250);
    };
    toast.querySelector('.toast-close').addEventListener('click', close);
    stack.appendChild(toast);
    if (kind !== 'danger') setTimeout(close, 3000);
  }

  return { showToast };
}
