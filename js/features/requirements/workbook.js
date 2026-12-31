// COR-003 7단계: 엑셀 서식·출력 구현.
export function createRequirementsWorkbook({ model, document, window, state, services, domain, ui, lifetime, lives, getApi, setResizeStop, stopResize, attachmentSessions }) {
  const WbsState = state, WbsServices = services, WbsDomain = domain;
  const reqFilteredList = (...args) => getApi().reqFilteredList(...args);
  const reqSafeFileName = (...args) => getApi().reqSafeFileName(...args);
  const showToast = (...args) => getApi().showToast(...args);
function reqThinBorder() {
  const side = { style: 'thin', color: { argb: 'FFBFBFBF' } };
  return { top: side, bottom: side, left: side, right: side };
}

async function buildReqWorkbook(rows) {
  const wb = new window.ExcelJS.Workbook();
  const ws = wb.addWorksheet('요구사항 명세서', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws.columns = model.REQ_COL_WIDTHS.map(w => ({ width: w }));
  ws.mergeCells('A1:I1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `${state.getSnapshot().project ? state.getSnapshot().project.name : ''} 요구사항 명세서`;
  titleCell.font = { name: '나눔고딕', size: 30, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  ws.getRow(1).height = 83.25;

  const headerRow = ws.getRow(2);
  model.REQ_HEADER.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: '나눔고딕', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE6F1' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = reqThinBorder();
  });

  rows.forEach((r, i) => {
    const row = ws.getRow(3 + i);
    const values = [i + 1, r.code, r.category, r.title, r.definition, r.details, r.approach, r.change_note, r.change_basis];
    values.forEach((val, ci) => {
      const cell = row.getCell(ci + 1);
      cell.value = val;
      cell.alignment = ci <= 2 ? { horizontal: 'center', vertical: 'top', wrapText: true } : { horizontal: 'left', vertical: 'top', wrapText: true };
      cell.border = reqThinBorder();
    });
  });
  return wb;
}

async function reqDownloadWorkbook(rows, filenameSuffix) {
  const lease = lifetime.begin('download');
  if (!state.getSnapshot().project) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
  const wb = await buildReqWorkbook(rows);
  const buf = await wb.xlsx.writeBuffer();
  if (!lifetime.isCurrent(lease)) return;
  const blob = new window.Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  a.href = url;
  a.download = `요구사항명세서_${reqSafeFileName(state.getSnapshot().project.name)}_${filenameSuffix}_${dateStr}.xlsx`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function downloadReqTemplate() { reqDownloadWorkbook([], '양식'); }

function downloadReqAll() { reqDownloadWorkbook(model._reqAll, '전체'); }

function downloadReqSearch() { reqDownloadWorkbook(reqFilteredList(), '검색결과'); }
  return { reqThinBorder, buildReqWorkbook, reqDownloadWorkbook, downloadReqTemplate, downloadReqAll, downloadReqSearch };
}
