// COR-003 2단계: 기존 동작을 보존한 순수 업무 모듈. DOM·저장소·전역 상태를 참조하지 않습니다.
export const REQ_HEADER = ['No', '고유번호', '요구사항 분류', '요구사항 명칭', '요구사항 정의', '세부내용', '수행방안(개발방안)', '변경내역', '변경근거(회의록 등)'];
export const REQ_CATEGORY_EXTRA = '추가 요구사항';

export function reqMatchesKeyword(r, kw) {
  if (!kw) return true;
  const hay = [r.code, r.title, r.definition, r.details, r.approach, r.change_note, r.change_basis].join(' ').toLowerCase();
  return hay.includes(kw.toLowerCase());
}

export function reqSafeFileName(name) { return String(name || '').replace(/[\\/:*?"<>|]/g, '_'); }

export function reqNextExrCode(existingRows) {
  let max = 0;
  existingRows.forEach(r => {
    const m = /^EXR-(\d+)$/i.exec((r.code || '').trim());
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return 'EXR-' + String(max + 1).padStart(3, '0');
}

export function reqBlankForm(existingRows) {
  return { code: reqNextExrCode(existingRows), category: REQ_CATEGORY_EXTRA, title: '', definition: '', details: '', approach: '', change_note: '', change_basis: '' };
}

export function parseReqWorkbookRows(wb, sheetToJson) {
  const ws = wb.Sheets[wb.SheetNames[0]];
  return sheetToJson(ws, { header: 1, defval: '', raw: false });
}

export function validateReqUploadRows(rows) {
  const errors = [];
  if (!rows || !rows.length) { errors.push({ row: '-', code: '-', col: '-', reason: '빈 파일입니다.' }); return { errors, parsed: [] }; }
  const headerIdx = rows.findIndex(r => REQ_HEADER.every((h, i) => String(r[i] ?? '').trim() === h));
  if (headerIdx === -1) {
    errors.push({ row: '-', code: '-', col: '-', reason: `헤더가 양식과 다릅니다. (${REQ_HEADER.join(', ')} 순서여야 합니다)` });
    return { errors, parsed: [] };
  }
  // 끝부분의 완전히 빈 행(엑셀 사용 범위 꼬리)만 건너뛰고, 중간 빈 행은 오류로 집계함(V11)
  let lastDataIdx = rows.length - 1 - headerIdx - 1;
  while (lastDataIdx >= 0 && !rows[headerIdx + 1 + lastDataIdx].some(c => String(c ?? '').trim() !== '')) lastDataIdx--;
  const dataRows = rows.slice(headerIdx + 1, headerIdx + 1 + lastDataIdx + 1);
  if (!dataRows.length) { errors.push({ row: '-', code: '-', col: '-', reason: '데이터 행이 없습니다.' }); return { errors, parsed: [] }; }

  const parsed = []; const seenCodes = new Map();
  dataRows.forEach((r, i) => {
    const rowNum = i + 1;
    if (!r.some(c => String(c ?? '').trim() !== '')) {
      errors.push({ row: rowNum, code: '-', col: '-', reason: '모든 항목이 비어 있는 행입니다.' });
      return;
    }
    const no = String(r[0] ?? '').trim();
    const code = String(r[1] ?? '').trim();
    const category = String(r[2] ?? '').trim();
    const title = String(r[3] ?? '').trim();
    const definition = String(r[4] ?? '').trim();
    const details = String(r[5] ?? '').trim();
    const approach = String(r[6] ?? '').trim();
    const change_note = String(r[7] ?? '').trim();
    const change_basis = String(r[8] ?? '').trim();

    if (String(rowNum) !== no) errors.push({ row: rowNum, code: code || '-', col: 'No', reason: `No가 순서(${rowNum})와 다릅니다.` });
    if (!code) errors.push({ row: rowNum, code: '-', col: '고유번호', reason: '고유번호가 비어 있습니다.' });
    if (!category) errors.push({ row: rowNum, code: code || '-', col: '요구사항 분류', reason: '요구사항 분류가 비어 있습니다.' });
    if (!title) errors.push({ row: rowNum, code: code || '-', col: '요구사항 명칭', reason: '요구사항 명칭이 비어 있습니다.' });
    if (code) {
      const key = code.toLowerCase();
      if (seenCodes.has(key)) errors.push({ row: rowNum, code, col: '고유번호', reason: `${rowNum}행과 ${seenCodes.get(key)}행의 고유번호가 중복됩니다.` });
      else seenCodes.set(key, rowNum);
    }
    const isExtra = category === REQ_CATEGORY_EXTRA && /^EXR-\d+$/i.test(code);
    parsed.push({ code, category, title, definition, details, approach, change_note, change_basis, sort_order: rowNum, is_extra: isExtra });
  });
  return { errors, parsed };
}
