// COR-003 2단계: 기존 동작을 보존한 순수 업무 모듈. DOM·저장소·전역 상태를 참조하지 않습니다.
import { parseDate, rangesOverlap } from './date.js';

export const STATUS_LABEL = { done: '완료', delay: '지연', progress: '진행중', upcoming: '예정' };

export function hasActualValue(t) { return t.hasActual !== false && t.actualProgress !== undefined && t.actualProgress !== null; }

export function isDone(t) {
  // 완료 여부는 실적 시트의 공정율 100%만 기준으로 삼습니다.
  // 계획 시트의 진척율/K열/N열, 실적 시트의 상태/완료일은 공정율 100%를 대체하지 않습니다.
  return t.hasActual && t.actualProgress >= 100;
}

export function delayDays(t, baseline) {
  const end = parseDate(t.end);
  if (!end || isDone(t)) return 0;
  const diff = Math.round((baseline - end) / 86400000);
  return diff > 0 ? diff : 0;
}

export function isDelayByDate(t, baseline) {
  const end = parseDate(t.end);
  // 기준일 당일 마감 업무는 "진행중"으로 처리 (당일 자정 이후로 넘겨야 지연)
  return !!(end && !isDone(t) && baseline > end);
}

export function taskStatus(t, baseline) {
  if (isDone(t)) return 'done';
  if (isDelayByDate(t, baseline)) return 'delay';
  const start = parseDate(t.start), end = parseDate(t.end);
  if (start && start <= baseline && (!end || end >= baseline)) return 'progress';
  return 'upcoming';
}

export function groupByPhase(list) {
  const map = new Map();
  list.forEach(t => {
    const key = t.phase || '기타';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(t);
  });
  return map;
}

export function getTasksInRange(tasks, baseline, rangeStart, rangeEnd, excludeUpcoming = false) {
  return tasks.filter(t => {
    if (isDone(t)) return false;
    const st = taskStatus(t, baseline);
    if (excludeUpcoming && st === 'upcoming') return false;
    const s = parseDate(t.start), e = parseDate(t.end);
    if (!s || !e) return false;
    return rangesOverlap(s, e, rangeStart, rangeEnd);
  });
}

export function getThisWeekWorkTasks(tasks, baseline, rangeStart, rangeEnd) {
  return tasks.filter(t => {
    const start = parseDate(t.start), end = parseDate(t.end);
    if (!start || !end) return false;

    // 완료 업무는 실제 완료일(없으면 계획 완료일)을 기준으로 금주 실적으로 포함합니다.
    if (isDone(t)) {
      const completedOn = parseDate(t.actual_end) || end;
      return completedOn >= rangeStart && completedOn <= rangeEnd;
    }

    // 미완료 업무는 금주 일정과 겹치면서 이미 시작된 진행·지연 업무만 포함합니다.
    return taskStatus(t, baseline) !== 'upcoming' && rangesOverlap(start, end, rangeStart, rangeEnd);
  });
}

export function weightedProgress(tasks) {
  const totalW = tasks.reduce((s, t) => s + (t.weight || 0), 0) || 1;
  return Math.round(tasks.reduce((s, t) => s + (t.weight || 0) * t.progress, 0) / totalW);
}

export function hasProgressGap(t) {
  return t.actualProgress !== undefined && t.actualProgress < t.progress;
}

export function getDelayTasks(tasks, baseline) {
  return tasks.filter(t => {
    if (isDone(t)) return false;
    if (isDelayByDate(t, baseline)) return true;                                      // 계획완료일 초과
    if (taskStatus(t, baseline) === 'progress' && hasProgressGap(t)) return true;     // 실적 미달
    return false;
  }).sort((a, b) => {
    const ddA = delayDays(a, baseline), ddB = delayDays(b, baseline);
    if (ddA !== ddB) return ddB - ddA;                                       // 일정 지연 먼저
    const gapA = (a.progress - (a.actualProgress ?? a.progress));
    const gapB = (b.progress - (b.actualProgress ?? b.progress));
    return gapB - gapA;                                                      // 갭 큰 순
  });
}

export function calcPlanRate(tasks, baseline) {
  const totalW = tasks.reduce((s, t) => s + (t.weight || 0), 0) || 1;
  let acc = 0;
  tasks.forEach(t => {
    const s = parseDate(t.start), e = parseDate(t.end);
    const w = t.weight || 0;
    if (!s || !e) return;
    if (baseline >= e) { acc += w; }
    else if (baseline >= s) {
      const span = (e - s) / 86400000 + 1;
      const passed = (baseline - s) / 86400000 + 1;
      acc += w * Math.min(1, passed / span);
    }
  });
  return acc / totalW * 100;
}

export function calcActualRate(tasks) {
  const totalW = tasks.reduce((s, t) => s + (t.weight || 0), 0) || 1;
  const acc = tasks.reduce((s, t) => {
    const prog = (t.actualProgress !== undefined ? t.actualProgress : t.progress) / 100;
    return s + (t.weight || 0) * prog;
  }, 0);
  return acc / totalW * 100;
}
