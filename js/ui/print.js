// COR-003 4단계: 공통 책임의 실제 소유 모듈입니다. DOM·브라우저·호출 포트를 주입합니다.
export function createPrintUi({ document, window, showToast }) {

  function initPageTools() {
    const ICON_PRINT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></svg>';
    const ICON_PDF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /><path d="M12 12v6" /><path d="m9 15 3 3 3-3" /></svg>';
    document.querySelectorAll('.page .page-header').forEach(header => {
      const title = header.querySelector('.page-title');
      if (!title || header.querySelector('.page-title-group')) return;
      const group = document.createElement('div');
      group.className = 'page-title-group';
      title.replaceWith(group);
      group.appendChild(title);
      const tools = document.createElement('div');
      tools.className = 'page-tools';
      tools.innerHTML = `<button type="button" class="btn-page-tool" data-ui-action="print" title="인쇄" aria-label="현재 화면 인쇄">${ICON_PRINT}</button>`
        + `<button type="button" class="btn-page-tool" data-ui-action="pdf" title="PDF 저장" aria-label="현재 화면 PDF 저장">${ICON_PDF}</button>`;
      group.appendChild(tools);
    });
  }

  function printPage(asPdf) {
    if (asPdf) showToast('인쇄 창의 대상에서 "PDF로 저장"을 선택해 주세요.', 'info');
    setTimeout(() => window.print(), asPdf ? 300 : 0);
  }

  return { initPageTools, printPage };
}
