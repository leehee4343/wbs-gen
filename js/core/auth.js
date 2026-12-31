// COR-003 4단계: 공통 책임의 실제 소유 모듈입니다. DOM·브라우저·호출 포트를 주입합니다.
export function createAuth({ document, window, state, dialogs, navigation, verifyPassword, afterLogin, showToast, routes, protectedPages, logger = console }) {
  let _pendingPage = '', _authCallback = null;
  const PROTECTED_PAGES = protectedPages;
  const PAGE_ROUTES = routes;
  const location = window.location;
  const navigateTo = page => navigation.navigateTo(page);
  const setModalOpen = dialogs.setModalOpen;
  function _openAuthModal(desc) {
    // 상단 관리자 로그인 버튼으로 직접 연 경우(desc 없음)는 모달 제목이 이미 안내 역할을 하므로 중복되는 안내 박스를 숨김
    const noticeBox = document.getElementById('authNoticeBox');
    if (noticeBox) noticeBox.hidden = !desc;
    document.getElementById('authCardDesc').textContent = desc || '관리자 확인 후 이용할 수 있습니다.';
    setModalOpen(document.getElementById('authOverlay'), true);
    const inp = document.getElementById('authPwInput');
    inp.type = 'password'; inp.value = ''; inp.removeAttribute('aria-invalid');
    const error = document.getElementById('authError');
    error.textContent = ''; error.classList.remove('show');
    setTimeout(() => inp.focus(), 80);
  }

  function requireAuth(pageId) {
    const projectLocked = state.getSnapshot().project && state.getSnapshot().project.is_active === false;
    if ((!PROTECTED_PAGES.has(pageId) && !projectLocked) || state.getSnapshot().authed) { navigateTo(pageId); return; }
    _pendingPage = pageId;
    _authCallback = null;
    const menuName = {
      'p-projects': '프로젝트 관리', 'p-upload': 'WBS 업데이트', 'p-members': '구성원 관리', 'p-mail': '일정 관련 메일보내기',
      'p-weekly-form': '주간보고서 작성/수정', 'p-minutes-form': '회의록 작성/수정'
    }[pageId];
    _openAuthModal(menuName ? `${menuName} 메뉴는 관리자 확인 후 이용할 수 있습니다.` : '비활성 프로젝트의 자료는 관리자 확인 후 볼 수 있습니다.');   // DF-005
  }

  function blockIfInactive(msg) {
    if (state.getSnapshot().project && state.getSnapshot().project.is_active === false) {
      showToast(msg || '비활성 프로젝트는 읽기 전용이라 이 작업을 할 수 없습니다.', 'err');
      return true;
    }
    return false;
  }

  function requireAuthThen(callback, desc) {
    if (state.getSnapshot().authed) { callback(); return; }
    _pendingPage = '';
    _authCallback = callback;
    _openAuthModal(desc || '이 기능은 관리자 확인 후 이용할 수 있습니다.');
  }

  function onClickAdminLogin() {
    _pendingPage = '';
    _authCallback = null;
    _openAuthModal();
  }

  function onClickAdminLogout() {
    state.setValue('authed', false);
    state.forgetAuth();
    updateAdminVisibility();
    showToast('로그아웃되었습니다.', '');
    const shown = document.querySelector('.page.on')?.id;
    if (PROTECTED_PAGES.has(shown)) navigateTo('p-dash');
  }

  function updateAdminVisibility() {
    document.body.classList.toggle('is-admin-authed', state.getSnapshot().authed);
    const loginBtn = document.getElementById('adminLoginBtn');
    const logoutBtn = document.getElementById('adminLogoutBtn');
    const chip = document.getElementById('adminStatusChip');
    if (loginBtn) loginBtn.hidden = state.getSnapshot().authed;
    if (logoutBtn) logoutBtn.hidden = !state.getSnapshot().authed;
    if (chip) chip.hidden = !state.getSnapshot().authed;
  }

  async function submitAuth() {
    const val = document.getElementById('authPwInput').value;
    let matched = false;
    try { matched = await verifyPassword(val); } catch (e) { logger.error('비밀번호 확인 실패(보안 연결 필요):', e); }
    if (matched) {
      state.setValue('authed', true);
      state.rememberAuth();
      updateAdminVisibility();
      afterLogin(); // 관리자 접속 시 고아 첨부파일 정리(백엔드 서버 없이 브라우저가 대신 처리, 운영 결정)
      const targetPage = _pendingPage;
      const callback = _authCallback;
      _pendingPage = '';
      closeAuthModal();
      if (callback) callback();
      else if (targetPage) navigateTo(targetPage);
    } else {
      const error = document.getElementById('authError');
      error.textContent = '비밀번호가 올바르지 않습니다. 다시 입력해 주세요.';
      error.classList.add('show');
      const inp = document.getElementById('authPwInput');
      inp.setAttribute('aria-invalid', 'true');
      inp.value = ''; inp.focus();
    }
  }

  function closeAuthModal() {
    setModalOpen(document.getElementById('authOverlay'), false);
    _authCallback = null;   // 취소한 작업이 다음 로그인 때 실행되지 않게
    // 비밀번호를 취소하면 주소를 실제로 보이는 화면에 맞춤
    if (_pendingPage) {
      _pendingPage = '';
      const shown = document.querySelector('.page.on')?.id;
      if (PAGE_ROUTES[shown]) location.replace('#' + PAGE_ROUTES[shown]);
    }
  }

  function toggleAuthPassword() {
    const input = document.getElementById('authPwInput');
    const button = document.querySelector('.auth-password-toggle');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 표시');
    input.focus();
  }
  function reconfirm(callback, desc) { _pendingPage = ''; _authCallback = callback; _openAuthModal(desc); }
  function dispose() { _pendingPage = ''; _authCallback = null; }
  return { _openAuthModal, requireAuth, blockIfInactive, requireAuthThen, onClickAdminLogin, onClickAdminLogout, updateAdminVisibility, submitAuth, closeAuthModal, toggleAuthPassword, reconfirm, dispose };
}
