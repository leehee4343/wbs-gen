// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createDashboardScreen({ root, shared }) {
  const { fmtShort, renderDashboardPreview, taskStatus, delayDays } = shared;
  function render(model) {
    const { tasks: WBS_DATA, thisWeekTasks, nextWeekTasks, delayTasks, wMon, wSun, nMon, nFri, planRate, actualRate } = model;
    const srcTag = root.querySelector('#srcTag');
    srcTag.textContent = '데이터 출처: ' + (model.sourceName || '-'); srcTag.title = model.sourceName || '';
    root.querySelector('#thisWeekRangeLabel').textContent = `${fmtShort(wMon)} ~ ${fmtShort(wSun)}`;
    root.querySelector('#nextWeekRangeLabel').textContent = `${fmtShort(nMon)} ~ ${fmtShort(nFri)}`;
    renderDashboardPreview(root.querySelector('#dashThisPreview'), thisWeekTasks, 4, '이번 주에 진행한 TASK가 없습니다.');
    renderDashboardPreview(root.querySelector('#dashNextPreview'), nextWeekTasks, 4, '다음 주에 예정된 TASK가 없습니다.');
    renderDashboardPreview(root.querySelector('#dashDelayPreview'), delayTasks, 4, '현재 지연된 TASK가 없습니다. 계획대로 진행 중입니다.', (a,b) => delayDays(b) - delayDays(a));
    // KPI
    root.querySelector('#kpiTotal').textContent = WBS_DATA.length;
    root.querySelector('#kpiThis').textContent = thisWeekTasks.length;
    root.querySelector('#kpiNext').textContent = nextWeekTasks.length;
    root.querySelector('#kpiDelay').textContent = delayTasks.length;
    root.querySelector('#kpiDone').textContent = WBS_DATA.filter(t => taskStatus(t) === 'done').length;

    // 공정율 게이지
    // 표시 자릿수(소수 1자리)로 반올림해 '-0.0%p' 같은 표기를 막습니다.
    // 화면에 보이는 계획·실적(소수 1자리) 값의 차이로 계산해 분석 결과 카드(저장 요약)와 같은 값을 표시(DF-015)
    const gap = Math.round((+actualRate.toFixed(1) - +planRate.toFixed(1)) * 10) / 10 || 0;
    root.querySelector('#phPlanRate').textContent = planRate.toFixed(1) + '%';
    root.querySelector('#phActualRate').textContent = actualRate.toFixed(1) + '%';
    root.querySelector('#phGapRate').textContent = (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%p';
    // 분석 결과 카드·상태 배지와 같은 3단계: -0.5 미만 빨강 / ±0.5 이내 기본색 / +0.5 초과 초록(IR-15)
    // 색은 인라인 style 대신 의미 클래스로(가이드 8장 인라인 스타일 금지, UI-03)
    const gapEl = root.querySelector('#phGapRate');
    gapEl.classList.toggle('is-danger', gap < -0.5); gapEl.classList.toggle('is-success', gap > 0.5);
    root.querySelector('#phDelayCnt').textContent = delayTasks.length + '건';
    root.querySelector('#phDelayCnt').classList.toggle('is-danger', delayTasks.length > 0);
    const mainLabel = root.querySelector('#phMainLabel');
    mainLabel.textContent = gap < -0.5 ? '계획 대비 지연 중' : (gap > 0.5 ? '계획 대비 선행 중' : '계획대로 진행 중');
    mainLabel.className = gap < -0.5 ? 'badge-danger' : (gap > 0.5 ? 'badge-success' : 'badge-info');
    root.querySelector('#gaugeLabel').innerHTML = actualRate.toFixed(1) + '%<span class="g-sub">실적</span>';
    root.querySelector('#gaugeSvg').setAttribute('aria-label', `실적 공정율 ${actualRate.toFixed(1)}%, 계획 공정율 ${planRate.toFixed(1)}%`);
    root.querySelector('#kpiDelay').closest('.kpi').classList.toggle('is-empty', delayTasks.length === 0);
    const circumference = 339.292;
    const offset = circumference - (circumference * Math.min(100, actualRate) / 100);
    root.querySelector('#gaugeFill').setAttribute('stroke-dashoffset', offset);   // 인라인 style 대신 SVG 속성(UI-03)

  }

  return { render };
}
