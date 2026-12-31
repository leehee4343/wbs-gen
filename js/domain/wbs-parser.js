// COR-003 2단계: 기존 동작을 보존한 순수 업무 모듈. DOM·저장소·전역 상태를 참조하지 않습니다.
export function excelDateToStr(v) {
  if (v instanceof Date) {
    // SheetJS가 생성한 날짜 객체가 미세한 시간 연산 오차로 자정 경계선(KST 23:59:08 등)에 걸려 하루 밀리는 현상을 방지하기 위해 12시간 오프셋을 더합니다.
    const offsetDate = new Date(v.getTime() + 12 * 60 * 60 * 1000);
    const y = offsetDate.getFullYear(), m = ('0' + (offsetDate.getMonth() + 1)).slice(-2), d = ('0' + offsetDate.getDate()).slice(-2);
    return `${y}-${m}-${d}`;
  }
  // Excel 시리얼 숫자 → 날짜 변환 (Excel epoch: 1899-12-30 기준, 1900 윤년 버그 포함)
  if (typeof v === 'number' && v > 1 && v < 100000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    const y = d.getUTCFullYear(), mm = ('0' + (d.getUTCMonth() + 1)).slice(-2), dd = ('0' + d.getUTCDate()).slice(-2);
    return `${y}-${mm}-${dd}`;
  }
  // 문자열 날짜 (예: "2026-06-18")
  if (typeof v === 'string') {
    const m = v.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if (m) return `${m[1]}-${('0'+m[2]).slice(-2)}-${('0'+m[3]).slice(-2)}`;
  }
  return null;
}

export function oneLine(v) { return String(v).replace(/\s*\r?\n\s*/g, ' ').trim(); }

export function createWbsParser({ decodeRange, sheetToJson }) {
  function sheetRows(sheet, origin) {
    if (!sheet || !sheet['!ref']) return { rows: [], origin: null };
    const range = decodeRange(sheet['!ref']);
    const start = { r: range.s.r, c: range.s.c };
    range.s.r = 0; range.s.c = 0;
    const abs = sheetToJson(sheet, { header: 1, raw: true, defval: null, range });
    if (!origin) {
      origin = start;
      outer: for (let r = 0; r < Math.min(abs.length, 30); r++) {
        const row = abs[r] || [];
        for (let c = 0; c < row.length; c++) {
          if (typeof row[c] === 'string' && row[c].trim().toUpperCase() === 'TASK' && r >= 8 && c >= 3) {
            origin = { r: r - 8, c: c - 3 };
            break outer;
          }
        }
      }
    }
    return { rows: abs.slice(origin.r).map(row => (row || []).slice(origin.c)), origin };
  }

  function parseWbsWorkbook(workbook) {
    const planName = workbook.SheetNames.find(n => n.includes('계획')) || workbook.SheetNames[0];
    const actName  = workbook.SheetNames.find(n => n.includes('실적') || n.includes('실행'));

    const ws   = workbook.Sheets[planName];
    const plan = sheetRows(ws);
    const rows = plan.rows;

    // 실적 시트 (없으면 null). 실적 시트에 머리글이 없으면 계획 시트와 같은 위치로 읽음(DF-009)
    let actRows = null;
    if (actName) {
      const act = sheetRows(workbook.Sheets[actName]);
      const hasHeader = (act.rows[8] || []).some(v => typeof v === 'string' && v.trim().toUpperCase() === 'TASK');
      actRows = hasHeader ? act.rows : sheetRows(workbook.Sheets[actName], plan.origin).rows;
    }

    // 아래 행·열 번호는 sheetRows 기준점(TASK 머리글 = 9행 D열) 기준
    // row[5][3] = "Today" 레이블, row[5][4] = 기준일 날짜
    const todayCell = (rows[5] || [])[4];
    const todayStr = excelDateToStr(todayCell) || null;

    const data = [];
    let curPhase = null, curActivity = null;
    for (let r = 9; r < rows.length; r++) {
      const row = rows[r] || [];
      const phase       = row[1];   // B열: 단계
      const activity    = row[2];   // C열: 활동
      const task        = row[3];   // D열: TASK
      const weight      = row[4];   // E열: 가중치
      const deliverable = row[5];   // F열: 산출물
      const progress    = row[6];   // G열: 계획 진척율 (0~1)
      const start       = row[11];  // L열: 시작
      const end         = row[12];  // M열: 계획완료

      // 셀 안 줄바꿈(엑셀 Alt+Enter는 \n, 일부 파일은 \r\n)을 공백 하나로 바꿈 — 보고 텍스트가 줄에서 끊기지 않게(DF-020)
      if (phase)    curPhase    = oneLine(phase);
      if (activity) curActivity = oneLine(activity);
      if (!task || typeof task !== 'string') continue;

      // 실적 시트에서 동일 행 진척율 읽기
      const actRow = actRows ? (actRows[r] || []) : [];
      const actProg = actRow[6];
      const actStatus = actRow[10];  // 실적 시트 K열: 진행상태
      const actEnd = actRow[13];     // 실적 시트 N열: 실제완료
      const hasActual = typeof actProg === 'number';
      const planProgress   = Math.round((typeof progress === 'number' ? progress : 0) * 100);
      const actualProgress = hasActual
        ? Math.round(actProg * 100)
        : planProgress;   // 실적 시트 없으면 계획과 동일

      data.push({
        phase: curPhase, activity: curActivity, task: oneLine(task),
        weight: typeof weight === 'number' ? weight : 0,
        deliverable: deliverable ? oneLine(deliverable) : '',
        progress: planProgress,
        actualProgress,
        hasActual,
        status: typeof actStatus === 'number' ? actStatus : 0,
        start: excelDateToStr(start),
        end: excelDateToStr(end),
        actual_end: excelDateToStr(actEnd)
      });
    }
    return { tasks: data, todayStr };
  }
  return { sheetRows, parseWbsWorkbook };
}
