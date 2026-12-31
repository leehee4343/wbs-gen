// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createThisWeekScreen({ root, shared }) {

  function render(model) {
    root.querySelector('#thisWeekRangeLabel2').textContent = `${shared.fmtShort(model.wMon)} ~ ${shared.fmtShort(model.wSun)}`;
    shared.renderTaskGroup(root.querySelector('#thisWeekList'), model.thisWeekTasks, '이번 주에 진행한 TASK가 없습니다.', false, true);
  }

  return { render };
}
