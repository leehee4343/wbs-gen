// COR-003 5단계: 이전한 일정 화면의 실제 구현입니다. 상태·서비스·UI 포트를 주입합니다.
export function createTreeScreen({ root, document, state, shared }) {
  const dom = { getElementById: id => root.querySelector('#' + id) };
  const { parseDate, fmtDot, esc, taskStatus, weightedProgress, progressBarHtml, groupBarTone, statusBarTone, delayDays, isDelayByDate, hasActualValue, badgeHtml } = shared;
  const CHEVRON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>`;
  function renderWbsTree() {
    const WBS_DATA = state.getSnapshot().tasks;
    const phaseFilter = dom.getElementById('filterPhase').value;
    const statusFilter = dom.getElementById('filterStatus').value;
    const kw = dom.getElementById('filterKeyword').value.trim().toLowerCase();

    const rows = WBS_DATA.filter(t => {
      if (phaseFilter && t.phase !== phaseFilter) return false;
      const st = taskStatus(t);
      if (statusFilter && st !== statusFilter) return false;
      if (kw && !(t.task || '').toLowerCase().includes(kw)) return false;
      return true;
    });

    if (rows.length === 0) {
      dom.getElementById('wbsTree').innerHTML = `<div class="empty-msg">조건에 맞는 TASK가 없습니다.</div>`;
      markTreeDepth(null);
      return;
    }

    // 단계 → 활동 → task 그룹핑 (원래 순서 유지)
    const phaseMap = new Map();
    rows.forEach(t => {
      const ph = t.phase || '기타';
      const ac = t.activity || '기타';
      if (!phaseMap.has(ph)) phaseMap.set(ph, new Map());
      const actMap = phaseMap.get(ph);
      if (!actMap.has(ac)) actMap.set(ac, []);
      actMap.get(ac).push(t);
    });

    const hasFilter = !!(phaseFilter || statusFilter || kw);
    let html = '';

    phaseMap.forEach((actMap, phase) => {
      const phaseTasks = [...actMap.values()].flat();
      const total = phaseTasks.length;
      const done  = phaseTasks.filter(t => taskStatus(t) === 'done').length;
      const delay = phaseTasks.filter(t => taskStatus(t) === 'delay').length;
      const prog  = phaseTasks.filter(t => taskStatus(t) === 'progress').length;
      const avgProg = total ? weightedProgress(phaseTasks) : 0;

      const isOpen = hasFilter ? 'open' : 'open'; // 기본 단계 펼침
      html += `
  <div class="tree-phase ${isOpen}">
    <div class="tree-phase-hd" role="button" tabindex="0" aria-expanded="true" data-tree-node=".tree-phase">
  <span class="tree-chevron">${CHEVRON_SVG}</span>
  <span class="tree-phase-name">${esc(phase)}</span>
  <div class="tree-phase-meta">
    <span class="tree-chip tc-total">${total}건</span>
    ${done  > 0 ? `<span class="tree-chip tc-done">완료 ${done}</span>` : ''}
    ${delay > 0 ? `<span class="tree-chip tc-delay">지연 ${delay}</span>` : ''}
    ${prog  > 0 ? `<span class="tree-chip tc-prog">진행 ${prog}</span>` : ''}
    ${progressBarHtml(avgProg, groupBarTone(delay, done, prog, total))}
  </div>
    </div>
    <div class="tree-phase-body">`;

      actMap.forEach((tasks, activity) => {
        const aDone  = tasks.filter(t => taskStatus(t) === 'done').length;
        const aDelay = tasks.filter(t => taskStatus(t) === 'delay').length;
        const aProg  = tasks.filter(t => taskStatus(t) === 'progress').length;
        const aAvg   = tasks.length ? weightedProgress(tasks) : 0;
        const actOpen = hasFilter ? 'open' : '';

        html += `
  <div class="tree-activity ${actOpen}">
    <div class="tree-act-hd" role="button" tabindex="0" aria-expanded="${actOpen ? 'true' : 'false'}" data-tree-node=".tree-activity">
      <span class="tree-chevron">${CHEVRON_SVG}</span>
      <span class="tree-act-name">${esc(activity)}</span>
      <div class="tree-act-meta">
        <span class="tree-chip tc-total">${tasks.length}건</span>
        ${aDelay > 0 ? `<span class="tree-chip tc-delay">지연 ${aDelay}</span>` : ''}
        ${aProg  > 0 ? `<span class="tree-chip tc-prog">진행 ${aProg}</span>` : ''}
        ${progressBarHtml(aAvg, groupBarTone(aDelay, aDone, aProg, tasks.length))}
      </div>
    </div>
    <div class="tree-act-body">`;

        tasks.forEach(t => {
          const st = taskStatus(t);
          const dd = delayDays(t);
          const start = parseDate(t.start), end = parseDate(t.end);
          const actualEnd = parseDate(t.actual_end);
          const dateStr = `${fmtDot(start)} ~ ${fmtDot(end)}${st === 'done' && actualEnd ? ` · 완료 ${fmtDot(actualEnd)}` : ''}`;
          const delayText = dd > 0
            ? `<span class="t-delaydays">${dd}일 지연</span>`
            : (st === 'delay' && isDelayByDate(t) ? `<span class="t-delaydays">마감일 도래</span>` : '');
          const rowCls = st === 'delay' ? 'is-delay' : (st === 'done' ? 'is-done' : '');
          const barCls = statusBarTone(st);
          const ap = t.actualProgress;
          const showDual = ap !== undefined && ap !== t.progress;
          const titleAttr = ` title="${esc(t.task + (t.deliverable ? ' | 산출물: ' + t.deliverable : ''))}"`;
          const noActual = !hasActualValue(t) && st !== 'upcoming';   // DF-031
          const pctText = noActual ? `${t.progress}% · <span class="missing">미입력</span>` : (showDual ? `${t.progress}% · <span class="actual" title="실적">${ap}%</span>` : `${t.progress}%`);

          html += `
      <div class="tree-task-row ${rowCls}">
        <div class="tree-task-badge">${badgeHtml(st)}</div>
        <div class="tree-task-name"${titleAttr}><span class="tree-task-text">${esc(t.task)}</span>${delayText}</div>
        <div class="tree-task-dates">${dateStr}</div>
        <div class="tree-task-bar">
          ${progressBarHtml(t.progress, barCls, pctText)}
        </div>
      </div>`;
        });

        html += `</div></div>`;
      });

      html += `</div></div>`;
    });

    dom.getElementById('wbsTree').innerHTML = html;
    markTreeDepth(hasFilter ? 'task' : 'activity');   // 처음 그릴 때의 펼침 상태와 맞춤
  }

  function toggleTreeNode(header, nodeSelector) {
    const open = header.closest(nodeSelector).classList.toggle('open');
    header.setAttribute('aria-expanded', String(open));
    markTreeDepth(null);   // 한 줄씩 직접 펼치면 어느 보기에도 해당하지 않음
  }

  function markTreeDepth(depth) {
    root.querySelectorAll('.tree-ctrl-bar [data-depth]').forEach(btn => {
      const active = btn.dataset.depth === depth;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function setTreeDepth(depth) {
    const setOpen = (selector, open) => root.querySelectorAll('#wbsTree ' + selector).forEach(el => {
      el.classList.toggle('open', open);
      const header = el.querySelector(':scope > .tree-phase-hd, :scope > .tree-act-hd');
      if (header) header.setAttribute('aria-expanded', String(open));
    });
    setOpen('.tree-phase', depth !== 'phase');
    setOpen('.tree-activity', depth === 'task');
    markTreeDepth(depth);
  }

  function initFilters() {
    const WBS_DATA = state.getSnapshot().tasks;
    const sel = dom.getElementById('filterPhase');
    sel.innerHTML = '<option value="">전체 단계</option>';
    const phases = [...new Set(WBS_DATA.map(t => t.phase))];
    phases.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p; opt.textContent = p;
      sel.appendChild(opt);
    });
  }
  function bind({signal}) {
    root.addEventListener('change', e => { if (['filterPhase','filterStatus'].includes(e.target.id)) renderWbsTree(); }, {signal});
    root.addEventListener('input', e => { if (e.target.id === 'filterKeyword') renderWbsTree(); }, {signal});
    root.addEventListener('click', e => { const depth = e.target.closest('[data-depth]'), node = e.target.closest('[data-tree-node]'); if (depth) setTreeDepth(depth.dataset.depth); else if (node) toggleTreeNode(node, node.dataset.treeNode); }, {signal});
    root.addEventListener('keydown', e => { const node = e.target.closest('[data-tree-node]'); if (node && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleTreeNode(node, node.dataset.treeNode); } }, {signal});
  }
  return { renderWbsTree, toggleTreeNode, markTreeDepth, setTreeDepth, initFilters, bind };
}
