    /* ===================== 프로젝트 전역 상태 ===================== */
    let _currentProject = null; // { id, name, description, start_date, end_date }
    const GEN_PROJECT_KEY = 'WBS_GEN_CURRENT_PROJECT_ID';
    let _authCallback = null; // requireAuthThen 용 콜백

    /* ===================== Supabase 클라우드 연동 유틸 ===================== */
    let _supabaseClient = null;

    function getSupabaseConfig() {
      const localUrl = localStorage.getItem('WBS_SUPABASE_URL');
      const localKey = localStorage.getItem('WBS_SUPABASE_ANON_KEY');
      if (localUrl && localKey) {
        // 배포 설정과 같은 프로젝트 주소면 배포 설정의 전용 스키마(wbs_gen)도 함께 사용 — 없으면 public을 찾아 연동 실패(DF-021)
        const deployed = window.WBS_SUPABASE_CONFIG || {};
        const schema = deployed.schema && deployed.url === localUrl ? deployed.schema : undefined;
        return { url: localUrl, anonKey: localKey, schema };
      }
      if (window.WBS_SUPABASE_CONFIG && window.WBS_SUPABASE_CONFIG.url && window.WBS_SUPABASE_CONFIG.anonKey) {
        return window.WBS_SUPABASE_CONFIG;
      }
      return { url: '', anonKey: '' };
    }

    function getSupabaseClient() {
      if (_supabaseClient) return _supabaseClient;
      const config = getSupabaseConfig();
      if (config.url && config.anonKey) {
        try {
          // 배포 설정에 schema가 있으면 그 스키마의 테이블을 사용(Pro 프로젝트의 전용 스키마 wbs_gen)
          _supabaseClient = supabase.createClient(config.url, config.anonKey, config.schema ? { db: { schema: config.schema } } : undefined);
          return _supabaseClient;
        } catch (e) {
          console.error("Supabase client init error:", e);
        }
      }
      return null;
    }

    function arrayBufferToBase64(buffer) {
      let binary = '';
      const bytes = new Uint8Array(buffer);
      const len = bytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return window.btoa(binary);
    }

    function base64ToArrayBuffer(base64) {
      const binary_string = window.atob(base64);
      const len = binary_string.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
      }
      return bytes.buffer;
    }

    const DEFAULT_WBS_DATA = [];
    const DEFAULT_WBS_TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${('0'+(d.getMonth()+1)).slice(-2)}-${('0'+d.getDate()).slice(-2)}`; })();
    let WBS_DATA = DEFAULT_WBS_DATA;
    let CURRENT_SOURCE_NAME = "";

    /* 목록 공통: 10·30·50·100개씩 보기 + 페이징(가이드 5.3.4의 표시 형식) */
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

    // anchor(표 래퍼 또는 목록 영역) 위에 건수 선택, 아래에 페이지 번호를 그린다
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
        + `<select class="form-control select-per-page" aria-label="목록 표시 개수" onchange="changeListSize('${key}', this.value)">`
        + LIST_PAGE_SIZES.map(n => `<option value="${n}"${n === st.size ? ' selected' : ''}>${n}개씩</option>`).join('')
        + '</select>';

      const first = Math.floor((st.page - 1) / 10) * 10 + 1;
      const last = Math.min(first + 9, pages);
      const nav = (label, text, target, disabled) =>
        `<button type="button" class="btn-page-nav" aria-label="${label}"${disabled ? ' disabled' : ''} onclick="changeListPage('${key}', ${target})">${text}</button>`;
      let html = nav('첫 페이지', '&lt;&lt;', 1, st.page === 1) + nav('이전 페이지', '&lt;', st.page - 1, st.page === 1);
      for (let n = first; n <= last; n++) {
        html += `<button type="button" class="btn-page-num${n === st.page ? ' active' : ''}" aria-label="${n} 페이지"${n === st.page ? ' aria-current="page"' : ''} onclick="changeListPage('${key}', ${n})">${n}</button>`;
      }
      html += nav('다음 페이지', '&gt;', st.page + 1, st.page === pages) + nav('마지막 페이지', '&gt;&gt;', pages, st.page === pages);
      bottom.innerHTML = html;
    }

    /* === wbs_gen_analyses 기반 저장/조회 (프로젝트 범용) === */

    function supabaseAddOrUpdate(record, existingId = null) {
      if (!_currentProject) return Promise.reject(new Error('프로젝트를 먼저 선택하세요.'));
      const client = getSupabaseClient();
      if (!client) return Promise.reject(new Error('Supabase not connected'));

      const dbRecord = {
        project_id: _currentProject.id,
        wbs_date: record.wbsDate,
        file_name: record.fileName,
        file_data: record.fileData ? arrayBufferToBase64(record.fileData) : null,
        tasks: record.tasks,
        summary: record.summary,
        saved_at: record.savedAt
      };

      const save = existingId
        ? client.from('wbs_gen_analyses').update(dbRecord).eq('id', existingId).select('id')
        : client.from('wbs_gen_analyses').insert(dbRecord).select('id');

      return save.then(({ data, error }) => {
        if (error) throw error;
        if (data && data.length > 0) return data[0].id;
        return client.from('wbs_gen_analyses').insert(dbRecord).select('id').then(({ data: inserted, error: insertError }) => {
          if (insertError) throw insertError;
          return inserted[0].id;
        });
      });
    }

    function getCombinedHistoryList() {
      if (!_currentProject) return Promise.resolve([]);
      const client = getSupabaseClient();
      if (!client) {
        return genDbGetAll().then(all => all.filter(r => r.project_id === _currentProject.id));
      }
      return client.from('wbs_gen_analyses')
        .select('id, saved_at, wbs_date, file_name, summary')
        .eq('project_id', _currentProject.id)
        .order('id', { ascending: false })
        .then(({ data, error }) => {
          if (error) {
            console.error('Supabase gen_analyses select error:', error);
            return genDbGetAll().then(all => all.filter(r => r.project_id === _currentProject.id));
          }
          return (data || []).map(row => ({
            id: row.id, savedAt: row.saved_at, wbsDate: row.wbs_date,
            fileName: row.file_name, summary: row.summary
          }));
        });
    }


    /* ===================== 날짜 유틸 ===================== */
    function parseDate(s) { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
    function fmt(d) { if (!d) return '-'; const y = d.getFullYear(), m = ('0' + (d.getMonth() + 1)).slice(-2), dd = ('0' + d.getDate()).slice(-2); return `${y}-${m}-${dd}`; }
    // 화면 표시용 날짜 (가이드 7장: YYYY.MM.DD). 저장·비교용 값은 fmt()의 YYYY-MM-DD를 그대로 사용합니다.
    function fmtDot(v) { const s = v instanceof Date ? fmt(v) : (v || ''); return s ? s.replace(/-/g, '.') : '-'; }
    // 화면 읽기용 날짜는 가이드 7장 YYYY.MM.DD(기간은 "YYYY.MM.DD ~ YYYY.MM.DD") — 예전 m/d(요일) 표기 대체(UI-01)
    function fmtShort(d) { return d ? fmtDot(d) : '-'; }
    // 엑셀·사용자 입력값을 화면에 넣을 때 HTML 태그로 해석되지 않고 글자 그대로 보이게 함(DF-001)
    function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
    function startOfDay(d) { const r = new Date(d); r.setHours(0, 0, 0, 0); return r; }

    // 공정률 막대 공통 형태: 막대 + 오른쪽 비율. tone: is-delay(빨강) / is-done(초록) / 없으면 파랑
    function progressBarHtml(percent, tone = '', text = `${percent}%`) {
      return `<div class="progress-bar"><div class="progress-track"><div class="progress-fill ${tone}" style="width:${percent}%"></div></div><span class="progress-pct">${text}</span></div>`;
    }

    // 상태별 막대 색 — 예정은 범례·배지와 같은 회색 계열(DF-025)
    function hasActualValue(t) { return t.hasActual !== false && t.actualProgress !== undefined && t.actualProgress !== null; }

    function statusBarTone(st) { return { delay: 'is-delay', done: 'is-done', upcoming: 'is-upcoming' }[st] || ''; }
    function groupBarTone(delay, done, progress, total) {
      if (delay > 0) return 'is-delay';
      if (done === total) return 'is-done';
      return done === 0 && progress === 0 ? 'is-upcoming' : '';
    }

    function getWeekRange(date) {
      const d = startOfDay(date);
      const day = d.getDay();
      const diffToMon = (day === 0 ? -6 : 1 - day);
      const mon = addDays(d, diffToMon);
      const sun = addDays(mon, 6);
      return [mon, sun];
    }

    let TODAY = startOfDay(parseDate(DEFAULT_WBS_TODAY));

    function rangesOverlap(s1, e1, s2, e2) { return s1 <= e2 && s2 <= e1; }

    function isDone(t) {
      // 완료 여부는 실적 시트의 공정율 100%만 기준으로 삼습니다.
      // 계획 시트의 진척율/K열/N열, 실적 시트의 상태/완료일은 공정율 100%를 대체하지 않습니다.
      return t.hasActual && t.actualProgress >= 100;
    }

    function delayDays(t) {
      const end = parseDate(t.end);
      if (!end || isDone(t)) return 0;
      const diff = Math.round((TODAY - end) / 86400000);
      return diff > 0 ? diff : 0;
    }

    function isDelayByDate(t) {
      const end = parseDate(t.end);
      // 기준일 당일 마감 업무는 "진행중"으로 처리 (당일 자정 이후로 넘겨야 지연)
      return !!(end && !isDone(t) && TODAY > end);
    }

    function taskStatus(t) {
      if (isDone(t)) return 'done';
      if (isDelayByDate(t)) return 'delay';
      const start = parseDate(t.start), end = parseDate(t.end);
      if (start && start <= TODAY && (!end || end >= TODAY)) return 'progress';
      return 'upcoming';
    }
    const STATUS_LABEL = { done: '완료', delay: '지연', progress: '진행중', upcoming: '예정' };

    /* ===================== 렌더링 ===================== */
    function badgeHtml(st) { return `<span class="badge ${st}">${STATUS_LABEL[st]}</span>`; }

    function taskRowHtml(t, showPlanActual = false) {
      const st = taskStatus(t);
      const start = parseDate(t.start), end = parseDate(t.end);
      const dateLabel = (start && end) ? `${fmtShort(start)} ~ ${fmtShort(end)}` : '-';
      const barTone = statusBarTone(st);
      const dd = delayDays(t);
      const ap = t.actualProgress;
      const progGap = (ap !== undefined && ap < t.progress) ? t.progress - ap : 0;
      const delayNote = dd > 0
        ? `<span class="t-delaydays">${dd}일 지연</span>`
        : (st === 'delay' && isDelayByDate(t) ? `<span class="t-delaydays">마감일 도래</span>` : '');
      const progGapNote = (progGap > 0 && dd === 0)
        ? `<span class="t-delaydays warn">실적 ${progGap}%p 미달</span>`
        : '';
      const phasePart = t.phase ? `<span class="m-tag">${esc(t.phase)}</span>` : '';
      const actPart = t.activity ? `<span class="t-activity">${esc(t.activity)}</span>` : '';
      const delivPart = t.deliverable ? `<span class="m-tag">산출물: ${esc(t.deliverable)}</span>` : '';

      // 실적 시트 값이 없으면 actualProgress에는 계획값이 복사되어 있으므로 값이 아닌 hasActual로 판단(DF-031)
      const hasActual = hasActualValue(t);
      const hasDiff = hasActual && ap !== t.progress;
      let progressHtml;
      if (showPlanActual || hasDiff || (!hasActual && st === 'delay')) {   // 예정 행에는 실적 미입력을 표시하지 않음(DF-031)
        const actualValue = hasActual ? ap : 0;
        const diff = actualValue - t.progress;
        const gapClass = diff < 0 ? 'behind' : 'ahead';
        const gapStr = (diff > 0 ? '+' : '') + diff + '%p';
        const gapBadge = hasActual ? `<span class="gap-badge ${gapClass}">${gapStr}</span>` : '<span class="gap-badge behind">실적 미입력</span>';
        // 막대 이름은 엑셀 값임을 드러내 대시보드 '계획 공정율'(경과일 기준)과 구분(IR-02)
        progressHtml = `
    <div class="dual-bar-wrap">
      <div class="dual-bar-row">
        <span class="dual-bar-label" title="엑셀 계획 진척율(G열)">계획 진척</span>
        ${progressBarHtml(t.progress)}
      </div>
      <div class="dual-bar-sep"></div>
      <div class="dual-bar-row">
        <span class="dual-bar-label" title="엑셀 실적 진척율(실적 시트 G열)">실적 진척</span>
        ${progressBarHtml(actualValue, 'is-done', hasActual ? actualValue + '%' : '-')}
      </div>
      ${gapBadge}
    </div>`;
      } else {
        progressHtml = progressBarHtml(t.progress, barTone);
      }

      return `
  <div class="task-row ${st === 'delay' ? 'is-delay' : ''}">
    ${badgeHtml(st)}
    <div class="task-info">
      <div class="t-name">${esc(t.task)}</div>
      <div class="t-meta">${phasePart}${actPart}${delivPart}${delayNote}${progGapNote}</div>
    </div>
    ${progressHtml}
    <div class="task-date">${dateLabel}</div>
  </div>`;
    }

    function groupByPhase(list) {
      const map = new Map();
      list.forEach(t => {
        const key = t.phase || '기타';
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(t);
      });
      return map;
    }

    // keepOrder: 넘겨받은 순서를 유지(지연 업무는 BR-09 심각도 순, DF-004). 그 외 목록은 묶음 안을 시작일 순으로 정렬
    // 일정 화면의 업무 목록은 페이징 없이 전체를 한 번에 표시
    function renderTaskGroup(container, list, emptyMsg, emptyGood, showPlanActual = false, keepOrder = false) {
      if (list.length === 0) {
        container.innerHTML = `<div class="empty-msg ${emptyGood ? 'good' : ''}">${emptyMsg}</div>`;
        return;
      }
      const grouped = groupByPhase(list);
      let html = '';
      grouped.forEach((tasks, phase) => {
        html += `<div class="phase-group"><h3 class="phase-title">${esc(phase)}<span class="phase-count">${tasks.length}건</span></h3>`;
        if (!keepOrder) tasks.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
        tasks.forEach(t => html += taskRowHtml(t, showPlanActual));
        html += `</div>`;
      });
      container.innerHTML = html;
    }

    function getTasksInRange(rangeStart, rangeEnd, excludeUpcoming = false) {
      return WBS_DATA.filter(t => {
        if (isDone(t)) return false;
        const st = taskStatus(t);
        if (excludeUpcoming && st === 'upcoming') return false;
        const s = parseDate(t.start), e = parseDate(t.end);
        if (!s || !e) return false;
        return rangesOverlap(s, e, rangeStart, rangeEnd);
      });
    }

    function getThisWeekWorkTasks(rangeStart, rangeEnd) {
      return WBS_DATA.filter(t => {
        const start = parseDate(t.start), end = parseDate(t.end);
        if (!start || !end) return false;

        // 완료 업무는 실제 완료일(없으면 계획 완료일)을 기준으로 금주 실적으로 포함합니다.
        if (isDone(t)) {
          const completedOn = parseDate(t.actual_end) || end;
          return completedOn >= rangeStart && completedOn <= rangeEnd;
        }

        // 미완료 업무는 금주 일정과 겹치면서 이미 시작된 진행·지연 업무만 포함합니다.
        return taskStatus(t) !== 'upcoming' && rangesOverlap(start, end, rangeStart, rangeEnd);
      });
    }

    // 가중치 반영 평균 진척율 — 단계별 현황과 WBS 전체 일정 트리가 같은 계산을 쓰도록 한 곳에 둠(IR-03)
    function weightedProgress(tasks) {
      const totalW = tasks.reduce((s, t) => s + (t.weight || 0), 0) || 1;
      return Math.round(tasks.reduce((s, t) => s + (t.weight || 0) * t.progress, 0) / totalW);
    }

    function hasProgressGap(t) {
      return t.actualProgress !== undefined && t.actualProgress < t.progress;
    }

    function getDelayTasks() {
      return WBS_DATA.filter(t => {
        if (isDone(t)) return false;
        if (isDelayByDate(t)) return true;                                      // 계획완료일 초과
        if (taskStatus(t) === 'progress' && hasProgressGap(t)) return true;     // 실적 미달
        return false;
      }).sort((a, b) => {
        const ddA = delayDays(a), ddB = delayDays(b);
        if (ddA !== ddB) return ddB - ddA;                                       // 일정 지연 먼저
        const gapA = (a.progress - (a.actualProgress ?? a.progress));
        const gapB = (b.progress - (b.actualProgress ?? b.progress));
        return gapB - gapA;                                                      // 갭 큰 순
      });
    }

    function renderDashboardPreview(container, list, max, emptyMsg, sortFn) {
      if (list.length === 0) {
        container.innerHTML = `<div class="empty-msg good">${emptyMsg}</div>`;
        return;
      }
      const sorted = sortFn ? [...list].sort(sortFn) : [...list].sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      const top = sorted.slice(0, max);
      let html = '<div class="phase-group">';
      top.forEach(t => html += taskRowHtml(t));
      html += '</div>';
      if (sorted.length > max) {
        html += `<div class="empty-msg more">외 ${sorted.length - max}건이 더 있습니다.</div>`;
      }
      container.innerHTML = html;
    }

    const CHEVRON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>`;

    function renderWbsTree() {
      const phaseFilter = document.getElementById('filterPhase').value;
      const statusFilter = document.getElementById('filterStatus').value;
      const kw = document.getElementById('filterKeyword').value.trim().toLowerCase();

      const rows = WBS_DATA.filter(t => {
        if (phaseFilter && t.phase !== phaseFilter) return false;
        const st = taskStatus(t);
        if (statusFilter && st !== statusFilter) return false;
        if (kw && !(t.task || '').toLowerCase().includes(kw)) return false;
        return true;
      });

      if (rows.length === 0) {
        document.getElementById('wbsTree').innerHTML = `<div class="empty-msg">조건에 맞는 TASK가 없습니다.</div>`;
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
  <div class="tree-phase-hd" role="button" tabindex="0" aria-expanded="true" onclick="toggleTreeNode(this, '.tree-phase')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTreeNode(this, '.tree-phase');}">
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
      <div class="tree-act-hd" role="button" tabindex="0" aria-expanded="${actOpen ? 'true' : 'false'}" onclick="toggleTreeNode(this, '.tree-activity')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTreeNode(this, '.tree-activity');}">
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

      document.getElementById('wbsTree').innerHTML = html;
      markTreeDepth(hasFilter ? 'task' : 'activity');   // 처음 그릴 때의 펼침 상태와 맞춤
    }

    // 트리 단계·활동 머리글은 키보드(Enter·Space)로도 펼치고 접으며 펼침 상태를 aria-expanded로 알림(DF-017)
    function toggleTreeNode(header, nodeSelector) {
      const open = header.closest(nodeSelector).classList.toggle('open');
      header.setAttribute('aria-expanded', String(open));
      markTreeDepth(null);   // 한 줄씩 직접 펼치면 어느 보기에도 해당하지 않음
    }

    // 펼침 수준 버튼 표시 — depth: phase(단계만) / activity(활동까지) / task(TASK까지) / null(직접 조정)
    function markTreeDepth(depth) {
      document.querySelectorAll('.tree-ctrl-bar [data-depth]').forEach(btn => {
        const active = btn.dataset.depth === depth;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    function setTreeDepth(depth) {
      const setOpen = (selector, open) => document.querySelectorAll('#wbsTree ' + selector).forEach(el => {
        el.classList.toggle('open', open);
        const header = el.querySelector(':scope > .tree-phase-hd, :scope > .tree-act-hd');
        if (header) header.setAttribute('aria-expanded', String(open));
      });
      setOpen('.tree-phase', depth !== 'phase');
      setOpen('.tree-activity', depth === 'task');
      markTreeDepth(depth);
    }

    function renderAllTable() { renderWbsTree(); }

    /* 계획 공정율: 오늘 기준으로 시작했어야 할 TASK 비중 (경과일 기준 선형 계획 진도) */
    function calcPlanRate() {
      const totalW = WBS_DATA.reduce((s, t) => s + (t.weight || 0), 0) || 1;
      let acc = 0;
      WBS_DATA.forEach(t => {
        const s = parseDate(t.start), e = parseDate(t.end);
        const w = t.weight || 0;
        if (!s || !e) return;
        if (TODAY >= e) { acc += w; }
        else if (TODAY >= s) {
          const span = (e - s) / 86400000 + 1;
          const passed = (TODAY - s) / 86400000 + 1;
          acc += w * Math.min(1, passed / span);
        }
      });
      return acc / totalW * 100;
    }
    /* 실적 공정율: 가중치 * 실적 진척율 (실적 시트 없으면 계획 진척율 사용) */
    function calcActualRate() {
      const totalW = WBS_DATA.reduce((s, t) => s + (t.weight || 0), 0) || 1;
      const acc = WBS_DATA.reduce((s, t) => {
        const prog = (t.actualProgress !== undefined ? t.actualProgress : t.progress) / 100;
        return s + (t.weight || 0) * prog;
      }, 0);
      return acc / totalW * 100;
    }

    function renderAll() {
      const [wMon, wSun] = getWeekRange(TODAY);
      const [nMon, nSun] = getWeekRange(addDays(TODAY, 7));
      const nFri = addDays(nMon, 4);

      document.getElementById('todayLabel').textContent = fmtDot(TODAY) + ' (' + ['일', '월', '화', '수', '목', '금', '토'][TODAY.getDay()] + ')';
      const srcTag = document.getElementById('srcTag');
      srcTag.textContent = '데이터 출처: ' + (CURRENT_SOURCE_NAME || '-');
      srcTag.title = CURRENT_SOURCE_NAME || '';

      const thisLabel = `${fmtShort(wMon)} ~ ${fmtShort(wSun)}`;
      const nextLabel = `${fmtShort(nMon)} ~ ${fmtShort(nFri)}`;
      ['thisWeekRangeLabel', 'thisWeekRangeLabel2'].forEach(id => document.getElementById(id).textContent = thisLabel);
      ['nextWeekRangeLabel', 'nextWeekRangeLabel2'].forEach(id => document.getElementById(id).textContent = nextLabel);

      const thisWeekTasks = getThisWeekWorkTasks(wMon, wSun);     // 금주: 완료·진행·지연 업무 전체
      const nextWeekTasks = getTasksInRange(nMon, nFri);          // 차주: 월~금 예정 업무
      const delayTasks = getDelayTasks();

      renderTaskGroup(document.getElementById('thisWeekList'), thisWeekTasks, '이번 주에 진행한 TASK가 없습니다.', false, true);
      renderTaskGroup(document.getElementById('nextWeekList'), nextWeekTasks, '다음 주에 예정된 TASK가 없습니다.');
      renderTaskGroup(document.getElementById('delayList'), delayTasks, '현재 지연된 TASK가 없습니다. 계획대로 진행 중입니다.', true, false, true);

      renderDashboardPreview(document.getElementById('dashThisPreview'), thisWeekTasks, 4, '이번 주에 진행한 TASK가 없습니다.');
      renderDashboardPreview(document.getElementById('dashNextPreview'), nextWeekTasks, 4, '다음 주에 예정된 TASK가 없습니다.');
      renderDashboardPreview(document.getElementById('dashDelayPreview'), delayTasks, 4, '현재 지연된 TASK가 없습니다. 계획대로 진행 중입니다.', (a, b) => delayDays(b) - delayDays(a));

      // 사이드바 카운트
      document.getElementById('navCountThis').textContent = thisWeekTasks.length;
      document.getElementById('navCountNext').textContent = nextWeekTasks.length;
      document.getElementById('navCountDelay').textContent = delayTasks.length;
      const dateCnt = delayTasks.filter(t => isDelayByDate(t)).length;
      const gapCnt  = delayTasks.length - dateCnt;
      const delayBreakdown = dateCnt > 0 && gapCnt > 0
        ? `마감 초과 ${dateCnt}건 · 실적 미달 ${gapCnt}건`
        : gapCnt > 0 ? `실적 미달 ${gapCnt}건` : `마감 초과 ${dateCnt}건`;   // 마감 당일은 지연이 아니므로 "도래" 표현 삭제(IR-01)
      document.getElementById('delayCountLabel').textContent = `총 ${delayTasks.length}건 (${delayBreakdown})`;

      // KPI
      document.getElementById('kpiTotal').textContent = WBS_DATA.length;
      document.getElementById('kpiThis').textContent = thisWeekTasks.length;
      document.getElementById('kpiNext').textContent = nextWeekTasks.length;
      document.getElementById('kpiDelay').textContent = delayTasks.length;
      document.getElementById('kpiDone').textContent = WBS_DATA.filter(t => taskStatus(t) === 'done').length;

      // 공정율 게이지
      const planRate = calcPlanRate();
      const actualRate = calcActualRate();
      // 표시 자릿수(소수 1자리)로 반올림해 '-0.0%p' 같은 표기를 막습니다.
      // 화면에 보이는 계획·실적(소수 1자리) 값의 차이로 계산해 분석 결과 카드(저장 요약)와 같은 값을 표시(DF-015)
      const gap = Math.round((+actualRate.toFixed(1) - +planRate.toFixed(1)) * 10) / 10 || 0;
      document.getElementById('phPlanRate').textContent = planRate.toFixed(1) + '%';
      document.getElementById('phActualRate').textContent = actualRate.toFixed(1) + '%';
      document.getElementById('phGapRate').textContent = (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%p';
      // 분석 결과 카드·상태 배지와 같은 3단계: -0.5 미만 빨강 / ±0.5 이내 기본색 / +0.5 초과 초록(IR-15)
      // 색은 인라인 style 대신 의미 클래스로(가이드 8장 인라인 스타일 금지, UI-03)
      const gapEl = document.getElementById('phGapRate');
      gapEl.classList.toggle('is-danger', gap < -0.5); gapEl.classList.toggle('is-success', gap > 0.5);
      document.getElementById('phDelayCnt').textContent = delayTasks.length + '건';
      document.getElementById('phDelayCnt').classList.toggle('is-danger', delayTasks.length > 0);
      const mainLabel = document.getElementById('phMainLabel');
      mainLabel.textContent = gap < -0.5 ? '계획 대비 지연 중' : (gap > 0.5 ? '계획 대비 선행 중' : '계획대로 진행 중');
      mainLabel.className = gap < -0.5 ? 'badge-danger' : (gap > 0.5 ? 'badge-success' : 'badge-info');
      document.getElementById('gaugeLabel').innerHTML = actualRate.toFixed(1) + '%<span class="g-sub">실적</span>';
      document.getElementById('gaugeSvg').setAttribute('aria-label', `실적 공정율 ${actualRate.toFixed(1)}%, 계획 공정율 ${planRate.toFixed(1)}%`);
      document.getElementById('kpiDelay').closest('.kpi').classList.toggle('is-empty', delayTasks.length === 0);
      const circumference = 339.292;
      const offset = circumference - (circumference * Math.min(100, actualRate) / 100);
      document.getElementById('gaugeFill').setAttribute('stroke-dashoffset', offset);   // 인라인 style 대신 SVG 속성(UI-03)

      renderAllTable();
    }

    /* ===================== 필터 초기화 ===================== */
    function initFilters() {
      const sel = document.getElementById('filterPhase');
      sel.innerHTML = '<option value="">전체 단계</option>';
      const phases = [...new Set(WBS_DATA.map(t => t.phase))];
      phases.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p; opt.textContent = p;
        sel.appendChild(opt);
      });
    }

    document.getElementById('filterPhase').addEventListener('change', renderAllTable);
    document.getElementById('filterStatus').addEventListener('change', renderAllTable);
    document.getElementById('filterKeyword').addEventListener('input', renderAllTable);

    function toggleSidebar() {
      const collapsed = document.body.classList.toggle('sidebar-collapsed');
      const btn = document.querySelector('.sidebar-toggle');
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.setAttribute('aria-label', collapsed ? '메뉴 펼치기' : '메뉴 접기');
    }

    /* 확인 모달 — 브라우저 기본 confirm 대신(가이드 5.9·15.5, UI-04)
       확인 버튼은 동작에 맞춰 Delete(삭제)·Primary(업데이트·초기화), 취소는 맨 오른쪽, 기본 포커스는 취소 */
    let _confirmResolve = null, _confirmReturnFocus = null;
    function confirmDialog(message, { title = '확인', okLabel = '확인', okClass = 'btn-primary' } = {}) {
      if (_confirmResolve) _confirmResolve(false);
      const overlay = document.getElementById('confirmOverlay');
      document.getElementById('confirmTitle').textContent = title;
      document.getElementById('confirmMessage').textContent = message;
      const ok = document.getElementById('confirmOk');
      ok.textContent = okLabel; ok.className = 'btn ' + okClass;
      _confirmReturnFocus = document.activeElement;
      setModalOpen(overlay, true);
      setTimeout(() => document.getElementById('confirmCancel').focus(), 30);
      return new Promise(resolve => { _confirmResolve = resolve; });
    }
    function resolveConfirm(value) {
      const overlay = document.getElementById('confirmOverlay');
      if (!overlay.classList.contains('open')) return;
      setModalOpen(overlay, false);
      const r = _confirmResolve; _confirmResolve = null;
      if (_confirmReturnFocus && _confirmReturnFocus.focus) _confirmReturnFocus.focus();
      if (r) r(value);
    }
    /* 복사 대체 모달 — 클립보드가 막힌 경우 브라우저 기본 prompt 대신(UI-04) */
    function copyFallbackDialog(text, title = '복사할 내용') {
      document.getElementById('copyTitle').textContent = title;
      const ta = document.getElementById('copyText'); ta.value = text;
      setModalOpen(document.getElementById('copyOverlay'), true);
      setTimeout(() => { ta.focus(); ta.select(); }, 30);
    }
    function closeCopyDialog() { setModalOpen(document.getElementById('copyOverlay'), false); }
    // 위에 열린 모달부터 Esc로 닫음 — 아래 모달의 Esc 처리보다 먼저(window 캡처 단계)
    window.addEventListener('keydown', ev => {
      if (ev.key !== 'Escape') return;
      if (document.getElementById('confirmOverlay').classList.contains('open')) { ev.stopPropagation(); resolveConfirm(false); }
      else if (document.getElementById('copyOverlay').classList.contains('open')) { ev.stopPropagation(); closeCopyDialog(); }
      else if (document.getElementById('reqReplaceOverlay').classList.contains('open')) { ev.stopPropagation(); closeReqReplaceModal(); }
      else if (document.getElementById('reqUploadErrorOverlay').classList.contains('open')) { ev.stopPropagation(); closeReqUploadErrorModal(); }
    }, true);

    /* 모달 열림 상태 (가이드 5.8: 배경 스크롤 잠금 · aria-hidden 갱신) */
    function setModalOpen(overlay, open) {
      overlay.classList.toggle('open', open);
      overlay.setAttribute('aria-hidden', String(!open));
      document.body.classList.toggle('modal-open', !!document.querySelector('.modal-backdrop.open'));
    }

    /* ===== 관리자 인증 ===== */
    const PROTECTED_PAGES = new Set(['p-projects', 'p-upload', 'p-members', 'p-mail', 'p-weekly-form', 'p-minutes-form']);   // 관리자 전용 서비스 메뉴 전체(DF-024) + 게시판 작성·수정 페이지(2026-12-29 목록/상세/등록·수정 페이지 분리). 목록·상세는 기존처럼 공개 조회
    // 새로고침해도 현재 화면을 유지하도록 로그인 상태를 이 탭에만 보관(탭을 닫으면 해제)
    const AUTH_SESSION_KEY = 'wbs_admin_authed';
    let _authed = (() => { try { return sessionStorage.getItem(AUTH_SESSION_KEY) === '1'; } catch (e) { return false; } })();
    let _pendingPage = '';

    function _openAuthModal(desc) {
      // 상단 관리자 로그인 버튼으로 직접 연 경우(desc 없음)는 모달 제목이 이미 안내 역할을 하므로 중복되는 안내 박스를 숨김
      const noticeBox = document.getElementById('authNoticeBox');
      if (noticeBox) noticeBox.hidden = !desc;
      document.getElementById('authCardDesc').textContent = desc || '관리자 확인 후 이용할 수 있습니다.';
      setModalOpen(document.getElementById('authOverlay'), true);
      const inp = document.getElementById('authPwInput');
      inp.type = 'password'; inp.value = ''; inp.removeAttribute('aria-invalid');
      const error = document.getElementById('authError');
      error.textContent = ''; error.classList.remove('show');
      setTimeout(() => inp.focus(), 80);
    }

    // 비활성 프로젝트는 일반 사용자에게도 조회 화면 전체를 인증 뒤로 가림(2단계 P행 '기존 WBS·구성원 조회')
    function requireAuth(pageId) {
      const projectLocked = _currentProject && _currentProject.is_active === false;
      if ((!PROTECTED_PAGES.has(pageId) && !projectLocked) || _authed) { navigateTo(pageId); return; }
      _pendingPage = pageId;
      _authCallback = null;
      const menuName = {
        'p-projects': '프로젝트 관리', 'p-upload': 'WBS 업데이트', 'p-members': '구성원 관리', 'p-mail': '일정 관련 메일보내기',
        'p-weekly-form': '주간보고서 작성/수정', 'p-minutes-form': '회의록 작성/수정'
      }[pageId];
      _openAuthModal(menuName ? `${menuName} 메뉴는 관리자 확인 후 이용할 수 있습니다.` : '비활성 프로젝트의 자료는 관리자 확인 후 볼 수 있습니다.');   // DF-005
    }

    // 비활성 프로젝트에서는 WBS 저장·삭제, 구성원 변경, 메일 발송을 관리자도 할 수 없음(2단계 P행)
    function blockIfInactive(msg) {
      if (_currentProject && _currentProject.is_active === false) {
        showToast(msg || '비활성 프로젝트는 읽기 전용이라 이 작업을 할 수 없습니다.', 'err');
        return true;
      }
      return false;
    }

    function requireAuthThen(callback, desc) {
      if (_authed) { callback(); return; }
      _pendingPage = '';
      _authCallback = callback;
      _openAuthModal(desc || '이 기능은 관리자 확인 후 이용할 수 있습니다.');
    }

    // 우측 상단 관리자 로그인 — 로그인한 관리자에게만 .admin-only 메뉴·버튼이 보인다(FN-신규)
    function onClickAdminLogin() {
      _pendingPage = '';
      _authCallback = null;
      _openAuthModal();
    }

    function onClickAdminLogout() {
      _authed = false;
      try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch (e) {}
      updateAdminVisibility();
      showToast('로그아웃되었습니다.', '');
      const shown = document.querySelector('.page.on')?.id;
      if (PROTECTED_PAGES.has(shown)) navigateTo('p-dash');
    }

    function updateAdminVisibility() {
      document.body.classList.toggle('is-admin-authed', _authed);
      const loginBtn = document.getElementById('adminLoginBtn');
      const logoutBtn = document.getElementById('adminLogoutBtn');
      const chip = document.getElementById('adminStatusChip');
      if (loginBtn) loginBtn.hidden = _authed;
      if (logoutBtn) logoutBtn.hidden = !_authed;
      if (chip) chip.hidden = !_authed;
    }

    // 관리자 비밀번호는 SHA-256 해시값으로만 비교해 소스에 평문을 두지 않음(DF-008).
    // 화면 보호용 확인일 뿐 실제 보안 인증은 아님(4자리 숫자는 대입으로 알아낼 수 있음).
    const ADMIN_PW_SHA256 = '3e7c3d4cf5be91eca62500b41e292c3474ecc0329156d11f682b609c42828df7';
    async function sha256Hex(text) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }

    async function submitAuth() {
      const val = document.getElementById('authPwInput').value;
      let matched = false;
      try { matched = (await sha256Hex(val)) === ADMIN_PW_SHA256; } catch (e) { console.error('비밀번호 확인 실패(보안 연결 필요):', e); }
      if (matched) {
        _authed = true;
        try { sessionStorage.setItem(AUTH_SESSION_KEY, '1'); } catch (e) {}
        updateAdminVisibility();
        runFileJanitor(); // 관리자 접속 시 고아 첨부파일 정리(백엔드 서버 없이 브라우저가 대신 처리, 운영 결정)
        const targetPage = _pendingPage;
        const callback = _authCallback;
        _pendingPage = '';
        closeAuthModal();
        if (callback) callback();
        else if (targetPage) navigateTo(targetPage);
      } else {
        const error = document.getElementById('authError');
        error.textContent = '비밀번호가 올바르지 않습니다. 다시 입력해 주세요.';
        error.classList.add('show');
        const inp = document.getElementById('authPwInput');
        inp.setAttribute('aria-invalid', 'true');
        inp.value = ''; inp.focus();
      }
    }

    function closeAuthModal() {
      setModalOpen(document.getElementById('authOverlay'), false);
      _authCallback = null;   // 취소한 작업이 다음 로그인 때 실행되지 않게
      // 비밀번호를 취소하면 주소를 실제로 보이는 화면에 맞춤
      if (_pendingPage) {
        _pendingPage = '';
        const shown = document.querySelector('.page.on')?.id;
        if (PAGE_ROUTES[shown]) location.replace('#' + PAGE_ROUTES[shown]);
      }
    }

    function toggleAuthPassword() {
      const input = document.getElementById('authPwInput');
      const button = document.querySelector('.auth-password-toggle');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 표시');
      input.focus();
    }

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.getElementById('authOverlay').classList.contains('open')) {
        closeAuthModal();
        event.stopImmediatePropagation();   // 뒤에 열린 프로젝트 관리 창까지 닫히지 않게
      }
    });

    // 데이터가 없을 때의 자동 이동: 관리자 인증 상태에서만 WBS 업데이트, 아니면 대시보드(DF-003)
    function goToStart() {
      if (openStartRoute()) return;
      requireAuth(_authed ? 'p-upload' : 'p-dash');
    }

    /* 화면별 주소(#...) — 새로고침·뒤로가기·주소 직접 입력 때 해당 화면을 연다 */
    const PAGE_ROUTES = {
      'p-dash': 'dashboard', 'p-this': 'this-week', 'p-next': 'next-week', 'p-delay': 'delay',
      'p-all': 'schedule', 'p-req': 'requirements', 'p-req-table': 'requirements-table',
      'p-weekly': 'weekly', 'p-weekly-view': 'weekly-view', 'p-weekly-form': 'weekly-form',
      'p-minutes': 'minutes', 'p-minutes-view': 'minutes-view', 'p-minutes-form': 'minutes-form',
      'p-projects': 'projects', 'p-upload': 'upload', 'p-history': 'history', 'p-members': 'members', 'p-mail': 'mail'
    };
    // 게시판(주간보고서·회의록)의 상세·작성/수정 페이지는 사이드바에 별도 메뉴가 없으므로, 목록 메뉴를 활성 표시로 대신한다(2026-12-29)
    const NAV_ALIAS = {
      'p-req': 'p-req-table',
      'p-weekly-view': 'p-weekly', 'p-weekly-form': 'p-weekly',
      'p-minutes-view': 'p-minutes', 'p-minutes-form': 'p-minutes'
    };
    let _startRoutePending = true;

    function pageFromHash() {
      const route = location.hash.slice(1);
      return Object.keys(PAGE_ROUTES).find(pageId => PAGE_ROUTES[pageId] === route) || null;
    }

    // 프로젝트·분석 결과를 다 불러온 뒤 첫 화면을 주소대로 연다. 주소에 화면이 있으면 true
    function openStartRoute() {
      if (!_startRoutePending) return false;
      _startRoutePending = false;
      const pageId = pageFromHash();
      if (!pageId) return false;
      requireAuth(pageId);
      return true;
    }

    function setRouteHash(pageId) {
      const hash = '#' + PAGE_ROUTES[pageId];
      if (!PAGE_ROUTES[pageId] || location.hash === hash) return;
      if (location.hash) location.hash = hash;
      else location.replace(hash);   // 첫 진입은 뒤로가기 기록을 늘리지 않음
    }

    window.addEventListener('hashchange', () => {
      const pageId = pageFromHash();
      if (!_startRoutePending && pageId && pageId !== document.querySelector('.page.on')?.id) requireAuth(pageId);
    });

    /* ===== 공용 공유 주소(?project=&item=#메뉴) — 요구사항 명세서·주간보고서·회의록 공통(03 설계서 6장) =====
       새 주소는 project(프로젝트 내부ID)·item(항목 내부ID)만 쓰고 기존 ?id=(분석 ID)와는 분리한다. */
    function updateShareLinkParams(projectId, itemId) {
      try {
        const url = new URL(window.location.href);
        if (projectId) url.searchParams.set('project', projectId); else url.searchParams.delete('project');
        if (itemId) url.searchParams.set('item', itemId); else url.searchParams.delete('item');
        history.replaceState(null, '', url.toString());
      } catch (e) {}
    }
    // 항목이 있는 메뉴(요구사항 명세서·주간보고서·회의록)가 프로젝트 전환 후 공통으로 호출 — 링크의 item을 내부ID로 찾아 열고, 없으면 대체하지 않고 안내만 한다(03 설계서 6장, DF-035)
    // findFn은 동기(요구사항: 메모리 탐색)·비동기(게시판: 서버 조회) 모두 받는다. 안내 문구는 02 설계서 L절 그대로(기능별로 다르게 쓰지 않음)
    async function applyLinkItemParam(pageId, findFn, selectFn) {
      if (document.querySelector('.page.on')?.id !== pageId) return;
      const raw = new URLSearchParams(window.location.search).get('item');
      const itemId = /^\d+$/.test(raw || '') ? Number(raw) : null;
      if (itemId == null) return;
      const found = await findFn(itemId);
      if (found) selectFn(found.id ?? itemId);
      else showToast('해당 자료를 찾을 수 없습니다.', 'err');
    }

    /* 타이틀 옆 인쇄·PDF 저장 원형 버튼 — 화면마다 HTML로 만들지 않고 한 곳에서 주입(가이드 4.3, ? 매뉴얼은 사용자 결정으로 제외, UI-08) */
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
        tools.innerHTML = `<button type="button" class="btn-page-tool" onclick="printPage(false)" title="인쇄" aria-label="현재 화면 인쇄">${ICON_PRINT}</button>`
          + `<button type="button" class="btn-page-tool" onclick="printPage(true)" title="PDF 저장" aria-label="현재 화면 PDF 저장">${ICON_PDF}</button>`;
        group.appendChild(tools);
      });
    }
    // 인쇄·PDF는 헤더·메뉴·푸터를 뺀 현재 화면(main)만 A4 가로로 출력 — PDF는 브라우저 인쇄 창의 'PDF로 저장'을 사용
    function printPage(asPdf) {
      if (asPdf) showToast('인쇄 창의 대상에서 "PDF로 저장"을 선택해 주세요.', 'info');
      setTimeout(() => window.print(), asPdf ? 300 : 0);
    }

    // 바로가기·주소 직접 입력으로 들어온 메뉴가 접힌 그룹 안에 있으면 그 그룹을 펼침
    function expandNavSectionFor(nav) {
      const section = nav && nav.closest('.nav-section');
      if (!section || section.classList.contains('open')) return;
      section.classList.add('open');
      const toggle = section.querySelector(':scope > .nav-section-toggle');
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
    }

    function navigateTo(pageId) {
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
      document.querySelectorAll('.page').forEach(p => p.classList.remove('on'));
      const navPageId = NAV_ALIAS[pageId] || pageId;  // 사이드바 메뉴가 없는 하위 페이지(표/카드 보기, 게시판 상세·작성)는 상위 메뉴를 그대로 활성 표시
      const nav = document.querySelector(`.nav-item[data-page="${navPageId}"]`);
      if (nav) { nav.classList.add('active'); expandNavSectionFor(nav); }
      const page = document.getElementById(pageId);
      if (page) page.classList.add('on');
      window.scrollTo(0, 0);
      setRouteHash(pageId);
      if (pageId === 'p-history') renderHistoryPage();
      if (pageId === 'p-projects') renderProjectsPage();
      if (pageId === 'p-members') { resetMemberFilter(); renderMembersPage(); }
      if (pageId === 'p-mail') renderMailPage();
      if (pageId === 'p-req') renderReqPage();
      if (pageId === 'p-req-table') renderReqTablePage();
      if (pageId === 'p-weekly') renderPostPage('weekly');
      if (pageId === 'p-weekly-view') renderPostViewPage('weekly');
      if (pageId === 'p-weekly-form') renderPostFormPage('weekly');
      if (pageId === 'p-minutes') renderPostPage('minutes');
      if (pageId === 'p-minutes-view') renderPostViewPage('minutes');
      if (pageId === 'p-minutes-form') renderPostFormPage('minutes');
    }

    function activateNavItem(item) {
      requireAuth(item.dataset.page);
    }

    document.querySelectorAll('.nav-item').forEach(item => {
      item.setAttribute('role', item.dataset.action ? 'button' : 'link');
      item.setAttribute('tabindex', '0');
      item.addEventListener('click', () => activateNavItem(item));
      item.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateNavItem(item); }
      });
    });

    // 사이드바 메뉴 그룹(일정·공정율 분석/관리자 전용 서비스) 펼침·접힘 토글
    document.querySelectorAll('.nav-section-toggle').forEach(toggle => {
      toggle.addEventListener('click', () => {
        const section = toggle.closest('.nav-section');
        const open = section.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
      });
    });

    // 대시보드 KPI 카드·더보기 링크 → 해당 화면 이동
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.addEventListener('click', e => { e.preventDefault(); requireAuth(el.dataset.nav); });
    });

    function populateFileSelect(activeId) {
      getCombinedHistoryList().then(all => {
        const sel = document.getElementById('fileSelect');
        if (!sel) return;
        const dates = [...new Set(all.map(r => r.wbsDate))].sort((a, b) => b.localeCompare(a));
        sel.innerHTML = '<option value="">날짜 선택</option>' +
          dates.map(d => {
            const rec = all.find(r => r.wbsDate === d);
            return `<option value="${rec.id}"${rec.id === activeId ? ' selected' : ''}>${fmtDot(d)}</option>`;
          }).join('');
      });
    }

    function onFileSelectChange(idStr) {
      if (!idStr) return;
      restoreAnalysis(Number(idStr));
    }

    /* ===================== 일정 관련 메일보내기 ===================== */
    const _mailTo = new Set();
    const _mailCc = new Set();
    let mailEditor = null;

    function ensureMailEditor() {
      if (mailEditor) return mailEditor;
      const editorEl = document.getElementById('mailBody');
      if (!editorEl || !window.Quill) return null;
      mailEditor = new Quill(editorEl, {
        theme: 'snow',
        placeholder: '메일 내용을 입력해 주세요',
        modules: {
          toolbar: [
            [{ header: [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ color: [] }, { background: [] }],
            [{ list: 'ordered' }, { list: 'bullet' }],
            [{ align: [] }],
            ['link', 'clean']
          ]
        }
      });
      return mailEditor;
    }

    // 금주/차주/지연 보고 텍스트([금주 한 일]/[차주 할 일]/[지연 업무] 3구역)를 메일용 HTML 표로 변환합니다.
    // 패턴이 안 맞으면 null을 돌려주며, 그 경우 getMailBody()는 일반 메일처럼 편집한 본문을 그대로 보냅니다.
    function renderWeeklyMailHtml(text) {
      const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const toDotDate = value => String(value ?? '').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$1.$2.$3');   // 표 안 날짜만 화면 규칙(YYYY.MM.DD)로
      const safeText = value => escape(value).replace(/(https:\/\/[a-z0-9.-]+\/[a-z0-9_/?#.%=&;~-]+)/gi, m => `<a style="color:#1d4ed8;word-break:break-all" href="${m}">${m}</a>`);
      const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(line => line.trim());
      const sections = [];
      const intro = [], footer = [];
      let section = null, closing = false;
      const header = /^(?:[123]\.\s*)?\[(금주 한 일|차주 할 일|지연 업무)\]\s*(.*)$/;
      for (const line of lines) {
        const match = line.match(header);
        if (match) {
          section = { name: match[1], range: match[2], rows: [], count: 0 };
          sections.push(section);
          closing = false;
          continue;
        }
        if (!section) { intro.push(line); continue; }
        if (/^(항상 감사드립니다\.?|감사합니다\.?)$/.test(line) && section.name === '지연 업무') closing = true;
        if (closing) { footer.push(line); continue; }
        if (!line) continue;
        if (/^▣\s+/.test(line)) { section.rows.push({ kind: 'phase', value: line.replace(/^▣\s+/, '') }); continue; }
        if (/^◆\s+/.test(line)) { section.rows.push({ kind: 'activity', value: line.replace(/^◆\s+/, '') }); continue; }
        const task = line.match(/^(\d+)\.\s*\[([^\]]+)\]\s*(.*)\s*\|\s*(.*)$/);
        if (task) {
          let title = task[3].trim();
          const progress = title.match(/\s*\(계획\s+(-?\d+(?:\.\d+)?)%\)(?:\s*\/\s*실적\s+(-?\d+(?:\.\d+)?)%)?\s*$/);
          const actualOnly = !progress && title.match(/\s*\/\s*실적\s+(-?\d+(?:\.\d+)?)%\s*$/);
          if (progress) title = title.slice(0, progress.index);
          if (actualOnly) title = title.slice(0, actualOnly.index);
          section.rows.push({ kind: 'task', number: task[1], status: task[2], title, plan: progress?.[1], actual: progress?.[2] ?? actualOnly?.[1], dates: task[4] });
          section.count++;
        } else { section.rows.push({ kind: 'note', value: line }); }
      }
      if (sections.length !== 3 || sections.map(s => s.name).join('|') !== '금주 한 일|차주 할 일|지연 업무') return null;

      const border = 'border:1px solid #dbe4ef;';
      const cell = border + 'padding:7px;vertical-align:top;';
      const tableStart = '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.55;table-layout:fixed">';
      const p = line => line ? `<p style="margin:0 0 9px;line-height:1.65">${safeText(line).replace('차주 수요일까지', '<strong style="color:#173b65">차주 수요일까지</strong>')}</p>` : '';
      const colorFor = (status, delay) => delay || /지연|미달/.test(status) ? ['#fff1f2', '#9f1239'] : status === '완료' ? ['#eaf5ee', '#166534'] : status === '예정' ? ['#f1f5f9', '#475569'] : ['#eaf2ff', '#1d4ed8'];
      const pct = value => value == null ? '<span style="color:#64748b">–</span>' : escape(value) + '%';

      const instructions = [], opening = [];
      let dashboard = null, contact = null;
      for (const line of intro) {
        if (/^-{5,}$/.test(line)) continue;
        const item = line.match(/^([1-5])\.\s*([^:]+?)\s*:\s*(.*)$/);
        if (item) { instructions.push(item); continue; }
        const dash = line.match(/^현재의 공정률\s*:\s*(https:\/\/leehee4343\.github\.io\/wbs-gen\/\?id=[a-zA-Z0-9_%.-]+#dashboard)$/);
        if (dash) { dashboard = dash[1]; continue; }
        const addr = line.match(/^메일 주소\s*:\s*(.*?)\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/);
        if (addr) { contact = { name: addr[1], email: addr[2] }; continue; }
        opening.push(line);
      }

      let html = '<table role="presentation" align="center" width="100%" cellspacing="0" cellpadding="0" style="width:100%;max-width:1170px;margin:0 auto;font-family:Arial,Malgun Gothic,Apple SD Gothic Neo,sans-serif;color:#1e293b;background:#ffffff;font-size:14px;line-height:1.6"><tr><td style="padding:12px 8px">';
      html += '<div style="background:#173b65;color:#ffffff;padding:20px 18px"><div style="font-size:12px;color:#d4e4f5;letter-spacing:1px">WBS · WEEKLY REPORT</div><div style="font-size:23px;font-weight:bold;line-height:1.35;margin-top:4px">주간업무 보고 요청</div></div>';
      html += '<div style="padding:18px 0 6px">' + opening.map(p).join('') + '</div>';
      if (instructions.length) {
        html += '<h2 style="font-size:16px;color:#173b65;margin:22px 0 8px">주간보고 작성 항목</h2>' + tableStart + '<tr><th width="32%" scope="col" style="' + cell + 'background:#e9f0f8;text-align:left">항목</th><th scope="col" style="' + cell + 'background:#e9f0f8;text-align:left">작성 내용</th></tr>';
        for (const item of instructions) html += `<tr><td style="${cell}font-weight:bold;background:#f8fafc">${escape(item[1])}. ${escape(item[2])}</td><td style="${cell}">${safeText(item[3])}</td></tr>`;
        html += '</table>';
      }
      if (contact || dashboard) {
        html += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f2f6fb;border:1px solid #dbe4ef;margin:8px 0 14px"><tr><td style="padding:12px;font-size:13px;line-height:1.6">';
        if (dashboard) html += `<a href="${escape(dashboard)}" style="display:inline-block;background:#24568e;color:#ffffff;padding:8px 12px;text-decoration:none;font-weight:bold;margin-top:5px">공정률 대시보드 확인 →</a>`;
        html += '</td></tr></table>';
      }
      html += '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;margin:12px 0;border-collapse:collapse"><tr>' + sections.map(s => `<td width="33%" align="center" style="${border}padding:9px 3px;background:${s.name === '지연 업무' ? '#fff1f2' : '#f4f7fb'};color:${s.name === '지연 업무' ? '#9f1239' : '#173b65'}"><span style="font-size:12px">${escape(s.name)}</span><br><strong style="font-size:22px">${s.count}</strong>건</td>`).join('') + '</tr></table>';
      for (const [i, s] of sections.entries()) {
        const delay = s.name === '지연 업무';
        html += `<h2 style="font-size:17px;color:${delay ? '#9f1239' : '#173b65'};margin:25px 0 6px;border-bottom:2px solid ${delay ? '#be3455' : '#24568e'};padding-bottom:6px">${i + 1}. ${escape(s.name)} <span style="font-size:13px;font-weight:normal">(${s.count}건)</span></h2><p style="font-size:12px;color:#52657a;margin:0 0 9px">${escape(toDotDate(s.range))}</p>`;
        if (!s.count && s.rows.every(r => r.kind === 'note')) { html += s.rows.map(r => p(r.value)).join(''); continue; }
        html += tableStart + `<tr><th scope="col" width="37%" style="${cell}background:#e9f0f8;text-align:left">업무 / 일정</th><th scope="col" width="19%" style="${cell}background:#e9f0f8;text-align:center">기간</th><th scope="col" width="12%" style="${cell}background:#e9f0f8;text-align:center">계획</th><th scope="col" width="12%" style="${cell}background:#e9f0f8;text-align:center">실적</th><th scope="col" width="20%" style="${cell}background:#e9f0f8;text-align:center">상태</th></tr>`;
        for (const r of s.rows) {
          if (r.kind === 'phase') html += `<tr><td colspan="5" style="${cell}background:#dbe7f5;color:#173b65;font-weight:bold">${escape(r.value)}</td></tr>`;
          else if (r.kind === 'activity') html += `<tr><td colspan="5" style="${cell}background:#f1f5f9;color:#334155;font-weight:bold">· ${escape(r.value)}</td></tr>`;
          else if (r.kind === 'note') html += `<tr><td colspan="5" style="${cell}">${safeText(r.value)}</td></tr>`;
          else {
            const [, fg] = colorFor(r.status, delay);
            const dates = escape(toDotDate(r.dates));
            html += `<tr><td style="${cell}word-break:break-word">${escape(r.number)}. ${safeText(r.title)}</td><td align="center" style="${cell}font-size:12px;color:#52657a;white-space:nowrap">${r.dates ? dates : '<span style="color:#94a3b8">–</span>'}</td><td align="center" style="${cell}">${pct(r.plan)}</td><td align="center" style="${cell}font-weight:bold">${pct(r.actual)}</td><td align="center" style="${cell}color:${fg};font-weight:bold;word-break:break-word">${escape(r.status)}</td></tr>`;
          }
        }
        html += '</table>';
      }
      html += '<p style="margin:15px 0 8px;font-size:12px;color:#64748b">– : 원문에 표시되지 않은 진도율입니다. 지연 건수는 금주 업무와 중복될 수 있습니다.</p>';
      html += footer.map(p).join('') + '</td></tr></table>';
      return html;
    }

    // 메일 미리보기 — 실제 발송 본문(HTML)과 같은 내용을 기존 모달 틀로 표시(가이드 5.8 모달 규격 재사용)
    function previewMailBody() {
      const body = getMailBody();
      if (!body.text) { showToast('내용을 입력하세요.', 'err'); return; }
      document.getElementById('mailPreviewFrame').srcdoc =
        '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:8px">' + body.html + '</body></html>';
      setModalOpen(document.getElementById('mailPreviewOverlay'), true);
    }
    function closeMailPreviewModal() {
      setModalOpen(document.getElementById('mailPreviewOverlay'), false);
    }
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.getElementById('mailPreviewOverlay').classList.contains('open')) closeMailPreviewModal();
    });

    function getMailBody() {
      const editor = ensureMailEditor();
      if (!editor) return { text: '', html: '' };
      const text = editor.getText().trim();
      const reportHtml = renderWeeklyMailHtml(text);
      if (reportHtml) return { text, html: reportHtml };
      // 메일 클라이언트가 에디터의 CSS를 불러오지 않아도 굵은 글씨를 표시합니다.
      const emailBody = editor.root.cloneNode(true);
      emailBody.querySelectorAll('strong, b').forEach(el => { el.style.fontWeight = 'bold'; });
      return { text, html: emailBody.innerHTML };
    }

    function focusMailEditor() {
      const editor = ensureMailEditor();
      if (editor) editor.focus();
    }

    /* 기준일별 메일 제목/내용 불러오기 팝업 — 최신 기준일 순, 목록 공통 페이징 */
    let _mailBaselineEntries = [];

    function openMailBaselineModal() {
      getCombinedHistoryList().then(all => {
        // 업로드된 파일 1개당 1개의 기준일만 표시 (fileName 기준 최신 저장본)
        const byFile = new Map();
        [...all]
          .sort((a, b) => (a.savedAt || '').localeCompare(b.savedAt || ''))
          .forEach(r => byFile.set(r.fileName, r));
        const records = [...byFile.values()]
          .sort((a, b) => b.wbsDate.localeCompare(a.wbsDate) || (b.savedAt || '').localeCompare(a.savedAt || ''));
        // 최종 저장 전인 현재 분석도 메일에 쓸 수 있게 맨 위에 표시
        if (CURRENT_SOURCE_NAME && WBS_DATA.length && !byFile.has(CURRENT_SOURCE_NAME)) {
          records.unshift({ id: 'current', wbsDate: fmt(TODAY), fileName: CURRENT_SOURCE_NAME, summary: { total: WBS_DATA.length }, unsaved: true });
        }
        _mailBaselineEntries = records;
        resetListPage('mailBaseline');
        renderMailBaselineList();
        setModalOpen(document.getElementById('mailBaselineOverlay'), true);
      }).catch(err => showToast('기준일 목록 조회 오류: ' + err.message, 'err'));
    }

    function closeMailBaselineModal() {
      setModalOpen(document.getElementById('mailBaselineOverlay'), false);
    }

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.getElementById('mailBaselineOverlay').classList.contains('open')) closeMailBaselineModal();
    });

    function renderMailBaselineList() {
      const tbody = document.getElementById('mailBaselineBody');
      renderListControls('mailBaseline', tbody.closest('.table-wrap'), _mailBaselineEntries.length, renderMailBaselineList);
      const rows = listSlice('mailBaseline', _mailBaselineEntries);
      tbody.innerHTML = rows.length
        ? rows.map(r => `<tr>
            <td class="cell-nowrap">${fmtDot(r.wbsDate)}${r.unsaved ? ' <span class="badge-warning">저장 전</span>' : ''}</td>
            <td>${esc(r.fileName)}</td>
            <td>${r.summary?.total ?? '-'}</td>
            <td><button type="button" class="btn btn-secondary btn-row" onclick="fillMailBodyFromBaseline('${r.id}')">선택</button></td>
          </tr>`).join('')
        : '<tr><td colspan="4" class="table-empty">저장된 분석 결과가 없습니다.</td></tr>';
    }

    // GenDB 우선, 없으면 Supabase에서 tasks 포함 전체 레코드 fetch
    function fetchFullRecord(id) {
      return genDbGet(id).then(local => {
        if (local && local.tasks) return local;
        const client = getSupabaseClient();
        if (!client) return local || null;
        return client.from('wbs_gen_analyses').select('*').eq('id', id).maybeSingle()
          .then(({ data, error }) => {
            if (error || !data) return local || null;
            return {
              id: data.id, savedAt: data.saved_at, wbsDate: data.wbs_date,
              fileName: data.file_name, tasks: data.tasks, summary: data.summary
            };
          });
      });
    }

    // 메일 제목·인사말에 쓰는 담당자 정보 — 한 곳에서 바꾸도록 모음(IR-09)
    const MAIL_OWNER = { name: '이희성', title: '이사', email: 'leehee4343@gmail.com' };
    const MAIL_DEFAULT_SUBJECT = `안녕하세요. ${MAIL_OWNER.name} ${MAIL_OWNER.title}입니다. (차주 주간보고서 작성요청의 건)`;
    // 기준일별 불러오기로 본문을 채울 때 쓰는 인사말·작성 안내 + 공정률 대시보드 링크.
    // bodyText(buildNextWeekText 결과)의 [금주 한 일]/[차주 할 일]/[지연 업무] 머리글은 굵게, "※ 기준일:" 줄은 제외하고 뒤에 이어붙입니다.
    // analysisId가 있으면(클라우드 저장본) 대시보드 공유 링크를 안내문에 넣습니다 — 공유 안 되는 로컬 전용 결과는 null(IR-14와 같은 규칙).
    function setMailBodyWithNotice(editor, bodyText, analysisId, toastMsg) {
      const dashboardUrl = analysisId
        ? `https://leehee4343.github.io/wbs-gen/?id=${encodeURIComponent(analysisId)}#dashboard`
        : '저장 후 공유 링크를 확인해 주세요.';
      const ops = [
        { insert: `안녕하세요. ${MAIL_OWNER.name} ${MAIL_OWNER.title}입니다.\n금주 한 일과 차주 할일, 그리고 지연 업무에 대해서 안내드립니다.\n\n` },
        { insert: '매주 금요일 진행 현황과 차주 일정을 공유드립니다.', attributes: { bold: true } },
        { insert: `\n각 파트(PM/기획, 개발, UI/UX)는 아래 일정을 확인한 후 차주 수요일까지 주간보고 내용을 메일(${MAIL_OWNER.email})로 제출해 주시기 바랍니다.\n\n` },
        { insert: `메일 주소 : ${MAIL_OWNER.name} ${MAIL_OWNER.email}`, attributes: { bold: true } },
        { insert: '\n' },
        { insert: '현재의 공정률 : ', attributes: { bold: true } },
        { insert: dashboardUrl, attributes: analysisId ? { bold: true, link: dashboardUrl } : { bold: true } },
        {
          insert: '\n\n' + '-'.repeat(95) + '\n' +
            '1. 금주 진행 업무 : 금주(월~금) 진행한 업무 내역(자유 기재)\n' +
            '2. 차주 진행 업무 : 차주(월~금)에 진행할 업무 내역(자유 기재)\n' +
            '3. 일정계획의 업무별 진도율 : 비율로 표시(예 : 시스템인프라 분석(80%))\n' +
            '4. 지연 업무 및 사유 : 일정계획 대비 달성하지 못한 업무 목록 나열 + 캐치업 방안\n' +
            '5. 요청 및 이슈사항 : 주관기관 담당자에게 보고해야 할 요청 및 이슈사항(자유 기재)\n' +
            '-'.repeat(95) + '\n\n'
        }
      ];
      bodyText.split('\n').forEach(line => {
        const heading = line.match(/^\[(금주 한 일|차주 할 일|지연 업무)\]/);
        if (heading) {
          const number = { '금주 한 일': 1, '차주 할 일': 2, '지연 업무': 3 }[heading[1]];
          ops.push({ insert: `${number}. ${line}`, attributes: { bold: true } });
          ops.push({ insert: '\n' });
        } else if (!line.startsWith('※ 기준일:')) {
          ops.push({ insert: line + '\n' });
        }
      });
      ops.push({ insert: '\n항상 감사드립니다.\n' });
      editor.setContents({ ops });
      document.getElementById('mailSubject').value = MAIL_DEFAULT_SUBJECT;
      closeMailBaselineModal();
      showToast(toastMsg, 'ok');
    }

    function fillMailBodyFromBaseline(value) {
      const editor = ensureMailEditor();
      if (!editor) { showToast('본문 에디터를 불러오지 못했습니다. 네트워크 연결을 확인하세요.', 'err'); return; }
      if (value === 'current') {
        // includeEmpty=true: 업무가 없어도 [금주 한 일]/[차주 할 일]/[지연 업무] 3구역을 항상 채워 메일 표 변환이 되게 함(화면 날짜 규칙 YYYY.MM.DD, DF-030)
        const text = buildNextWeekText(WBS_DATA, TODAY, CURRENT_SOURCE_NAME, true);
        setMailBodyWithNotice(editor, text, null, `기준일 ${fmtDot(TODAY)}의 업무 텍스트를 본문에 넣었습니다.`);
        return;
      }
      fetchFullRecord(Number(value)).then(record => {
        if (!record) { showToast('선택한 분석 결과를 찾을 수 없습니다.', 'err'); return; }
        const baseline = startOfDay(parseDate(record.wbsDate));
        const text = buildNextWeekText(record.tasks, baseline, record.fileName, true);
        // 브라우저에만 저장된 결과는 공유 링크를 만들지 않음(IR-14와 같은 규칙) — 대시보드 링크도 넣지 않음
        setMailBodyWithNotice(editor, text, record.localOnly ? null : record.id, `기준일 ${fmtDot(record.wbsDate)}의 업무 텍스트를 본문에 넣었습니다.`);
      }).catch(err => showToast('분석 결과 불러오기 오류: ' + err.message, 'err'));
    }

    function renderMailPage() {
      ensureMailEditor();
      renderEjsStatus();
      const subjectEl = document.getElementById('mailSubject');
      if (subjectEl && !subjectEl.value) {
        subjectEl.value = MAIL_DEFAULT_SUBJECT;
      }
      mdbGetAll().then(members => {
        _mailTo.clear();
        _mailCc.clear();
        const toWrap = document.getElementById('mailToChips');
        const ccWrap = document.getElementById('mailCcChips');
        if (!toWrap || !ccWrap) return;

        // 보내는 사람은 renderEjsStatus가 실제 전송값(발신 표시명·회신 이메일)으로 표시 — 구성원 이메일로 덮어쓰지 않음(IR-09)

        if (members.length === 0) {
          // href가 있어야 Tab으로 이동·Enter로 실행 가능(IR-13)
          const msg = `<span class="mail-chip-empty">등록된 구성원이 없습니다. <a href="#p-members" onclick="navigateTo('p-members'); return false;">구성원 관리</a>에서 먼저 추가하세요.</span>`;
          toWrap.innerHTML = msg;
          ccWrap.innerHTML = msg;
          return;
        }

        const chipHtml = (m, area) =>
          `<button type="button" class="mail-chip" id="${area}-${m.id}" aria-pressed="false" onclick="toggleMailChip(${m.id},'${area}')">
            ${esc(m.name)} <span class="mail-chip-sub">${esc(m.role)}</span>
          </button>`;
        toWrap.innerHTML = members.map(m => chipHtml(m, 'to')).join('');
        ccWrap.innerHTML = members.map(m => chipHtml(m, 'cc')).join('');
      });
    }

    function toggleMailChip(id, area) {
      const set = area === 'to' ? _mailTo : _mailCc;
      const el = document.getElementById(`${area}-${id}`);
      if (!el) return;
      if (set.has(id)) { set.delete(id); el.classList.remove('selected'); }
      else             { set.add(id);    el.classList.add('selected'); }
      el.setAttribute('aria-pressed', String(set.has(id)));
    }

    /* --- EmailJS 설정 관리 --- */
    function getEjsConfig() {
      // emailjs.config.js는 GitHub Pages 배포용 공통 설정입니다.
      // 값이 모두 있으면 로컬 설정보다 우선하여 모든 방문자에게 동일하게 적용합니다.
      const deployed = window.WBS_EMAILJS_CONFIG || {};
      const local = {
        publicKey:  localStorage.getItem('ejs_pub') || '',
        serviceId:  localStorage.getItem('ejs_svc') || '',
        templateId: localStorage.getItem('ejs_tpl') || '',
        fromName:   localStorage.getItem('ejs_from_name') || '',
        replyTo:    localStorage.getItem('ejs_reply_to') || ''
      };
      const isDeployed = !!(deployed.publicKey && deployed.serviceId && deployed.templateId);
      const source = isDeployed ? deployed : local;
      return {
        publicKey: source.publicKey || '',
        serviceId: source.serviceId || '',
        templateId: source.templateId || '',
        fromName: source.fromName || '',
        replyTo: source.replyTo || '',
        source: isDeployed ? 'deployment' : 'browser'
      };
    }
    function isEjsConfigured() {
      const c = getEjsConfig();
      // EmailJS 발송에 필수인 값은 공개 키·서비스 ID·템플릿 ID뿐입니다.
      // 발신 표시명과 회신 주소는 템플릿에서 선택적으로 사용할 수 있으므로,
      // 이전 버전에서 저장한 3개 항목 설정도 계속 사용할 수 있게 둡니다.
      return !!(c.publicKey && c.serviceId && c.templateId);
    }
    function isValidEmail(value) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
    }
    function saveEjsConfig() {
      const pub = document.getElementById('ejsPublicKey').value.trim();
      const svc = document.getElementById('ejsServiceId').value.trim();
      const tpl = document.getElementById('ejsTemplateId').value.trim();
      const fromName = document.getElementById('ejsFromName').value.trim();
      const replyTo = document.getElementById('ejsReplyTo').value.trim();
      if (!pub || !svc || !tpl) { showToast('Public Key, Service ID, Template ID를 모두 입력하세요.', 'err'); return; }
      if (replyTo && !isValidEmail(replyTo)) { showToast('회신 이메일 형식을 확인하세요.', 'err'); document.getElementById('ejsReplyTo').focus(); return; }
      localStorage.setItem('ejs_pub', pub);
      localStorage.setItem('ejs_svc', svc);
      localStorage.setItem('ejs_tpl', tpl);
      localStorage.setItem('ejs_from_name', fromName);
      localStorage.setItem('ejs_reply_to', replyTo);
      renderEjsStatus();
      document.getElementById('ejsPanel').classList.remove('open');
      document.querySelector('#ejsPanel .ejs-panel-hd').setAttribute('aria-expanded', 'false');
      showToast('EmailJS 설정이 저장되었습니다.', 'ok');
    }
    async function clearEjsConfig() {
      if (!(await confirmDialog('EmailJS 설정을 초기화하시겠습니까?', { title: '설정 초기화', okLabel: '초기화' }))) return;
      ['ejs_pub','ejs_svc','ejs_tpl','ejs_from_name','ejs_reply_to'].forEach(k => localStorage.removeItem(k));
      document.getElementById('ejsPublicKey').value  = '';
      document.getElementById('ejsServiceId').value  = '';
      document.getElementById('ejsTemplateId').value = '';
      document.getElementById('ejsFromName').value   = '';
      document.getElementById('ejsReplyTo').value    = '';
      renderEjsStatus();
      showToast('설정이 초기화되었습니다.', '');
    }
    function renderEjsStatus() {
      const ok = isEjsConfigured();
      const badge = document.getElementById('ejsStatusBadge');
      const note  = document.getElementById('mailSendModeNote');
      if (badge) {
        badge.className = 'ejs-status-badge ' + (ok ? 'ok' : 'warn');
        const cfg = getEjsConfig();
        badge.textContent = ok
          ? (cfg.source === 'deployment' ? '배포 설정 완료 — EmailJS 직접 발송' : '브라우저 설정 완료 — EmailJS 직접 발송')
          : '미설정 — 메일 앱으로 대체 발송';
      }
      // 배포 설정이 있으면 이 브라우저에 저장한 값은 쓰이지 않음을 패널 안에 안내(IR-06)
      const srcNote = document.getElementById('ejsSourceNote');
      if (srcNote) {
        srcNote.textContent = getEjsConfig().source === 'deployment'
          ? '현재 배포 설정(config/emailjs.config.js)이 적용 중입니다. 이 브라우저에 저장한 값은 배포 설정이 없을 때만 쓰입니다.'
          : '현재 이 브라우저에 저장한 설정이 적용 중입니다.';
      }
      if (note) {
        note.textContent = ok
          ? '※ 표와 색상 등 HTML 서식을 발송하려면 EmailJS 템플릿 본문에 {{{message_html}}}을 사용해야 합니다.'
          : '※ 기본 메일 앱으로 평문이 전달되어 굵은 글씨·표 서식은 유지되지 않습니다.';
      }
      const cfg = getEjsConfig();
      document.getElementById('ejsPublicKey').value  = cfg.publicKey;
      document.getElementById('ejsServiceId').value  = cfg.serviceId;
      document.getElementById('ejsTemplateId').value = cfg.templateId;
      document.getElementById('ejsFromName').value   = cfg.fromName;
      document.getElementById('ejsReplyTo').value    = cfg.replyTo;
      const fromName = document.getElementById('mailFromName');
      const fromAddr = document.getElementById('mailFromAddr');
      if (fromName) { fromName.textContent = cfg.fromName; fromName.hidden = !cfg.fromName; }
      if (fromAddr) fromAddr.textContent = cfg.replyTo || '회신 이메일 미설정';
    }
    function toggleSettingsPanel(panelId) {
      const panel = document.getElementById(panelId);
      const open = panel.classList.toggle('open');
      // 화면낭독기에 펼침/접힘 상태 전달(IR-13)
      panel.querySelector('.ejs-panel-hd').setAttribute('aria-expanded', String(open));
    }

    /* --- 메일 발송 --- */
    function sendMail() {
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 메일을 보낼 수 없습니다.')) return;
      if (_mailTo.size === 0) { showToast('받는 사람을 선택하세요.', 'err'); return; }
      const subject = document.getElementById('mailSubject').value.trim();
      const body = getMailBody();
      if (!subject) { showToast('제목을 입력하세요.', 'err'); document.getElementById('mailSubject').focus(); return; }
      if (!body.text) { showToast('내용을 입력하세요.', 'err'); focusMailEditor(); return; }

      mdbGetAll().then(members => {
        const toEmails = [..._mailTo].map(id => members.find(m => m.id === id)?.email).filter(Boolean);
        const ccEmails = [..._mailCc].map(id => members.find(m => m.id === id)?.email)
          .filter(email => email && !toEmails.includes(email));
        if (toEmails.length === 0) { showToast('유효한 받는 사람 이메일이 없습니다.', 'err'); return; }
        if (isEjsConfigured()) {
          sendViaEmailJS(toEmails, ccEmails, subject, body.text, body.html);
        } else {
          sendViaMailto(toEmails, ccEmails, subject, body.text);
        }
      });
    }

    // EmailJS 동적 변수 전체 용량(50KB) 제한 — 발송 전 점검용으로 분리(단위 테스트 대상)
    function emailjsPayloadExceedsLimit(payload) {
      return new TextEncoder().encode(JSON.stringify(payload)).length > 50000;
    }

    function sendViaEmailJS(toEmails, ccEmails, subject, body, bodyHtml) {
      const cfg = getEjsConfig();
      if (!window.emailjs) {
        showToast('EmailJS 라이브러리를 불러오지 못했습니다. 네트워크 연결을 확인하세요.', 'err');
        return;
      }
      const payload = {
        to_email: toEmails.join(', '), cc_email: ccEmails.join(', '), from_name: cfg.fromName,
        reply_to: cfg.replyTo, subject, message: body, message_html: bodyHtml,
        sent_at: new Date().toLocaleString('ko-KR'), page_url: window.location.href.split('#')[0]
      };
      // EmailJS 동적 변수는 전체 50KB 제한이 있습니다. 넘으면 본문을 임의로 잘라 보내지 않고 안내합니다.
      if (emailjsPayloadExceedsLimit(payload)) {
        showToast('메일 용량이 EmailJS 제한(50KB)을 초과했습니다. 내용을 나누어 발송해 주세요.', 'err');
        return;
      }
      const btn = document.querySelector('.btn-mail-send');
      const origHTML = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg> 발송 중...';

      // init/send가 동기 예외를 내도 발송 버튼이 비활성 상태로 남지 않게 Promise로 감쌉니다.
      Promise.resolve().then(() => {
        emailjs.init({ publicKey: cfg.publicKey });
        return emailjs.send(cfg.serviceId, cfg.templateId, payload);
      }).then(() => {
        showToast('메일이 성공적으로 발송되었습니다.', 'ok');
        resetMailForm();
      }).catch(err => {
        showToast('발송 실패: ' + getEmailJsErrorMessage(err), 'err');
      }).finally(() => {
        btn.disabled = false;
        btn.innerHTML = origHTML;
      });
    }

    function getEmailJsErrorMessage(err) {
      const raw = String((err && (err.text || err.message)) || JSON.stringify(err) || '알 수 없는 오류');
      const msg = raw.toLowerCase();
      if (msg.includes('origin') || msg.includes('domain') || msg.includes('block')) {
        return '도메인이 허용되지 않았습니다. EmailJS에 현재 주소(localhost 또는 GitHub Pages)를 허용 도메인으로 등록하세요.';
      }
      if (msg.includes('public key') || msg.includes('service') || msg.includes('template') || msg.includes('not found')) {
        return 'EmailJS Public Key, Service ID, Template ID와 템플릿 상태를 확인하세요.';
      }
      return raw;
    }

    function sendViaMailto(toEmails, ccEmails, subject, body) {
      const params = [];
      if (ccEmails.length) params.push('cc=' + encodeURIComponent(ccEmails.join(',')));
      params.push('subject=' + encodeURIComponent(subject));
      params.push('body='    + encodeURIComponent(body));
      const a = document.createElement('a');
      a.href = `mailto:${toEmails.join(',')}?${params.join('&')}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('메일 앱을 실행합니다.', 'ok');
    }

    function resetMailForm() {
      _mailTo.clear();
      _mailCc.clear();
      document.querySelectorAll('#mailToChips .mail-chip, #mailCcChips .mail-chip')
        .forEach(el => { el.classList.remove('selected'); el.setAttribute('aria-pressed', 'false'); });
      document.getElementById('mailSubject').value = MAIL_DEFAULT_SUBJECT;   // 제목은 고정 문구이므로 비우지 않고 다시 채움(DF-026)
      const editor = ensureMailEditor();
      if (editor) editor.setText('');
    }

    /* ===================== 엑셀 업로드 / 파싱 ===================== */
    function excelDateToStr(v) {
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

    // 시트의 사용 범위가 A1이 아닌 곳(빈 A열·빈 1행)에서 시작해도 셀 위치가 밀리지 않도록 A1부터 읽음(DF-006)
    // 양식의 위치는 "TASK" 머리글 셀로 찾음: 머리글 행 = 9행, TASK 열 = D열이 되도록 기준점을 옮겨 반환.
    // 머리글이 없으면 사용 범위 시작을 기준점으로 사용(운영 양식은 B2부터 시작, DF-009)
    function sheetRows(sheet, origin) {
      if (!sheet || !sheet['!ref']) return { rows: [], origin: null };
      const range = XLSX.utils.decode_range(sheet['!ref']);
      const start = { r: range.s.r, c: range.s.c };
      range.s.r = 0; range.s.c = 0;
      const abs = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null, range });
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

    function oneLine(v) { return String(v).replace(/\s*\r?\n\s*/g, ' ').trim(); }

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

    // WBS 업데이트 하단 목록: DB에 저장된 파일 전체 + 이번 접속의 저장 전·실패 건(DF-023)
    const _uploadSession = [];   // 아직 DB에 없는 건만 화면에 남김(저장되면 DB 행으로 대체)
    let uploadHistoryRenderVersion = 0;

    function addUploadHistory(filename, count, ok) {
      _uploadSession.unshift({ fileName: filename, count, ok, at: Date.now(), projectId: _currentProject?.id ?? null });
      renderUploadHistory();
    }

    function fmtDateTime(value) {
      const d = new Date(value);
      if (!value || isNaN(d)) return '-';
      return fmtDot(startOfDay(d)) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }

    function uploadHistoryRow(time, fileName, count, badge, action = '-') {
      return `<tr><td>${time}</td><td>${esc(fileName)}</td><td>${count}</td><td>${badge}</td><td>${action}</td></tr>`;
    }

    function renderUploadHistory() {
      const version = ++uploadHistoryRenderVersion;
      const tbody = document.getElementById('uploadHistoryBody');
      getCombinedHistoryList().catch(err => { console.error('업로드 목록 조회 실패:', err); return []; }).then(all => {
        if (version !== uploadHistoryRenderVersion) return;
        const projectId = _currentProject?.id ?? null;
        const isSaved = e => all.some(r => r.fileName === e.fileName && new Date(r.savedAt).getTime() >= e.at);
        const sessionRows = _uploadSession
          .filter(e => e.projectId === projectId && !(e.ok && isSaved(e)))
          .map(e => uploadHistoryRow(fmtDateTime(e.at), e.fileName, e.count,
            e.ok ? '<span class="badge-warning">저장 전</span>' : '<span class="badge-danger">실패</span>'));
        const savedRows = [...all]
          .sort((a, b) => (b.wbsDate || '').localeCompare(a.wbsDate || '') || (b.savedAt || '').localeCompare(a.savedAt || ''))
          .map(r => uploadHistoryRow(fmtDateTime(r.savedAt), r.fileName, r.summary?.total ?? '-', '<span class="badge-success">저장 완료</span>',
            `<button type="button" class="btn btn-delete btn-row" onclick="deleteAnalysis(${r.id})">삭제</button>`));
        const rows = sessionRows.concat(savedRows);
        const draw = () => {
          renderListControls('uploads', tbody.closest('.table-wrap'), rows.length, draw);
          tbody.innerHTML = rows.length ? listSlice('uploads', rows).join('') : '<tr><td colspan="5" class="table-empty">업로드한 이력이 없습니다.</td></tr>';
        };
        draw();
      });
    }

    function handleFile(file) {
      const statusEl = document.getElementById('uploadStatus');
      statusEl.className = 'upload-status show';
      statusEl.textContent = `"${file.name}" 분석 중...`;

      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          const buffer = e.target.result;
          const data = new Uint8Array(buffer);
          const workbook = XLSX.read(data, { type: 'array', cellDates: true });
          const { tasks: parsed, todayStr } = parseWbsWorkbook(workbook);
          if (parsed.length === 0) {
            throw new Error('인식된 TASK가 없습니다. "WBS(계획)" 시트 구조를 확인해주세요.');
          }
          WBS_DATA = parsed;
          CURRENT_SOURCE_NAME = file.name;
          CURRENT_FILE_BUFFER = buffer;
          // 파일명 앞 8자리(YYYYMMDD)를 기준일로 우선 사용, 없으면 엑셀 Today 셀, 그것도 없으면 시스템 날짜
          const fileNameMatch = file.name.match(/^(\d{4})(\d{2})(\d{2})/);
          const fileDateStr = fileNameMatch ? `${fileNameMatch[1]}-${fileNameMatch[2]}-${fileNameMatch[3]}` : null;
          const resolvedDate = fileDateStr || todayStr;
          if (resolvedDate) {
            TODAY = startOfDay(parseDate(resolvedDate));
          }
          initFilters();
          renderAll();
          const dateNote = fileDateStr ? ` · 기준일 ${fmtDot(fileDateStr)} (파일명)` : (todayStr ? ` · 기준일 ${fmtDot(todayStr)} (엑셀 Today 셀)` : '');
          statusEl.className = 'upload-status show ok';
          statusEl.textContent = `"${file.name}" 적용 완료 — TASK ${parsed.length}건 인식${dateNote}`;
          addUploadHistory(file.name, parsed.length, true);
          showSaveBar(file.name, fmt(TODAY), parsed.length);
          document.getElementById('fileSelect').value = '';   // 새 업로드는 아직 저장 전이므로 이전 선택 기준일을 남기지 않음(DF-032)
        } catch (err) {
          statusEl.className = 'upload-status show err';
          statusEl.textContent = `파일을 분석하지 못했습니다: ${err.message}`;
          addUploadHistory(file.name, 0, false);
        }
      };
      reader.onerror = function () {
        statusEl.className = 'upload-status show err';
        statusEl.textContent = '파일을 읽는 중 오류가 발생했습니다.';
        addUploadHistory(file.name, 0, false);
      };
      reader.readAsArrayBuffer(file);
    }

    /* === wbs_gen_members 기반 구성원 CRUD (프로젝트 범용) === */
    function mdbGetAll() {
      if (!_currentProject) return Promise.resolve([]);
      const client = getSupabaseClient();
      if (!client) {
        return genMembersDbGetAll().then(all => all.filter(r => r.project_id === _currentProject.id));
      }
      return client.from('wbs_gen_members').select('*')
        .eq('project_id', _currentProject.id).order('name', { ascending: true })
        .then(({ data, error }) => {
          if (error) {
            console.error('Supabase gen_members select error:', error);
            return genMembersDbGetAll().then(all => all.filter(r => r.project_id === _currentProject.id));
          }
          return (data || []).map(row => ({
            id: row.id, name: row.name, role: row.role, email: row.email,
            phone: row.phone, title: row.title, createdAt: row.created_at
          }));
        });
    }

    // 전체 프로젝트의 구성원 — 구성원 관리 검색과 기존 구성원 불러오기에 사용
    function mdbGetEveryMember() {
      const client = getSupabaseClient();
      if (!client) return genMembersDbGetAll();
      return client.from('wbs_gen_members').select('*').order('name', { ascending: true })
        .then(({ data, error }) => {
          if (error) { console.error('Supabase gen_members select error:', error); return genMembersDbGetAll(); }
          return (data || []).map(row => ({
            id: row.id, name: row.name, role: row.role, email: row.email,
            phone: row.phone, title: row.title, createdAt: row.created_at, project_id: row.project_id
          }));
        });
    }

    function mdbGetProjects() {
      const client = getSupabaseClient();
      if (!client) return Promise.resolve([]);
      return client.from('wbs_gen_projects').select('id, name, is_active').order('name')
        .then(({ data, error }) => {
          if (error) { console.error('Supabase gen_projects select error:', error); return []; }
          return data || [];
        });
    }

    // 구성원이 속한 프로젝트가 비활성 상태인지(2단계 P행: 구성원 변경은 비활성에서 관리자도 차단)
    // 상단 선택 프로젝트는 상태 전환 직후에도 항상 최신값이므로 먼저 확인하고(DF-035), 다른 프로젝트는 구성원 화면 캐시로 확인
    function projectIsActive(projectId) {
      if (projectId == null) return true;
      if (_currentProject && _currentProject.id === projectId) return _currentProject.is_active !== false;
      const p = _memberProjects.find(x => x.id === projectId);
      return !p || p.is_active !== false;
    }

    function mdbAdd(record) {
      if (!_currentProject) return Promise.reject(new Error('프로젝트를 먼저 선택하세요.'));
      const client = getSupabaseClient();
      const dbRecord = {
        project_id: _currentProject.id,
        name: record.name, role: record.role, email: record.email,
        phone: record.phone, title: record.title, created_at: record.createdAt
      };
      if (!client) {
        return genMembersDbAdd(Object.assign({}, record, { project_id: _currentProject.id }));
      }
      return client.from('wbs_gen_members').insert(dbRecord).select('id')
        .then(({ data, error }) => { if (error) throw error; return data[0].id; });
    }

    function mdbPut(id, record) {
      const client = getSupabaseClient();
      const dbRecord = {
        name: record.name, role: record.role, email: record.email,
        phone: record.phone, title: record.title, created_at: record.createdAt
      };
      if (!client) {
        // 다른 프로젝트 구성원을 검색해 수정해도 소속 프로젝트는 그대로 유지
        const owner = _memberRows.find(m => m.id === id);
        return genMemberDbPut(id, Object.assign({}, record, { project_id: owner ? owner.project_id : _currentProject?.id }));
      }
      return client.from('wbs_gen_members').update(dbRecord).eq('id', id).select('id')
        .then(({ data, error }) => { if (error) throw error; return id; });
    }

    function mdbDelete(id) {
      const client = getSupabaseClient();
      if (!client) {
        return genMemberDbDelete(id);
      }
      return client.from('wbs_gen_members').delete().eq('id', id)
        .then(({ error }) => { if (error) throw error; });
    }

    /* ===================== 요구사항 명세서(3단계) ===================== */
    // 설계서(02_개발명세서) 서식과 실제 RFP 템플릿 모두 "수행방안(개발방안)"·"변경근거(회의록 등)"로 괄호 설명이 붙어 있다.
    // 괄호 없는 이름으로만 일치시키면 정상 템플릿 업로드가 전부 "헤더가 양식과 다릅니다"로 거부된다(DF-041).
    const REQ_HEADER = ['No', '고유번호', '요구사항 분류', '요구사항 명칭', '요구사항 정의', '세부내용', '수행방안(개발방안)', '변경내역', '변경근거(회의록 등)'];
    const REQ_COL_WIDTHS = [3.625, 8.75, 17.5, 26, 30, 60.625, 60.625, 50.625, 30];
    const REQ_CATEGORY_EXTRA = '추가 요구사항';

    let _reqAll = [];              // 현재 프로젝트의 요구사항 전체(정렬순)
    let _reqRevision = null;       // wbs_gen_requirement_sets.revision(전체 교체 충돌 감지용)
    let _reqLoadedProjectId = null; // 마지막으로 불러온 프로젝트 — 바뀌면 검색·분류 필터를 초기화
    let _reqLoadToken = 0;         // 프로젝트를 빠르게 전환할 때 늦게 도착한 응답이 화면을 덮어쓰지 않게(DF-034 패턴 방지)
    let _reqCategoryFilter = '';
    let _reqKeyword = '';
    let _reqSelectedId = null;
    let _reqMode = 'view';         // view | edit | add
    let _reqOpenCats = new Set();  // 펼쳐진 분류(검색·분류 선택 중에는 무시하고 전체 펼침)
    let _reqPendingUpload = null;  // 업로드 검증을 통과해 교체 확인을 기다리는 행 배열
    let _reqTableSortField = null; // 표 보기 전용 정렬(열 제목 클릭) — null이면 원래 순서(sort_order)
    let _reqTableSortDir = 'asc';

    function reqRowFromDb(row) {
      return {
        id: row.id, code: row.code, category: row.category, title: row.title,
        definition: row.definition || '', details: row.details || '', approach: row.approach || '',
        change_note: row.change_note || '', change_basis: row.change_basis || '',
        sort_order: row.sort_order, is_extra: !!row.is_extra, updated_at: row.updated_at
      };
    }
    function reqFindById(id) { return _reqAll.find(r => r.id === id); }
    function reqSafeFileName(name) { return String(name || '').replace(/[\\/:*?"<>|]/g, '_'); }

    async function reqLoadForProject(projectId) {
      const token = ++_reqLoadToken;
      const client = getSupabaseClient();
      if (!client) { _reqAll = []; _reqRevision = 0; return; }
      const [rowsRes, setRes] = await Promise.all([
        client.from('wbs_gen_requirements').select('*').eq('project_id', projectId).order('sort_order', { ascending: true }),
        client.from('wbs_gen_requirement_sets').select('revision').eq('project_id', projectId).maybeSingle()
      ]);
      if (token !== _reqLoadToken) return; // 그 사이 다른 프로젝트로 전환됨
      if (rowsRes.error) { console.error('Supabase gen_requirements select error:', rowsRes.error); _reqAll = []; }
      else _reqAll = (rowsRes.data || []).map(reqRowFromDb);
      if (setRes.error) console.error('Supabase gen_requirement_sets select error:', setRes.error);
      _reqRevision = setRes.data ? setRes.data.revision : 0;
    }

    // 분류는 "최초 등장 순서"로 좌측 트리에 묶는다(가이드 R2)
    function reqCategories() {
      const seen = []; const set = new Set();
      _reqAll.slice().sort((a, b) => a.sort_order - b.sort_order).forEach(r => {
        if (!set.has(r.category)) { set.add(r.category); seen.push(r.category); }
      });
      return seen;
    }
    function reqMatchesKeyword(r, kw) {
      if (!kw) return true;
      const hay = [r.code, r.title, r.definition, r.details, r.approach, r.change_note, r.change_basis].join(' ').toLowerCase();
      return hay.includes(kw.toLowerCase());
    }
    // B(고유번호)·D~I(명칭~변경근거) 통합검색과 C(분류) 필터의 교집합(가이드 R2)
    function reqFilteredList() {
      const kw = _reqKeyword.trim();
      return _reqAll.filter(r => (!_reqCategoryFilter || r.category === _reqCategoryFilter) && reqMatchesKeyword(r, kw));
    }
    // 검색어와 일치하는 부분만 <mark>로 감싸고 나머지는 HTML 이스케이프(정규식 대신 원문 위치 탐색이라 특수문자도 안전함, V17)
    function reqHighlight(text, kw) {
      const raw = text || '';
      if (!kw) return esc(raw);
      const lowerRaw = raw.toLowerCase(); const lowerKw = kw.toLowerCase();
      let out = '', i = 0;
      while (i < raw.length) {
        const idx = lowerRaw.indexOf(lowerKw, i);
        if (idx === -1) { out += esc(raw.slice(i)); break; }
        out += esc(raw.slice(i, idx)) + '<mark>' + esc(raw.slice(idx, idx + kw.length)) + '</mark>';
        i = idx + kw.length;
      }
      return out;
    }

    async function renderReqPage() {
      const treeEl = document.getElementById('reqTree');
      if (!treeEl) return; // 페이지가 아직 렌더링되지 않은 시점(초기 로드 순서) 방지
      if (!_currentProject) {
        _reqAll = []; _reqRevision = null; _reqLoadedProjectId = null; _reqSelectedId = null; _reqMode = 'view';
        renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
        return;
      }
      const projectId = _currentProject.id;
      const isProjectChange = _reqLoadedProjectId !== projectId;
      if (isProjectChange) {
        _reqCategoryFilter = ''; _reqKeyword = ''; _reqSelectedId = null; _reqMode = 'view'; _reqOpenCats = new Set(); _reqTableSortField = null; _reqTableSortDir = 'asc';
      }
      treeEl.innerHTML = '<div class="req-tree-empty">불러오는 중…</div>';
      await reqLoadForProject(projectId);
      if (!_currentProject || _currentProject.id !== projectId) return; // 전환됨(DF-034 패턴 방지)
      _reqLoadedProjectId = projectId;
      renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
      if (isProjectChange) await applyLinkItemParam('p-req', id => reqFindById(id), selectReqItem);
    }

    // 표 보기(엑셀 양식) — 카드 보기와 별도 주소(#requirements-table)의 화면. 카드 보기와 같은 전역 상태(_reqAll 등)를 쓴다
    async function renderReqTablePage() {
      const wrap = document.getElementById('reqTableWrap');
      if (!wrap) return;
      if (!_currentProject) {
        _reqAll = []; _reqRevision = null; _reqLoadedProjectId = null;
        renderReqCategoryOptions(); renderReqTable(); updateReqNavCount();
        return;
      }
      const projectId = _currentProject.id;
      const isProjectChange = _reqLoadedProjectId !== projectId;
      if (isProjectChange) {
        _reqCategoryFilter = ''; _reqKeyword = ''; _reqSelectedId = null; _reqMode = 'view'; _reqOpenCats = new Set(); _reqTableSortField = null; _reqTableSortDir = 'asc';
      }
      wrap.innerHTML = '<div class="req-tree-empty">불러오는 중…</div>';
      await reqLoadForProject(projectId);
      if (!_currentProject || _currentProject.id !== projectId) return; // 전환됨(DF-034 패턴 방지)
      _reqLoadedProjectId = projectId;
      renderReqCategoryOptions(); renderReqTable(); updateReqNavCount();
    }

    function updateReqNavCount() {
      const badge = document.getElementById('navCountReq');
      if (!badge) return;
      if (_reqAll.length > 0) { badge.textContent = _reqAll.length; badge.hidden = false; }
      else badge.hidden = true;
    }

    // 카드 보기(#reqFilterCategory)·표 보기(#reqTableFilterCategory) 두 화면이 같은 분류·검색 상태를 공유하므로 둘 다 같이 채운다
    function renderReqCategoryOptions() {
      const cats = reqCategories();
      const current = _reqCategoryFilter;
      const optionsHtml = '<option value="">전체 분류</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
      ['reqFilterCategory', 'reqTableFilterCategory'].forEach(id => {
        const sel = document.getElementById(id);
        if (sel) sel.innerHTML = optionsHtml;
      });
      _reqCategoryFilter = cats.includes(current) ? current : '';
      syncReqFilterInputs();
    }
    function syncReqFilterInputs() {
      const catSel = document.getElementById('reqFilterCategory'); if (catSel) catSel.value = _reqCategoryFilter;
      const kwInput = document.getElementById('reqSearchKeyword'); if (kwInput) kwInput.value = _reqKeyword;
      const catSel2 = document.getElementById('reqTableFilterCategory'); if (catSel2) catSel2.value = _reqCategoryFilter;
      const kwInput2 = document.getElementById('reqTableSearchKeyword'); if (kwInput2) kwInput2.value = _reqKeyword;
    }

    function renderReqCountSummary() {
      const text = (!_currentProject || !_reqAll.length) ? ''
        : (() => {
          const list = reqFilteredList();
          const filtered = !!(_reqKeyword.trim() || _reqCategoryFilter);
          return filtered ? `전체 ${_reqAll.length}건 중 검색 결과 ${list.length}건` : `전체 ${_reqAll.length}건`;
        })();
      ['reqCountSummary', 'reqTableCountSummary'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      });
    }

    // 요구사항이 하나도 없으면 분류·검색 필터와 조회·삭제·추가 기능은 숨기고 엑셀 업로드 안내만 남긴다
    function updateReqToolbarVisibility() {
      const empty = !_reqAll.length;
      ['reqSearchCard', 'reqTableSearchCard', 'reqTreeTools',
        'reqBtnDownloadAll', 'reqBtnDownloadSearch', 'reqBtnDeleteAll', 'reqBtnAdd',
        'reqTableBtnDownloadAll', 'reqTableBtnDownloadSearch'
      ].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.hidden = empty;
      });
      const layout = document.getElementById('reqLayout');
      if (layout) layout.classList.toggle('is-empty', empty);
    }

    function renderReqTree() {
      const treeEl = document.getElementById('reqTree');
      if (!treeEl) return;
      renderReqCountSummary();
      updateReqToolbarVisibility();
      if (!_currentProject) { treeEl.innerHTML = '<div class="req-tree-empty">프로젝트를 먼저 선택해 주세요.</div>'; return; }
      if (!_reqAll.length) {
        treeEl.innerHTML = '<div class="req-tree-empty">등록된 요구사항이 없습니다.<br>관리자 확인 후 엑셀로 업로드해 주세요.</div>';
        return;
      }
      const kw = _reqKeyword.trim();
      const list = reqFilteredList();
      if (!list.length) { treeEl.innerHTML = '<div class="req-tree-empty">검색 결과가 없습니다.</div>'; return; }
      const forceOpen = !!(kw || _reqCategoryFilter);
      const cats = reqCategories().filter(c => list.some(r => r.category === c));
      // 분류 내 정렬(2026-12-28 추가) — 기본은 업로드 순서(고유번호순), 가나다순 선택 시 명칭 기준 재정렬
      const sortMode = document.getElementById('reqSortOrder')?.value;
      treeEl.innerHTML = cats.map(cat => {
        const items = list.filter(r => r.category === cat);
        if (sortMode === 'title') items.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ko'));
        const open = forceOpen || _reqOpenCats.has(cat);
        return `<div class="req-tree-group ${open ? 'open' : ''}" data-cat="${esc(cat)}">
          <button type="button" class="req-tree-group-hd" onclick="toggleReqCategory(this)">
            <svg class="req-tree-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            <span class="req-tree-cat-name">${esc(cat)}</span>
            <span class="req-tree-cat-count">${items.length}</span>
          </button>
          <div class="req-tree-group-body">
            ${items.map(r => `<div class="req-tree-item ${r.id === _reqSelectedId ? 'selected' : ''}" onclick="selectReqItem(${r.id})">
                <span class="req-tree-item-code">${reqHighlight(r.code, kw)}</span>
                <span class="req-tree-item-title">${reqHighlight(r.title, kw)}</span>
              </div>`).join('')}
          </div>
        </div>`;
      }).join('');
    }

    function toggleReqCategory(btn) {
      const group = btn.closest('.req-tree-group');
      const cat = group.dataset.cat;
      if (_reqOpenCats.has(cat)) _reqOpenCats.delete(cat); else _reqOpenCats.add(cat);
      group.classList.toggle('open');
    }
    function toggleReqTreeAll(open) {
      _reqOpenCats = open ? new Set(reqCategories()) : new Set();
      renderReqTree();
    }
    function toggleReqTreeHidden() {
      const layout = document.getElementById('reqLayout');
      layout.classList.toggle('tree-hidden');
    }
    // 분류 선택·검색어 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(2026-12-28 사용자 결정 — 초기화 버튼 제거)
    function onReqSearchClick() {
      _reqCategoryFilter = document.getElementById('reqFilterCategory').value;
      _reqKeyword = document.getElementById('reqSearchKeyword').value;
      syncReqFilterInputs();
      renderReqTree();
    }
    function onReqTableSearchClick() {
      _reqCategoryFilter = document.getElementById('reqTableFilterCategory').value;
      _reqKeyword = document.getElementById('reqTableSearchKeyword').value;
      syncReqFilterInputs();
      renderReqTable();
    }

    // 표 보기 — 엑셀 업로드 양식과 같은 9열을 그대로 보여준다(No는 현재 필터링된 목록 안에서 다시 매김, 다운로드와 동일한 규칙)
    // 사용자가 드래그로 넓힌/좁힌 열 너비(px, 열 index 기준) — 화면을 새로고침하면 초기화됨. 열을 좁혀도 말줄임표로 바꾸지 않고 줄바꿈으로 전체 내용을 보여줌(2026-12-28 사용자 결정)
    let _reqGridColWidths = {};

    function renderReqTable() {
      const wrap = document.getElementById('reqTableWrap');
      if (!wrap) return;
      renderReqCountSummary();
      updateReqToolbarVisibility();
      if (!_currentProject) { wrap.innerHTML = '<div class="req-tree-empty">프로젝트를 먼저 선택해 주세요.</div>'; return; }
      if (!_reqAll.length) {
        wrap.innerHTML = '<div class="req-tree-empty">등록된 요구사항이 없습니다.<br>관리자 확인 후 엑셀로 업로드해 주세요.</div>';
        return;
      }
      const list = reqFilteredList();
      if (!list.length) { wrap.innerHTML = '<div class="req-tree-empty">검색 결과가 없습니다.</div>'; return; }
      // 짧고 구조화된 열(고유번호·분류·명칭)만 정렬 가능 — 긴 서술형 열(정의·세부내용·수행방안 등)은 정렬 의미가 작아 제외(게시판 목록과 같은 기준, 2026-12-28)
      if (_reqTableSortField) {
        const field = _reqTableSortField; const dir = _reqTableSortDir === 'asc' ? 1 : -1;
        list.sort((a, b) => String(a[field] || '').localeCompare(String(b[field] || ''), 'ko') * dir);
      }
      const kw = _reqKeyword.trim();
      // No·고유번호는 짧은 코드값이라 줄바꿈 없이(nowrap), 나머지는 내용에 맞춰 자연스럽게 줄바꿈(디자인 가이드 5.3.3 "자연 너비")
      // 정렬은 buildReqWorkbook()의 엑셀 서식과 동일 기준(No·고유번호 가운데, 나머지 왼쪽) — "표는 전 칸 가운데 정렬" 기본 규칙의 예외(2026-12-28 사용자 결정)
      const cols = [
        ['No', null, true, 'center', false], ['고유번호', 'code', true, 'center', true], ['요구사항 분류', 'category', false, 'left', true],
        ['요구사항 명칭', 'title', false, 'left', true], ['요구사항 정의', 'definition', false, 'left', false], ['세부내용', 'details', false, 'left', false],
        ['수행방안(개발방안)', 'approach', false, 'left', false], ['변경내역', 'change_note', false, 'left', false], ['변경근거(회의록 등)', 'change_basis', false, 'left', false]
      ];
      wrap.innerHTML = `
        <div class="data-grid-scroll">
          <table class="data-grid-table">
            <colgroup>${cols.map(() => '<col>').join('')}</colgroup>
            <thead><tr>${cols.map(([label, key, , align, sortable]) => {
              const activeSort = sortable && _reqTableSortField === key;
              const sortCls = activeSort ? (_reqTableSortDir === 'asc' ? ' sorted-asc' : ' sorted-desc') : '';
              const labelHtml = sortable
                ? `<span class="th-label sortable-th${sortCls}" onclick="onReqTableSortClick('${key}')">${esc(label)}</span>`
                : esc(label);
              return `<th class="align-${align}">${labelHtml}<span class="data-grid-resize-handle" aria-hidden="true"></span></th>`;
            }).join('')}</tr></thead>
            <tbody>
              ${list.map((r, i) => `<tr>${cols.map(([, key, nowrap, align]) => {
                const cls = `align-${align}${nowrap ? ' nowrap' : ''}${key && !r[key] ? ' empty' : ''}`;
                const html = key ? (r[key] ? reqHighlight(r[key], kw) : '-') : String(i + 1);
                return `<td class="${cls}">${html}</td>`;
              }).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      applyReqGridColWidths(wrap.querySelector('table'));
      setupReqGridResize(wrap.querySelector('table'));
    }

    function onReqTableSortClick(field) {
      if (_reqTableSortField === field) _reqTableSortDir = _reqTableSortDir === 'asc' ? 'desc' : 'asc';
      else { _reqTableSortField = field; _reqTableSortDir = 'asc'; }
      renderReqTable();
    }

    function applyReqGridColWidths(table) {
      if (!table || !Object.keys(_reqGridColWidths).length) return;
      table.style.tableLayout = 'fixed';
      table.querySelectorAll('colgroup col').forEach((col, i) => {
        if (_reqGridColWidths[i] != null) col.style.width = _reqGridColWidths[i] + 'px';
      });
    }

    function setupReqGridResize(table) {
      if (!table) return;
      table.querySelectorAll('thead th').forEach((th, i) => {
        const handle = th.querySelector('.data-grid-resize-handle');
        if (handle) handle.addEventListener('mousedown', e => startReqGridResize(e, table, i));
      });
    }

    // 열 하나를 드래그로 넓히거나 좁힌다(디자인 가이드 5.3.3, 최소 80px). 처음 조절하는 순간 전체 열 너비를 고정값으로 동결해 다른 열이 같이 움직이지 않게 한다
    function startReqGridResize(e, table, colIndex) {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      if (!Object.keys(_reqGridColWidths).length) {
        table.querySelectorAll('thead th').forEach((th, i) => { _reqGridColWidths[i] = Math.round(th.getBoundingClientRect().width); });
        applyReqGridColWidths(table);
      }
      const col = table.querySelectorAll('colgroup col')[colIndex];
      const startWidth = _reqGridColWidths[colIndex];
      const handle = e.currentTarget;
      handle.classList.add('resizing');
      const prevCursor = document.body.style.cursor;
      document.body.style.cursor = 'col-resize';
      function onMove(ev) {
        const newWidth = Math.max(80, Math.round(startWidth + (ev.clientX - startX)));
        _reqGridColWidths[colIndex] = newWidth;
        col.style.width = newWidth + 'px';
      }
      function onUp() {
        handle.classList.remove('resizing');
        document.body.style.cursor = prevCursor;
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    }

    function selectReqItem(id) {
      _reqSelectedId = id; _reqMode = 'view';
      renderReqTree();
      renderReqDetail();
    }

    function renderReqDetail() {
      const el = document.getElementById('reqDetail');
      if (!el) return;
      if (!_currentProject) { el.innerHTML = '<div class="req-detail-empty">프로젝트를 먼저 선택해 주세요.</div>'; return; }
      if (_reqMode === 'add') { renderReqDetailForm(null); return; }
      const row = _reqSelectedId != null ? reqFindById(_reqSelectedId) : null;
      if (!row) {
        el.innerHTML = `<div class="req-detail-empty">${_reqAll.length ? '왼쪽 목록에서 요구사항을 선택해 주세요.' : '등록된 요구사항이 없습니다.'}</div>`;
        return;
      }
      if (_reqMode === 'edit') { renderReqDetailForm(row); return; }
      const kw = _reqKeyword.trim();
      const fieldRows = [
        ['요구사항 정의', 'definition'], ['세부내용', 'details'], ['수행방안', 'approach'],
        ['변경내역', 'change_note'], ['변경근거', 'change_basis']
      ];
      el.innerHTML = `
        <div class="req-detail-head">
          <div class="req-detail-head-info">
            <div class="req-detail-code-row">
              <span class="req-detail-code">${reqHighlight(row.code, kw)}</span>
              <span class="badge-tag">${esc(row.category)}</span>
              ${row.is_extra ? '<span class="badge-success">추가</span>' : ''}
            </div>
            <h2 class="req-detail-title">${reqHighlight(row.title, kw)}</h2>
          </div>
          <div class="req-detail-actions">
            <button class="btn btn-secondary btn-row admin-only" type="button" onclick="requireAuthThen(function(){ startReqEdit(${row.id}); }, '요구사항 수정은 관리자 확인 후 이용할 수 있습니다.')">수정</button>
            <button class="btn btn-delete btn-row admin-only" type="button" onclick="requireAuthThen(function(){ onClickReqDelete(${row.id}); }, '요구사항 삭제는 관리자 확인 후 이용할 수 있습니다.')">삭제</button>
          </div>
        </div>
        <div class="req-field-list">
          ${fieldRows.map(([label, key]) => `
            <div class="req-field">
              <span class="req-field-label">${label}</span>
              <span class="req-field-value ${row[key] ? '' : 'empty'}">${row[key] ? reqHighlight(row[key], kw) : '내용 없음'}</span>
            </div>`).join('')}
        </div>`;
    }

    function startReqEdit(id) {
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 수정할 수 없습니다.')) return;
      _reqSelectedId = id; _reqMode = 'edit';
      renderReqDetail();
    }
    function onClickReqAdd() {
      if (!_currentProject) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 추가할 수 없습니다.')) return;
      _reqMode = 'add'; _reqSelectedId = null;
      renderReqDetail();
    }
    // EXR 코드 제안: 기존 EXR-nnn 중 가장 큰 수 + 1, 3자리로 맞춤(가이드 R3)
    function reqNextExrCode() {
      let max = 0;
      _reqAll.forEach(r => {
        const m = /^EXR-(\d+)$/i.exec((r.code || '').trim());
        if (m) max = Math.max(max, parseInt(m[1], 10));
      });
      return 'EXR-' + String(max + 1).padStart(3, '0');
    }
    function reqBlankForm() {
      return { code: reqNextExrCode(), category: REQ_CATEGORY_EXTRA, title: '', definition: '', details: '', approach: '', change_note: '', change_basis: '' };
    }
    function reqReadForm() {
      return {
        code: document.getElementById('reqFormCode').value.trim(),
        category: document.getElementById('reqFormCategory').value.trim(),
        title: document.getElementById('reqFormTitle').value.trim(),
        definition: document.getElementById('reqFormDefinition').value.trim(),
        details: document.getElementById('reqFormDetails').value.trim(),
        approach: document.getElementById('reqFormApproach').value.trim(),
        change_note: document.getElementById('reqFormChangeNote').value.trim(),
        change_basis: document.getElementById('reqFormChangeBasis').value.trim()
      };
    }
    function reqFormIsDirty(row) {
      const base = row || reqBlankForm();
      const cur = reqReadForm();
      return ['code', 'category', 'title', 'definition', 'details', 'approach', 'change_note', 'change_basis']
        .some(k => (cur[k] || '') !== (base[k] || ''));
    }

    function renderReqDetailForm(row) {
      const el = document.getElementById('reqDetail');
      const isAdd = !row;
      const isExtra = isAdd ? true : row.is_extra;
      const codeLocked = !isAdd && !isExtra;
      const v = isAdd ? reqBlankForm() : row;
      el.innerHTML = `
        <div class="req-field-list">
          <div class="req-field">
            <span class="req-field-label">고유번호 · 분류</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input class="form-control" id="reqFormCode" value="${esc(v.code)}" ${codeLocked ? 'readonly' : ''} style="max-width:160px;" placeholder="EXR-001">
              <input class="form-control" id="reqFormCategory" value="${esc(v.category)}" ${isAdd ? 'readonly' : ''} style="flex:1;min-width:140px;" placeholder="요구사항 분류">
            </div>
            ${codeLocked ? '<span class="form-hint">원본 요구사항의 고유번호는 바꿀 수 없습니다.</span>' : ''}
            ${isAdd ? '<span class="form-hint">새 요구사항의 분류는 \'추가 요구사항\'으로 고정됩니다.</span>' : ''}
          </div>
          <div class="req-field">
            <span class="req-field-label">요구사항 명칭</span>
            <input class="form-control" id="reqFormTitle" value="${esc(v.title)}" placeholder="요구사항 명칭을 입력하세요">
          </div>
          <div class="req-field"><span class="req-field-label">요구사항 정의</span><textarea class="form-control" id="reqFormDefinition">${esc(v.definition)}</textarea></div>
          <div class="req-field"><span class="req-field-label">세부내용</span><textarea class="form-control" id="reqFormDetails">${esc(v.details)}</textarea></div>
          <div class="req-field"><span class="req-field-label">수행방안</span><textarea class="form-control" id="reqFormApproach">${esc(v.approach)}</textarea></div>
          <div class="req-field"><span class="req-field-label">변경내역</span><textarea class="form-control" id="reqFormChangeNote">${esc(v.change_note)}</textarea></div>
          <div class="req-field"><span class="req-field-label">변경근거</span><textarea class="form-control" id="reqFormChangeBasis">${esc(v.change_basis)}</textarea></div>
        </div>
        <div class="req-edit-actions">
          <button class="btn btn-critical-primary" type="button" onclick="saveReqForm(${isAdd ? 'null' : row.id})">저장</button>
          <button class="btn btn-secondary" type="button" onclick="cancelReqForm()">취소</button>
        </div>`;
      setTimeout(() => document.getElementById('reqFormTitle')?.focus(), 30);
    }

    async function cancelReqForm() {
      const row = _reqSelectedId != null ? reqFindById(_reqSelectedId) : null;
      if (reqFormIsDirty(_reqMode === 'add' ? null : row)) {
        const ok = await confirmDialog('저장하지 않은 변경 내용이 있습니다. 취소하시겠습니까?', { title: '변경 내용 취소', okLabel: '취소', okClass: 'btn-delete' });
        if (!ok) return;
      }
      _reqMode = row ? 'view' : 'view';
      if (_reqMode === 'view' && !row) _reqSelectedId = null;
      renderReqDetail();
    }

    async function saveReqForm(id) {
      const v = reqReadForm();
      if (!v.title) { showToast('요구사항 명칭을 입력해 주세요.', 'err'); return; }
      if (!v.code) { showToast('고유번호를 입력해 주세요.', 'err'); return; }
      if (!v.category) { showToast('요구사항 분류를 입력해 주세요.', 'err'); return; }
      const isAdd = id == null;
      if (isAdd && !/^EXR-\d+$/i.test(v.code)) { showToast("추가 요구사항의 고유번호는 'EXR-숫자' 형식이어야 합니다. 예: EXR-001", 'err'); return; }
      const codeKey = v.code.toLowerCase();
      const dup = _reqAll.some(r => r.id !== id && (r.code || '').trim().toLowerCase() === codeKey);
      if (dup) { showToast('이미 사용 중인 고유번호입니다.', 'err'); return; }

      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
      try {
        if (isAdd) {
          const sortOrder = _reqAll.length ? Math.max(..._reqAll.map(r => r.sort_order)) + 1 : 1;
          const { data, error } = await client.from('wbs_gen_requirements').insert({
            project_id: _currentProject.id, code: v.code, category: REQ_CATEGORY_EXTRA, title: v.title,
            definition: v.definition || null, details: v.details || null, approach: v.approach || null,
            change_note: v.change_note || null, change_basis: v.change_basis || null,
            sort_order: sortOrder, is_extra: true
          }).select('*').single();
          if (error) throw error;
          _reqAll.push(reqRowFromDb(data));
          _reqSelectedId = data.id;
          showToast('요구사항을 추가했습니다.', 'ok');
        } else {
          const existing = reqFindById(id);
          const { data, error } = await client.from('wbs_gen_requirements').update({
            code: existing.is_extra ? v.code : existing.code,
            category: v.category, title: v.title,
            definition: v.definition || null, details: v.details || null, approach: v.approach || null,
            change_note: v.change_note || null, change_basis: v.change_basis || null,
            updated_at: new Date().toISOString()
          }).eq('id', id).select('*').single();
          if (error) throw error;
          const idx = _reqAll.findIndex(r => r.id === id);
          if (idx !== -1) _reqAll[idx] = reqRowFromDb(data);
          showToast('요구사항을 수정했습니다.', 'ok');
        }
      } catch (e) {
        console.error('요구사항 저장 오류:', e);
        showToast('저장 중 오류가 발생했습니다.', 'err');
        return;
      }
      _reqMode = 'view';
      renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
    }

    async function onClickReqDelete(id) {
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 삭제할 수 없습니다.')) return;
      const row = reqFindById(id);
      if (!row) return;
      const ok = await confirmDialog(`'${row.title}'(${row.code})을(를) 삭제하시겠습니까? 삭제한 요구사항은 복구할 수 없습니다.`, { title: '요구사항 삭제', okLabel: '삭제', okClass: 'btn-delete' });
      if (!ok) return;
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
      try {
        const { error } = await client.from('wbs_gen_requirements').delete().eq('id', id);
        if (error) throw error;
      } catch (e) {
        console.error('요구사항 삭제 오류:', e);
        showToast('삭제 중 오류가 발생했습니다.', 'err');
        return;
      }
      _reqAll = _reqAll.filter(r => r.id !== id);
      if (_reqSelectedId === id) { _reqSelectedId = null; _reqMode = 'view'; }
      showToast('요구사항을 삭제했습니다.', 'ok');
      renderReqCategoryOptions(); renderReqTree(); renderReqDetail(); updateReqNavCount();
    }

    /* ----- 엑셀 업로드(검증 → 전체 교체) ----- */
    function onClickReqUpload() {
      if (!_currentProject) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 업로드할 수 없습니다.')) return;
      const input = document.getElementById('reqFileInput');
      input.value = '';
      input.click();
    }

    function parseReqWorkbookRows(wb) {
      const ws = wb.Sheets[wb.SheetNames[0]];
      return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
    }

    // 업로드 행 검증: 헤더 일치, 빈 파일, 필수값 누락, 고유번호 중복, No 순서 오류를 모두 모아 보고(V09~V11)
    function validateReqUploadRows(rows) {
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

    async function onReqFileSelected(event) {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      let wb;
      try { wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); }
      catch (e) { showToast('엑셀 파일을 읽을 수 없습니다.', 'err'); return; }
      const { errors, parsed } = validateReqUploadRows(parseReqWorkbookRows(wb));
      if (errors.length) { openReqUploadErrorModal(errors); return; }
      _reqPendingUpload = parsed;
      openReqReplaceModal();
    }

    function openReqUploadErrorModal(errors) {
      document.getElementById('reqUploadErrorSummary').textContent = `오류 ${errors.length}건이 있어 업로드를 진행할 수 없습니다. 오류를 수정한 뒤 다시 업로드해 주세요.`;
      document.querySelector('#reqUploadErrorTable tbody').innerHTML =
        errors.map(e => `<tr><td>${esc(e.row)}</td><td>${esc(e.code)}</td><td>${esc(e.col)}</td><td>${esc(e.reason)}</td></tr>`).join('');
      setModalOpen(document.getElementById('reqUploadErrorOverlay'), true);
    }
    function closeReqUploadErrorModal() { setModalOpen(document.getElementById('reqUploadErrorOverlay'), false); }

    function openReqReplaceModal() {
      const n = _reqPendingUpload ? _reqPendingUpload.length : 0;
      document.getElementById('reqReplaceMessage').textContent = _reqAll.length
        ? `기존 요구사항 ${_reqAll.length}건이 업로드한 ${n}건으로 교체됩니다.`
        : `요구사항 ${n}건을 새로 등록합니다.`;
      setModalOpen(document.getElementById('reqReplaceOverlay'), true);
    }
    function closeReqReplaceModal() {
      setModalOpen(document.getElementById('reqReplaceOverlay'), false);
      _reqPendingUpload = null;
    }
    // 서버(Postgres RPC)에서 삭제·삽입·개정번호 증가를 한 트랜잭션으로 처리 — 중간 실패 시 전부 롤백(가이드 R1 실패 처리)
    async function confirmReqReplace() {
      if (!_reqPendingUpload) return;
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
      try {
        const { data, error } = await client.rpc('replace_requirements', {
          p_project_id: _currentProject.id, p_expected_revision: _reqRevision, p_rows: _reqPendingUpload
        });
        if (error) {
          if (String(error.message || '').includes('revision_conflict')) {
            showToast('다른 곳에서 먼저 저장해 반영되지 않았습니다. 새로고침 후 다시 시도해 주세요.', 'err');
          } else {
            console.error('요구사항 전체 교체 오류:', error);
            showToast('교체 중 오류가 발생했습니다.', 'err');
          }
          return;
        }
        showToast(`요구사항 ${data.count}건으로 교체했습니다.`, 'ok');
      } catch (e) {
        console.error('요구사항 전체 교체 오류:', e);
        showToast('교체 중 오류가 발생했습니다.', 'err');
        return;
      }
      closeReqReplaceModal();
      _reqLoadedProjectId = null; // 강제로 다시 불러오도록
      await renderReqPage();
    }

    // 전체 삭제 — replace_requirements RPC를 빈 목록으로 호출(교체와 같은 트랜잭션·개정번호 충돌 검사를 그대로 탄다)
    async function onClickReqDeleteAll() {
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 요구사항을 삭제할 수 없습니다.')) return;
      if (!_reqAll.length) { showToast('삭제할 요구사항이 없습니다.', ''); return; }
      const ok = await confirmDialog(
        `등록된 요구사항 ${_reqAll.length}건을 모두 삭제합니다. 삭제한 요구사항은 복구할 수 없습니다.`,
        { title: '요구사항 전체 삭제', okLabel: '전체 삭제', okClass: 'btn-delete' }
      );
      if (!ok) return;
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
      try {
        const { error } = await client.rpc('replace_requirements', {
          p_project_id: _currentProject.id, p_expected_revision: _reqRevision, p_rows: []
        });
        if (error) {
          if (String(error.message || '').includes('revision_conflict')) {
            showToast('다른 곳에서 먼저 저장해 반영되지 않았습니다. 새로고침 후 다시 시도해 주세요.', 'err');
          } else {
            console.error('요구사항 전체 삭제 오류:', error);
            showToast('삭제 중 오류가 발생했습니다.', 'err');
          }
          return;
        }
      } catch (e) {
        console.error('요구사항 전체 삭제 오류:', e);
        showToast('삭제 중 오류가 발생했습니다.', 'err');
        return;
      }
      showToast('요구사항을 모두 삭제했습니다.', 'ok');
      _reqLoadedProjectId = null; // 강제로 다시 불러오도록
      await renderReqPage();
    }

    /* ----- 엑셀 출력(서식 재현, ExcelJS) ----- */
    function reqThinBorder() {
      const side = { style: 'thin', color: { argb: 'FFBFBFBF' } };
      return { top: side, bottom: side, left: side, right: side };
    }
    async function buildReqWorkbook(rows) {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('요구사항 명세서', { views: [{ state: 'frozen', ySplit: 2 }] });
      ws.columns = REQ_COL_WIDTHS.map(w => ({ width: w }));
      ws.mergeCells('A1:I1');
      const titleCell = ws.getCell('A1');
      titleCell.value = `${_currentProject ? _currentProject.name : ''} 요구사항 명세서`;
      titleCell.font = { name: '나눔고딕', size: 30, bold: true };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      ws.getRow(1).height = 83.25;

      const headerRow = ws.getRow(2);
      REQ_HEADER.forEach((h, i) => {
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
      if (!_currentProject) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
      const wb = await buildReqWorkbook(rows);
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      a.href = url;
      a.download = `요구사항명세서_${reqSafeFileName(_currentProject.name)}_${filenameSuffix}_${dateStr}.xlsx`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
    function downloadReqTemplate() { reqDownloadWorkbook([], '양식'); }
    function downloadReqAll() { reqDownloadWorkbook(_reqAll, '전체'); }
    function downloadReqSearch() { reqDownloadWorkbook(reqFilteredList(), '검색결과'); }

    /* ===================== 게시판 — 주간보고서·회의록(4단계) ===================== */
    const POST_BOARD_LABEL = { weekly: '주간보고서', minutes: '회의록' };
    // 보드 종류별 상태를 하나의 객체로 관리(요구사항 명세서와 달리 전체 목록을 메모리에 두지 않고 서버 페이징을 씀)
    function postBlankState() {
      return {
        rows: [], total: 0, loadedProjectId: null, selectedId: null, mode: 'list', detail: null, err: false, token: 0, editor: null, viewEditor: null,
        detailAttachments: [], attachExisting: [], attachRemovedIds: new Set(), attachPending: [],
        sortField: 'created_at', sortDir: 'desc'
      };
    }
    // 첨부파일(5단계): 실제 파일은 Storage 버킷에, DB(wbs_gen_attachments)는 경로만 가진다
    const ATTACH_BUCKET = 'wbs-gen-attachments';
    const ATTACH_MAX_BYTES = 20 * 1024 * 1024; // 확인 필요 — 대시보드 전역 한도 확인 후 100MB로 상향 예정
    const ATTACH_MAX_COUNT = 10;
    const ATTACH_ALLOWED_EXT = ['hwp', 'hwpx', 'docx', 'xlsx', 'pptx', 'pdf', 'zip', 'jpg', 'jpeg', 'png'];
    const _post = { weekly: postBlankState(), minutes: postBlankState() };

    function postCap(type) { return type === 'weekly' ? 'Weekly' : 'Minutes'; }
    function postEl(type, suffix) { return document.getElementById('post' + postCap(type) + suffix); }

    // PostgREST or() 필터 문자열 안에서 쉼표·괄호·역슬래시는 조건 구분자로 해석되므로 리터럴로 이스케이프
    function postEscapeOrFilter(s) { return String(s).replace(/[\\,()]/g, c => '\\' + c); }

    // 조회기간(등록일)·키워드 검색 구분(제목/제목+내용)·정렬까지 함께 반영(2026-12-28 게시판 검색·목록 구조 확장)
    const POST_SORTABLE_FIELDS = ['title', 'created_at', 'views'];
    function postBuildQuery(type, opts, from, to) {
      const { keyword, keywordField, dateFrom, dateTo, sortField, sortDir } = opts;
      const client = getSupabaseClient();
      let q = client.from('wbs_gen_posts').select('id, title, views, created_at', { count: 'exact' })
        .eq('project_id', _currentProject.id).eq('board_type', type);
      if (keyword) {
        const k = postEscapeOrFilter(keyword);
        q = keywordField === 'title' ? q.ilike('title', `%${k}%`) : q.or(`title.ilike.%${k}%,body_text.ilike.%${k}%`);
      }
      if (dateFrom) q = q.gte('created_at', dateFrom + 'T00:00:00');
      if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59.999');
      const field = POST_SORTABLE_FIELDS.includes(sortField) ? sortField : 'created_at';
      const ascending = sortDir === 'asc';
      return q.order(field, { ascending }).order('id', { ascending }).range(from, to);
    }

    function postFilterOpts(type) {
      const st = _post[type];
      return {
        keyword: (postEl(type, 'SearchKeyword')?.value || '').trim(),
        keywordField: postEl(type, 'SearchField')?.value || 'all',
        dateFrom: postEl(type, 'DateFrom')?.value || '',
        dateTo: postEl(type, 'DateTo')?.value || '',
        sortField: st.sortField, sortDir: st.sortDir
      };
    }

    // 조회기간·키워드 검색 구분·검색어·빠른기간 선택을 모두 기본값으로 되돌림(검색 입력 초기화 전용 — 목록 재조회는 호출부가 처리)
    function postResetFilterFields(type) {
      const kwEl = postEl(type, 'SearchKeyword'); if (kwEl) kwEl.value = '';
      const fieldEl = postEl(type, 'SearchField'); if (fieldEl) fieldEl.value = 'all';
      const fromEl = postEl(type, 'DateFrom'); if (fromEl) fromEl.value = '';
      const toEl = postEl(type, 'DateTo'); if (toEl) toEl.value = '';
      const group = postEl(type, 'QuickRange');
      if (group) group.querySelectorAll('.btn-quick-range').forEach(b => b.classList.remove('active'));
    }

    // 빠른기간 버튼: 오늘을 기준으로 조회기간(등록일) 두 날짜를 채우고 선택 버튼만 강조(검색 버튼을 눌러야 실제 적용)
    function onPostQuickRange(type, key) {
      const to = new Date(); const from = new Date(to);
      if (key === 'day') from.setDate(from.getDate() - 1);
      else if (key === 'week') from.setDate(from.getDate() - 7);
      else if (key === 'month') from.setMonth(from.getMonth() - 1);
      else if (key === '3month') from.setMonth(from.getMonth() - 3);
      else if (key === '6month') from.setMonth(from.getMonth() - 6);
      else if (key === 'year') from.setFullYear(from.getFullYear() - 1);
      const fromEl = postEl(type, 'DateFrom'); if (fromEl) fromEl.value = fmt(from);
      const toEl = postEl(type, 'DateTo'); if (toEl) toEl.value = fmt(to);
      const group = postEl(type, 'QuickRange');
      if (group) group.querySelectorAll('.btn-quick-range').forEach(b => b.classList.toggle('active', b.dataset.range === key));
    }

    function onPostResetClick(type) {
      postResetFilterFields(type);
      onPostSearchClick(type);
    }

    // 목록은 서버에서 검색·정렬·페이징까지 끝낸 결과만 받는다(본문 전체를 매번 내려받지 않음)
    async function postLoadList(type) {
      const st = _post[type];
      if (!_currentProject) { st.rows = []; st.total = 0; st.err = false; return; }
      const client = getSupabaseClient();
      if (!client) { st.rows = []; st.total = 0; st.err = true; return; }
      const token = ++st.token;
      const opts = postFilterOpts(type);
      const ls = listState('post-' + type);
      let { data, error, count } = await postBuildQuery(type, opts, (ls.page - 1) * ls.size, ls.page * ls.size - 1);
      if (token !== st.token) return;
      // 삭제 등으로 마지막 쪽이 비면 있는 마지막 쪽을 다시 받는다
      if (!error && (data || []).length === 0 && count > 0 && ls.page > 1) {
        ls.page = Math.max(1, Math.ceil(count / ls.size));
        ({ data, error, count } = await postBuildQuery(type, opts, (ls.page - 1) * ls.size, ls.page * ls.size - 1));
        if (token !== st.token) return;
      }
      if (error) { console.error('게시글 목록 조회 오류:', error); st.rows = []; st.total = 0; st.err = true; return; }
      st.rows = data || []; st.total = count || 0; st.err = false;
      // 목록 "첨부파일" 칸의 개수 표시 — 행마다 따로 묻지 않고 이번 쪽 전체를 한 번에 조회
      if (st.rows.length) {
        const ids = st.rows.map(r => r.id);
        const { data: attRows } = await client.from('wbs_gen_attachments').select('post_id').in('post_id', ids);
        const counts = {};
        (attRows || []).forEach(a => { counts[a.post_id] = (counts[a.post_id] || 0) + 1; });
        if (token !== st.token) return;
        st.rows.forEach(r => { r.attach_count = counts[r.id] || 0; });
      }
    }

    async function postFetchAttachments(postId) {
      const client = getSupabaseClient();
      if (!client) return [];
      const { data, error } = await client.from('wbs_gen_attachments').select('*').eq('post_id', postId).order('sort_order', { ascending: true });
      if (error) { console.error('첨부 목록 조회 오류:', error); return []; }
      return data || [];
    }

    function attachExt(name) { const m = /\.([a-z0-9]+)$/i.exec(String(name || '').trim()); return m ? m[1].toLowerCase() : ''; }
    function attachIsAllowed(file) { return ATTACH_ALLOWED_EXT.includes(attachExt(file.name)); }
    function formatBytes(n) {
      if (n == null) return '-';
      if (n < 1024) return n + 'B';
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + 'KB';
      return (n / 1024 / 1024).toFixed(1) + 'MB';
    }
    async function attachUploadFile(projectId, file) {
      const client = getSupabaseClient();
      // 원본 파일명(한글·공백·괄호 등)을 그대로 object key에 쓰면 Storage가 "Invalid key"로 거부한다.
      // 키는 ASCII(UUID+확장자)만 쓰고, 원본 파일명은 DB의 original_name에 따로 저장해 화면·다운로드에 쓴다(DF-040)
      const ext = attachExt(file.name);
      const key = `${projectId}/${crypto.randomUUID()}${ext ? '.' + ext : ''}`;
      const { error } = await client.storage.from(ATTACH_BUCKET).upload(key, file, { contentType: file.type || undefined, upsert: false });
      if (error) throw error;
      return key;
    }
    // 공개 고정 주소를 쓰지 않고, 내려받을 때마다 짧게 유효한 서명 URL을 새로 만든다(03 설계서 5장)
    // download 옵션으로 Content-Disposition을 지정하지 않으면 다른 출처(Storage 도메인) 주소라 <a download>이 무시되어 탭 이동만 일어난다
    async function attachSignedUrl(objectKey, downloadName) {
      const client = getSupabaseClient();
      const { data, error } = await client.storage.from(ATTACH_BUCKET).createSignedUrl(objectKey, 60, downloadName ? { download: downloadName } : undefined);
      if (error) throw error;
      return data.signedUrl;
    }

    // 게시글·첨부 삭제(완전 삭제 포함)로 남은 실제 파일을 정리 — 백엔드가 없어 관리자 접속 시 브라우저가 맡음(운영 결정, 확인 필요: 닫힌 탭의 업로드 중 고아 파일은 다루지 않음)
    async function runFileJanitor() {
      const client = getSupabaseClient();
      if (!client) return;
      try {
        const { data: jobs } = await client.from('wbs_gen_file_jobs').select('*').eq('status', 'pending').order('id', { ascending: true }).limit(20);
        for (const job of (jobs || [])) {
          const { error } = await client.storage.from(ATTACH_BUCKET).remove([job.object_key]);
          await client.from('wbs_gen_file_jobs').update({
            status: error ? 'failed' : 'done', attempts: job.attempts + 1, processed_at: new Date().toISOString()
          }).eq('id', job.id);
        }
      } catch (e) { console.error('첨부파일 정리 작업 오류:', e); }
    }

    // 화면 이동·프로젝트 전환 후 공통으로 호출(renderReqPage와 같은 구조, DF-034 경쟁 상태 방지 패턴 포함)
    // 목록·상세·작성/수정이 각각 별도 페이지로 분리되어(2026-12-29, 게시판 화면 구성 원칙) 이 함수는 목록만 책임진다
    async function renderPostPage(type) {
      const st = _post[type];
      const tbody = postEl(type, 'TableBody');
      if (!tbody) return; // 페이지가 아직 렌더링되지 않은 시점
      const projectId = _currentProject ? _currentProject.id : null;
      const isProjectChange = st.loadedProjectId !== projectId;
      if (isProjectChange) {
        resetListPage('post-' + type);
        st.selectedId = null; st.mode = 'list'; st.detail = null;
        st.sortField = 'created_at'; st.sortDir = 'desc';
        postResetFilterFields(type);
      }
      if (!projectId) {
        st.loadedProjectId = null; st.rows = []; st.total = 0;
        renderPostList(type);
        return;
      }
      renderPostList(type, true); // 불러오는 중 표시
      await postLoadList(type);
      if (!_currentProject || _currentProject.id !== projectId) return; // 그 사이 프로젝트 전환됨
      st.loadedProjectId = projectId;
      renderPostList(type);
    }

    function renderPostList(type, loading) {
      const st = _post[type];
      const tbody = postEl(type, 'TableBody');
      postRenderSortIndicators(type);
      if (!_currentProject) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty">프로젝트를 먼저 선택해 주세요.</td></tr>';
        return;
      }
      if (loading) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty">불러오는 중…</td></tr>';
        return;
      }
      if (st.err) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty">목록을 불러오지 못했습니다. 다시 시도해 주세요.</td></tr>';
        return;
      }
      const keyword = (postEl(type, 'SearchKeyword')?.value || '').trim();
      renderListControls('post-' + type, tbody.closest('.table-wrap'), st.total, () => renderPostPage(type));
      if (st.rows.length === 0) {
        const emptyMsg = keyword ? '검색 결과가 없습니다. 검색어를 확인해 주세요.'
          : ('등록된 ' + POST_BOARD_LABEL[type] + '이(가) 없습니다.' + (_authed ? ' 작성 버튼을 눌러 등록해 주세요.' : ' 관리자 확인 후 등록할 수 있습니다.'));
        tbody.innerHTML = `<tr><td colspan="5" class="table-empty">${emptyMsg}</td></tr>`;
        return;
      }
      const offset = listOffset('post-' + type);
      tbody.innerHTML = st.rows.map((r, i) => `
        <tr>
          <td>${st.total - offset - i}</td>
          <td class="post-title-cell" onclick="selectPost('${type}', ${r.id})">${esc(r.title)}</td>
          <td>${r.attach_count ? r.attach_count : '-'}</td>
          <td>${fmtSavedAt(r.created_at)}</td>
          <td>${r.views}</td>
        </tr>`).join('');
    }

    // 검색어 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(2026-12-28 사용자 결정 — 초기화 버튼 제거)
    function onPostSearchClick(type) {
      resetListPage('post-' + type);
      renderPostPage(type);
    }

    // 목록 열 제목 클릭 정렬 — 같은 열을 다시 누르면 방향 전환, 다른 열을 누르면 그 열 기준으로 새로 정렬(2026-12-28 게시판 목록 구조 확장)
    function onPostSortClick(type, field) {
      const st = _post[type];
      if (st.sortField === field) st.sortDir = st.sortDir === 'asc' ? 'desc' : 'asc';
      else { st.sortField = field; st.sortDir = field === 'title' ? 'asc' : 'desc'; }
      resetListPage('post-' + type);
      renderPostPage(type);
    }

    function postRenderSortIndicators(type) {
      const st = _post[type];
      POST_SORTABLE_FIELDS.forEach(field => {
        const th = postEl(type, 'Sort-' + field);
        if (!th) return;
        const active = st.sortField === field;
        th.classList.toggle('sorted-asc', active && st.sortDir === 'asc');
        th.classList.toggle('sorted-desc', active && st.sortDir === 'desc');
        th.setAttribute('aria-sort', active ? (st.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
      });
    }

    // 목록에서 제목을 클릭하면 상세 페이지로 이동만 하고, 실제 조회(조회수 증가 포함)는 그 페이지가 열릴 때 renderPostViewPage가 한다
    function selectPost(type, id) {
      if (!Number.isInteger(id)) return;
      const st = _post[type];
      if (st.selectedId !== id) { st.selectedId = id; st.detail = null; }
      requireAuth('p-' + type + '-view');
    }

    function backToPostList(type) {
      const st = _post[type];
      st.mode = 'list'; st.selectedId = null; st.detail = null;
      updateShareLinkParams(_currentProject ? _currentProject.id : null, null);
      requireAuth('p-' + type); // 목록 페이지로 이동 — navigateTo가 renderPostPage를 다시 호출해 최신 상태로 불러옴
    }

    // 상세 페이지(p-{type}-view)가 열릴 때마다 호출. 공유 주소(?project=&item=)로 바로 들어온 경우도 이 함수가 처리한다
    // 활성 게시글 상세 열기 성공 시에만 조회수 1 증가. 재선택·재렌더링·오류·비활성 조회에는 증가하지 않음(02 설계서 B절 설계안)
    async function renderPostViewPage(type) {
      const st = _post[type];
      if (!_currentProject) { requireAuth('p-' + type); return; }
      const raw = new URLSearchParams(window.location.search).get('item');
      const itemId = /^\d+$/.test(raw || '') ? Number(raw) : null;
      const id = st.selectedId ?? itemId;
      if (id == null) { requireAuth('p-' + type); return; } // 선택된 항목 없이 상세 주소로 바로 들어오면 목록으로
      st.selectedId = id; st.mode = 'view';
      updateShareLinkParams(_currentProject.id, id);
      if (st.detail && st.detail.id === id) { renderPostView(type, st.detail); return; } // 이미 불러온 항목 재표시(중복 조회수 증가 방지)
      const box = postEl(type, 'DetailBody');
      if (box) box.innerHTML = '<div class="post-detail-empty">불러오는 중…</div>';
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); backToPostList(type); return; }
      // board_type 비교 없이 id만 보면 주간보고서 id로 회의록 페이지를 열어도 내용이 보였다(DF-039)
      const { data, error } = await client.from('wbs_gen_posts').select('*').eq('id', id).eq('board_type', type).maybeSingle();
      if (st.selectedId !== id) return; // 그 사이 다른 항목으로 이동
      if (error || !data) { showToast('해당 자료를 찾을 수 없습니다.', 'err'); backToPostList(type); return; }
      st.detail = data;
      st.detailAttachments = await postFetchAttachments(id);
      if (st.selectedId !== id) return;
      const isActive = _currentProject && _currentProject.is_active !== false;
      if (isActive) {
        const { data: upd } = await client.from('wbs_gen_posts').update({ views: data.views + 1 }).eq('id', id).select('views').maybeSingle();
        if (upd && st.selectedId === id) {
          st.detail.views = upd.views;
          const row = st.rows.find(r => r.id === id); if (row) row.views = upd.views;
        }
      }
      if (st.selectedId === id) renderPostView(type, st.detail);
    }

    // 작성/수정 페이지(p-{type}-form)가 열릴 때마다 호출. 대상(mode·selectedId)이 메모리에 없으면(새로고침 등) 목록으로 되돌린다
    function renderPostFormPage(type) {
      const st = _post[type];
      if (!_currentProject) { requireAuth('p-' + type); return; }
      if (st.mode === 'add') { renderPostForm(type, null); return; }
      if (st.mode === 'edit' && st.detail) { renderPostForm(type, st.detail); return; }
      requireAuth('p-' + type);
    }

    // 기존 ensureMailEditor와 같은 Quill 2.0.3 Snow 설정이되, 메일과는 분리된 인스턴스(02 설계서 B절)
    function postEnsureEditor(type) {
      const st = _post[type];
      if (st.editor) return st.editor;
      const el = postEl(type, 'FormBody');
      if (!el || !window.Quill) return null;
      st.editor = new Quill(el, {
        theme: 'snow',
        placeholder: '내용을 입력해 주세요',
        modules: {
          toolbar: [
            [{ header: [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ color: [] }, { background: [] }],
            [{ list: 'ordered' }, { list: 'bullet' }],
            [{ align: [] }],
            ['link', 'clean']
          ]
        }
      });
      return st.editor;
    }
    function postEnsureViewEditor(type) {
      const st = _post[type];
      if (st.viewEditor) return st.viewEditor;
      const el = postEl(type, 'ViewBody');
      if (!el || !window.Quill) return null;
      st.viewEditor = new Quill(el, { theme: 'snow', readOnly: true, modules: { toolbar: false } });
      return st.viewEditor;
    }

    function postBodyIsEmpty(delta) {
      const ops = delta && delta.ops;
      if (!ops || !ops.length) return true;
      return ops.every(op => typeof op.insert === 'string' && op.insert.trim() === '');
    }

    function renderPostView(type, row) {
      const st = _post[type];
      st.viewEditor = null; // 이전 화면의 Quill 인스턴스는 DOM과 함께 버려지므로 새로 만든다
      const box = postEl(type, 'DetailBody');
      const bodyEmpty = postBodyIsEmpty(row.body_delta);
      box.innerHTML = `
        <div class="post-detail-kv">
          <div class="post-detail-kv-row">
            <div class="kv-label">제목</div>
            <div class="kv-value">${esc(row.title)}</div>
          </div>
          <div class="post-detail-kv-row">
            <div class="kv-label">등록일</div>
            <div class="kv-value">${fmtSavedAt(row.created_at)}</div>
          </div>
          <div class="post-detail-kv-row">
            <div class="kv-label">조회수</div>
            <div class="kv-value">${row.views}</div>
          </div>
        </div>
        <div class="post-detail-body">
          <div class="post-view-body-box">
            ${bodyEmpty ? '<div class="post-view-body-empty">본문의 내용 없음</div>' : `<div class="post-view-body" id="post${postCap(type)}ViewBody"></div>`}
          </div>
          <div class="post-attach-section">
            ${renderPostAttachViewList(type)}
          </div>
        </div>
        <div class="post-detail-actions">
          <button class="btn btn-secondary" type="button" onclick="backToPostList('${type}')">목록</button>
          <div class="post-detail-actions-right">
            <button class="btn btn-secondary" type="button" onclick="printPage(false)">인쇄</button>
            <button class="btn btn-secondary admin-only" type="button" onclick="requireAuthThen(function(){ startPostEdit('${type}'); }, '${POST_BOARD_LABEL[type]} 수정은 관리자 확인 후 이용할 수 있습니다.')">수정</button>
            <button class="btn btn-delete admin-only" type="button" onclick="requireAuthThen(function(){ onClickPostDelete('${type}'); }, '${POST_BOARD_LABEL[type]} 삭제는 관리자 확인 후 이용할 수 있습니다.')">삭제</button>
          </div>
        </div>`;
      if (!bodyEmpty) {
        const editor = postEnsureViewEditor(type);
        if (editor) editor.setContents(row.body_delta);
      }
    }

    function renderPostAttachViewList(type) {
      const list = _post[type].detailAttachments || [];
      if (!list.length) return '<div class="post-attach-empty">첨부파일이 없습니다.</div>';
      return `
        <div class="post-attach-actions"><button class="btn btn-secondary btn-row" type="button" onclick="downloadAllAttachments('${type}')">전체 다운로드</button></div>
        <ul class="post-attach-list">
          ${list.map(a => `<li>
              <span class="post-attach-name">${esc(a.original_name)}</span>
              <button type="button" class="btn btn-secondary btn-row" onclick="downloadOneAttachment('${type}', ${a.id})">다운로드</button>
            </li>`).join('')}
        </ul>`;
    }

    async function downloadOneAttachment(type, attachId) {
      const att = (_post[type].detailAttachments || []).find(a => a.id === attachId);
      if (!att) return;
      try {
        const url = await attachSignedUrl(att.object_key, att.original_name);
        const a = document.createElement('a');
        a.href = url; a.download = att.original_name; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      } catch (e) {
        console.error('첨부 다운로드 오류:', e);
        showToast(`다운로드 중 오류가 발생했습니다: ${att.original_name}`, 'err');
      }
    }
    // 대용량을 한꺼번에 메모리에 올리지 않도록 한 건씩 순서대로 내려받는다(03 설계서 5장)
    async function downloadAllAttachments(type) {
      const list = _post[type].detailAttachments || [];
      for (const att of list) {
        await downloadOneAttachment(type, att.id);
        await new Promise(r => setTimeout(r, 400));
      }
    }

    function startPostEdit(type) {
      if (blockIfInactive(`비활성 프로젝트는 읽기 전용이라 ${POST_BOARD_LABEL[type]}을(를) 수정할 수 없습니다.`)) return;
      const st = _post[type];
      st.attachExisting = st.detailAttachments || []; st.attachRemovedIds = new Set(); st.attachPending = [];
      st.mode = 'edit';
      requireAuth('p-' + type + '-form');
    }
    function onClickPostAdd(type) {
      if (!_currentProject) { showToast('프로젝트를 먼저 선택해 주세요.', 'err'); return; }
      if (blockIfInactive(`비활성 프로젝트는 읽기 전용이라 ${POST_BOARD_LABEL[type]}을(를) 작성할 수 없습니다.`)) return;
      const st = _post[type];
      st.mode = 'add'; st.selectedId = null; st.detail = null;
      st.attachExisting = []; st.attachRemovedIds = new Set(); st.attachPending = [];
      requireAuth('p-' + type + '-form');
    }

    function renderPostForm(type, row) {
      const st = _post[type];
      st.editor = null; // 이전 화면의 Quill 인스턴스는 DOM과 함께 버려지므로 새로 만든다
      const box = postEl(type, 'FormPanel');
      const isAdd = !row;
      const crumb = postEl(type, 'FormCrumb'); if (crumb) crumb.textContent = isAdd ? '작성' : '수정';
      box.innerHTML = `
        <h2 class="post-detail-title">${isAdd ? (POST_BOARD_LABEL[type] + ' 작성') : (POST_BOARD_LABEL[type] + ' 수정')}</h2>
        <div class="post-form-field">
          <label class="post-form-label" for="post${postCap(type)}FormTitle">제목<span class="required">*</span></label>
          <input class="form-control" id="post${postCap(type)}FormTitle" value="${esc(isAdd ? '' : row.title)}" placeholder="제목을 입력하세요">
        </div>
        <div class="post-form-field">
          <label class="post-form-label">내용</label>
          <div class="post-edit-body-editor" id="post${postCap(type)}FormBody"></div>
        </div>
        <div class="post-attach-section">
          <div class="post-attach-title">첨부파일</div>
          <div id="post${postCap(type)}AttachBox"></div>
        </div>
        <div class="post-edit-actions">
          <button class="btn btn-secondary" type="button" onclick="cancelPostForm('${type}')">취소</button>
          <button class="btn btn-critical-primary" type="button" onclick="savePostForm('${type}', ${isAdd ? 'null' : row.id})">저장</button>
        </div>`;
      const editor = postEnsureEditor(type);
      if (editor) editor.setContents(row && row.body_delta && row.body_delta.ops ? row.body_delta : { ops: [{ insert: '\n' }] });
      renderPostAttachEditor(type);
      setTimeout(() => postEl(type, 'FormTitle')?.focus(), 30);
    }

    // 첨부파일 추가·수정 화면 — 기존 유지분(제거 표시 가능) + 신규 업로드 중인 파일(진행 상태·재시도·제거)
    function renderPostAttachEditor(type) {
      const st = _post[type];
      const box = postEl(type, 'AttachBox');
      if (!box) return;
      const kept = st.attachExisting.filter(a => !st.attachRemovedIds.has(a.id));
      const total = kept.length + st.attachPending.length;
      box.innerHTML = `
        <div class="post-attach-dropzone" id="post${postCap(type)}Dropzone">
          파일을 끌어다 놓거나 <button type="button" class="link-btn" onclick="document.getElementById('post${postCap(type)}FileInput').click()">선택</button>하세요
          <div class="form-hint">HWP·HWPX·DOCX·XLSX·PPTX·PDF·ZIP·JPG·JPEG·PNG, 파일당 ${formatBytes(ATTACH_MAX_BYTES)} 이하, 최대 ${ATTACH_MAX_COUNT}개(현재 ${total}개)</div>
        </div>
        <input type="file" id="post${postCap(type)}FileInput" multiple hidden onchange="onPostFilesSelected('${type}', this.files)">
        ${(kept.length || st.attachPending.length) ? `<ul class="post-attach-edit-list">
          ${kept.map(a => `<li>
              <span class="post-attach-name">${esc(a.original_name)}</span>
              <span class="post-attach-size">${formatBytes(a.byte_size)}</span>
              <button type="button" class="btn btn-secondary btn-row" onclick="removeExistingAttachment('${type}', ${a.id})">제거</button>
            </li>`).join('')}
          ${st.attachPending.map((p, i) => `<li>
              <span class="post-attach-name">${esc(p.original_name)}</span>
              <span class="post-attach-size">${formatBytes(p.byte_size)}</span>
              <span class="post-attach-status">${p.status === 'uploading' ? '업로드 중…' : p.status === 'error' ? ('실패: ' + esc(p.error || '')) : '완료'}</span>
              ${p.status === 'error' ? `<button type="button" class="btn btn-secondary btn-row" onclick="retryPendingAttachment('${type}', ${i})">다시 시도</button>` : ''}
              <button type="button" class="btn btn-secondary btn-row" onclick="removePendingAttachment('${type}', ${i})">제거</button>
            </li>`).join('')}
        </ul>` : ''}`;
      const dz = postEl(type, 'Dropzone');
      dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag-over'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
      dz.addEventListener('drop', e => {
        e.preventDefault(); dz.classList.remove('drag-over');
        addPostFiles(type, Array.from(e.dataTransfer?.files || []));
      });
    }

    function onPostFilesSelected(type, fileList) {
      addPostFiles(type, Array.from(fileList || []));
      const input = postEl(type, 'FileInput'); if (input) input.value = '';
    }

    function addPostFiles(type, files) {
      const st = _post[type];
      const kept = st.attachExisting.filter(a => !st.attachRemovedIds.has(a.id)).length;
      let total = kept + st.attachPending.length;
      for (const file of files) {
        if (total >= ATTACH_MAX_COUNT) { showToast(`첨부파일은 최대 ${ATTACH_MAX_COUNT}개까지 올릴 수 있습니다.`, 'err'); break; }
        if (!attachIsAllowed(file)) { showToast(`허용하지 않는 형식입니다: ${file.name}`, 'err'); continue; }
        if (file.size > ATTACH_MAX_BYTES) { showToast(`${file.name} 파일이 ${formatBytes(ATTACH_MAX_BYTES)}를 넘습니다.`, 'err'); continue; }
        const entry = { file, original_name: file.name, byte_size: file.size, content_type: file.type || null, status: 'uploading', object_key: null, error: null };
        st.attachPending.push(entry);
        total++;
        uploadPendingAttachment(type, entry);
      }
      renderPostAttachEditor(type);
    }

    async function uploadPendingAttachment(type, entry) {
      try {
        entry.object_key = await attachUploadFile(_currentProject.id, entry.file);
        entry.status = 'done';
      } catch (e) {
        entry.status = 'error';
        entry.error = e?.message || String(e);
      }
      renderPostAttachEditor(type);
    }
    function retryPendingAttachment(type, idx) {
      const entry = _post[type].attachPending[idx];
      if (!entry) return;
      entry.status = 'uploading'; entry.error = null;
      renderPostAttachEditor(type);
      uploadPendingAttachment(type, entry);
    }
    // 저장 전 제거 — 이미 Storage에 올라간 파일이면 그 자리에서 바로 지운다(임시 파일 방치 방지)
    async function removePendingAttachment(type, idx) {
      const st = _post[type];
      const entry = st.attachPending[idx];
      if (!entry) return;
      if (entry.object_key) { try { await getSupabaseClient().storage.from(ATTACH_BUCKET).remove([entry.object_key]); } catch (e) {} }
      st.attachPending.splice(idx, 1);
      renderPostAttachEditor(type);
    }
    function removeExistingAttachment(type, id) {
      _post[type].attachRemovedIds.add(id);
      renderPostAttachEditor(type);
    }

    function postFormIsDirty(type, row) {
      const st = _post[type];
      if (st.attachPending.length > 0 || st.attachRemovedIds.size > 0) return true;
      const baseTitle = row ? row.title : '';
      const curTitle = (postEl(type, 'FormTitle')?.value || '').trim();
      if (curTitle !== (baseTitle || '').trim()) return true;
      const editor = st.editor;
      const baseText = (row ? (row.body_text || '') : '').trim();
      const curText = editor ? editor.getText().trim() : '';
      return curText !== baseText;
    }

    // 이번에 올렸지만 저장하지 않은 임시 파일을 정리(03 설계서 5장 "취소·만료된 임시 파일을 정리한다")
    async function cleanupPendingAttachments(type) {
      const st = _post[type];
      const client = getSupabaseClient();
      for (const p of st.attachPending) {
        if (p.object_key && client) { try { await client.storage.from(ATTACH_BUCKET).remove([p.object_key]); } catch (e) {} }
      }
      st.attachPending = []; st.attachRemovedIds = new Set();
    }

    async function cancelPostForm(type) {
      const st = _post[type];
      const row = st.mode === 'edit' ? st.detail : null;
      if (postFormIsDirty(type, row)) {
        const ok = await confirmDialog('저장하지 않은 변경 내용이 있습니다. 취소하시겠습니까?', { title: '변경 내용 취소', okLabel: '취소', okClass: 'btn-delete' });
        if (!ok) return;
      }
      await cleanupPendingAttachments(type);
      if (row) { st.mode = 'view'; requireAuth('p-' + type + '-view'); }
      else { st.mode = 'list'; st.selectedId = null; requireAuth('p-' + type); }
    }

    async function savePostForm(type, id) {
      const st = _post[type];
      if (st.attachPending.some(p => p.status === 'uploading')) { showToast('첨부파일 업로드가 끝날 때까지 기다려 주세요.', 'err'); return; }
      if (st.attachPending.some(p => p.status === 'error')) { showToast('업로드 실패한 첨부파일을 재시도하거나 제거한 뒤 저장해 주세요.', 'err'); return; }
      const title = (postEl(type, 'FormTitle')?.value || '').trim();
      if (!title) { showToast('제목을 입력해 주세요.', 'err'); return; }
      const editor = st.editor;
      const bodyDelta = editor ? editor.getContents() : { ops: [] };
      const bodyText = editor ? editor.getText().trim() : '';
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
      const isAdd = id == null;
      let savedId = id;
      try {
        if (isAdd) {
          const { data, error } = await client.from('wbs_gen_posts').insert({
            project_id: _currentProject.id, board_type: type, title, body_delta: bodyDelta, body_text: bodyText
          }).select('*').single();
          if (error) throw error;
          savedId = data.id;
          st.selectedId = data.id; st.detail = data; st.mode = 'view';
        } else {
          const { data, error } = await client.from('wbs_gen_posts').update({
            title, body_delta: bodyDelta, body_text: bodyText, updated_at: new Date().toISOString()
          }).eq('id', id).select('*').single();
          if (error) throw error;
          st.detail = data; st.mode = 'view';
        }
      } catch (e) {
        console.error('게시글 저장 오류:', e);
        showToast('저장 중 오류가 발생했습니다.', 'err');
        return; // 저장 실패 시 입력 유지(02 설계서 B절 설계안)
      }

      const addList = st.attachPending.filter(p => p.status === 'done').map(p => ({
        object_key: p.object_key, original_name: p.original_name, byte_size: p.byte_size, content_type: p.content_type
      }));
      const removeIds = Array.from(st.attachRemovedIds);
      if (addList.length || removeIds.length) {
        const { error: attachErr } = await client.rpc('finalize_post_attachments', { p_post_id: savedId, p_add: addList, p_remove_ids: removeIds });
        if (attachErr) {
          console.error('첨부파일 연결 오류:', attachErr);
          // 한도 초과 등으로 연결이 실패하면, 이번에 새로 올린 파일은 고아로 남기지 않고 바로 지운다
          for (const p of addList) { try { await client.storage.from(ATTACH_BUCKET).remove([p.object_key]); } catch (e) {} }
          showToast(String(attachErr.message || '').includes('attachment_limit_exceeded')
            ? `첨부파일은 최대 ${ATTACH_MAX_COUNT}개까지만 저장할 수 있습니다. 게시글 내용만 저장되었습니다.`
            : '첨부파일 저장 중 오류가 발생했습니다. 게시글 내용만 저장되었습니다.', 'err');
        } else {
          showToast(`${POST_BOARD_LABEL[type]}을(를) ${isAdd ? '등록' : '수정'}했습니다.`, 'ok');
        }
      } else {
        showToast(`${POST_BOARD_LABEL[type]}을(를) ${isAdd ? '등록' : '수정'}했습니다.`, 'ok');
      }
      st.attachPending = []; st.attachRemovedIds = new Set();
      st.detailAttachments = await postFetchAttachments(savedId);
      updateShareLinkParams(_currentProject.id, st.selectedId);
      requireAuth('p-' + type + '-view');
    }

    async function onClickPostDelete(type) {
      if (blockIfInactive(`비활성 프로젝트는 읽기 전용이라 ${POST_BOARD_LABEL[type]}을(를) 삭제할 수 없습니다.`)) return;
      const st = _post[type];
      const row = st.detail;
      if (!row) return;
      const ok = await confirmDialog(`'${row.title}'을(를) 삭제하시겠습니까? 첨부파일이 있으면 함께 삭제되며 복구할 수 없습니다.`, { title: POST_BOARD_LABEL[type] + ' 삭제', okLabel: '삭제', okClass: 'btn-delete' });
      if (!ok) return;
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요한 기능입니다.', 'err'); return; }
      try {
        const { error } = await client.from('wbs_gen_posts').delete().eq('id', row.id);
        if (error) throw error;
      } catch (e) {
        console.error('게시글 삭제 오류:', e);
        showToast('삭제 중 오류가 발생했습니다.', 'err');
        return;
      }
      showToast(`${POST_BOARD_LABEL[type]}을(를) 삭제했습니다.`, 'ok');
      backToPostList(type);
    }

    /* ===================== 토스트 ===================== */
    // 가이드 5.9: 우측 상단 토스트. 성공·정보는 3초 후 자동으로 닫히고 오류는 사용자가 닫을 때까지 유지합니다.
    const TOAST_ICONS = {
      success: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>',
      info:    '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
      danger:  '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>'
    };
    function showToast(msg, type) {
      const kind = type === 'ok' ? 'success' : (type === 'err' ? 'danger' : 'info');
      const stack = document.getElementById('toastStack');
      // 진행 안내(정보)·오류 토스트는 다음 알림으로 교체합니다(오류가 쌓여 버튼을 가리지 않도록, DF-011).
      // 성공 토스트도 다음 성공 알림으로 교체 — 연속 저장 시 쌓여 [구성원 추가] 등을 가리지 않게. 오류는 성공 알림으로 지우지 않음(IR-07)
      stack.querySelectorAll(kind === 'success' ? '.toast.info, .toast.success' : '.toast.info, .toast.danger').forEach(t => t.remove());
      const toast = document.createElement('div');
      toast.className = 'toast ' + kind;
      toast.setAttribute('role', kind === 'danger' ? 'alert' : 'status');
      toast.innerHTML = `<svg class="toast-icon" viewBox="0 0 24 24" aria-hidden="true">${TOAST_ICONS[kind]}</svg>
        <span class="toast-message"></span>
        <button type="button" class="toast-close" aria-label="알림 닫기">&times;</button>`;
      toast.querySelector('.toast-message').textContent = msg;
      const close = () => {
        if (!toast.isConnected) return;
        toast.classList.add('leaving');
        setTimeout(() => toast.remove(), 250);
      };
      toast.querySelector('.toast-close').addEventListener('click', close);
      stack.appendChild(toast);
      if (kind !== 'danger') setTimeout(close, 3000);
    }

    /* ===================== 저장 관련 상태 ===================== */
    let CURRENT_FILE_BUFFER = null;

    function showSaveBar(fileName, wbsDate, taskCount) {
      const bar = document.getElementById('saveBar');
      document.getElementById('saveBarTitle').textContent = `"${fileName}" — ${taskCount}건 인식, 기준일 ${fmtDot(wbsDate)}`;
      document.getElementById('saveBarSub').textContent = '분석 결과를 확인한 후 최종 저장하면 조회 메뉴에서 다시 불러올 수 있습니다.';
      bar.classList.add('visible');
    }

    function saveCurrentAnalysis() {
      if (!CURRENT_FILE_BUFFER) {
        showToast('먼저 WBS 파일을 업로드하세요.', 'err'); return;
      }
      if (!_currentProject) {
        showToast('프로젝트를 선택해야 클라우드에 저장됩니다. (관리자 로그인 필요)', 'err'); return;
      }
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 WBS를 저장할 수 없습니다.')) return;
      const planRate = calcPlanRate();
      const actualRate = calcActualRate();
      const record = {
        savedAt: new Date().toISOString(),
        wbsDate: fmt(TODAY),
        fileName: CURRENT_SOURCE_NAME,
        fileData: CURRENT_FILE_BUFFER.slice(0),
        tasks: JSON.parse(JSON.stringify(WBS_DATA)),
        summary: {
          total: WBS_DATA.length,
          done: WBS_DATA.filter(t => taskStatus(t) === 'done').length,
          delay: WBS_DATA.filter(t => taskStatus(t) === 'delay').length,
          inProgress: WBS_DATA.filter(t => taskStatus(t) === 'progress').length,
          upcoming: WBS_DATA.filter(t => taskStatus(t) === 'upcoming').length,
          planRate: +planRate.toFixed(1),
          actualRate: +actualRate.toFixed(1)
        }
      };

      const client = getSupabaseClient();
      if (client) {
        getCombinedHistoryList().then(async all => {
          const existing = all.find(r => r.fileName === CURRENT_SOURCE_NAME);
          const existingId = existing ? existing.id : null;

          if (existingId && !(await confirmDialog(`같은 파일이 이미 등록되어 있습니다.\n업데이트 됩니다. 계속 진행하시겠습니까?`, { title: '업데이트 확인', okLabel: '업데이트' }))) return;

          showToast('클라우드에 저장하는 중...', 'info');
          supabaseAddOrUpdate(record, existingId).then(globalId => {
            genDbUpdate(globalId, Object.assign({}, record, { project_id: _currentProject?.id })).catch(() => {});
            showToast('클라우드에 저장되었습니다.', 'ok');
            updateHistoryCount();
            populateFileSelect(globalId);
            renderHistoryPage();
            updateUrlParam(globalId);
          }).catch(err => {
            console.error('클라우드 저장 오류:', err);
            genDbGetAll().then(localAll => {
              const localExisting = localAll.find(r => r.fileName === CURRENT_SOURCE_NAME && r.project_id === _currentProject?.id);
              // 브라우저에만 저장된 결과는 표시해 두고 주소에 id를 넣지 않음 — 로컬 번호가 클라우드 ID와 겹쳐 공유 링크가 다른 결과를 가리키지 않게(IR-14)
              const recWithPid = Object.assign({}, record, { project_id: _currentProject?.id, localOnly: true });
              const saveLocal = localExisting ? genDbUpdate(localExisting.id, recWithPid) : genDbAdd(recWithPid);
              return saveLocal.then(id => {
                // 클라우드 미저장은 놓치면 안 되므로 3초 뒤 사라지는 안내가 아닌 오류 알림으로 표시(가이드 5.9, DF-018)
                showToast('클라우드 저장 실패 — 브라우저에만 저장됨: ' + err.message, 'err');
                updateHistoryCount();
                populateFileSelect(id);
                renderHistoryPage();
                updateUrlParam(null);
              });
            }).catch(localErr => showToast('저장 오류: ' + localErr.message, 'err'));
          });
        });
      } else {
        const pid = _currentProject?.id ?? null;
        const localMsg = _currentProject ? '이 브라우저에 저장되었습니다. (클라우드 미연동)' : '이 브라우저에만 저장되었습니다. (프로젝트 미선택)';
        genDbGetAll().then(async all => {
          const existing = all.find(r => r.fileName === CURRENT_SOURCE_NAME && (r.project_id ?? null) === pid);
          const recWithPid = Object.assign({}, record, { project_id: pid, localOnly: true });   // IR-14
          if (existing) {
            if (!(await confirmDialog(`같은 파일이 이미 등록되어 있습니다.\n업데이트 됩니다. 계속 진행하시겠습니까?`, { title: '업데이트 확인', okLabel: '업데이트' }))) return;
            genDbUpdate(existing.id, recWithPid).then(id => {
              showToast(localMsg, 'ok');
              updateHistoryCount();
              populateFileSelect(id);
              renderHistoryPage();
              updateUrlParam(null);
            }).catch(err => showToast('저장 오류: ' + err.message, 'err'));
          } else {
            genDbAdd(recWithPid).then(id => {
              showToast(localMsg, 'ok');
              updateHistoryCount();
              populateFileSelect(id);
              updateUrlParam(null);
            }).catch(err => showToast('저장 오류: ' + err.message, 'err'));
          }
        });
      }
    }

    /* ===================== 분석 결과 조회 페이지 ===================== */
    function updateHistoryCount() {
      renderUploadHistory();   // 저장·삭제·프로젝트 전환 때마다 업로드 목록도 함께 갱신(DF-023)
      getCombinedHistoryList().then(list => {
        const badge = document.getElementById('navCountHistory');
        if (list.length > 0) {
          badge.textContent = list.length;
          badge.hidden = false;
        } else {
          badge.hidden = true;
        }
      });
    }

    /* === Supabase UI Event Handlers === */
    function updateSupabaseStatus() {
      const config = getSupabaseConfig();
      const badge = document.getElementById('supabaseStatusBadge');
      const urlInput = document.getElementById('sbUrl');
      const keyInput = document.getElementById('sbKey');
      
      if (urlInput) urlInput.value = config.url || '';
      if (keyInput) keyInput.value = config.anonKey || '';

      const client = getSupabaseClient();
      if (client) {
        // 적용 중인 설정 출처 표시 — 브라우저 저장값이 배포 설정보다 우선(IR-06)
        const fromBrowser = !!(localStorage.getItem('WBS_SUPABASE_URL') && localStorage.getItem('WBS_SUPABASE_ANON_KEY'));
        badge.textContent = fromBrowser ? '연동 됨 — 브라우저 설정' : '연동 됨 — 배포 설정';
        badge.className = 'ejs-status-badge ok';
      } else {
        badge.textContent = '연동 안 됨';
        badge.className = 'ejs-status-badge warn';
      }
    }

    function initSupabaseEvents() {
      const btnSave = document.getElementById('btnSbSave');
      const btnClear = document.getElementById('btnSbClear');
      
      if (btnSave) {
        btnSave.addEventListener('click', () => {
          const url = document.getElementById('sbUrl').value.trim();
          const key = document.getElementById('sbKey').value.trim();
          
          if (!url || !key) {
            showToast('API URL과 Anon Key를 모두 입력하세요.', 'err');
            return;
          }
          
          localStorage.setItem('WBS_SUPABASE_URL', url);
          localStorage.setItem('WBS_SUPABASE_ANON_KEY', key);
          _supabaseClient = null;
          
          const testClient = getSupabaseClient();
          if (testClient) {
            // 확인하는 동안 진행 상태를 보이고, 응답이 없으면 10초에 끊음(IR-16)
            btnSave.disabled = true; btnSave.textContent = '연결 확인 중…';
            showToast('Supabase 연결을 확인하는 중...', 'info');
            const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('응답 시간 초과(10초)')), 10000));
            Promise.race([testClient.from('wbs_gen_projects').select('id').limit(1), timeout])
              .finally(() => { btnSave.disabled = false; btnSave.textContent = '저장'; })
              .then(({ error }) => {
              if (error) {
                showToast('연동 실패: ' + error.message, 'err');
                localStorage.removeItem('WBS_SUPABASE_URL');
                localStorage.removeItem('WBS_SUPABASE_ANON_KEY');
                _supabaseClient = null;
                updateSupabaseStatus();
              } else {
                showToast('Supabase 클라우드 연동 성공!', 'ok');
                updateSupabaseStatus();
                updateHistoryCount();
                populateFileSelect();
                renderHistoryPage();
              }
            }).catch(err => {
              showToast('연동 실패: ' + err.message, 'err');
              localStorage.removeItem('WBS_SUPABASE_URL');
              localStorage.removeItem('WBS_SUPABASE_ANON_KEY');
              _supabaseClient = null;
              updateSupabaseStatus();
            });
          } else {
            showToast('Supabase 클라이언트 생성 실패.', 'err');
            updateSupabaseStatus();
          }
        });
      }
      
      if (btnClear) {
        btnClear.addEventListener('click', async () => {
          if (!(await confirmDialog('Supabase 클라우드 설정을 초기화하시겠습니까? (로컬 IndexedDB 데이터는 보존됩니다)', { title: '설정 초기화', okLabel: '초기화' }))) return;
          localStorage.removeItem('WBS_SUPABASE_URL');
          localStorage.removeItem('WBS_SUPABASE_ANON_KEY');
          _supabaseClient = null;
          document.getElementById('sbUrl').value = '';
          document.getElementById('sbKey').value = '';
          showToast('클라우드 연동이 초기화되었습니다.', '');
          updateSupabaseStatus();
          updateHistoryCount();
          populateFileSelect();
          renderHistoryPage();
        });
      }
    }

    // 기준일 선택은 즉시 반영하지 않고 '검색' 버튼을 눌렀을 때만 적용(2026-12-28 사용자 결정 — 초기화 버튼 제거)
    function onHistSearchClick() {
      resetListPage('history');
      renderHistoryPage();
    }

    /* ===================== 프로젝트 구성원 관리 ===================== */
    /* 연락처 공통 규격: 휴대폰 번호를 숫자만 입력해도 010-1234-5678 형식으로 저장·표시 */
    function isValidMobile(value) {
      return /^(010\d{8}|01[16789]\d{7,8})$/.test(String(value ?? '').replace(/[\s-]/g, ''));
    }

    function formatMobile(value) {
      const raw = String(value ?? '').trim();
      const digits = raw.replace(/\D/g, '');
      if (digits.length === 11 && digits.startsWith('01')) return digits.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
      if (digits.length === 10 && digits.startsWith('01')) return digits.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
      return raw;
    }

    function toggleMemberForm(editData) {
      const panel = document.getElementById('memberFormPanel');
      if (editData) {
        document.getElementById('memberFormTitle').textContent = '구성원 수정';
        document.getElementById('mfEditId').value = editData.id;
        document.getElementById('mfCreatedAt').value = editData.createdAt || '';
        document.getElementById('mfName').value = editData.name || '';
        document.getElementById('mfRole').value = editData.role || '';
        document.getElementById('mfEmail').value = editData.email || '';
        document.getElementById('mfPhone').value = formatMobile(editData.phone);
        document.getElementById('mfTitle').value = editData.title || '';
        setMemberImportVisible(false);
        panel.classList.add('open');
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        if (panel.classList.contains('open')) {
          closeMemberForm();
        } else {
          // 검색으로 다른 프로젝트를 보는 중이어도 추가는 상단 선택 프로젝트에 되므로 제목에 밝힘
          const viewingOther = _memberFilterProject !== null && _memberFilterProject !== _currentProject?.id;
          document.getElementById('memberFormTitle').textContent = viewingOther && _currentProject ? `구성원 추가 (${_currentProject.name})` : '구성원 추가';
          document.getElementById('mfEditId').value = '';
          document.getElementById('mfCreatedAt').value = '';
          document.getElementById('mfName').value = '';
          document.getElementById('mfRole').value = '';
          document.getElementById('mfEmail').value = '';
          document.getElementById('mfPhone').value = '';
          document.getElementById('mfTitle').value = '';
          setMemberImportVisible(true);
          renderMemberImportOptions();
          panel.classList.add('open');
          document.getElementById('mfName').focus();
        }
      }
    }

    /* 기존 구성원 불러오기 — 다른 프로젝트의 정보를 입력칸에 채우고, 저장하면 현재 프로젝트에 별도로 등록 */
    let _memberImportCandidates = [];

    function setMemberImportVisible(visible) {
      document.getElementById('mfImportGroup').hidden = !visible;
    }

    function renderMemberImportOptions() {
      const select = document.getElementById('mfImport');
      const projectId = _currentProject?.id ?? null;
      Promise.all([mdbGetEveryMember(), mdbGetAll(), mdbGetProjects()]).then(([everyone, current, projects]) => {
        // 비활성 프로젝트의 구성원은 불러오기 후보에서 제외(2단계: 다른 프로젝트의 구성원 불러오기에서도 비활성 자료 노출 차단)
        const activeIds = new Set(projects.filter(pr => pr.is_active !== false).map(pr => pr.id));
        const emailKey = m => (m.email || '').trim().toLowerCase();
        const taken = new Set(current.map(emailKey));
        const byEmail = new Map();   // 같은 사람(이메일)이 여러 프로젝트에 있어도 한 번만 표시
        everyone.filter(m => m.project_id !== projectId && activeIds.has(m.project_id) && !taken.has(emailKey(m)))
          .forEach(m => byEmail.set(emailKey(m), m));
        _memberImportCandidates = [...byEmail.values()].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
        const hasCandidates = _memberImportCandidates.length > 0;
        select.innerHTML = `<option value="">${hasCandidates ? '다른 프로젝트의 구성원 선택' : '불러올 다른 프로젝트 구성원이 없습니다'}</option>`
          + _memberImportCandidates.map((m, i) => `<option value="${i}">${esc(m.name)}${m.title ? ' ' + esc(m.title) : ''} · ${esc(m.email)}</option>`).join('');
        select.disabled = !hasCandidates;
      }).catch(err => console.error('구성원 불러오기 목록 조회 실패:', err));
    }

    function applyMemberImport(index) {
      const m = _memberImportCandidates[Number(index)];
      if (index === '' || !m) return;
      document.getElementById('mfName').value = m.name || '';
      document.getElementById('mfTitle').value = m.title || '';
      document.getElementById('mfRole').value = m.role || '';
      document.getElementById('mfPhone').value = formatMobile(m.phone);
      document.getElementById('mfEmail').value = m.email || '';
      document.getElementById('mfRole').focus();   // 프로젝트마다 역할이 다를 수 있어 역할 칸으로 이동
    }

    function closeMemberForm() {
      document.getElementById('memberFormPanel').classList.remove('open');
    }

    function saveMember() {
      const editIdForGuard = document.getElementById('mfEditId').value;
      const targetProjectId = editIdForGuard ? _memberRows.find(r => r.id === Number(editIdForGuard))?.project_id : _currentProject?.id;
      if (!projectIsActive(targetProjectId)) {
        showToast('비활성 프로젝트는 읽기 전용이라 구성원 정보를 저장할 수 없습니다.', 'err');
        return;
      }
      const fields = [
        { id: 'mfName',  label: '이름' },
        { id: 'mfRole',  label: '역할' },
        { id: 'mfEmail', label: '이메일' },
        { id: 'mfPhone', label: '연락처' },
        { id: 'mfTitle', label: '직책' },
      ];
      for (const f of fields) {
        const el = document.getElementById(f.id);
        if (!el.value.trim()) {
          showToast(`${f.label}을(를) 입력하세요.`, 'err');
          el.focus();
          return;
        }
      }

      // 필수 입력 검사 뒤 형식 검사 — 'abc' 같은 이메일, 글자가 섞인 연락처는 저장하지 않음(IR-05)
      if (!isValidEmail(document.getElementById('mfEmail').value)) {
        showToast('이메일 형식을 확인하세요. (예: name@example.com)', 'err');
        document.getElementById('mfEmail').focus();
        return;
      }
      if (!isValidMobile(document.getElementById('mfPhone').value)) {
        showToast('연락처는 휴대폰 번호로 입력하세요. (예: 01012345678)', 'err');
        document.getElementById('mfPhone').focus();
        return;
      }

      const name  = document.getElementById('mfName').value.trim();
      const email = document.getElementById('mfEmail').value.trim();
      const editId = document.getElementById('mfEditId').value;
      const createdAt = document.getElementById('mfCreatedAt').value || new Date().toISOString();
      const rec = {
        name,
        role:  document.getElementById('mfRole').value.trim(),
        email,
        phone: formatMobile(document.getElementById('mfPhone').value),
        title: document.getElementById('mfTitle').value.trim(),
        createdAt
      };

      const promise = editId ? mdbPut(Number(editId), rec) : mdbAdd(rec);
      promise.then(() => {
        showToast(editId ? `"${name}" 정보가 수정되었습니다.` : `"${name}" 구성원이 추가되었습니다.`, 'ok');
        closeMemberForm();
        renderMembersPage();
      }).catch(err => showToast('저장 오류: ' + err.message, 'err'));
    }

    function editMember(id) {
      const m = _memberRows.find(r => r.id === id);
      if (m) toggleMemberForm(m);
    }

    async function deleteMember(id) {
      const m = _memberRows.find(r => r.id === id);
      if (!m) return;
      if (!projectIsActive(m.project_id)) {
        showToast('비활성 프로젝트는 읽기 전용이라 구성원을 삭제할 수 없습니다.', 'err');
        return;
      }
      const owner = m.project_id !== _currentProject?.id ? `[${memberProjectName(m.project_id)}] ` : '';
      if (!(await confirmDialog(`${owner}"${m.name}" (${m.email}) 구성원을 삭제하시겠습니까?`, { title: '구성원 삭제', okLabel: '삭제', okClass: 'btn-delete' }))) return;
      mdbDelete(id).then(() => {
        showToast('삭제되었습니다.', '');
        renderMembersPage();
      }).catch(err => showToast('삭제 오류: ' + err.message, 'err'));
    }

    /* 구성원 검색 — 프로젝트 기본값은 상단 선택 프로젝트(null), 'all'은 전체 프로젝트 */
    let _memberRows = [];
    let _memberProjects = [];
    let _memberFilterProject = null;
    // 검색어 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(관리자 전용 메뉴 검색 UI 통일, 2026-12-31)
    let _memberKeyword = '';
    let memberRenderVersion = 0;

    function memberProjectName(projectId) {
      return _memberProjects.find(p => p.id === projectId)?.name || '-';
    }

    function resetMemberFilter() {
      _memberFilterProject = null;
      _memberKeyword = '';
      resetListPage('members');
      document.getElementById('memberFilterKeyword').value = '';
    }

    function onMemberSearchClick() {
      const value = document.getElementById('memberFilterProject').value;
      _memberFilterProject = value === 'all' ? 'all' : Number(value);
      _memberKeyword = document.getElementById('memberFilterKeyword').value;
      resetListPage('members');
      renderMemberTable();
    }

    function onMemberResetClick() {
      _memberFilterProject = null;
      _memberKeyword = '';
      resetListPage('members');
      renderMemberTable();
    }

    function renderMembersPage() {
      if (!document.getElementById('memberTableBody')) return;
      const version = ++memberRenderVersion;
      Promise.all([mdbGetEveryMember(), mdbGetProjects()]).then(([everyone, projects]) => {
        if (version !== memberRenderVersion) return;
        _memberRows = everyone;
        _memberProjects = projects;
        if (_currentProject && !projects.some(p => p.id === _currentProject.id)) _memberProjects = [_currentProject, ...projects];
        if (typeof _memberFilterProject === 'number' && !_memberProjects.some(p => p.id === _memberFilterProject)) _memberFilterProject = null;

        // 왼쪽 메뉴 숫자는 검색과 무관하게 상단 선택 프로젝트의 인원
        const navBadge = document.getElementById('navCountMembers');
        const currentCount = everyone.filter(m => m.project_id === (_currentProject?.id ?? null)).length;
        if (navBadge) { navBadge.textContent = currentCount; navBadge.hidden = !(currentCount > 0); }
        renderMemberTable();
      }).catch(err => console.error('구성원 목록 조회 실패:', err));
    }

    function renderMemberTable() {
      const tbody = document.getElementById('memberTableBody');
      const select = document.getElementById('memberFilterProject');
      const currentId = _currentProject?.id ?? null;
      const filter = _memberFilterProject ?? currentId;
      const isAll = filter === 'all';
      select.innerHTML = `<option value="all">전체 프로젝트</option>`
        + _memberProjects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
      select.value = isAll ? 'all' : String(filter ?? 'all');

      const kwInput = document.getElementById('memberFilterKeyword');
      if (kwInput) kwInput.value = _memberKeyword;
      const keyword = _memberKeyword.trim().toLowerCase();
      const digits = /^[0-9\- ]+$/.test(keyword) ? keyword.replace(/\D/g, '') : '';
      const matches = m => {
        const text = [memberProjectName(m.project_id), m.name, m.role, m.title, m.email, m.phone].map(v => (v || '').toLowerCase());
        return text.some(v => v.includes(keyword)) || (digits && (m.phone || '').replace(/\D/g, '').includes(digits));
      };
      const rows = _memberRows.filter(m => (isAll || m.project_id === filter) && (!keyword || matches(m)));

      document.getElementById('memberCountLabel').textContent = rows.length;
      renderListControls('members', tbody.closest('.table-wrap'), rows.length, renderMemberTable);

      if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="table-empty">${keyword ? '검색 결과가 없습니다. 검색어를 확인해 주세요.' : '등록된 구성원이 없습니다. 구성원 추가 버튼을 눌러 등록해 주세요.'}</td></tr>`;
        return;
      }

      const dash = '<span class="text-muted">-</span>';
      // 이름·직책·연락처는 짧은 값이라 줄바꿈하지 않음(DF-012)
      const offset = listOffset('members');
      tbody.innerHTML = listSlice('members', rows).map((m, i) => {
        const role = m.role ? `<span class="member-role-badge">${esc(m.role)}</span>` : dash;
        return `<tr>
            <td>${offset + i + 1}</td>
            <td>${esc(memberProjectName(m.project_id))}</td>
            <td class="cell-nowrap">${esc(m.name)}</td>
            <td>${role}</td>
            <td class="cell-nowrap">${m.title ? esc(m.title) : dash}</td>
            <td>${esc(m.email)}</td>
            <td class="cell-nowrap">${m.phone ? esc(formatMobile(m.phone)) : dash}</td>
            <td><div class="member-actions">${projectIsActive(m.project_id)
              ? `<button type="button" class="btn btn-secondary btn-row" onclick="editMember(${m.id})">수정</button>
              <button type="button" class="btn btn-delete btn-row" onclick="deleteMember(${m.id})">삭제</button>`
              : '<span class="text-muted">비활성 프로젝트</span>'
            }</div></td>
          </tr>`;
      }).join('');
    }

    function fmtSavedAt(iso) {
      const d = new Date(iso);
      return `${d.getFullYear()}.${('0'+(d.getMonth()+1)).slice(-2)}.${('0'+d.getDate()).slice(-2)} ${('0'+d.getHours()).slice(-2)}:${('0'+d.getMinutes()).slice(-2)}`;
    }

    // 분석 이력은 IndexedDB/클라우드에서 비동기로 불러온다. 이전 요청이 늦게
    // 끝나면 방금 고른 날짜의 결과를 다시 전체 목록으로 덮어쓰지 않도록 한다.
    let historyRenderVersion = 0;

    function renderHistoryPage() {
      const renderVersion = ++historyRenderVersion;
      const sel = document.getElementById('histSearchName');
      if (!sel) return;
      const selectedDate = sel.value;
      const container = document.getElementById('historyList');

      getCombinedHistoryList().then(all => {
        if (renderVersion !== historyRenderVersion) return;
        const badge = document.getElementById('navCountHistory');
        if (badge) {
          badge.textContent = all.length; badge.hidden = !(all.length > 0);
        }

        // SELECT 옵션 갱신 (wbsDate 내림차순 — 최신 기준일이 위, 중복 제거)
        const dates = [...new Set(all.map(r => r.wbsDate))].sort((a, b) => b.localeCompare(a));
        sel.innerHTML = '<option value="">전체</option>' +
          dates.map(d => `<option value="${d}"${d === selectedDate ? ' selected' : ''}>${fmtDot(d)}</option>`).join('');

        // 정렬 드롭다운(2026-12-28 추가) — 기본 최신순(UI-10과 동일), 오래된순 선택 시 역순
        const sortDir = document.getElementById('histSortOrder')?.value === 'asc' ? -1 : 1;
        const list = all.filter(r => !selectedDate || r.wbsDate === selectedDate)
          .sort((a, b) => sortDir * (b.wbsDate.localeCompare(a.wbsDate) || (b.savedAt || '').localeCompare(a.savedAt || '')));

        renderListControls('history', container, list.length, renderHistoryPage);
        if (list.length === 0) {
          container.innerHTML = all.length === 0
            ? `<div class="hist-empty">저장된 분석 결과가 없습니다.<br>WBS 업데이트 후 최종 저장을 눌러 기록을 남겨 주세요.</div>`
            : `<div class="hist-empty">조회된 데이터가 없습니다. 기준일 조건을 초기화해 주세요.</div>`;
          return;
        }

        const currentWbsDate = fmt(TODAY);
        let html = '<div class="hist-grid">';
        listSlice('history', list).forEach(r => {
          const isActive = r.wbsDate === currentWbsDate && r.fileName === CURRENT_SOURCE_NAME;
          const s = r.summary;
          const gap = s.actualRate - s.planRate;
          const gapStr = (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%p';
          const gapColor = gap < -0.5 ? 'c-red' : (gap > 0.5 ? 'c-green' : '');
          html += `
<div class="hist-card${isActive ? ' active-snapshot' : ''}">
  <div class="hist-date-block">
    <div class="hist-wbs-date">${fmtDot(r.wbsDate)}<small>기준일</small></div>
    <span class="hist-active-badge badge-info">현재 분석 중</span>
  </div>
  <div class="hist-file-block">
    <div class="hist-filename" title="${esc(r.fileName)}">${esc(r.fileName)}</div>
    <div class="hist-saved-at">저장 ${fmtSavedAt(r.savedAt)}</div>
  </div>
  <div class="hist-stats">
    <div class="hs-item"><div class="hs-label">전체 TASK</div><div class="hs-value">${s.total}</div></div>
    <div class="hs-item"><div class="hs-label">완료</div><div class="hs-value c-green">${s.done}</div></div>
    <div class="hs-item"><div class="hs-label">지연</div><div class="hs-value ${s.delay > 0 ? 'c-red' : ''}">${s.delay}</div></div>
    <div class="hs-item"><div class="hs-label" title="기준일까지 경과일로 계산한 계획 진도(가중 합)">계획 공정율</div><div class="hs-value">${s.planRate}%</div></div>
    <div class="hs-item"><div class="hs-label">실적 공정율</div><div class="hs-value c-accent">${s.actualRate}%</div></div>
    <div class="hs-item"><div class="hs-label">Gap</div><div class="hs-value ${gapColor}">${gapStr}</div></div>
  </div>
  <div class="hist-footer">
    <div class="hist-actions">
      <button type="button" class="btn btn-primary" onclick="restoreAnalysis(${r.id})">불러오기</button>
      <button type="button" class="btn btn-secondary" onclick="downloadAnalysisFile(${r.id})">파일 다운로드</button>
    </div>
  </div>
</div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      });
    }

    function updateUrlParam(id) {
      try {
        const url = new URL(window.location.href);
        if (id) url.searchParams.set('id', id);
        else url.searchParams.delete('id');
        history.replaceState(null, '', url.toString());
      } catch(e) {}
    }

    // includeEmpty: true면 세 구역이 모두 비어도 머리글은 남겨 반환(메일 본문의 표 변환이 항상 되게 함) — 기본은 기존처럼 전부 비면 ''
    function buildNextWeekText(data, baseline, sourceName, includeEmpty = false) {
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

    function copyNextWeekText() {
      const text = buildNextWeekText(WBS_DATA, TODAY, CURRENT_SOURCE_NAME);
      if (!text) { showToast('복사할 금주 한 일, 차주 할 일 또는 지연 업무가 없습니다.', ''); return; }
      const [wMon, wSun] = getWeekRange(TODAY);
      const thisWeekTasks = getThisWeekWorkTasks(wMon, wSun);
      const [nMon] = getWeekRange(addDays(TODAY, 7));
      const nFri = addDays(nMon, 4);
      const tasks = getTasksInRange(nMon, nFri);
      const delayTasks = getDelayTasks();

      navigator.clipboard.writeText(text)
        .then(() => showToast(`금주 한 일 ${thisWeekTasks.length}건 · 차주 할 일 ${tasks.length}건 · 지연 업무 ${delayTasks.length}건 복사 완료`, 'ok'))
        .catch(() => { copyFallbackDialog(text, '보고 텍스트 복사'); });
    }


    function restoreAnalysis(id) {
      genDbGet(id).then(r => {
        if (r && r.tasks) {
          // 프로젝트를 빠르게 전환한 뒤 뒤늦게 도착한 호출이 다른 프로젝트 화면에 이전 프로젝트 데이터를 덮어쓰지 않도록 함(DF-034)
          if (_currentProject && r.project_id != null && r.project_id !== _currentProject.id) {
            updateUrlParam(null);
            goToStart();
            return;
          }
          loadAnalysisRecord(r, id);
        } else {
          const client = getSupabaseClient();
          if (client) {
            showToast('클라우드에서 데이터를 불러오는 중...', 'info');
            client.from('wbs_gen_analyses').select('*').eq('id', id).maybeSingle().then(({ data, error }) => {
              if (error) throw error;
              if (!data) { showToast('저장 레코드를 찾을 수 없습니다.', 'err'); return; }
              if (_currentProject && data.project_id !== _currentProject.id) {
                updateUrlParam(null);
                goToStart();
                return;
              }
              const fileData = data.file_data ? base64ToArrayBuffer(data.file_data) : null;
              const record = {
                id: data.id, savedAt: data.saved_at, wbsDate: data.wbs_date,
                fileName: data.file_name, fileData, tasks: data.tasks, summary: data.summary
              };
              genDbUpdate(data.id, record).catch(() => {});
              loadAnalysisRecord(record, data.id);
              updateHistoryCount();
              populateFileSelect(data.id);
            }).catch(err => showToast('클라우드 불러오기 오류: ' + err.message, 'err'));
          } else {
            showToast('저장 레코드를 찾을 수 없습니다 (클라우드 미연동).', 'err');
          }
        }
      }).catch(err => showToast('불러오기 오류: ' + err.message, 'err'));
    }

    // 원본을 다시 분석한 결과가 저장 당시 요약과 다르면 경고 — 파싱 규칙이 바뀌어 결과가 달라진 것을 바로 알아차리게(DF-009 같은 사고 방지, IR-04)
    function warnIfSummaryChanged(saved) {
      if (!saved || saved.total == null) return;
      const now = {
        total: WBS_DATA.length,
        planRate: +calcPlanRate().toFixed(1),
        actualRate: +calcActualRate().toFixed(1)
      };
      const diffs = [];
      if (now.total !== saved.total) diffs.push(`TASK ${saved.total}→${now.total}건`);
      if (saved.planRate != null && Math.abs(now.planRate - saved.planRate) > 0.1) diffs.push(`계획 공정율 ${saved.planRate}→${now.planRate}%`);
      if (saved.actualRate != null && Math.abs(now.actualRate - saved.actualRate) > 0.1) diffs.push(`실적 공정율 ${saved.actualRate}→${now.actualRate}%`);
      if (diffs.length) showToast(`저장 당시 요약과 다시 분석한 결과가 다릅니다(${diffs.join(', ')}). 원본 파일 인식을 확인하세요.`, 'err');
    }

    function loadAnalysisRecord(r, id) {
      let tasks = r.tasks;
      // 예전 버전에서 저장된 분석 결과는 계획 시트의 완료값을 들고 있을 수 있습니다.
      // 원본 엑셀 데이터가 있으면 다시 파싱해 완료 여부를 실적 시트 기준으로 보정합니다.
      if (r.fileData && window.XLSX) {
        try {
          const workbook = XLSX.read(new Uint8Array(r.fileData), { type: 'array', cellDates: true });
          const reparsed = parseWbsWorkbook(workbook);
          if (reparsed.tasks && reparsed.tasks.length > 0) tasks = reparsed.tasks;
        } catch (e) {
          console.warn('Saved workbook reparse failed:', e);
        }
      }

      WBS_DATA = tasks;
      CURRENT_SOURCE_NAME = r.fileName;
      CURRENT_FILE_BUFFER = r.fileData;
      TODAY = startOfDay(parseDate(r.wbsDate));
      initFilters();
      renderAll();
      document.getElementById('saveBar').classList.remove('visible');   // 이미 저장된 결과를 불러온 것이므로 최종 저장 안내를 띄우지 않음(DF-023)
      showToast(`"${r.fileName}" (기준일 ${fmtDot(r.wbsDate)})을 불러왔습니다.`, 'ok');
      warnIfSummaryChanged(r.summary);
      updateUrlParam(r.localOnly ? null : id);   // 브라우저에만 저장된 결과는 공유 링크를 만들지 않음(IR-14)
      if (!openStartRoute()) requireAuth('p-dash');
    }

    function downloadAnalysisFile(id) {
      genDbGet(id).then(r => {
        if (r && r.fileData) {
          triggerFileDownload(r.fileName, r.fileData);
        } else {
          const client = getSupabaseClient();
          if (client) {
            showToast('클라우드에서 파일 데이터를 가져오는 중...', 'info');
            client.from('wbs_gen_analyses').select('file_name, file_data').eq('id', id).maybeSingle()
              .then(({ data, error }) => {
                if (error) throw error;
                if (!data || !data.file_data) { showToast('저장된 파일 데이터가 없습니다.', 'err'); return; }
                triggerFileDownload(data.file_name, base64ToArrayBuffer(data.file_data));
              }).catch(err => showToast('다운로드 오류: ' + err.message, 'err'));
          } else {
            showToast('저장된 파일 데이터가 없습니다.', 'err');
          }
        }
      }).catch(err => showToast('다운로드 오류: ' + err.message, 'err'));
    }

    function triggerFileDownload(fileName, fileBuffer) {
      const blob = new Blob([fileBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`"${fileName}" 다운로드 시작`, 'ok');
    }

    // 잘못 올린 엑셀 삭제: 경고 확인 뒤 로그인 상태여도 비밀번호를 다시 확인
    async function deleteAnalysis(id) {
      if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 저장 결과를 삭제할 수 없습니다.')) return;
      const all = await getCombinedHistoryList();
      const r = all.find(x => x.id === id);
      const label = r ? `"${r.fileName}" (기준일 ${fmtDot(r.wbsDate)})` : `ID ${id}번 결과`;
      if (!(await confirmDialog(`${label}의 저장 결과를 삭제하면 복구할 수 없습니다. 삭제하시겠습니까?`, { title: '업로드 파일 삭제', okLabel: '삭제', okClass: 'btn-delete' }))) return;
      _pendingPage = '';
      _authCallback = () => doDeleteAnalysis(id, r ? r.fileName : '');
      _openAuthModal('업로드 파일을 삭제하려면 비밀번호를 한 번 더 입력해 주세요.');
    }

    function doDeleteAnalysis(id, fileName) {
      const client = getSupabaseClient();
      const doDelete = () => {
        genDbDelete(id).catch(() => {});
        // 지금 주소의 ?id=가 삭제한 결과면 주소에서 지움 — 새로고침 때 없는 결과로 접속하지 않게(IR-14)
        if (new URLSearchParams(window.location.search).get('id') === String(id)) updateUrlParam(null);
        showToast('삭제되었습니다.', '');
        // 화면에 열려 있던 파일을 지웠으면 다시 불러와 남은 최신 결과로 교체(현재 화면 주소는 유지)
        if (fileName && fileName === CURRENT_SOURCE_NAME) { setTimeout(() => location.reload(), 800); return; }
        updateHistoryCount();
        populateFileSelect();
        renderHistoryPage();
      };
      if (client) {
        showToast('클라우드에서 삭제 중...', 'info');
        client.from('wbs_gen_analyses').delete().eq('id', id)
          .then(({ error }) => { if (error) throw error; doDelete(); })
          .catch(err => showToast('클라우드 삭제 오류: ' + err.message, 'err'));
      } else {
        doDelete();
      }
    }

    /* ===================== Gen IndexedDB (로컬 캐시) ===================== */
    const GEN_DB_NAME = 'WbsGenDB', GEN_DB_VER = 1;
    let _genDb = null;

    function initGenDB() {
      return new Promise((resolve, reject) => {
        if (_genDb) { resolve(_genDb); return; }
        const req = indexedDB.open(GEN_DB_NAME, GEN_DB_VER);
        req.onupgradeneeded = e => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains('gen_analyses')) {
            const s = d.createObjectStore('gen_analyses', { keyPath: 'id', autoIncrement: true });
            s.createIndex('project_id', 'project_id', { unique: false });
          }
          if (!d.objectStoreNames.contains('gen_members')) {
            const s = d.createObjectStore('gen_members', { keyPath: 'id', autoIncrement: true });
            s.createIndex('project_id', 'project_id', { unique: false });
          }
        };
        req.onsuccess = e => { _genDb = e.target.result; resolve(_genDb); };
        req.onerror = e => reject(e.target.error);
      });
    }

    function genDbGet(id) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_analyses', 'readonly').objectStore('gen_analyses').get(id);
        req.onsuccess = e => resolve(e.target.result);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genDbGetAll() {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_analyses', 'readonly').objectStore('gen_analyses').getAll();
        req.onsuccess = e => resolve(e.target.result);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genDbAdd(record) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_analyses', 'readwrite').objectStore('gen_analyses').add(record);
        req.onsuccess = e => resolve(e.target.result);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genDbUpdate(id, record) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const rec = Object.assign({}, record, { id });
        const req = d.transaction('gen_analyses', 'readwrite').objectStore('gen_analyses').put(rec);
        req.onsuccess = () => resolve(id);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genDbDelete(id) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_analyses', 'readwrite').objectStore('gen_analyses').delete(id);
        req.onsuccess = () => resolve();
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genMembersDbGetAll() {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_members', 'readonly').objectStore('gen_members').getAll();
        req.onsuccess = e => resolve(e.target.result);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genMembersDbAdd(record) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_members', 'readwrite').objectStore('gen_members').add(record);
        req.onsuccess = e => resolve(e.target.result);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genMemberDbPut(id, record) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const rec = Object.assign({}, record, { id });
        const req = d.transaction('gen_members', 'readwrite').objectStore('gen_members').put(rec);
        req.onsuccess = () => resolve(id);
        req.onerror = e => reject(e.target.error);
      }));
    }
    function genMemberDbDelete(id) {
      return initGenDB().then(d => new Promise((resolve, reject) => {
        const req = d.transaction('gen_members', 'readwrite').objectStore('gen_members').delete(id);
        req.onsuccess = () => resolve();
        req.onerror = e => reject(e.target.error);
      }));
    }

    /* ===================== 프로젝트 관리 ===================== */
    // 화면 상단 전환 버튼은 등록된(활성) 프로젝트 중 하나를 고르는 단순 팝업만 연다(추가·수정·활성화 등은 "프로젝트 관리" 메뉴, 2026-12-29)
    function onClickProjectSwitch() {
      requireAuthThen(openProjectSwitchModal, '프로젝트 전환은 관리자만 가능합니다.');
    }

    function openProjectSwitchModal() {
      setModalOpen(document.getElementById('projSwitchOverlay'), true);
      renderProjectSwitchList();
    }

    function closeProjSwitchModal() {
      setModalOpen(document.getElementById('projSwitchOverlay'), false);
    }

    function renderProjectSwitchList() {
      const box = document.getElementById('projSwitchList');
      const client = getSupabaseClient();
      if (!client) { box.innerHTML = '<div class="proj-empty">Supabase 연결이 필요합니다.</div>'; return; }
      box.innerHTML = '<div class="proj-empty">불러오는 중…</div>';
      client.from('wbs_gen_projects').select('*').eq('is_active', true).order('name').then(({ data, error }) => {
        if (error) { showToast('프로젝트 목록 오류: ' + (error?.message || String(error)), 'err'); return; }
        const list = data || [];
        if (list.length === 0) { box.innerHTML = '<div class="proj-empty">등록된 프로젝트가 없습니다.</div>'; return; }
        box.innerHTML = list.map(p => {
          const isCurrent = _currentProject && _currentProject.id === p.id;
          const escapedP = esc(JSON.stringify(p));
          return `<button type="button" class="proj-switch-item${isCurrent ? ' current' : ''}" data-p="${escapedP}" ${isCurrent ? 'disabled' : "onclick=\"selectProject(JSON.parse(this.dataset.p))\""}>
            <span class="proj-switch-name">${esc(p.name)}</span>
            ${isCurrent ? '<span class="badge-info">현재 선택</span>' : ''}
          </button>`;
        }).join('');
      });
    }

    // 프로젝트 관리의 기본 필터는 '활성 프로젝트'(2단계 P행)
    let _projStatusFilter = 'active';
    // 검색어·수행연도·기간 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(요구사항 명세서·게시판과 같은 검색 UI 통일, 2026-12-31)
    let _projKeyword = '';
    let _projYear = '';
    let _projDateFrom = '';
    let _projDateTo = '';

    function setProjStatusFilter(status) {
      _projStatusFilter = status;
      resetListPage('projects');
      document.querySelectorAll('.proj-filter-tab').forEach(b => {
        const on = b.dataset.status === status;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      renderProjectList();
    }

    function onProjSearchClick() {
      _projKeyword = document.getElementById('projSearchKeyword').value;
      _projYear = document.getElementById('projSearchYear').value;
      _projDateFrom = document.getElementById('projSearchDateFrom').value;
      _projDateTo = document.getElementById('projSearchDateTo').value;
      resetListPage('projects');
      renderProjectList();
    }

    function onProjResetClick() {
      _projKeyword = ''; _projYear = ''; _projDateFrom = ''; _projDateTo = '';
      resetListPage('projects');
      renderProjectList();
    }

    // 목록·검색·추가·수정 모두 화면 안에서 처리 — 디자인 가이드 6.2.1·E9에 따라 입력 폼은 레이어 팝업으로 두지 않음(2026-12-31)
    function renderProjectsPage() {
      closeProjAddForm();
      setProjStatusFilter('active');
    }

    // 수정 중인 프로젝트의 원본 데이터(상태 전환에 사용) — 목록이 아닌 수정 화면에서 활성화/비활성화를 처리하기 위함(2026-12-31)
    let _projFormEditData = null;

    function openProjAddForm(editData) {
      _projFormEditData = editData || null;
      document.getElementById('projAddFormTitle').textContent = editData ? '프로젝트 수정' : '새 프로젝트 추가';
      document.getElementById('pfEditId').value = editData ? editData.id : '';
      document.getElementById('pfName').value = editData ? (editData.name || '') : '';
      document.getElementById('pfYear').value = editData && editData.year ? editData.year : '';
      document.getElementById('pfStartDate').value = editData ? (editData.start_date || '') : '';
      document.getElementById('pfEndDate').value = editData ? (editData.end_date || '') : '';
      const statusRow = document.getElementById('pfStatusRow');
      if (editData) {
        const isActive = editData.is_active !== false;
        const badge = document.getElementById('pfStatusBadge');
        badge.textContent = isActive ? '활성' : '비활성';
        badge.className = isActive ? 'badge-success' : 'badge-warning';
        document.getElementById('pfToggleStatusBtn').textContent = isActive ? '비활성화' : '재활성화';
        statusRow.hidden = false;
      } else {
        statusRow.hidden = true;
      }
      const panel = document.getElementById('projAddForm');
      panel.classList.add('open');
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setTimeout(() => document.getElementById('pfName').focus(), 50);
    }

    function closeProjAddForm() {
      _projFormEditData = null;
      document.getElementById('projAddForm').classList.remove('open');
    }

    // 프로젝트 수정 화면의 "비활성화/재활성화" 버튼 — 목록에서 바로 처리하지 않고 수정 화면에서만 상태를 바꾼다(2026-12-31)
    async function onProjFormToggleStatus() {
      if (!_projFormEditData) return;
      const makeActive = _projFormEditData.is_active === false;
      const ok = await toggleProjectActive(_projFormEditData, makeActive);
      if (ok) closeProjAddForm();
    }

    function saveProjForm() {
      const name = document.getElementById('pfName').value.trim();
      if (!name) { showToast('프로젝트명을 입력하세요.', 'err'); document.getElementById('pfName').focus(); return; }
      const yearRaw = document.getElementById('pfYear').value.trim();
      const year = yearRaw ? Number(yearRaw) : null;
      if (yearRaw && (!Number.isInteger(year) || year < 2000 || year > 2099)) {
        showToast('수행연도는 2000~2099 사이의 숫자로 입력하세요.', 'err');
        document.getElementById('pfYear').focus();
        return;
      }
      const startDate = document.getElementById('pfStartDate').value || null;
      const endDate = document.getElementById('pfEndDate').value || null;
      if (startDate && endDate && endDate < startDate) {
        showToast('종료일은 시작일 이후여야 합니다.', 'err');
        document.getElementById('pfEndDate').focus();
        return;
      }
      const editId = document.getElementById('pfEditId').value;
      const record = { name, start_date: startDate, end_date: endDate };
      // year는 값이 있을 때만 payload에 넣는다 — sql/supabase_setup_wbs_gen.sql의 year 컬럼 추가를 아직 실행하지 않은 환경에서도
      // 연도를 입력하지 않는 한 프로젝트 추가·수정 자체는 계속 동작하게 하기 위함(DF-신규)
      if (year !== null) record.year = year;
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요합니다.', 'err'); return; }

      const promise = editId
        ? client.from('wbs_gen_projects').update(record).eq('id', Number(editId)).select().single()
        : client.from('wbs_gen_projects').insert(record).select().single();

      promise.then(({ data, error }) => {
        if (error) throw error;
        if (!data) throw new Error('저장된 데이터를 가져오지 못했습니다.');
        showToast(editId ? '프로젝트가 수정되었습니다.' : '프로젝트가 추가되었습니다.', 'ok');
        closeProjAddForm();
        if (!editId) {
          selectProject(Array.isArray(data) ? data[0] : data);
        } else {
          const row = Array.isArray(data) ? data[0] : data;
          if (_currentProject && row && _currentProject.id === row.id) {
            _currentProject = row;
            updateProjectUI();
          }
        }
        // 추가·수정 모두 목록을 바로 새로고침 — 새 프로젝트 추가 시 selectProject()는 목록을 다시 그리지 않아 방금 만든 항목이 보이지 않는 문제가 있었음(DF-신규)
        renderProjectList();
      }).catch(err => {
        const msg = err?.message || String(err);
        if (msg.includes('does not exist') || msg.includes('relation')) {
          showToast('Supabase 테이블이 없습니다. sql/supabase_setup_wbs_gen.sql 을 실행하세요.', 'err');   // 현행 wbs_gen 스키마 생성 파일 안내(DF-028)
        } else {
          showToast('저장 오류: ' + msg, 'err');
        }
      });
    }

    function selectProject(project) {
      _currentProject = project;
      localStorage.setItem(GEN_PROJECT_KEY, String(project.id));
      updateUrlParam(null); // 다른 프로젝트의 ?id= 파라미터 제거
      updateShareLinkParams(null, null); // 다른 프로젝트의 공유 링크(?project=&item=)도 제거
      updateProjectUI();
      closeProjSwitchModal();
      closeProjAddForm();
      WBS_DATA = []; CURRENT_SOURCE_NAME = ''; CURRENT_FILE_BUFFER = null;
      TODAY = startOfDay(new Date());
      // 이전 프로젝트의 파일 정보가 저장 바에 남지 않게 숨김(IR-11)
      document.getElementById('saveBar').classList.remove('visible');
      initFilters(); renderAll();
      resetMemberFilter();
      updateHistoryCount(); populateFileSelect(); renderMembersPage(); renderReqPage(); renderPostPage('weekly'); renderPostPage('minutes');
      getCombinedHistoryList().then(all => {
        const latest = all
          .filter(r => r.wbsDate && parseDate(r.wbsDate))
          .sort((a, b) => b.wbsDate.localeCompare(a.wbsDate))[0];
        if (latest) restoreAnalysis(latest.id);
        else goToStart();
      }).catch(() => goToStart());
    }

    function updateProjectUI() {
      const name = _currentProject ? _currentProject.name : '프로젝트 미선택';
      const el = document.getElementById('sidebarProjectName');
      if (el) { el.textContent = name; el.title = name; }   // 말줄임된 긴 이름은 마우스 오버(title)로 전체 확인(가이드 긴 값 처리, DF-016)
      document.title = _currentProject ? `${_currentProject.name} | 프로젝트 관리` : '프로젝트 관리';
      const banner = document.getElementById('inactiveProjectBanner');
      if (banner) banner.hidden = !(_currentProject && _currentProject.is_active === false);
    }

    function renderProjectList() {
      const tbody = document.getElementById('projTableBody');
      const client = getSupabaseClient();
      if (!client) {
        tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Supabase 연결이 필요합니다.</td></tr>';
        return;
      }
      tbody.innerHTML = '<tr><td colspan="6" class="table-empty">불러오는 중…</td></tr>';
      client.from('wbs_gen_projects').select('*').order('name').then(({ data, error }) => {
        if (error) {
          const m = error?.message || String(error);
          if (m.includes('does not exist') || m.includes('relation')) {
            tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Supabase 테이블이 없습니다.<br>Supabase SQL Editor에서 sql/supabase_setup_wbs_gen.sql을 실행해 주세요.</td></tr>';
          } else {
            showToast('프로젝트 목록 오류: ' + m, 'err');
          }
          return;
        }
        const all = data || [];
        const kwInput = document.getElementById('projSearchKeyword');
        if (kwInput) kwInput.value = _projKeyword;
        const fromInput = document.getElementById('projSearchDateFrom');
        if (fromInput) fromInput.value = _projDateFrom;
        const toInput = document.getElementById('projSearchDateTo');
        if (toInput) toInput.value = _projDateTo;
        // 수행연도 검색 select는 실제 등록된 값만 보기 좋게 최신순으로 제공
        const yearSelect = document.getElementById('projSearchYear');
        if (yearSelect) {
          const years = Array.from(new Set(all.map(p => p.year).filter(Boolean))).sort((a, b) => b - a);
          yearSelect.innerHTML = '<option value="">전체</option>' + years.map(y => `<option value="${y}">${y}년</option>`).join('');
          yearSelect.value = _projYear;
        }
        const keyword = _projKeyword.trim().toLowerCase();
        // 기본 필터는 '활성 프로젝트', '비활성 프로젝트'·'전체'도 제공(2단계 P행). 검색어는 프로젝트명 포함 검색(2026-12-29 화면 전환)
        // 수행연도·기간 검색 추가(2026-12-31) — 기간은 검색 범위와 프로젝트 기간이 겹치면 일치로 본다. 기간 정보가 전혀 없는 프로젝트는 기간 검색 시 제외
        const list = all.filter(p => {
          const statusOk = _projStatusFilter === 'inactive' ? p.is_active === false
            : _projStatusFilter === 'all' ? true
            : p.is_active !== false;
          const yearOk = !_projYear || String(p.year || '') === _projYear;
          const periodOk = (!_projDateFrom && !_projDateTo) || (
            (p.start_date || p.end_date) &&
            (!_projDateTo || !p.start_date || p.start_date <= _projDateTo) &&
            (!_projDateFrom || !p.end_date || p.end_date >= _projDateFrom)
          );
          return statusOk && yearOk && periodOk && (!keyword || (p.name || '').toLowerCase().includes(keyword));
        });
        renderListControls('projects', tbody.closest('.table-wrap'), list.length, renderProjectList);
        if (list.length === 0) {
          const searched = keyword || _projYear || _projDateFrom || _projDateTo;
          const emptyMsg = searched
            ? '검색 결과가 없습니다. 검색 조건을 확인해 주세요.'
            : (_projStatusFilter === 'active'
              ? '등록된 프로젝트가 없습니다. 새 프로젝트 추가를 눌러 시작해 주세요.'
              : '해당하는 프로젝트가 없습니다.');
          tbody.innerHTML = `<tr><td colspan="6" class="table-empty">${emptyMsg}</td></tr>`;
          return;
        }
        const dash = '<span class="text-muted">-</span>';
        const offset = listOffset('projects');
        tbody.innerHTML = listSlice('projects', list).map((p, i) => {
          const isCurrent = _currentProject && _currentProject.id === p.id;
          const isActive = p.is_active !== false;
          const period = (p.start_date || p.end_date) ? `${fmtDot(p.start_date)} ~ ${fmtDot(p.end_date)}` : dash;
          const escapedP = esc(JSON.stringify(p));
          const statusCell = isActive
            ? '<span class="badge-success">활성</span>'
            : `<span class="badge-warning">비활성${p.deactivated_at ? '<br>' + esc(fmtDot(String(p.deactivated_at).slice(0, 10))) : ''}</span>`;
          return `<tr${isCurrent ? ' class="current-proj-row"' : ''}>
            <td>${offset + i + 1}</td>
            <td>${esc(p.name)}</td>
            <td>${p.year ? esc(String(p.year)) + '년' : dash}</td>
            <td class="cell-nowrap">${period}</td>
            <td>${statusCell}</td>
            <td><div class="proj-table-actions">
              <button type="button" class="btn btn-secondary btn-row" onclick="openProjAddForm(JSON.parse(this.dataset.p))" data-p="${escapedP}">수정</button>
              <button type="button" class="btn btn-delete btn-row" onclick="deleteProjConfirm(JSON.parse(this.dataset.p))" data-p="${escapedP}">삭제</button>
            </div></td>
          </tr>`;
        }).join('');
      });
    }

    // 프로젝트 상태 변경 — 목록이 아닌 프로젝트 수정 화면에서만 호출(2026-12-31). 자료는 삭제되지 않고 그대로 보존.
    // 반환값은 상태 변경이 실제로 이뤄졌는지(성공)이며, 호출부(onProjFormToggleStatus)가 수정 화면을 닫을지 판단하는 데 쓴다.
    async function toggleProjectActive(p, makeActive) {
      const verb = makeActive ? '재활성화' : '비활성화';
      const extra = makeActive ? '' : ' 비활성화해도 저장된 WBS·구성원 자료는 삭제되지 않고 그대로 보존됩니다. 일반 사용자 접근은 관리자 확인 후로 제한됩니다.';
      if (!(await confirmDialog(`"${p.name}" 프로젝트를 ${verb}하시겠습니까?${extra}`, { title: `프로젝트 ${verb}`, okLabel: verb }))) return false;
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요합니다.', 'err'); return false; }
      const patch = makeActive ? { is_active: true, deactivated_at: null } : { is_active: false, deactivated_at: new Date().toISOString() };
      const { data, error } = await client.from('wbs_gen_projects').update(patch).eq('id', p.id).select().single();
      if (error) { showToast('상태 변경 오류: ' + error.message, 'err'); return false; }
      showToast(`"${p.name}" 프로젝트가 ${verb}되었습니다.`, 'ok');
      if (_currentProject && _currentProject.id === p.id) { _currentProject = data; updateProjectUI(); }
      renderProjectList();
      return true;
    }

    // 목록의 삭제는 활성·비활성 상태와 무관하게 바로 제공: 경고 → 확인 → 비밀번호 재확인 → 삭제 진행 → 정리(2026-12-31, 목록 관리는 수정·삭제로 단순화)
    // 경고 문구에 3·4단계에서 추가된 요구사항·게시판·첨부파일도 포함(DF-037)
    async function deleteProjConfirm(p) {
      if (!(await confirmDialog(`"${p.name}" 프로젝트를 삭제하면 저장된 WBS 분석 결과, 구성원, 요구사항 명세서, 주간보고서·회의록(첨부파일 포함) 정보가 모두 사라지며 복구할 수 없습니다. 진행하시겠습니까?`, { title: '프로젝트 삭제', okLabel: '삭제', okClass: 'btn-delete' }))) return;
      // 로그인 상태여도 삭제 직전에 비밀번호를 다시 확인 — 실수 방지
      _pendingPage = '';
      _authCallback = () => doDeleteProject(p.id);
      _openAuthModal('프로젝트를 삭제하려면 비밀번호를 한 번 더 입력해 주세요.');
    }

    function doDeleteProject(id) {
      const client = getSupabaseClient();
      if (!client) { showToast('Supabase 연결이 필요합니다.', 'err'); return; }
      client.from('wbs_gen_projects').delete().eq('id', id).then(({ error }) => {
        if (error) { showToast('삭제 오류: ' + error.message, 'err'); return; }
        purgeProjectCache(id);   // 브라우저 캐시까지 정리(2단계 캐시 무효화)
        showToast('프로젝트가 삭제되었습니다.', '');
        if (_currentProject && _currentProject.id === id) {
          // 삭제한 프로젝트의 데이터가 화면에 남지 않도록 비우고, 팝업은 열어 둬 다른 프로젝트를 고르게 함(DF-007)
          _currentProject = null;
          localStorage.removeItem(GEN_PROJECT_KEY);
          updateProjectUI();
          updateUrlParam(null);
          updateShareLinkParams(null, null);
          WBS_DATA = []; CURRENT_SOURCE_NAME = ''; CURRENT_FILE_BUFFER = null;
          TODAY = startOfDay(new Date());
          document.getElementById('saveBar').classList.remove('visible');
          initFilters(); renderAll();
          updateHistoryCount(); populateFileSelect(); renderMembersPage(); renderReqPage(); renderPostPage('weekly'); renderPostPage('minutes');
        }
        renderProjectList();
      });
    }

    // 삭제한 프로젝트의 IndexedDB 캐시(분석 결과·구성원)를 함께 지움 — 되살아나 보이는 것을 막음(2단계 캐시 무효화)
    function purgeProjectCache(projectId) {
      genDbGetAll().then(all => {
        all.filter(r => r.project_id === projectId).forEach(r => genDbDelete(r.id).catch(() => {}));
      }).catch(() => {});
      genMembersDbGetAll().then(all => {
        all.filter(m => m.project_id === projectId).forEach(m => genMemberDbDelete(m.id).catch(() => {}));
      }).catch(() => {});
    }

    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && document.getElementById('projSwitchOverlay').classList.contains('open')) closeProjSwitchModal();
    });

    const uploadZone = document.getElementById('uploadZone');
    const fileInput = document.getElementById('fileInput');
    uploadZone.addEventListener('click', () => fileInput.click());
    uploadZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
      e.target.value = '';   // 같은 파일을 연속으로 다시 골라도 change가 발생하도록 비움(DF-002)
    });
    ['dragenter', 'dragover'].forEach(evt => {
      uploadZone.addEventListener(evt, (e) => { e.preventDefault(); uploadZone.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(evt => {
      uploadZone.addEventListener(evt, (e) => { e.preventDefault(); uploadZone.classList.remove('dragover'); });
    });
    uploadZone.addEventListener('drop', (e) => {
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });

    document.getElementById('btnSaveFinal').addEventListener('click', saveCurrentAnalysis);

    /* ===================== 초기 실행 ===================== */
    initFilters();
    updateProjectUI();
    renderAll();

    // 구버전 저장소 WbsAnalysisDB는 코드에서 제거하고 사용자 브라우저의 기존 공간은 건드리지 않음(DF-029)
    initGenDB().then(() => {
      updateSupabaseStatus();
      initSupabaseEvents();

      const client = getSupabaseClient();

      // 프로젝트가 로드된 후 분석 데이터를 복원하는 공통 함수
      function afterProjectLoaded(proj, initId) {
        _currentProject = proj;
        localStorage.setItem(GEN_PROJECT_KEY, String(proj.id));
        updateProjectUI();
        updateHistoryCount();
        populateFileSelect();
        renderMembersPage();

        const doLoadLatest = () => getCombinedHistoryList().then(all => {
          const latest = all
            .filter(r => r.wbsDate && parseDate(r.wbsDate))
            .sort((a, b) => {
              const byWbsDate = b.wbsDate.localeCompare(a.wbsDate);
              return byWbsDate || String(b.savedAt || '').localeCompare(String(a.savedAt || ''));
            })[0];
          if (latest) restoreAnalysis(latest.id);
          else goToStart();
        }).catch(() => goToStart());

        if (initId && client) {
          client.from('wbs_gen_analyses').select('id, project_id').eq('id', Number(initId)).maybeSingle()
            .then(({ data }) => {
              if (data && data.project_id === proj.id) restoreAnalysis(Number(initId));
              else { updateUrlParam(null); doLoadLatest(); }
            }).catch(() => doLoadLatest());
        } else {
          doLoadLatest();
        }
      }

      // ?id= 파라미터로 분석 레코드를 역추적해 프로젝트 자동 로드 (인증 불요)
      function tryLoadByAnalysisId(initId, fallback) {
        if (!initId || !client) { fallback(); return; }
        client.from('wbs_gen_analyses').select('id, project_id').eq('id', Number(initId)).maybeSingle()
          .then(({ data }) => {
            if (!data || !data.project_id) { fallback(); return; }
            return client.from('wbs_gen_projects').select('*').eq('id', data.project_id).single()
              .then(({ data: proj, error }) => {
                if (error || !proj) { fallback(); return; }
                afterProjectLoaded(proj, initId);
              });
          }).catch(() => fallback());
      }

      // Supabase에서 첫 번째 프로젝트를 자동 로드 (프로젝트 미선택 브라우저용)
      function tryAutoLoadFirstProject(initId) {
        if (!client) { goToStart(); return; }
        // 접속 실패는 "프로젝트 없음"과 구분해 알림 — 빈 화면만 보이지 않게(IR-16)
        const notifyFail = msg => showToast('클라우드(Supabase)에 접속하지 못했습니다. 네트워크 또는 연결 설정을 확인하세요. (' + msg + ')', 'err');
        // 자동 선택에서도 비활성 프로젝트가 노출되지 않도록 활성 프로젝트만 대상으로 함(2단계)
        client.from('wbs_gen_projects').select('*').eq('is_active', true).order('id').limit(1)
          .then(({ data, error }) => {
            if (error) { notifyFail(error.message); goToStart(); return; }
            if (!data || data.length === 0) { goToStart(); return; }
            afterProjectLoaded(data[0], initId);
          }).catch(e => { notifyFail(e.message); goToStart(); });
      }

      // 숫자가 아닌 ?id=(abc, <script> 등)는 조회하지 않음 — NaN으로 조회하면 Supabase 400 오류(DF-014)
      const rawInitId = new URLSearchParams(window.location.search).get('id');
      const initId = /^\d+$/.test(rawInitId || '') ? rawInitId : null;
      const savedProjId = localStorage.getItem(GEN_PROJECT_KEY);
      // 새 공유 주소(?project=&item=#메뉴) — 요구사항 명세서·주간보고서·회의록 공통. 기존 ?id= 체계보다 우선(03 설계서 6장)
      const rawLinkProjectId = new URLSearchParams(window.location.search).get('project');
      const linkProjectId = /^\d+$/.test(rawLinkProjectId || '') ? Number(rawLinkProjectId) : null;

      function tryLoadByShareLink(fallback) {
        if (!linkProjectId || !client) { fallback(); return; }
        client.from('wbs_gen_projects').select('*').eq('id', linkProjectId).maybeSingle()
          .then(({ data: proj }) => {
            if (!proj) { showToast('해당 자료를 찾을 수 없습니다.', 'err'); fallback(); return; }
            afterProjectLoaded(proj, null);   // WBS 분석 id는 이 링크와 무관하므로 전달하지 않음
          }).catch(() => fallback());
      }

      // 마지막으로 선택한 프로젝트(localStorage)를 열고, 없으면 첫 프로젝트 자동 로드
      function loadSavedProject() {
        if (!savedProjId) { tryAutoLoadFirstProject(initId); return; }
        const load = client
          ? client.from('wbs_gen_projects').select('*').eq('id', Number(savedProjId)).maybeSingle()
              .then(({ data, error }) => {
                if (data) return data;
                // 프로젝트가 실제로 없을 때(0건, PGRST116)만 저장값을 지우고, 접속 오류면 다음 접속을 위해 유지(DF-019)
                const err = new Error('not found');
                err.notFound = !error || error.code === 'PGRST116';
                throw err;
              })
          : Promise.reject(new Error('no client'));

        load.then(proj => afterProjectLoaded(proj, initId))
          .catch(e => {
            if (e && e.notFound) localStorage.removeItem(GEN_PROJECT_KEY);
            tryAutoLoadFirstProject(initId);
          });
      }

      // 공유 링크가 있으면 그 결과의 프로젝트를 먼저 엶 — 마지막 선택 프로젝트가 달라도 공유 링크가 그 프로젝트로 열리게(DF-033)
      // 우선순위: ?project=(신규 공유 주소) → ?id=(기존 분석 결과 주소) → 마지막 선택 프로젝트 → 첫 프로젝트
      const fallbackChain = () => { if (initId) tryLoadByAnalysisId(initId, loadSavedProject); else loadSavedProject(); };
      if (linkProjectId) tryLoadByShareLink(fallbackChain);
      else fallbackChain();
    }).catch(() => {
      goToStart();
    });

    initPageTools();
    updateAdminVisibility();
