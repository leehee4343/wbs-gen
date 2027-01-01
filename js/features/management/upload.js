// COR-003 6단계: WBS 업데이트 화면의 상태·업무 이벤트·렌더 구현. 서비스·공통 작업 포트를 주입합니다.
import { createFeatureLifetime, waitForFeatureTask } from '../../core/feature-lifetime.js';
import { createFeatureDom, bindFeatureEvents } from '../../ui/feature-dom.js';
export function createUploadScreen({ browserDocument, window, state, services, domain, ui, actions }) {
  const roots = ["p-upload", "wbsUploadOverlay", "sbPanel"] .map(id => browserDocument.getElementById(id));
  const document = createFeatureDom({ document: browserDocument, roots, sharedIds: ["fileSelect"] });
  const lifetime = createFeatureLifetime({ state, scope: 'management-upload', timers: window });
  const WbsState = state, WbsServices = services, WbsDomain = domain, WbsRuntime = ui;
  const location = window.location;
  const _uploadSession = [];   // 아직 DB에 없는 건만 화면에 남김(저장되면 DB 행으로 대체)
  let uploadHistoryRenderVersion = 0;
  let _uploadReturnFocus = null, _supabaseReturnFocus = null;
  let _uploadDialogVersion = 0, _supabaseDialogVersion = 0;
  const setModalOpen = (...args) => actions.setModalOpen(...args);
  const blockIfInactive = (...args) => actions.blockIfInactive(...args);
  const calcActualRate = (...args) => actions.calcActualRate(...args);
  const calcPlanRate = (...args) => actions.calcPlanRate(...args);
  const confirmDialog = (...args) => actions.confirmDialog(...args);
  const esc = (...args) => actions.esc(...args);
  const fmt = (...args) => actions.fmt(...args);
  const fmtDot = (...args) => actions.fmtDot(...args);
  const genDbDelete = (...args) => actions.genDbDelete(...args);
  const getCombinedHistoryList = (...args) => actions.getCombinedHistoryList(...args);
  const getSupabaseClient = (...args) => actions.getSupabaseClient(...args);
  const getSupabaseConfig = (...args) => actions.getSupabaseConfig(...args);
  const initFilters = (...args) => actions.initFilters(...args);
  const listSlice = (...args) => actions.listSlice(...args);
  const parseDate = (...args) => actions.parseDate(...args);
  const parseWbsWorkbook = (...args) => actions.parseWbsWorkbook(...args);
  const populateFileSelect = (...args) => actions.populateFileSelect(...args);
  const renderAll = (...args) => actions.renderAll(...args);
  const renderHistoryPage = (...args) => actions.renderHistoryPage(...args);
  const renderListControls = (...args) => actions.renderListControls(...args);
  const showToast = (...args) => actions.showToast(...args);
  const startOfDay = (...args) => actions.startOfDay(...args);
  const taskStatus = (...args) => actions.taskStatus(...args);
  const updateHistoryCount = (...args) => actions.updateHistoryCount(...args);
  const updateUrlParam = (...args) => actions.updateUrlParam(...args);
  function toggleSettingsPanel(panelId) {
    if (panelId !== 'sbPanel') return;
    if (document.getElementById('sbPanel').classList.contains('open')) closeSupabaseDialog();
    else openSupabaseDialog();
  }
  // UI-18: 파일 입력·최종 저장과 연동 설정은 각각 별도 레이어로 제공한다.
  function openUploadDialog() {
    const overlay = document.getElementById('wbsUploadOverlay');
    if (!overlay.classList.contains('open')) _uploadReturnFocus = browserDocument.activeElement;
    _uploadDialogVersion++;
    document.getElementById('btnSaveFinal').hidden = !document.getElementById('saveBar').classList.contains('visible');
    setModalOpen(overlay, true);
    document.getElementById('uploadZone').focus();
  }
  function closeUploadDialog() {
    _uploadDialogVersion++;
    lifetime.begin('file');
    readers.forEach(reader => { if (reader.readyState === 1) reader.abort(); }); readers.clear();
    const overlay = document.getElementById('wbsUploadOverlay'), restore = overlay.classList.contains('open');
    setModalOpen(overlay, false);
    if (restore && _uploadReturnFocus?.isConnected && _uploadReturnFocus.getClientRects().length) _uploadReturnFocus.focus();
    _uploadReturnFocus = null;
  }
  function openSupabaseDialog() {
    const overlay = document.getElementById('sbPanel');
    if (!overlay.classList.contains('open')) _supabaseReturnFocus = browserDocument.activeElement;
    _supabaseDialogVersion++;
    updateSupabaseStatus();
    setModalOpen(overlay, true);
    document.getElementById('sbUrl').focus();
  }
  function closeSupabaseDialog() {
    _supabaseDialogVersion++;
    const overlay = document.getElementById('sbPanel'), restore = overlay.classList.contains('open');
    setModalOpen(overlay, false);
    if (restore && _supabaseReturnFocus?.isConnected && _supabaseReturnFocus.getClientRects().length) _supabaseReturnFocus.focus();
    _supabaseReturnFocus = null;
  }
  const readers = new Set();
  function leave() { closeUploadDialog(); closeSupabaseDialog(); lifetime.leave(); uploadHistoryRenderVersion++; readers.forEach(reader => { if (reader.readyState === 1) reader.abort(); }); readers.clear(); }

function addUploadHistory(filename, count, ok) {
  _uploadSession.unshift({ fileName: filename, count, ok, at: Date.now(), projectId: state.getSnapshot().project?.id ?? null });
  renderUploadHistory();
}

function fmtDateTime(value) { return WbsDomain.date.fmtDateTime(value); }

function uploadHistoryRow(time, fileName, count, badge, action = '-') {
  return `<tr><td>${time}</td><td>${esc(fileName)}</td><td>${count}</td><td>${badge}</td><td>${action}</td></tr>`;
}

function renderUploadHistory() {
  const token = lifetime.begin('list');
  const request = WbsState.beginRequest('upload-history');
  const version = ++uploadHistoryRenderVersion;
  const tbody = document.getElementById('uploadHistoryBody');
  getCombinedHistoryList().then(all => {
    if (!lifetime.isCurrent(token) || !WbsState.isCurrent(request)) return;
    if (version !== uploadHistoryRenderVersion) return;
    const projectId = state.getSnapshot().project?.id ?? null;
    const isSaved = e => all.some(r => r.fileName === e.fileName && new Date(r.savedAt).getTime() >= e.at);
    const sessionRows = _uploadSession
      .filter(e => e.projectId === projectId && !(e.ok && isSaved(e)))
      .map(e => uploadHistoryRow(fmtDateTime(e.at), e.fileName, e.count,
        e.ok ? '<span class="badge-warning">저장 전</span>' : '<span class="badge-danger">실패</span>'));
    const savedRows = [...all]
      .sort((a, b) => (b.wbsDate || '').localeCompare(a.wbsDate || '') || (b.savedAt || '').localeCompare(a.savedAt || ''))
      .map(r => uploadHistoryRow(fmtDateTime(r.savedAt), r.fileName, r.summary?.total ?? '-', '<span class="badge-success">저장 완료</span>',
        `<button type="button" class="btn btn-delete btn-row" data-management-action="deleteAnalysis" data-management-args="[${r.id}]">삭제</button>`));
    const rows = sessionRows.concat(savedRows);
    const draw = () => {
      renderListControls('uploads', tbody.closest('.table-wrap'), rows.length, draw);
      tbody.innerHTML = rows.length ? listSlice('uploads', rows).join('') : '<tr><td colspan="5" class="table-empty">업로드한 이력이 없습니다.</td></tr>';
    };
    draw();
  }).catch(err => {
    if (!lifetime.isCurrent(token) || !WbsState.isCurrent(request) || version !== uploadHistoryRenderVersion) return;
    tbody.innerHTML = '<tr><td colspan="5" class="table-empty">DB에서 업로드 이력을 조회하지 못했습니다. 연결 상태를 확인하고 다시 조회하세요.</td></tr>';
    showToast('업로드 목록 조회 오류: ' + err.message, 'err');
  });
}

function handleFile(file) {
  const token = lifetime.begin('file');
  const request = WbsState.beginRequest('analysis-input');
  const statusEl = document.getElementById('uploadStatus');
  statusEl.className = 'upload-status show';
  statusEl.textContent = `"${file.name}" 분석 중...`;

  const reader = new window.FileReader();
  readers.add(reader);
  reader.onloadend = () => readers.delete(reader);
  reader.onload = function (e) {
    if (!lifetime.isCurrent(token) || !WbsState.isCurrent(request)) return;
    try {
      const buffer = e.target.result;
      const data = new Uint8Array(buffer);
      const workbook = window.XLSX.read(data, { type: 'array', cellDates: true });
      const { tasks: parsed, todayStr } = parseWbsWorkbook(workbook);
      if (parsed.length === 0) {
        throw new Error('인식된 TASK가 없습니다. "WBS(계획)" 시트 구조를 확인해주세요.');
      }
      // 파일명 앞 8자리(YYYYMMDD)를 기준일로 우선 사용, 없으면 엑셀 Today 셀, 그것도 없으면 시스템 날짜
      const fileNameMatch = file.name.match(/^(\d{4})(\d{2})(\d{2})/);
      const fileDateStr = fileNameMatch ? `${fileNameMatch[1]}-${fileNameMatch[2]}-${fileNameMatch[3]}` : null;
      const resolvedDate = fileDateStr || todayStr;
      WbsState.setAnalysis({ tasks: parsed, sourceName: file.name, fileBuffer: buffer,
        baseline: resolvedDate ? startOfDay(parseDate(resolvedDate)) : state.getSnapshot().baseline, analysisId: null });
      initFilters();
      renderAll();
      const dateNote = fileDateStr ? ` · 기준일 ${fmtDot(fileDateStr)} (파일명)` : (todayStr ? ` · 기준일 ${fmtDot(todayStr)} (엑셀 Today 셀)` : '');
      statusEl.className = 'upload-status show ok';
      statusEl.textContent = `"${file.name}" 적용 완료 — TASK ${parsed.length}건 인식${dateNote}`;
      addUploadHistory(file.name, parsed.length, true);
      showSaveBar(file.name, fmt(state.getSnapshot().baseline), parsed.length);
      document.getElementById('fileSelect').value = '';   // 새 업로드는 아직 저장 전이므로 이전 선택 기준일을 남기지 않음(DF-032)
    } catch (err) {
      statusEl.className = 'upload-status show err';
      statusEl.textContent = `파일을 분석하지 못했습니다: ${err.message}`;
      addUploadHistory(file.name, 0, false);
    }
  };
  reader.onerror = function () {
    if (!lifetime.isCurrent(token) || !WbsState.isCurrent(request)) return;
    statusEl.className = 'upload-status show err';
    statusEl.textContent = '파일을 읽는 중 오류가 발생했습니다.';
    addUploadHistory(file.name, 0, false);
  };
  reader.readAsArrayBuffer(file);
}

function showSaveBar(fileName, wbsDate, taskCount) {
  const bar = document.getElementById('saveBar');
  document.getElementById('saveBarTitle').textContent = `"${fileName}" — ${taskCount}건 인식, 기준일 ${fmtDot(wbsDate)}`;
  document.getElementById('saveBarSub').textContent = '분석 결과를 확인한 후 최종 저장하면 조회 메뉴에서 다시 불러올 수 있습니다.';
  bar.classList.add('visible');
  document.getElementById('btnSaveFinal').hidden = false;
}

async function saveCurrentAnalysis() {
  if (!state.getSnapshot().fileBuffer) {
    showToast('먼저 WBS 파일을 업로드하세요.', 'err'); return;
  }
  if (!state.getSnapshot().project) {
    showToast('프로젝트를 선택해야 클라우드에 저장됩니다. (관리자 로그인 필요)', 'err'); return;
  }
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 WBS를 저장할 수 없습니다.')) return;
  const planRate = calcPlanRate();
  const actualRate = calcActualRate();
  const record = {
    savedAt: new Date().toISOString(),
    wbsDate: fmt(state.getSnapshot().baseline),
    fileName: state.getSnapshot().sourceName,
    fileData: state.getSnapshot().fileBuffer.slice(0),
    tasks: JSON.parse(JSON.stringify(state.getSnapshot().tasks)),
    summary: {
      total: state.getSnapshot().tasks.length,
      done: state.getSnapshot().tasks.filter(t => taskStatus(t) === 'done').length,
      delay: state.getSnapshot().tasks.filter(t => taskStatus(t) === 'delay').length,
      inProgress: state.getSnapshot().tasks.filter(t => taskStatus(t) === 'progress').length,
      upcoming: state.getSnapshot().tasks.filter(t => taskStatus(t) === 'upcoming').length,
      planRate: +planRate.toFixed(1),
      actualRate: +actualRate.toFixed(1)
    }
  };

  const dialogVersion = _uploadDialogVersion;
  const projectId = state.getSnapshot().project.id;
  const request = WbsState.beginRequest('analysis-save', { analysis: true, auth: true });
  try {
    // DF-048: DB 연결·조회·저장 실패 시 입력을 유지하고 로컬 저장으로 대체하지 않습니다.
    const all = await WbsServices.analyses.getCombinedHistoryList(projectId);
    if (!WbsState.isCurrent(request)) return;
    const existing = all.find(r => r.fileName === record.fileName);
    if (existing && !(await confirmDialog(`같은 파일이 이미 등록되어 있습니다.\n업데이트 됩니다. 계속 진행하시겠습니까?`, { title: '업데이트 확인', okLabel: '업데이트' }))) return;
    if (!WbsState.isCurrent(request)) return;
    showToast('DB에 저장하는 중...', 'info');
    const result = await WbsServices.analyses.saveFinal(record, projectId, existing ? existing.id : null);
    if (!WbsState.isCurrent(request)) return;
    showToast('DB에 저장되었습니다.', 'ok');
    updateHistoryCount(); populateFileSelect(result.id); renderHistoryPage();
    updateUrlParam(result.id);
    if (dialogVersion === _uploadDialogVersion) closeUploadDialog();
  } catch (err) {
    if (WbsState.isCurrent(request)) showToast('저장 오류: ' + err.message, 'err');
  }
}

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
    const fromBrowser = WbsServices.supabase.usesBrowserConfig();
    badge.textContent = fromBrowser ? '연동 됨 — 브라우저 설정' : '연동 됨 — 배포 설정';
    badge.className = 'ejs-status-badge ok';
  } else {
    badge.textContent = '연동 안 됨';
    badge.className = 'ejs-status-badge warn';
  }
}

