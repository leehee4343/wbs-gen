// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createDelayScreen({ root, shared }) {

  function render(model) {
    const delayTasks = model.delayTasks;
    shared.renderTaskGroup(root.querySelector('#delayList'), delayTasks, '현재 지연된 TASK가 없습니다. 계획대로 진행 중입니다.', true, false, true);
    const dateCnt = delayTasks.filter(t => shared.isDelayByDate(t)).length;
    const gapCnt = delayTasks.length - dateCnt;
    const breakdown = dateCnt > 0 && gapCnt > 0 ? `마감 초과 ${dateCnt}건 · 실적 미달 ${gapCnt}건` : gapCnt > 0 ? `실적 미달 ${gapCnt}건` : `마감 초과 ${dateCnt}건`;
    root.querySelector('#delayCountLabel').textContent = `총 ${delayTasks.length}건 (${breakdown})`;
  }

  return { render };
}
