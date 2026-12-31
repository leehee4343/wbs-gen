// COR-003 4단계: 공통 책임의 실제 소유 모듈입니다. DOM·브라우저·호출 포트를 주입합니다.
export function createDialogsUi({ document }) {
  let _confirmResolve = null, _confirmReturnFocus = null;
  function confirmDialog(message, { title = '확인', okLabel = '확인', okClass = 'btn-primary' } = {}) {
    if (_confirmResolve) _confirmResolve(false);
    const overlay = document.getElementById('confirmOverlay');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    const ok = document.getElementById('confirmOk');
    ok.textContent = okLabel; ok.className = 'btn ' + okClass;
    _confirmReturnFocus = document.activeElement;
    setModalOpen(overlay, true);
    setTimeout(() => document.getElementById('confirmCancel').focus(), 30);
    return new Promise(resolve => { _confirmResolve = resolve; });
  }

  function resolveConfirm(value) {
    const overlay = document.getElementById('confirmOverlay');
    if (!overlay.classList.contains('open')) return;
    setModalOpen(overlay, false);
    const r = _confirmResolve; _confirmResolve = null;
    if (_confirmReturnFocus && _confirmReturnFocus.focus) _confirmReturnFocus.focus();
    if (r) r(value);
  }

  function copyFallbackDialog(text, title = '복사할 내용') {
    document.getElementById('copyTitle').textContent = title;
    const ta = document.getElementById('copyText'); ta.value = text;
    setModalOpen(document.getElementById('copyOverlay'), true);
    setTimeout(() => { ta.focus(); ta.select(); }, 30);
  }

  function closeCopyDialog() { setModalOpen(document.getElementById('copyOverlay'), false); }

  function setModalOpen(overlay, open) {
    overlay.classList.toggle('open', open);
    overlay.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('modal-open', !!document.querySelector('.modal-backdrop.open'));
  }

  return { confirmDialog, resolveConfirm, copyFallbackDialog, closeCopyDialog, setModalOpen };
}