function initSupabaseEvents(signal) {
  if (!signal) return;
  const btnSave = document.getElementById('btnSbSave');
  const btnClear = document.getElementById('btnSbClear');
  
  if (btnSave) {
    btnSave.addEventListener('click', () => {
      const token = lifetime.begin('connection');
      const dialogVersion = _supabaseDialogVersion;
      const url = document.getElementById('sbUrl').value.trim();
      const key = document.getElementById('sbKey').value.trim();
      
      if (!url || !key) {
        showToast('API URL과 Anon Key를 모두 입력하세요.', 'err');
        return;
      }
      
      WbsServices.supabase.saveBrowserConfig(url, key);
      services.supabase.setCachedClient(null);
      
      const testClient = getSupabaseClient();
      if (testClient) {
        // 확인하는 동안 진행 상태를 보이고, 응답이 없으면 10초에 끊음(IR-16)
        btnSave.disabled = true; btnSave.textContent = '연결 확인 중…';
        showToast('Supabase 연결을 확인하는 중...', 'info');
        waitForFeatureTask(Promise.resolve().then(() => WbsServices.supabase.testConnection(testClient)), { signal, timers: window })
          .finally(() => { btnSave.disabled = false; btnSave.textContent = '저장'; })
          .then(({ error }) => {
          if (!lifetime.isCurrent(token)) return;
          if (error) {
            showToast('연동 실패: ' + error.message, 'err');
            WbsServices.supabase.clearBrowserConfig();
            services.supabase.setCachedClient(null);
            updateSupabaseStatus();
          } else {
            showToast('Supabase 클라우드 연동 성공!', 'ok');
            updateSupabaseStatus();
            updateHistoryCount();
            populateFileSelect();
            renderHistoryPage();
            if (dialogVersion === _supabaseDialogVersion) closeSupabaseDialog();
          }
        }).catch(err => {
          if (!lifetime.isCurrent(token)) return;
          showToast('연동 실패: ' + err.message, 'err');
          WbsServices.supabase.clearBrowserConfig();
          services.supabase.setCachedClient(null);
          updateSupabaseStatus();
        });
      } else {
        showToast('Supabase 클라이언트 생성 실패.', 'err');
        updateSupabaseStatus();
      }
    }, { signal });
  }
  
  if (btnClear) {
    btnClear.addEventListener('click', async () => {
      if (!(await confirmDialog('Supabase 클라우드 설정을 초기화하시겠습니까? (로컬 IndexedDB 데이터는 보존됩니다)', { title: '설정 초기화', okLabel: '초기화' }))) return;
      WbsServices.supabase.clearBrowserConfig();
      services.supabase.setCachedClient(null);
      document.getElementById('sbUrl').value = '';
      document.getElementById('sbKey').value = '';
      showToast('클라우드 연동이 초기화되었습니다.', '');
      updateSupabaseStatus();
      updateHistoryCount();
      populateFileSelect();
      renderHistoryPage();
    }, { signal });
  }
}

