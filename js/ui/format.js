// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createFormatUi({ statusLabels }) {
  const STATUS_LABEL = statusLabels;
  function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function progressBarHtml(percent, tone = '', text = `${percent}%`) {
    return `<div class="progress-bar"><div class="progress-track"><div class="progress-fill ${tone}" style="width:${percent}%"></div></div><span class="progress-pct">${text}</span></div>`;
  }

  function statusBarTone(st) { return { delay: 'is-delay', done: 'is-done', upcoming: 'is-upcoming' }[st] || ''; }

  function groupBarTone(delay, done, progress, total) {
    if (delay > 0) return 'is-delay';
    if (done === total) return 'is-done';
    return done === 0 && progress === 0 ? 'is-upcoming' : '';
  }

  function badgeHtml(st) { return `<span class="badge ${st}">${STATUS_LABEL[st]}</span>`; }

  return { esc, progressBarHtml, statusBarTone, groupBarTone, badgeHtml };
}
