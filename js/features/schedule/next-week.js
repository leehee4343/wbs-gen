// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createNextWeekScreen({ root, shared, state, domain, window, ui }) {
  let activeSignal;
  const { getWeekRange, addDays } = shared;
  const showToast = ui.toast.showToast, copyFallbackDialog = ui.dialogs.copyFallbackDialog;
  function render(model) {
    root.querySelector('#nextWeekRangeLabel2').textContent = `${shared.fmtShort(model.nMon)} ~ ${shared.fmtShort(model.nFri)}`;
    shared.renderTaskGroup(root.querySelector('#nextWeekList'), model.nextWeekTasks, '다음 주에 예정된 TASK가 없습니다.');
  }

  function copyNextWeekText() {
    const snapshot = state.getSnapshot();
    const { tasks: WBS_DATA, baseline: TODAY, sourceName: CURRENT_SOURCE_NAME } = snapshot;
    const signal = activeSignal;
    if (signal?.aborted) return;
    const text = domain.report.buildNextWeekText(WBS_DATA, TODAY, CURRENT_SOURCE_NAME);
    if (!text) { showToast('복사할 금주 한 일, 차주 할 일 또는 지연 업무가 없습니다.', ''); return; }
    const [wMon, wSun] = getWeekRange(TODAY);
    const thisWeekTasks = domain.schedule.getThisWeekWorkTasks(WBS_DATA, TODAY, wMon, wSun);
    const [nMon] = getWeekRange(addDays(TODAY, 7));
    const nFri = addDays(nMon, 4);
    const tasks = domain.schedule.getTasksInRange(WBS_DATA, TODAY, nMon, nFri);
    const delayTasks = domain.schedule.getDelayTasks(WBS_DATA, TODAY);

    window.navigator.clipboard.writeText(text)
      .then(() => { if (signal?.aborted) return; showToast(`금주 한 일 ${thisWeekTasks.length}건 · 차주 할 일 ${tasks.length}건 · 지연 업무 ${delayTasks.length}건 복사 완료`, 'ok'); })
      .catch(() => { if (signal?.aborted) return; copyFallbackDialog(text, '보고 텍스트 복사'); });
  }

  function bind({signal}) { activeSignal = signal; root.addEventListener('click', e => { if (e.target.closest('[data-schedule-action="copy"]')) copyNextWeekText(); }, {signal}); }

  return { render, bind, copyNextWeekText };
}
