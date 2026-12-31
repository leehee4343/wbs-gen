// COR-003 6단계: 메일 화면의 상태·업무 이벤트·렌더 구현. 서비스·공통 작업 포트를 주입합니다.
import { createFeatureLifetime } from '../../core/feature-lifetime.js';
import { createFeatureDom, bindFeatureEvents, toggleFeaturePanel } from '../../ui/feature-dom.js';
export function createMailScreen({ browserDocument, window, state, services, domain, ui, actions }) {
  const roots = ["p-mail", "mailBaselineOverlay", "mailPreviewOverlay"] .map(id => browserDocument.getElementById(id));
  const document = createFeatureDom({ document: browserDocument, roots, sharedIds: [] });
  const lifetime = createFeatureLifetime({ state, scope: 'management-mail', timers: window });
  const WbsState = state, WbsServices = services, WbsDomain = domain, WbsRuntime = ui;
  const location = window.location;
  const _mailTo = new Set();
  const _mailCc = new Set();
  let mailEditor = null;
  let _mailBaselineEntries = [];
  const blockIfInactive = (...args) => actions.blockIfInactive(...args);
  const buildNextWeekText = (...args) => actions.buildNextWeekText(...args);
  const confirmDialog = (...args) => actions.confirmDialog(...args);
  const esc = (...args) => actions.esc(...args);
  const fmt = (...args) => actions.fmt(...args);
  const fmtDot = (...args) => actions.fmtDot(...args);
  const getCombinedHistoryList = (...args) => actions.getCombinedHistoryList(...args);
  const listSlice = (...args) => actions.listSlice(...args);
  const mdbGetAll = (...args) => actions.mdbGetAll(...args);
  const navigateTo = (...args) => actions.navigateTo(...args);
  const parseDate = (...args) => actions.parseDate(...args);
  const renderListControls = (...args) => actions.renderListControls(...args);
  const resetListPage = (...args) => actions.resetListPage(...args);
  const setModalOpen = (...args) => actions.setModalOpen(...args);
  const showToast = (...args) => actions.showToast(...args);
  const startOfDay = (...args) => actions.startOfDay(...args);
  function leave() { lifetime.leave(); closeMailBaselineModal(); closeMailPreviewModal(); if (mailEditor) { mailEditor.blur(); mailEditor.enable(false); } }
  function resume() { if (mailEditor) mailEditor.enable(true); }

function ensureMailEditor() {
  if (mailEditor) return mailEditor;
  const editorEl = document.getElementById('mailBody');
  if (!editorEl || !window.Quill) return null;
  mailEditor = new window.Quill(editorEl, {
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

function openMailBaselineModal() {
  const token = lifetime.begin('baseline');
  getCombinedHistoryList().then(all => {
    if (!lifetime.isCurrent(token)) return;
    // 업로드된 파일 1개당 1개의 기준일만 표시 (fileName 기준 최신 저장본)
    const byFile = new Map();
    [...all]
      .sort((a, b) => (a.savedAt || '').localeCompare(b.savedAt || ''))
      .forEach(r => byFile.set(r.fileName, r));
    const records = [...byFile.values()]
      .sort((a, b) => b.wbsDate.localeCompare(a.wbsDate) || (b.savedAt || '').localeCompare(a.savedAt || ''));
    // 최종 저장 전인 현재 분석도 메일에 쓸 수 있게 맨 위에 표시
    if (state.getSnapshot().sourceName && state.getSnapshot().tasks.length && !byFile.has(state.getSnapshot().sourceName)) {
      records.unshift({ id: 'current', wbsDate: fmt(state.getSnapshot().baseline), fileName: state.getSnapshot().sourceName, summary: { total: state.getSnapshot().tasks.length }, unsaved: true });
    }
    _mailBaselineEntries = records;
    resetListPage('mailBaseline');
    renderMailBaselineList();
    setModalOpen(document.getElementById('mailBaselineOverlay'), true);
  }).catch(err => showToast('기준일 목록 조회 오류: ' + err.message, 'err'));
}

function closeMailBaselineModal() {
  lifetime.begin('baseline');
  lifetime.begin('body');
  setModalOpen(document.getElementById('mailBaselineOverlay'), false);
}

function renderMailBaselineList() {
  const tbody = document.getElementById('mailBaselineBody');
  renderListControls('mailBaseline', tbody.closest('.table-wrap'), _mailBaselineEntries.length, renderMailBaselineList);
  const rows = listSlice('mailBaseline', _mailBaselineEntries);
  tbody.innerHTML = rows.length
    ? rows.map(r => `<tr>
        <td class="cell-nowrap">${fmtDot(r.wbsDate)}${r.unsaved ? ' <span class="badge-warning">저장 전</span>' : ''}</td>
        <td>${esc(r.fileName)}</td>
        <td>${r.summary?.total ?? '-'}</td>
        <td><button type="button" class="btn btn-secondary btn-row" data-management-action="fillMailBodyFromBaseline" data-management-value="${esc(r.id)}">선택</button></td>
      </tr>`).join('')
    : '<tr><td colspan="4" class="table-empty">저장된 분석 결과가 없습니다.</td></tr>';
}

function fetchFullRecord(id) { return WbsServices.analyses.fetchFullRecord(id); }

function setMailBodyWithNotice(editor, bodyText, analysisId, toastMsg) {
  const dashboardUrl = analysisId
    ? `https://leehee4343.github.io/wbs-gen/?id=${encodeURIComponent(analysisId)}#dashboard`
    : '저장 후 공유 링크를 확인해 주세요.';
  const ops = [
    { insert: `안녕하세요. ${actions.mailDefaults().owner.name} ${actions.mailDefaults().owner.title}입니다.\n금주 한 일과 차주 할일, 그리고 지연 업무에 대해서 안내드립니다.\n\n` },
    { insert: '매주 금요일 진행 현황과 차주 일정을 공유드립니다.', attributes: { bold: true } },
    { insert: `\n각 파트(PM/기획, 개발, UI/UX)는 아래 일정을 확인한 후 차주 수요일까지 주간보고 내용을 메일(${actions.mailDefaults().owner.email})로 제출해 주시기 바랍니다.\n\n` },
    { insert: `메일 주소 : ${actions.mailDefaults().owner.name} ${actions.mailDefaults().owner.email}`, attributes: { bold: true } },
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
  document.getElementById('mailSubject').value = actions.mailDefaults().subject;
  closeMailBaselineModal();
  showToast(toastMsg, 'ok');
}

function fillMailBodyFromBaseline(value) {
  const token = lifetime.begin('body');
  const editor = ensureMailEditor();
  if (!editor) { showToast('본문 에디터를 불러오지 못했습니다. 네트워크 연결을 확인하세요.', 'err'); return; }
  if (value === 'current') {
    // includeEmpty=true: 업무가 없어도 [금주 한 일]/[차주 할 일]/[지연 업무] 3구역을 항상 채워 메일 표 변환이 되게 함(화면 날짜 규칙 YYYY.MM.DD, DF-030)
    const text = buildNextWeekText(state.getSnapshot().tasks, state.getSnapshot().baseline, state.getSnapshot().sourceName, true);
    setMailBodyWithNotice(editor, text, null, `기준일 ${fmtDot(state.getSnapshot().baseline)}의 업무 텍스트를 본문에 넣었습니다.`);
    return;
  }
  fetchFullRecord(Number(value)).then(record => {
    if (!lifetime.isCurrent(token)) return;
    if (!record) { showToast('선택한 분석 결과를 찾을 수 없습니다.', 'err'); return; }
    const baseline = startOfDay(parseDate(record.wbsDate));
    const text = buildNextWeekText(record.tasks, baseline, record.fileName, true);
    // 브라우저에만 저장된 결과는 공유 링크를 만들지 않음(IR-14와 같은 규칙) — 대시보드 링크도 넣지 않음
    setMailBodyWithNotice(editor, text, record.localOnly ? null : record.id, `기준일 ${fmtDot(record.wbsDate)}의 업무 텍스트를 본문에 넣었습니다.`);
  }).catch(err => showToast('분석 결과 불러오기 오류: ' + err.message, 'err'));
}

function renderMailPage() {
  const token = lifetime.begin('members');
  ensureMailEditor();
  renderEjsStatus();
  const subjectEl = document.getElementById('mailSubject');
  if (subjectEl && !subjectEl.value) {
    subjectEl.value = actions.mailDefaults().subject;
  }
  mdbGetAll().then(members => {
    if (!lifetime.isCurrent(token)) return;
    _mailTo.clear();
    _mailCc.clear();
    const toWrap = document.getElementById('mailToChips');
    const ccWrap = document.getElementById('mailCcChips');
    if (!toWrap || !ccWrap) return;

    // 보내는 사람은 renderEjsStatus가 실제 전송값(발신 표시명·회신 이메일)으로 표시 — 구성원 이메일로 덮어쓰지 않음(IR-09)

    if (members.length === 0) {
      // href가 있어야 Tab으로 이동·Enter로 실행 가능(IR-13)
      const msg = `<span class="mail-chip-empty">등록된 구성원이 없습니다. <a href="#p-members" data-management-action="navigateTo" data-management-args="[&quot;p-members&quot;]">구성원 관리</a>에서 먼저 추가하세요.</span>`;
      toWrap.innerHTML = msg;
      ccWrap.innerHTML = msg;
      return;
    }

    const chipHtml = (m, area) =>
      `<button type="button" class="mail-chip" id="${area}-${m.id}" aria-pressed="false" data-management-action="toggleMailChip" data-management-args="[${m.id},&quot;${area}&quot;]">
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

function getEjsConfig() { return WbsServices.email.getEjsConfig(); }

function isEjsConfigured() { return WbsServices.email.isEjsConfigured(); }

function isValidEmail(value) { return WbsDomain.validation.isValidEmail(value); }

function saveEjsConfig() {
  const pub = document.getElementById('ejsPublicKey').value.trim();
  const svc = document.getElementById('ejsServiceId').value.trim();
  const tpl = document.getElementById('ejsTemplateId').value.trim();
  const fromName = document.getElementById('ejsFromName').value.trim();
  const replyTo = document.getElementById('ejsReplyTo').value.trim();
  if (!pub || !svc || !tpl) { showToast('Public Key, Service ID, Template ID를 모두 입력하세요.', 'err'); return; }
  if (replyTo && !isValidEmail(replyTo)) { showToast('회신 이메일 형식을 확인하세요.', 'err'); document.getElementById('ejsReplyTo').focus(); return; }
  WbsServices.email.saveBrowserConfig({ publicKey: pub, serviceId: svc, templateId: tpl, fromName, replyTo });
  renderEjsStatus();
  document.getElementById('ejsPanel').classList.remove('open');
  document.querySelector('#ejsPanel .ejs-panel-hd').setAttribute('aria-expanded', 'false');
  showToast('EmailJS 설정이 저장되었습니다.', 'ok');
}

async function clearEjsConfig() {
  if (!(await confirmDialog('EmailJS 설정을 초기화하시겠습니까?', { title: '설정 초기화', okLabel: '초기화' }))) return;
  WbsServices.email.clearBrowserConfig();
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

function toggleSettingsPanel(panelId) { toggleFeaturePanel(document.getElementById(panelId)); }

function sendMail() {
  const token = lifetime.begin('send');
  if (blockIfInactive('비활성 프로젝트는 읽기 전용이라 메일을 보낼 수 없습니다.')) return;
  if (_mailTo.size === 0) { showToast('받는 사람을 선택하세요.', 'err'); return; }
  const subject = document.getElementById('mailSubject').value.trim();
  const body = getMailBody();
  if (!subject) { showToast('제목을 입력하세요.', 'err'); document.getElementById('mailSubject').focus(); return; }
  if (!body.text) { showToast('내용을 입력하세요.', 'err'); focusMailEditor(); return; }

  mdbGetAll().then(members => {
    if (!lifetime.isCurrent(token)) return;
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

function emailjsPayloadExceedsLimit(payload) { return WbsDomain.report.emailjsPayloadExceedsLimit(payload); }

function sendViaEmailJS(toEmails, ccEmails, subject, body, bodyHtml) {
  const token = lifetime.begin('delivery');
  const cfg = getEjsConfig();
  if (!WbsServices.email.hasSdk()) {
    showToast('EmailJS 라이브러리를 불러오지 못했습니다. 네트워크 연결을 확인하세요.', 'err');
    return;
  }
  const payload = WbsServices.email.buildPayload(toEmails, ccEmails, subject, body, bodyHtml, cfg);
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
  WbsServices.email.send(cfg, payload).then(() => {
    if (!lifetime.isCurrent(token)) return;
    showToast('메일이 성공적으로 발송되었습니다.', 'ok');
    resetMailForm();
  }).catch(err => {
    if (!lifetime.isCurrent(token)) return;
    showToast('발송 실패: ' + getEmailJsErrorMessage(err), 'err');
  }).finally(() => {
    btn.disabled = false;
    btn.innerHTML = origHTML;
  });
}

function getEmailJsErrorMessage(err) { return WbsServices.email.getEmailJsErrorMessage(err); }

function sendViaMailto(toEmails, ccEmails, subject, body) {
  const a = document.createElement('a');
  a.href = WbsServices.email.buildMailto(toEmails, ccEmails, subject, body);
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
  document.getElementById('mailSubject').value = actions.mailDefaults().subject;   // 제목은 고정 문구이므로 비우지 않고 다시 채움(DF-026)
  const editor = ensureMailEditor();
  if (editor) editor.setText('');
}

  const handlers = { ensureMailEditor, renderWeeklyMailHtml, previewMailBody, closeMailPreviewModal, getMailBody, focusMailEditor, openMailBaselineModal, closeMailBaselineModal, renderMailBaselineList, fetchFullRecord, setMailBodyWithNotice, fillMailBodyFromBaseline, renderMailPage, toggleMailChip, getEjsConfig, isEjsConfigured, isValidEmail, saveEjsConfig, clearEjsConfig, renderEjsStatus, toggleSettingsPanel, sendMail, emailjsPayloadExceedsLimit, sendViaEmailJS, getEmailJsErrorMessage, sendViaMailto, resetMailForm, navigateTo };
  function bind({ signal }) { bindFeatureEvents({ roots: [roots[0]], handlers, signal }); resume(); }
  return { ...handlers, bind, leave, resume };
}
