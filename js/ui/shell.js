// COR-003 4단계: 공통 책임의 실제 소유 모듈입니다. DOM·브라우저·호출 포트를 주입합니다.
export function createShellUi({ document }) {

  function toggleSidebar() {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    const btn = document.querySelector('.sidebar-toggle');
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.setAttribute('aria-label', collapsed ? '메뉴 펼치기' : '메뉴 접기');
  }

  function expandNavSectionFor(nav) {
    const section = nav && nav.closest('.nav-section');
    if (!section || section.classList.contains('open')) return;
    section.classList.add('open');
    const toggle = section.querySelector(':scope > .nav-section-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
  }

  function updateScheduleSummary({ date, thisCount, nextCount, delayCount }) {
    document.getElementById('todayLabel').textContent = date;
    document.getElementById('navCountThis').textContent = thisCount;
    document.getElementById('navCountNext').textContent = nextCount;
    document.getElementById('navCountDelay').textContent = delayCount;
  }
  function historyBadge() { return document.getElementById('navCountHistory'); }
  return { toggleSidebar, expandNavSectionFor, updateScheduleSummary, historyBadge };
}