async function deleteAnalysis(id) {
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 저장 결과를 삭제할 수 없습니다.')) return;
  const all = await getCombinedHistoryList().catch(err => { showToast('업로드 목록 조회 오류: ' + err.message, 'err'); return null; });
  if (!all) return;
  const r = all.find(x => x.id === id);
  const label = r ? `"${r.fileName}" (기준일 ${fmtDot(r.wbsDate)})` : `ID ${id}번 결과`;
  if (!(await confirmDialog(`${label}의 저장 결과를 삭제하면 복구할 수 없습니다. 삭제하시겠습니까?`, { title: '업로드 파일 삭제', okLabel: '삭제', okClass: 'btn-delete' }))) return;
  WbsRuntime.auth.reconfirm(() => doDeleteAnalysis(id, r ? r.fileName : ''), '업로드 파일을 삭제하려면 비밀번호를 한 번 더 입력해 주세요.');
}

function doDeleteAnalysis(id, fileName) {
  const client = getSupabaseClient();
  if (!client) { showToast('DB 연결이 필요합니다. 연결 설정과 네트워크를 확인한 뒤 다시 시도하세요.', 'err'); return; }
  const doDelete = () => {
    genDbDelete(id).catch(() => {});
    // 지금 주소의 ?id=가 삭제한 결과면 주소에서 지움 — 새로고침 때 없는 결과로 접속하지 않게(IR-14)
    if (new URLSearchParams(window.location.search).get('id') === String(id)) updateUrlParam(null);
    showToast('삭제되었습니다.', '');
    // 화면에 열려 있던 파일을 지웠으면 다시 불러와 남은 최신 결과로 교체(현재 화면 주소는 유지)
    if (fileName && fileName === state.getSnapshot().sourceName) { window.setTimeout(() => location.reload(), 800); return; }
    updateHistoryCount();
    populateFileSelect();
    renderHistoryPage();
  };
  if (client) {
    showToast('클라우드에서 삭제 중...', 'info');
    WbsServices.analyses.remove(id)
      .then(({ error }) => { if (error) throw error; doDelete(); })
      .catch(err => showToast('클라우드 삭제 오류: ' + err.message, 'err'));
  }
}

  const handlers = { addUploadHistory, fmtDateTime, uploadHistoryRow, renderUploadHistory, handleFile, showSaveBar, saveCurrentAnalysis, updateSupabaseStatus, initSupabaseEvents, deleteAnalysis, doDeleteAnalysis, toggleSettingsPanel, openUploadDialog, closeUploadDialog, openSupabaseDialog, closeSupabaseDialog };
  function bind({ signal }) { bindFeatureEvents({ roots, handlers, signal });
    initSupabaseEvents(signal);
    const zone = document.getElementById('uploadZone'), input = document.getElementById('fileInput');
    zone.addEventListener('click', () => input.click(), { signal });
    zone.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } }, { signal });
    input.addEventListener('change', event => { if (event.target.files?.[0]) handleFile(event.target.files[0]); event.target.value = ''; }, { signal });
    for (const type of ['dragenter','dragover']) zone.addEventListener(type, event => { event.preventDefault(); zone.classList.add('dragover'); }, { signal });
    for (const type of ['dragleave','drop']) zone.addEventListener(type, event => { event.preventDefault(); zone.classList.remove('dragover'); }, { signal });
    zone.addEventListener('drop', event => { if (event.dataTransfer?.files?.[0]) handleFile(event.dataTransfer.files[0]); }, { signal });
    document.getElementById('btnSaveFinal').addEventListener('click', saveCurrentAnalysis, { signal });
 }
  return { ...handlers, bind, leave };
}
