// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createHistoryScreen({ root, state, services, shared, ui, actions }) {
  let historyRenderVersion = 0, active = false;
  const { esc, fmt, fmtDot, fmtSavedAt } = shared;
  const { renderListControls, listSlice, resetListPage } = ui.pagination;
  // 사이드바 건수는 공통 UI 포트로 갱신하고 화면 요소는 루트 안에서만 찾습니다.
  const dom = { getElementById: id => id === 'navCountHistory' ? actions.historyBadge() : root.querySelector('#' + id) };
  function renderHistoryPage() {
    const request = state.beginRequest('history');
    const renderVersion = ++historyRenderVersion;
    if (!active) return Promise.resolve();
    const snapshot = state.getSnapshot();
    const TODAY = snapshot.baseline, CURRENT_SOURCE_NAME = snapshot.sourceName;
    const sel = root.querySelector('#histSearchName');
    if (!sel) return;
    const selectedDate = sel.value;
    const container = dom.getElementById('historyList');

    return services.analyses.getCombinedHistoryList(snapshot.project?.id).then(all => {
      if (!active || renderVersion !== historyRenderVersion || !state.isCurrent(request)) return;
      const badge = dom.getElementById('navCountHistory');
      if (badge) {
        badge.textContent = all.length; badge.hidden = !(all.length > 0);
      }

      // SELECT 옵션 갱신 (wbsDate 내림차순 — 최신 기준일이 위, 중복 제거)
      const dates = [...new Set(all.map(r => r.wbsDate))].sort((a, b) => b.localeCompare(a));
      sel.innerHTML = '<option value="">전체</option>' +
        dates.map(d => `<option value="${d}"${d === selectedDate ? ' selected' : ''}>${fmtDot(d)}</option>`).join('');

      // 정렬 드롭다운(2026-12-28 추가) — 기본 최신순(UI-10과 동일), 오래된순 선택 시 역순
      const sortDir = dom.getElementById('histSortOrder')?.value === 'asc' ? -1 : 1;
      const list = all.filter(r => !selectedDate || r.wbsDate === selectedDate)
        .sort((a, b) => sortDir * (b.wbsDate.localeCompare(a.wbsDate) || (b.savedAt || '').localeCompare(a.savedAt || '')));

      renderListControls('history', container, list.length, renderHistoryPage);
      if (list.length === 0) {
        container.innerHTML = all.length === 0
          ? `<div class="hist-empty">저장된 분석 결과가 없습니다.<br>WBS 업데이트 후 최종 저장을 눌러 기록을 남겨 주세요.</div>`
          : `<div class="hist-empty">조회된 데이터가 없습니다. 기준일 조건을 초기화해 주세요.</div>`;
        return;
      }

      const currentWbsDate = fmt(TODAY);
      let html = '<div class="hist-grid">';
      listSlice('history', list).forEach(r => {
        const isActive = r.wbsDate === currentWbsDate && r.fileName === CURRENT_SOURCE_NAME;
        const s = r.summary;
        const gap = s.actualRate - s.planRate;
        const gapStr = (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%p';
        const gapColor = gap < -0.5 ? 'c-red' : (gap > 0.5 ? 'c-green' : '');
        html += `
  <div class="hist-card${isActive ? ' active-snapshot' : ''}">
    <div class="hist-date-block">
  <div class="hist-wbs-date">${fmtDot(r.wbsDate)}<small>기준일</small></div>
  <span class="hist-active-badge badge-info">현재 분석 중</span>
    </div>
    <div class="hist-file-block">
  <div class="hist-filename" title="${esc(r.fileName)}">${esc(r.fileName)}</div>
  <div class="hist-saved-at">저장 ${fmtSavedAt(r.savedAt)}</div>
    </div>
    <div class="hist-stats">
  <div class="hs-item"><div class="hs-label">전체 TASK</div><div class="hs-value">${s.total}</div></div>
  <div class="hs-item"><div class="hs-label">완료</div><div class="hs-value c-green">${s.done}</div></div>
  <div class="hs-item"><div class="hs-label">지연</div><div class="hs-value ${s.delay > 0 ? 'c-red' : ''}">${s.delay}</div></div>
  <div class="hs-item"><div class="hs-label" title="기준일까지 경과일로 계산한 계획 진도(가중 합)">계획 공정율</div><div class="hs-value">${s.planRate}%</div></div>
  <div class="hs-item"><div class="hs-label">실적 공정율</div><div class="hs-value c-accent">${s.actualRate}%</div></div>
  <div class="hs-item"><div class="hs-label">Gap</div><div class="hs-value ${gapColor}">${gapStr}</div></div>
    </div>
    <div class="hist-footer">
  <div class="hist-actions">
    <button type="button" class="btn btn-primary" data-history-action="restore" data-analysis-id="${esc(r.id)}">불러오기</button>
    <button type="button" class="btn btn-secondary" data-history-action="download" data-analysis-id="${esc(r.id)}">파일 다운로드</button>
  </div>
    </div>
  </div>`;
      });
      html += '</div>';
      container.innerHTML = html;
    }).catch(error => { // DF-048: DB 실패와 실제 빈 목록을 구분합니다.
      if (!active || renderVersion !== historyRenderVersion || !state.isCurrent(request)) return;
      container.textContent = 'DB에서 분석 결과를 조회하지 못했습니다. 연결 상태를 확인하고 다시 조회하세요.';
      ui.toast.showToast('분석 결과 조회 오류: ' + error.message, 'err');
    });
  }

  function onHistSearchClick() {
    resetListPage('history');
    renderHistoryPage();
  }
  function bind({signal}) {
    active = true;
    root.addEventListener('click', e => {
      const button = e.target.closest('[data-history-action]');
      if (!button) return;
      const action = button.dataset.historyAction;
      if (action === 'search') onHistSearchClick();
      else { const id = Number(button.dataset.analysisId); if (!Number.isInteger(id)) return; if (action === 'restore') actions.restoreAnalysis(id); else if (action === 'download') actions.downloadAnalysisFile(id); }
    }, {signal});
  }
  function leave() { active = false; historyRenderVersion++; }
  return { renderHistoryPage, onHistSearchClick, bind, leave };
}
