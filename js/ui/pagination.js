// COR-003 4단계: 공통 책임의 실제 소유 모듈입니다. DOM·브라우저·호출 포트를 주입합니다.
export function createPaginationUi({ document }) {
  const LIST_PAGE_SIZES = [10, 30, 50, 100];
  const _listStates = {};
  function listState(key) {
    return _listStates[key] || (_listStates[key] = { page: 1, size: LIST_PAGE_SIZES[0], rerender: null });
  }

  function resetListPage(key) { listState(key).page = 1; }

  function listPageCount(key, total) { return Math.max(1, Math.ceil(total / listState(key).size)); }

  function listSlice(key, rows) {
    const st = listState(key);
    st.page = Math.min(Math.max(1, st.page), listPageCount(key, rows.length));
    return rows.slice((st.page - 1) * st.size, st.page * st.size);
  }

  function listOffset(key) { const st = listState(key); return (st.page - 1) * st.size; }

  function changeListPage(key, page) { const st = listState(key); st.page = page; st.rerender(); }

  function changeListSize(key, size) { const st = listState(key); st.size = Number(size); st.page = 1; st.rerender(); }

  function renderListControls(key, anchor, total, rerender) {
    const st = listState(key);
    st.rerender = rerender;
    const pages = listPageCount(key, total);
    st.page = Math.min(Math.max(1, st.page), pages);

    let top = document.getElementById('listTop-' + key);
    let bottom = document.getElementById('listPager-' + key);
    if (!top) {
      top = document.createElement('div');
      top.id = 'listTop-' + key;
      top.className = 'list-controls';
      anchor.before(top);
      bottom = document.createElement('nav');
      bottom.id = 'listPager-' + key;
      bottom.className = 'pagination-controls';
      bottom.setAttribute('aria-label', '목록 페이지 이동');
      anchor.after(bottom);
    }
    top.innerHTML = `<span class="grid-page-summary">${total ? st.page : 0} / ${total ? pages : 0} (총 ${total}개)</span>`
      + `<select class="form-control select-per-page" aria-label="목록 표시 개수" data-page-size="${key}">`
      + LIST_PAGE_SIZES.map(n => `<option value="${n}"${n === st.size ? ' selected' : ''}>${n}개씩</option>`).join('')
      + '</select>';

    const first = Math.floor((st.page - 1) / 10) * 10 + 1;
    const last = Math.min(first + 9, pages);
    const nav = (label, text, target, disabled) =>
      `<button type="button" class="btn-page-nav" aria-label="${label}"${disabled ? ' disabled' : ''} data-page-key="${key}" data-page-number="${target}">${text}</button>`;
    let html = nav('첫 페이지', '&lt;&lt;', 1, st.page === 1) + nav('이전 페이지', '&lt;', st.page - 1, st.page === 1);
    for (let n = first; n <= last; n++) {
      html += `<button type="button" class="btn-page-num${n === st.page ? ' active' : ''}" aria-label="${n} 페이지"${n === st.page ? ' aria-current="page"' : ''} data-page-key="${key}" data-page-number="${n}">${n}</button>`;
    }
    html += nav('다음 페이지', '&gt;', st.page + 1, st.page === pages) + nav('마지막 페이지', '&gt;&gt;', pages, st.page === pages);
    bottom.innerHTML = html;
  }
  let events;
  function init() {
    if (events) return;
    events = new AbortController();
    document.addEventListener('change', e => { const el = e.target.closest('[data-page-size]'); if (el) changeListSize(el.dataset.pageSize, el.value); }, { signal: events.signal });
    document.addEventListener('click', e => { const el = e.target.closest('[data-page-number]'); if (el && !el.disabled) changeListPage(el.dataset.pageKey, Number(el.dataset.pageNumber)); }, { signal: events.signal });
  }
  function dispose() { events?.abort(); events = null; }
  return { listState, resetListPage, listPageCount, listSlice, listOffset, changeListPage, changeListSize, renderListControls, init, dispose, LIST_PAGE_SIZES };
}
