// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createScheduleShared({ state, domain, format }) {
  const { parseDate, fmt, fmtDot, fmtShort, fmtSavedAt, getWeekRange, addDays } = domain.date;
  const { esc, progressBarHtml, statusBarTone, groupBarTone, badgeHtml } = format;
  const hasActualValue = domain.schedule.hasActualValue;
  const groupByPhase = domain.schedule.groupByPhase;
  const weightedProgress = domain.schedule.weightedProgress;
  const taskStatus = t => domain.schedule.taskStatus(t, state.getSnapshot().baseline);
  const delayDays = t => domain.schedule.delayDays(t, state.getSnapshot().baseline);
  const isDelayByDate = t => domain.schedule.isDelayByDate(t, state.getSnapshot().baseline);
  function taskRowHtml(t, showPlanActual = false) {
    const st = taskStatus(t);
    const start = parseDate(t.start), end = parseDate(t.end);
    const dateLabel = (start && end) ? `${fmtShort(start)} ~ ${fmtShort(end)}` : '-';
    const barTone = statusBarTone(st);
    const dd = delayDays(t);
    const ap = t.actualProgress;
    const progGap = (ap !== undefined && ap < t.progress) ? t.progress - ap : 0;
    const delayNote = dd > 0
      ? `<span class="t-delaydays">${dd}일 지연</span>`
      : (st === 'delay' && isDelayByDate(t) ? `<span class="t-delaydays">마감일 도래</span>` : '');
    const progGapNote = (progGap > 0 && dd === 0)
      ? `<span class="t-delaydays warn">실적 ${progGap}%p 미달</span>`
      : '';
    const phasePart = t.phase ? `<span class="m-tag">${esc(t.phase)}</span>` : '';
    const actPart = t.activity ? `<span class="t-activity">${esc(t.activity)}</span>` : '';
    const delivPart = t.deliverable ? `<span class="m-tag">산출물: ${esc(t.deliverable)}</span>` : '';

    // 실적 시트 값이 없으면 actualProgress에는 계획값이 복사되어 있으므로 값이 아닌 hasActual로 판단(DF-031)
    const hasActual = hasActualValue(t);
    const hasDiff = hasActual && ap !== t.progress;
    let progressHtml;
    if (showPlanActual || hasDiff || (!hasActual && st === 'delay')) {   // 예정 행에는 실적 미입력을 표시하지 않음(DF-031)
      const actualValue = hasActual ? ap : 0;
      const diff = actualValue - t.progress;
      const gapClass = diff < 0 ? 'behind' : 'ahead';
      const gapStr = (diff > 0 ? '+' : '') + diff + '%p';
      const gapBadge = hasActual ? `<span class="gap-badge ${gapClass}">${gapStr}</span>` : '<span class="gap-badge behind">실적 미입력</span>';
      // 막대 이름은 엑셀 값임을 드러내 대시보드 '계획 공정율'(경과일 기준)과 구분(IR-02)
      progressHtml = `
  <div class="dual-bar-wrap">
    <div class="dual-bar-row">
      <span class="dual-bar-label" title="엑셀 계획 진척율(G열)">계획 진척</span>
      ${progressBarHtml(t.progress)}
    </div>
    <div class="dual-bar-sep"></div>
    <div class="dual-bar-row">
      <span class="dual-bar-label" title="엑셀 실적 진척율(실적 시트 G열)">실적 진척</span>
      ${progressBarHtml(actualValue, 'is-done', hasActual ? actualValue + '%' : '-')}
    </div>
    ${gapBadge}
  </div>`;
    } else {
      progressHtml = progressBarHtml(t.progress, barTone);
    }

    return `
    <div class="task-row ${st === 'delay' ? 'is-delay' : ''}">
  ${badgeHtml(st)}
  <div class="task-info">
    <div class="t-name">${esc(t.task)}</div>
    <div class="t-meta">${phasePart}${actPart}${delivPart}${delayNote}${progGapNote}</div>
  </div>
  ${progressHtml}
  <div class="task-date">${dateLabel}</div>
    </div>`;
  }

  function renderTaskGroup(container, list, emptyMsg, emptyGood, showPlanActual = false, keepOrder = false) {
    if (list.length === 0) {
      container.innerHTML = `<div class="empty-msg ${emptyGood ? 'good' : ''}">${emptyMsg}</div>`;
      return;
    }
    const grouped = groupByPhase(list);
    let html = '';
    grouped.forEach((tasks, phase) => {
      html += `<div class="phase-group"><h3 class="phase-title">${esc(phase)}<span class="phase-count">${tasks.length}건</span></h3>`;
      if (!keepOrder) tasks.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      tasks.forEach(t => html += taskRowHtml(t, showPlanActual));
      html += `</div>`;
    });
    container.innerHTML = html;
  }

  function renderDashboardPreview(container, list, max, emptyMsg, sortFn) {
    if (list.length === 0) {
      container.innerHTML = `<div class="empty-msg good">${emptyMsg}</div>`;
      return;
    }
    const sorted = sortFn ? [...list].sort(sortFn) : [...list].sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    const top = sorted.slice(0, max);
    let html = '<div class="phase-group">';
    top.forEach(t => html += taskRowHtml(t));
    html += '</div>';
    if (sorted.length > max) {
      html += `<div class="empty-msg more">외 ${sorted.length - max}건이 더 있습니다.</div>`;
    }
    container.innerHTML = html;
  }

  return { esc, progressBarHtml, statusBarTone, groupBarTone, badgeHtml, taskRowHtml, renderTaskGroup, renderDashboardPreview, parseDate, fmt, fmtDot, fmtShort, fmtSavedAt, getWeekRange, addDays, hasActualValue, weightedProgress, taskStatus, delayDays, isDelayByDate };
}
