// COR-003 2단계: 기존 동작을 보존한 순수 업무 모듈. DOM·저장소·전역 상태를 참조하지 않습니다.
import { parseDate, fmt, getWeekRange, addDays, rangesOverlap } from './date.js';
import { isDone, hasProgressGap, hasActualValue, STATUS_LABEL } from './schedule.js';

export function buildNextWeekText(data, baseline, sourceName, includeEmpty = false) {
  const taskDelayDays = t => {
    const end = parseDate(t.end);
    if (!end || isDone(t)) return 0;
    return Math.max(0, Math.round((baseline - end) / 86400000));
  };
  const isDelayByBaseline = t => {
    const end = parseDate(t.end);
    // 마감 당일은 아직 지연이 아님 — 화면의 지연 판정(isDelayByDate, BR-06)과 같게(IR-01)
    return !!(end && !isDone(t) && baseline > end);
  };
  const isInProgress = t => {
    const start = parseDate(t.start), end = parseDate(t.end);
    return !isDone(t) && start && start <= baseline && (!end || end >= baseline);
  };
  const taskStatusFor = t => {
    if (isDone(t)) return 'done';
    if (isDelayByBaseline(t)) return 'delay';
    return isInProgress(t) ? 'progress' : 'upcoming';
  };
  const delaySorted = data.filter(t => !isDone(t) && (isDelayByBaseline(t) || (isInProgress(t) && hasProgressGap(t))))
    .sort((a, b) => taskDelayDays(b) - taskDelayDays(a) || ((b.progress - (b.actualProgress ?? b.progress)) - (a.progress - (a.actualProgress ?? a.progress))));
  // 지연 업무 화면과 같이 단계·활동으로 묶음(가장 심각한 업무가 있는 묶음부터, 묶음 안은 심각도 순) — 같은 단계 제목이 두 번 나오지 않게(DF-013)
  const groupOrder = new Map();
  delaySorted.forEach(t => {
    if (!groupOrder.has(t.phase)) groupOrder.set(t.phase, new Map());
    const acts = groupOrder.get(t.phase);
    if (!acts.has(t.activity)) acts.set(t.activity, []);
    acts.get(t.activity).push(t);
  });
  const delayTasks = [...groupOrder.values()].flatMap(acts => [...acts.values()].flat());
  const [nMon, nSun] = getWeekRange(addDays(baseline, 7));
  const nFri = addDays(nMon, 4);
  const tasks = data.filter(t => {
    if (isDone(t)) return false;
    const start = parseDate(t.start), end = parseDate(t.end);
    return start && end && rangesOverlap(start, end, nMon, nFri);
  });
  const [wMon, wSun] = getWeekRange(baseline);
  const wRangeStr = `${fmt(wMon)} ~ ${fmt(wSun)}`;
  const thisWeekTasks = data.filter(t => {
    const start = parseDate(t.start), end = parseDate(t.end);
    if (!start || !end) return false;
    if (isDone(t)) {
      const completedOn = parseDate(t.actual_end) || end;
      return completedOn >= wMon && completedOn <= wSun;
    }
    return taskStatusFor(t) !== 'upcoming' && rangesOverlap(start, end, wMon, wSun);
  });

  if (!includeEmpty && thisWeekTasks.length === 0 && tasks.length === 0 && delayTasks.length === 0) return '';

  const rangeStr = `${fmt(nMon)} ~ ${fmt(nFri)}`;
  const lines = [];

  lines.push(`[금주 한 일] ${wRangeStr}`);
  lines.push('');

  if (thisWeekTasks.length === 0) {
    lines.push('이번 주에 진행한 업무가 없습니다.');
  } else {
    let lastThisPhase = '', lastThisAct = '';
    thisWeekTasks.forEach((t, i) => {
      if (t.phase && t.phase !== lastThisPhase) {
        lines.push(`▣ ${t.phase}`);
        lastThisPhase = t.phase; lastThisAct = '';
      }
      if (t.activity && t.activity !== lastThisAct) {
        lines.push(`  ◆ ${t.activity}`);
        lastThisAct = t.activity;
      }
      const st = STATUS_LABEL[taskStatusFor(t)] || '';
      const pct = t.progress != null ? ` (계획 ${t.progress}%)` : '';
      const ap  = hasActualValue(t) ? ` / 실적 ${t.actualProgress}%` : '';   // 실적 미입력은 보고 텍스트에서 생략(DF-031)
      const start = t.start ? ` ${t.start}` : '';
      const end   = t.end   ? ` ~ ${t.end}` : '';
      lines.push(`    ${i + 1}. [${st}] ${t.task}${pct}${ap} |${start}${end}`);
    });
  }

  lines.push('');
  lines.push(`[차주 할 일] ${rangeStr}`);
  lines.push('');

  if (tasks.length === 0) {
    lines.push('다음 주에 예정된 TASK가 없습니다.');
  } else {
    let lastPhase = '', lastAct = '';
    tasks.forEach((t, i) => {
      if (t.phase && t.phase !== lastPhase) {
        lines.push(`▣ ${t.phase}`);
        lastPhase = t.phase; lastAct = '';
      }
      if (t.activity && t.activity !== lastAct) {
        lines.push(`  ◆ ${t.activity}`);
        lastAct = t.activity;
      }
      const st = STATUS_LABEL[taskStatusFor(t)] || '';
      const pct = t.progress != null ? ` (계획 ${t.progress}%)` : '';
      const ap  = hasActualValue(t) && t.actualProgress !== t.progress
        ? ` / 실적 ${t.actualProgress}%` : '';
      const start = t.start ? ` ${t.start}` : '';
      const end   = t.end   ? ` ~ ${t.end}` : '';
      lines.push(`    ${i + 1}. [${st}] ${t.task}${pct}${ap} |${start}${end}`);
    });
  }

  lines.push('');
  lines.push(`[지연 업무] 기준일 ${fmt(baseline)}`);
  lines.push('');

  if (delayTasks.length === 0) {
    lines.push('지연 업무가 없습니다.');
  } else {
    let lastDelayPhase = '', lastDelayAct = '';
    delayTasks.forEach((t, i) => {
      if (t.phase && t.phase !== lastDelayPhase) {
        lines.push(`▣ ${t.phase}`);
        lastDelayPhase = t.phase; lastDelayAct = '';
      }
      if (t.activity && t.activity !== lastDelayAct) {
        lines.push(`  ◆ ${t.activity}`);
        lastDelayAct = t.activity;
      }
      const dd = taskDelayDays(t);
      const gap = t.actualProgress != null ? t.progress - t.actualProgress : 0;
      const issue = isDelayByBaseline(t) ? `${dd}일 지연` : `실적 ${gap}%p 미달`;
      const pct = t.progress != null ? ` (계획 ${t.progress}%)` : '';
      const ap = hasActualValue(t) ? ` / 실적 ${t.actualProgress}%` : '';
      const start = t.start ? ` ${t.start}` : '';
      const end = t.end ? ` ~ ${t.end}` : '';
      lines.push(`    ${i + 1}. [${issue}] ${t.task}${pct}${ap} |${start}${end}`);
    });
  }

  lines.push('');
  lines.push(`※ 기준일: ${fmt(baseline)} / 출처: ${sourceName}`);
  return lines.join('\n');
}

export function emailjsPayloadExceedsLimit(payload) {
  return new TextEncoder().encode(JSON.stringify(payload)).length > 50000;
}
