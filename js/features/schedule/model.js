// COR-003: 화면들이 같은 상태 스냅샷과 기존 업무 모듈의 계산 결과를 사용합니다.
export function createScheduleModel(snapshot, domain) {
  const { tasks, baseline, sourceName } = snapshot;
  const [wMon, wSun] = domain.date.getWeekRange(baseline);
  const [nMon, nSun] = domain.date.getWeekRange(domain.date.addDays(baseline, 7));
  const nFri = domain.date.addDays(nMon, 4);
  return { tasks, baseline, sourceName, wMon, wSun, nMon, nSun, nFri,
    thisWeekTasks: domain.schedule.getThisWeekWorkTasks(tasks, baseline, wMon, wSun),
    nextWeekTasks: domain.schedule.getTasksInRange(tasks, baseline, nMon, nFri),
    delayTasks: domain.schedule.getDelayTasks(tasks, baseline),
    planRate: domain.schedule.calcPlanRate(tasks, baseline),
    actualRate: domain.schedule.calcActualRate(tasks) };
}
