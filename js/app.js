    // COR-003: 모듈 업무 로직과 기존 화면의 임시 연결부. 8단계에서 전역 어댑터를 제거합니다.
    let _wbsParser = null;
    function getWbsParser() {
      return _wbsParser || (_wbsParser = WbsDomain.wbsParser.createWbsParser({
        decodeRange: XLSX.utils.decode_range, sheetToJson: XLSX.utils.sheet_to_json
      }));
    }

    /* ===================== 프로젝트 전역 상태 ===================== */
    _currentProject = null; // { id, name, description, start_date, end_date }
    const GEN_PROJECT_KEY = 'WBS_GEN_CURRENT_PROJECT_ID';

    /* ===================== Supabase 클라우드 연동 유틸 ===================== */
    _supabaseClient = null;

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function getSupabaseConfig() { return WbsServices.supabase.getSupabaseConfig(); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function getSupabaseClient() { return WbsServices.supabase.getSupabaseClient(); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function arrayBufferToBase64(buffer) { return WbsServices.analyses.arrayBufferToBase64(buffer); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function base64ToArrayBuffer(base64) { return WbsServices.analyses.base64ToArrayBuffer(base64); }

    const DEFAULT_WBS_DATA = [];
    const DEFAULT_WBS_TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${('0'+(d.getMonth()+1)).slice(-2)}-${('0'+d.getDate()).slice(-2)}`; })();
    WBS_DATA = DEFAULT_WBS_DATA;
    CURRENT_SOURCE_NAME = "";

    /* 목록 공통: 10·30·50·100개씩 보기 + 페이징(가이드 5.3.4의 표시 형식) */
    const LIST_PAGE_SIZES = WbsRuntime.pagination.LIST_PAGE_SIZES;

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function listState(...args) { return WbsRuntime.pagination.listState(...args); }

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function resetListPage(...args) { return WbsRuntime.pagination.resetListPage(...args); }

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function listPageCount(...args) { return WbsRuntime.pagination.listPageCount(...args); }

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function listSlice(...args) { return WbsRuntime.pagination.listSlice(...args); }

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function listOffset(...args) { return WbsRuntime.pagination.listOffset(...args); }

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function changeListPage(...args) { return WbsRuntime.pagination.changeListPage(...args); }

    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function changeListSize(...args) { return WbsRuntime.pagination.changeListSize(...args); }

    // anchor(표 래퍼 또는 목록 영역) 위에 건수 선택, 아래에 페이지 번호를 그린다
    // COR-003: 공통 실제 구현은 js/ui/pagination.js, 8단계까지 기존 호출 연결.
    function renderListControls(...args) { return WbsRuntime.pagination.renderListControls(...args); }

    /* === wbs_gen_analyses 기반 저장/조회 (프로젝트 범용) === */

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function supabaseAddOrUpdate(record, existingId = null) { return WbsServices.analyses.supabaseAddOrUpdate(record, existingId, _currentProject?.id); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function getCombinedHistoryList() { return WbsServices.analyses.getCombinedHistoryList(_currentProject?.id); }


    /* ===================== 날짜 유틸 ===================== */
    function parseDate(s) { return WbsDomain.date.parseDate(s); }
    function fmt(d) { return WbsDomain.date.fmt(d); }
    // 화면 표시용 날짜 (가이드 7장: YYYY.MM.DD). 저장·비교용 값은 fmt()의 YYYY-MM-DD를 그대로 사용합니다.
    function fmtDot(v) { return WbsDomain.date.fmtDot(v); }
    // 화면 읽기용 날짜는 가이드 7장 YYYY.MM.DD(기간은 "YYYY.MM.DD ~ YYYY.MM.DD") — 예전 m/d(요일) 표기 대체(UI-01)
    function fmtShort(d) { return WbsDomain.date.fmtShort(d); }
    // 엑셀·사용자 입력값을 화면에 넣을 때 HTML 태그로 해석되지 않고 글자 그대로 보이게 함(DF-001)
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function esc(...args) { return WbsSchedule.shared.esc(...args); }
    function addDays(d, n) { return WbsDomain.date.addDays(d, n); }
    function startOfDay(d) { return WbsDomain.date.startOfDay(d); }

    // 공정률 막대 공통 형태: 막대 + 오른쪽 비율. tone: is-delay(빨강) / is-done(초록) / 없으면 파랑
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function progressBarHtml(...args) { return WbsSchedule.shared.progressBarHtml(...args); }

    // 상태별 막대 색 — 예정은 범례·배지와 같은 회색 계열(DF-025)
    function hasActualValue(t) { return WbsDomain.schedule.hasActualValue(t); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function statusBarTone(...args) { return WbsSchedule.shared.statusBarTone(...args); }
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function groupBarTone(...args) { return WbsSchedule.shared.groupBarTone(...args); }

    function getWeekRange(date) { return WbsDomain.date.getWeekRange(date); }

    TODAY = startOfDay(parseDate(DEFAULT_WBS_TODAY));

    function rangesOverlap(s1, e1, s2, e2) { return WbsDomain.date.rangesOverlap(s1, e1, s2, e2); }

    function isDone(t) { return WbsDomain.schedule.isDone(t); }

    function delayDays(t) { return WbsDomain.schedule.delayDays(t, TODAY); }

    function isDelayByDate(t) { return WbsDomain.schedule.isDelayByDate(t, TODAY); }

    function taskStatus(t) { return WbsDomain.schedule.taskStatus(t, TODAY); }
    const STATUS_LABEL = WbsDomain.schedule.STATUS_LABEL;

    /* ===================== 렌더링 ===================== */
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function badgeHtml(...args) { return WbsSchedule.shared.badgeHtml(...args); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function taskRowHtml(...args) { return WbsSchedule.shared.taskRowHtml(...args); }

    function groupByPhase(list) { return WbsDomain.schedule.groupByPhase(list); }

    // keepOrder: 넘겨받은 순서를 유지(지연 업무는 BR-09 심각도 순, DF-004). 그 외 목록은 묶음 안을 시작일 순으로 정렬
    // 일정 화면의 업무 목록은 페이징 없이 전체를 한 번에 표시
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function renderTaskGroup(...args) { return WbsSchedule.shared.renderTaskGroup(...args); }

    function getTasksInRange(rangeStart, rangeEnd, excludeUpcoming = false) { return WbsDomain.schedule.getTasksInRange(WBS_DATA, TODAY, rangeStart, rangeEnd, excludeUpcoming); }

    function getThisWeekWorkTasks(rangeStart, rangeEnd) { return WbsDomain.schedule.getThisWeekWorkTasks(WBS_DATA, TODAY, rangeStart, rangeEnd); }

    // 가중치 반영 평균 진척율 — 단계별 현황과 WBS 전체 일정 트리가 같은 계산을 쓰도록 한 곳에 둠(IR-03)
    function weightedProgress(tasks) { return WbsDomain.schedule.weightedProgress(tasks); }

    function hasProgressGap(t) { return WbsDomain.schedule.hasProgressGap(t); }

    function getDelayTasks() { return WbsDomain.schedule.getDelayTasks(WBS_DATA, TODAY); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function renderDashboardPreview(...args) { return WbsSchedule.shared.renderDashboardPreview(...args); }


    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function renderWbsTree(...args) { return WbsSchedule.tree.renderWbsTree(...args); }

    // 트리 단계·활동 머리글은 키보드(Enter·Space)로도 펼치고 접으며 펼침 상태를 aria-expanded로 알림(DF-017)
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function toggleTreeNode(...args) { return WbsSchedule.tree.toggleTreeNode(...args); }

    // 펼침 수준 버튼 표시 — depth: phase(단계만) / activity(활동까지) / task(TASK까지) / null(직접 조정)
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function markTreeDepth(...args) { return WbsSchedule.tree.markTreeDepth(...args); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function setTreeDepth(...args) { return WbsSchedule.tree.setTreeDepth(...args); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function renderAllTable(...args) { return WbsSchedule.tree.renderWbsTree(...args); }

    /* 계획 공정율: 오늘 기준으로 시작했어야 할 TASK 비중 (경과일 기준 선형 계획 진도) */
    function calcPlanRate() { return WbsDomain.schedule.calcPlanRate(WBS_DATA, TODAY); }
    /* 실적 공정율: 가중치 * 실적 진척율 (실적 시트 없으면 계획 진척율 사용) */
    function calcActualRate() { return WbsDomain.schedule.calcActualRate(WBS_DATA); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function renderAll(...args) { return WbsSchedule.renderAll(...args); }

    /* ===================== 필터 초기화 ===================== */
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function initFilters(...args) { return WbsSchedule.tree.initFilters(...args); }


    // COR-003: 공통 실제 구현은 js/ui/shell.js, 8단계까지 기존 호출 연결.
    function toggleSidebar(...args) { return WbsRuntime.shell.toggleSidebar(...args); }

    /* 확인 모달 — 브라우저 기본 confirm 대신(가이드 5.9·15.5, UI-04)
       확인 버튼은 동작에 맞춰 Delete(삭제)·Primary(업데이트·초기화), 취소는 맨 오른쪽, 기본 포커스는 취소 */
    // COR-003: 공통 실제 구현은 js/ui/dialogs.js, 8단계까지 기존 호출 연결.
    function confirmDialog(...args) { return WbsRuntime.dialogs.confirmDialog(...args); }
    // COR-003: 공통 실제 구현은 js/ui/dialogs.js, 8단계까지 기존 호출 연결.
    function resolveConfirm(...args) { return WbsRuntime.dialogs.resolveConfirm(...args); }
    /* 복사 대체 모달 — 클립보드가 막힌 경우 브라우저 기본 prompt 대신(UI-04) */
    // COR-003: 공통 실제 구현은 js/ui/dialogs.js, 8단계까지 기존 호출 연결.
    function copyFallbackDialog(...args) { return WbsRuntime.dialogs.copyFallbackDialog(...args); }
    // COR-003: 공통 실제 구현은 js/ui/dialogs.js, 8단계까지 기존 호출 연결.
    function closeCopyDialog(...args) { return WbsRuntime.dialogs.closeCopyDialog(...args); }
    /* 모달 열림 상태 (가이드 5.8: 배경 스크롤 잠금 · aria-hidden 갱신) */
    // COR-003: 공통 실제 구현은 js/ui/dialogs.js, 8단계까지 기존 호출 연결.
    function setModalOpen(...args) { return WbsRuntime.dialogs.setModalOpen(...args); }

    /* ===== 관리자 인증 ===== */
    const PROTECTED_PAGES = WbsRuntime.protectedPages;
    // 새로고침해도 현재 화면을 유지하도록 로그인 상태를 이 탭에만 보관(탭을 닫으면 해제)
    const AUTH_SESSION_KEY = 'wbs_admin_authed';
    _authed = WbsState.restoreAuth();

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function _openAuthModal(...args) { return WbsRuntime.auth._openAuthModal(...args); }

    // 비활성 프로젝트는 일반 사용자에게도 조회 화면 전체를 인증 뒤로 가림(2단계 P행 '기존 WBS·구성원 조회')
    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function requireAuth(...args) { return WbsRuntime.auth.requireAuth(...args); }

    // 비활성 프로젝트에서는 WBS 저장·삭제, 구성원 변경, 메일 발송을 관리자도 할 수 없음(2단계 P행)
    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function blockIfInactive(...args) { return WbsRuntime.auth.blockIfInactive(...args); }

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function requireAuthThen(...args) { return WbsRuntime.auth.requireAuthThen(...args); }

    // 우측 상단 관리자 로그인 — 로그인한 관리자에게만 .admin-only 메뉴·버튼이 보인다(FN-신규)
    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function onClickAdminLogin(...args) { return WbsRuntime.auth.onClickAdminLogin(...args); }

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function onClickAdminLogout(...args) { return WbsRuntime.auth.onClickAdminLogout(...args); }

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function updateAdminVisibility(...args) { return WbsRuntime.auth.updateAdminVisibility(...args); }

    // 관리자 비밀번호는 SHA-256 해시값으로만 비교해 소스에 평문을 두지 않음(DF-008).
    // 화면 보호용 확인일 뿐 실제 보안 인증은 아님(4자리 숫자는 대입으로 알아낼 수 있음).
    const ADMIN_PW_SHA256 = '3e7c3d4cf5be91eca62500b41e292c3474ecc0329156d11f682b609c42828df7';
    async function sha256Hex(text) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function submitAuth(...args) { return WbsRuntime.auth.submitAuth(...args); }

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function closeAuthModal(...args) { return WbsRuntime.auth.closeAuthModal(...args); }

    // COR-003: 공통 실제 구현은 js/core/auth.js, 8단계까지 기존 호출 연결.
    function toggleAuthPassword(...args) { return WbsRuntime.auth.toggleAuthPassword(...args); }

    // 데이터가 없을 때의 자동 이동: 관리자 인증 상태에서만 WBS 업데이트, 아니면 대시보드(DF-003)
    function goToStart() {
      if (openStartRoute()) return;
      requireAuth(_authed ? 'p-upload' : 'p-dash');
    }

    /* 화면별 주소(#...) — 새로고침·뒤로가기·주소 직접 입력 때 해당 화면을 연다 */
    const PAGE_ROUTES = WbsRuntime.routes;
    // 게시판(주간보고서·회의록)의 상세·작성/수정 페이지는 사이드바에 별도 메뉴가 없으므로, 목록 메뉴를 활성 표시로 대신한다(2026-12-29)
    const NAV_ALIAS = WbsRuntime.aliases;

    // COR-003: 공통 실제 구현은 js/core/router.js, 8단계까지 기존 호출 연결.
    function pageFromHash(...args) { return WbsRuntime.router.pageFromHash(...args); }

    // 프로젝트·분석 결과를 다 불러온 뒤 첫 화면을 주소대로 연다. 주소에 화면이 있으면 true
    // COR-003: 공통 실제 구현은 js/core/router.js, 8단계까지 기존 호출 연결.
    function openStartRoute(...args) { return WbsRuntime.router.openStartRoute(...args); }

    // COR-003: 공통 실제 구현은 js/core/router.js, 8단계까지 기존 호출 연결.
    function setRouteHash(...args) { return WbsRuntime.router.setRouteHash(...args); }

    /* ===== 공용 공유 주소(?project=&item=#메뉴) — 요구사항 명세서·주간보고서·회의록 공통(03 설계서 6장) =====
       새 주소는 project(프로젝트 내부ID)·item(항목 내부ID)만 쓰고 기존 ?id=(분석 ID)와는 분리한다. */
    // COR-003: 공통 실제 구현은 js/core/router.js, 8단계까지 기존 호출 연결.
    function updateShareLinkParams(...args) { return WbsRuntime.router.updateShareLinkParams(...args); }
    // 항목이 있는 메뉴(요구사항 명세서·주간보고서·회의록)가 프로젝트 전환 후 공통으로 호출 — 링크의 item을 내부ID로 찾아 열고, 없으면 대체하지 않고 안내만 한다(03 설계서 6장, DF-035)
    // findFn은 동기(요구사항: 메모리 탐색)·비동기(게시판: 서버 조회) 모두 받는다. 안내 문구는 02 설계서 L절 그대로(기능별로 다르게 쓰지 않음)
    // COR-003: 공통 실제 구현은 js/core/router.js, 8단계까지 기존 호출 연결.
    function applyLinkItemParam(...args) { return WbsRuntime.router.applyLinkItemParam(...args); }

    /* 타이틀 옆 인쇄·PDF 저장 원형 버튼 — 화면마다 HTML로 만들지 않고 한 곳에서 주입(가이드 4.3, ? 매뉴얼은 사용자 결정으로 제외, UI-08) */
    // COR-003: 공통 실제 구현은 js/ui/print.js, 8단계까지 기존 호출 연결.
    function initPageTools(...args) { return WbsRuntime.print.initPageTools(...args); }
    // 인쇄·PDF는 헤더·메뉴·푸터를 뺀 현재 화면(main)만 A4 가로로 출력 — PDF는 브라우저 인쇄 창의 'PDF로 저장'을 사용
    // COR-003: 공통 실제 구현은 js/ui/print.js, 8단계까지 기존 호출 연결.
    function printPage(...args) { return WbsRuntime.print.printPage(...args); }

    // 바로가기·주소 직접 입력으로 들어온 메뉴가 접힌 그룹 안에 있으면 그 그룹을 펼침
    // COR-003: 공통 실제 구현은 js/ui/shell.js, 8단계까지 기존 호출 연결.
    function expandNavSectionFor(...args) { return WbsRuntime.shell.expandNavSectionFor(...args); }

    // COR-003: 공통 실제 구현은 js/core/router.js, 8단계까지 기존 호출 연결.
    function navigateTo(...args) { return WbsRuntime.router.navigateTo(...args); }

    function activateNavItem(item) {
      requireAuth(item.dataset.page);
    }

    function populateFileSelect(activeId) {
      const request = WbsState.beginRequest('file-select');
      getCombinedHistoryList().then(all => {
        if (!WbsState.isCurrent(request)) return;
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



    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function ensureMailEditor(...args) { return WbsManagement.mail.ensureMailEditor(...args); }

    // 금주/차주/지연 보고 텍스트([금주 한 일]/[차주 할 일]/[지연 업무] 3구역)를 메일용 HTML 표로 변환합니다.
    // 패턴이 안 맞으면 null을 돌려주며, 그 경우 getMailBody()는 일반 메일처럼 편집한 본문을 그대로 보냅니다.
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderWeeklyMailHtml(...args) { return WbsManagement.mail.renderWeeklyMailHtml(...args); }

    // 메일 미리보기 — 실제 발송 본문(HTML)과 같은 내용을 기존 모달 틀로 표시(가이드 5.8 모달 규격 재사용)
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function previewMailBody(...args) { return WbsManagement.mail.previewMailBody(...args); }
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function closeMailPreviewModal(...args) { return WbsManagement.mail.closeMailPreviewModal(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function getMailBody(...args) { return WbsManagement.mail.getMailBody(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function focusMailEditor(...args) { return WbsManagement.mail.focusMailEditor(...args); }

    /* 기준일별 메일 제목/내용 불러오기 팝업 — 최신 기준일 순, 목록 공통 페이징 */


    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function openMailBaselineModal(...args) { return WbsManagement.mail.openMailBaselineModal(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function closeMailBaselineModal(...args) { return WbsManagement.mail.closeMailBaselineModal(...args); }


    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderMailBaselineList(...args) { return WbsManagement.mail.renderMailBaselineList(...args); }

    // GenDB 우선, 없으면 Supabase에서 tasks 포함 전체 레코드 fetch
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function fetchFullRecord(...args) { return WbsManagement.mail.fetchFullRecord(...args); }

    // 메일 제목·인사말에 쓰는 담당자 정보 — 한 곳에서 바꾸도록 모음(IR-09)
    const MAIL_OWNER = { name: '이희성', title: '이사', email: 'leehee4343@gmail.com' };
    const MAIL_DEFAULT_SUBJECT = `안녕하세요. ${MAIL_OWNER.name} ${MAIL_OWNER.title}입니다. (차주 주간보고서 작성요청의 건)`;
    // COR-003 6단계: 기존 담당자 설정은 유지하며 기능 모듈에는 읽기 포트로 전달합니다.
    function getMailDefaults() { return { owner: MAIL_OWNER, subject: MAIL_DEFAULT_SUBJECT }; }
    // 기준일별 불러오기로 본문을 채울 때 쓰는 인사말·작성 안내 + 공정률 대시보드 링크.
    // bodyText(buildNextWeekText 결과)의 [금주 한 일]/[차주 할 일]/[지연 업무] 머리글은 굵게, "※ 기준일:" 줄은 제외하고 뒤에 이어붙입니다.
    // analysisId가 있으면(클라우드 저장본) 대시보드 공유 링크를 안내문에 넣습니다 — 공유 안 되는 로컬 전용 결과는 null(IR-14와 같은 규칙).
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function setMailBodyWithNotice(...args) { return WbsManagement.mail.setMailBodyWithNotice(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function fillMailBodyFromBaseline(...args) { return WbsManagement.mail.fillMailBodyFromBaseline(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderMailPage(...args) { return WbsManagement.mail.renderMailPage(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function toggleMailChip(...args) { return WbsManagement.mail.toggleMailChip(...args); }

    /* --- EmailJS 설정 관리 --- */
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function getEjsConfig(...args) { return WbsManagement.mail.getEjsConfig(...args); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function isEjsConfigured(...args) { return WbsManagement.mail.isEjsConfigured(...args); }
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function isValidEmail(...args) { return WbsManagement.mail.isValidEmail(...args); }
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function saveEjsConfig(...args) { return WbsManagement.mail.saveEjsConfig(...args); }
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function clearEjsConfig(...args) { return WbsManagement.mail.clearEjsConfig(...args); }
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderEjsStatus(...args) { return WbsManagement.mail.renderEjsStatus(...args); }
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function toggleSettingsPanel(...args) { return WbsManagement.toggleSettingsPanel(...args); }

    /* --- 메일 발송 --- */
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function sendMail(...args) { return WbsManagement.mail.sendMail(...args); }

    // EmailJS 동적 변수 전체 용량(50KB) 제한 — 발송 전 점검용으로 분리(단위 테스트 대상)
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function emailjsPayloadExceedsLimit(...args) { return WbsManagement.mail.emailjsPayloadExceedsLimit(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function sendViaEmailJS(...args) { return WbsManagement.mail.sendViaEmailJS(...args); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function getEmailJsErrorMessage(...args) { return WbsManagement.mail.getEmailJsErrorMessage(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function sendViaMailto(...args) { return WbsManagement.mail.sendViaMailto(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function resetMailForm(...args) { return WbsManagement.mail.resetMailForm(...args); }

    /* ===================== 엑셀 업로드 / 파싱 ===================== */
    function excelDateToStr(v) { return WbsDomain.wbsParser.excelDateToStr(v); }

    // 시트의 사용 범위가 A1이 아닌 곳(빈 A열·빈 1행)에서 시작해도 셀 위치가 밀리지 않도록 A1부터 읽음(DF-006)
    // 양식의 위치는 "TASK" 머리글 셀로 찾음: 머리글 행 = 9행, TASK 열 = D열이 되도록 기준점을 옮겨 반환.
    // 머리글이 없으면 사용 범위 시작을 기준점으로 사용(운영 양식은 B2부터 시작, DF-009)
    function sheetRows(sheet, origin) { return getWbsParser().sheetRows(sheet, origin); }

    function oneLine(v) { return WbsDomain.wbsParser.oneLine(v); }

    function parseWbsWorkbook(workbook) { return getWbsParser().parseWbsWorkbook(workbook); }

    // WBS 업데이트 하단 목록: DB에 저장된 파일 전체 + 이번 접속의 저장 전·실패 건(DF-023)


    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function addUploadHistory(...args) { return WbsManagement.upload.addUploadHistory(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function fmtDateTime(...args) { return WbsManagement.upload.fmtDateTime(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function uploadHistoryRow(...args) { return WbsManagement.upload.uploadHistoryRow(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderUploadHistory(...args) { return WbsManagement.upload.renderUploadHistory(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function handleFile(...args) { return WbsManagement.upload.handleFile(...args); }

    /* === wbs_gen_members 기반 구성원 CRUD (프로젝트 범용) === */
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function mdbGetAll() { return WbsServices.members.mdbGetAll(_currentProject?.id); }

    // 전체 프로젝트의 구성원 — 구성원 관리 검색과 기존 구성원 불러오기에 사용
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function mdbGetEveryMember() { return WbsServices.members.mdbGetEveryMember(); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function mdbGetProjects() { return WbsServices.projects.memberOptions(); }

    // 구성원이 속한 프로젝트가 비활성 상태인지(2단계 P행: 구성원 변경은 비활성에서 관리자도 차단)
    // 상단 선택 프로젝트는 상태 전환 직후에도 항상 최신값이므로 먼저 확인하고(DF-035), 다른 프로젝트는 구성원 화면 캐시로 확인
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function projectIsActive(...args) { return WbsManagement.members.projectIsActive(...args); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function mdbAdd(record) { return WbsServices.members.mdbAdd(record, _currentProject?.id); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 6단계: 구성원 소속 프로젝트는 기능 모듈의 목록 상태로 확인합니다.
    function mdbPut(...args) { return WbsManagement.members.mdbPut(...args); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function mdbDelete(id) { return WbsServices.members.mdbDelete(id); }

    /* ===================== 요구사항 명세서(3단계) ===================== */
    // 설계서(02_개발명세서) 서식과 실제 RFP 템플릿 모두 "수행방안(개발방안)"·"변경근거(회의록 등)"로 괄호 설명이 붙어 있다.
    // 괄호 없는 이름으로만 일치시키면 정상 템플릿 업로드가 전부 "헤더가 양식과 다릅니다"로 거부된다(DF-041).







    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqRowFromDb(...args) { return WbsRequirements.api.reqRowFromDb(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqFindById(...args) { return WbsRequirements.api.reqFindById(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqSafeFileName(...args) { return WbsRequirements.api.reqSafeFileName(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqLoadForProject(...args) { return WbsRequirements.api.reqLoadForProject(...args); }

    // 분류는 "최초 등장 순서"로 좌측 트리에 묶는다(가이드 R2)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqCategories(...args) { return WbsRequirements.api.reqCategories(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqMatchesKeyword(...args) { return WbsRequirements.api.reqMatchesKeyword(...args); }
    // B(고유번호)·D~I(명칭~변경근거) 통합검색과 C(분류) 필터의 교집합(가이드 R2)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqFilteredList(...args) { return WbsRequirements.api.reqFilteredList(...args); }
    // 검색어와 일치하는 부분만 <mark>로 감싸고 나머지는 HTML 이스케이프(정규식 대신 원문 위치 탐색이라 특수문자도 안전함, V17)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqHighlight(...args) { return WbsRequirements.api.reqHighlight(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqPage(...args) { return WbsRequirements.api.renderReqPage(...args); }

    // 표 보기(엑셀 양식) — 카드 보기와 별도 주소(#requirements-table)의 화면. 카드 보기와 같은 전역 상태(_reqAll 등)를 쓴다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqTablePage(...args) { return WbsRequirements.api.renderReqTablePage(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function updateReqNavCount(...args) { return WbsRequirements.api.updateReqNavCount(...args); }

    // 카드 보기(#reqFilterCategory)·표 보기(#reqTableFilterCategory) 두 화면이 같은 분류·검색 상태를 공유하므로 둘 다 같이 채운다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqCategoryOptions(...args) { return WbsRequirements.api.renderReqCategoryOptions(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function syncReqFilterInputs(...args) { return WbsRequirements.api.syncReqFilterInputs(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqCountSummary(...args) { return WbsRequirements.api.renderReqCountSummary(...args); }

    // 요구사항이 하나도 없으면 분류·검색 필터와 조회·삭제·추가 기능은 숨기고 엑셀 업로드 안내만 남긴다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function updateReqToolbarVisibility(...args) { return WbsRequirements.api.updateReqToolbarVisibility(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqTree(...args) { return WbsRequirements.api.renderReqTree(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function toggleReqCategory(...args) { return WbsRequirements.api.toggleReqCategory(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function toggleReqTreeAll(...args) { return WbsRequirements.api.toggleReqTreeAll(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function toggleReqTreeHidden(...args) { return WbsRequirements.api.toggleReqTreeHidden(...args); }
    // 분류 선택·검색어 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(2026-12-28 사용자 결정 — 초기화 버튼 제거)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onReqSearchClick(...args) { return WbsRequirements.api.onReqSearchClick(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onReqTableSearchClick(...args) { return WbsRequirements.api.onReqTableSearchClick(...args); }

    // 표 보기 — 엑셀 업로드 양식과 같은 9열을 그대로 보여준다(No는 현재 필터링된 목록 안에서 다시 매김, 다운로드와 동일한 규칙)
    // 사용자가 드래그로 넓힌/좁힌 열 너비(px, 열 index 기준) — 화면을 새로고침하면 초기화됨. 열을 좁혀도 말줄임표로 바꾸지 않고 줄바꿈으로 전체 내용을 보여줌(2026-12-28 사용자 결정)


    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqTable(...args) { return WbsRequirements.api.renderReqTable(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onReqTableSortClick(...args) { return WbsRequirements.api.onReqTableSortClick(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function applyReqGridColWidths(...args) { return WbsRequirements.api.applyReqGridColWidths(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function setupReqGridResize(...args) { return WbsRequirements.api.setupReqGridResize(...args); }

    // 열 하나를 드래그로 넓히거나 좁힌다(디자인 가이드 5.3.3, 최소 80px). 처음 조절하는 순간 전체 열 너비를 고정값으로 동결해 다른 열이 같이 움직이지 않게 한다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function startReqGridResize(...args) { return WbsRequirements.api.startReqGridResize(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function selectReqItem(...args) { return WbsRequirements.api.selectReqItem(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqDetail(...args) { return WbsRequirements.api.renderReqDetail(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function startReqEdit(...args) { return WbsRequirements.api.startReqEdit(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onClickReqAdd(...args) { return WbsRequirements.api.onClickReqAdd(...args); }
    // EXR 코드 제안: 기존 EXR-nnn 중 가장 큰 수 + 1, 3자리로 맞춤(가이드 R3)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqNextExrCode(...args) { return WbsRequirements.api.reqNextExrCode(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqBlankForm(...args) { return WbsRequirements.api.reqBlankForm(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqReadForm(...args) { return WbsRequirements.api.reqReadForm(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqFormIsDirty(...args) { return WbsRequirements.api.reqFormIsDirty(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderReqDetailForm(...args) { return WbsRequirements.api.renderReqDetailForm(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function cancelReqForm(...args) { return WbsRequirements.api.cancelReqForm(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function saveReqForm(...args) { return WbsRequirements.api.saveReqForm(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onClickReqDelete(...args) { return WbsRequirements.api.onClickReqDelete(...args); }

    /* ----- 엑셀 업로드(검증 → 전체 교체) ----- */
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onClickReqUpload(...args) { return WbsRequirements.api.onClickReqUpload(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function parseReqWorkbookRows(...args) { return WbsRequirements.api.parseReqWorkbookRows(...args); }

    // 업로드 행 검증: 헤더 일치, 빈 파일, 필수값 누락, 고유번호 중복, No 순서 오류를 모두 모아 보고(V09~V11)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function validateReqUploadRows(...args) { return WbsRequirements.api.validateReqUploadRows(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onReqFileSelected(...args) { return WbsRequirements.api.onReqFileSelected(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function openReqUploadErrorModal(...args) { return WbsRequirements.api.openReqUploadErrorModal(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function closeReqUploadErrorModal(...args) { return WbsRequirements.api.closeReqUploadErrorModal(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function openReqReplaceModal(...args) { return WbsRequirements.api.openReqReplaceModal(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function closeReqReplaceModal(...args) { return WbsRequirements.api.closeReqReplaceModal(...args); }
    // 서버(Postgres RPC)에서 삭제·삽입·개정번호 증가를 한 트랜잭션으로 처리 — 중간 실패 시 전부 롤백(가이드 R1 실패 처리)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function confirmReqReplace(...args) { return WbsRequirements.api.confirmReqReplace(...args); }

    // 전체 삭제 — replace_requirements RPC를 빈 목록으로 호출(교체와 같은 트랜잭션·개정번호 충돌 검사를 그대로 탄다)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onClickReqDeleteAll(...args) { return WbsRequirements.api.onClickReqDeleteAll(...args); }

    /* ----- 엑셀 출력(서식 재현, ExcelJS) ----- */
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqThinBorder(...args) { return WbsRequirements.api.reqThinBorder(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function buildReqWorkbook(...args) { return WbsRequirements.api.buildReqWorkbook(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function reqDownloadWorkbook(...args) { return WbsRequirements.api.reqDownloadWorkbook(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function downloadReqTemplate(...args) { return WbsRequirements.api.downloadReqTemplate(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function downloadReqAll(...args) { return WbsRequirements.api.downloadReqAll(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function downloadReqSearch(...args) { return WbsRequirements.api.downloadReqSearch(...args); }

    /* ===================== 게시판 — 주간보고서·회의록(4단계) ===================== */

    // 보드 종류별 상태를 하나의 객체로 관리(요구사항 명세서와 달리 전체 목록을 메모리에 두지 않고 서버 페이징을 씀)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postBlankState(...args) { return WbsPosts.api.postBlankState(...args); }
    // 첨부파일(5단계): 실제 파일은 Storage 버킷에, DB(wbs_gen_attachments)는 경로만 가진다



    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postCap(...args) { return WbsPosts.api.postCap(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postEl(...args) { return WbsPosts.api.postEl(...args); }

    // PostgREST or() 필터 문자열 안에서 쉼표·괄호·역슬래시는 조건 구분자로 해석되므로 리터럴로 이스케이프
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postEscapeOrFilter(...args) { return WbsPosts.api.postEscapeOrFilter(...args); }

    // 조회기간(등록일)·키워드 검색 구분(제목/제목+내용)·정렬까지 함께 반영(2026-12-28 게시판 검색·목록 구조 확장)

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postBuildQuery(...args) { return WbsPosts.api.postBuildQuery(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postFilterOpts(...args) { return WbsPosts.api.postFilterOpts(...args); }

    // 조회기간·키워드 검색 구분·검색어·빠른기간 선택을 모두 기본값으로 되돌림(검색 입력 초기화 전용 — 목록 재조회는 호출부가 처리)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postResetFilterFields(...args) { return WbsPosts.api.postResetFilterFields(...args); }

    // 빠른기간 버튼: 오늘을 기준으로 조회기간(등록일) 두 날짜를 채우고 선택 버튼만 강조(검색 버튼을 눌러야 실제 적용)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onPostQuickRange(...args) { return WbsPosts.api.onPostQuickRange(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onPostResetClick(...args) { return WbsPosts.api.onPostResetClick(...args); }

    // 목록은 서버에서 검색·정렬·페이징까지 끝낸 결과만 받는다(본문 전체를 매번 내려받지 않음)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postLoadList(...args) { return WbsPosts.api.postLoadList(...args); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postFetchAttachments(...args) { return WbsPosts.api.postFetchAttachments(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function attachExt(...args) { return WbsPosts.api.attachExt(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function attachIsAllowed(...args) { return WbsPosts.api.attachIsAllowed(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function formatBytes(...args) { return WbsPosts.api.formatBytes(...args); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function attachUploadFile(...args) { return WbsPosts.api.attachUploadFile(...args); }
    // 공개 고정 주소를 쓰지 않고, 내려받을 때마다 짧게 유효한 서명 URL을 새로 만든다(03 설계서 5장)
    // download 옵션으로 Content-Disposition을 지정하지 않으면 다른 출처(Storage 도메인) 주소라 <a download>이 무시되어 탭 이동만 일어난다
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function attachSignedUrl(...args) { return WbsPosts.api.attachSignedUrl(...args); }

    // 게시글·첨부 삭제(완전 삭제 포함)로 남은 실제 파일을 정리 — 백엔드가 없어 관리자 접속 시 브라우저가 맡음(운영 결정, 확인 필요: 닫힌 탭의 업로드 중 고아 파일은 다루지 않음)
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function runFileJanitor(...args) { return WbsPosts.api.runFileJanitor(...args); }

    // 화면 이동·프로젝트 전환 후 공통으로 호출(renderReqPage와 같은 구조, DF-034 경쟁 상태 방지 패턴 포함)
    // 목록·상세·작성/수정이 각각 별도 페이지로 분리되어(2026-12-29, 게시판 화면 구성 원칙) 이 함수는 목록만 책임진다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostPage(...args) { return WbsPosts.api.renderPostPage(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostList(...args) { return WbsPosts.api.renderPostList(...args); }

    // 검색어 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(2026-12-28 사용자 결정 — 초기화 버튼 제거)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onPostSearchClick(...args) { return WbsPosts.api.onPostSearchClick(...args); }

    // 목록 열 제목 클릭 정렬 — 같은 열을 다시 누르면 방향 전환, 다른 열을 누르면 그 열 기준으로 새로 정렬(2026-12-28 게시판 목록 구조 확장)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onPostSortClick(...args) { return WbsPosts.api.onPostSortClick(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postRenderSortIndicators(...args) { return WbsPosts.api.postRenderSortIndicators(...args); }

    // 목록에서 제목을 클릭하면 상세 페이지로 이동만 하고, 실제 조회(조회수 증가 포함)는 그 페이지가 열릴 때 renderPostViewPage가 한다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function selectPost(...args) { return WbsPosts.api.selectPost(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function backToPostList(...args) { return WbsPosts.api.backToPostList(...args); }

    // 상세 페이지(p-{type}-view)가 열릴 때마다 호출. 공유 주소(?project=&item=)로 바로 들어온 경우도 이 함수가 처리한다
    // 활성 게시글 상세 열기 성공 시에만 조회수 1 증가. 재선택·재렌더링·오류·비활성 조회에는 증가하지 않음(02 설계서 B절 설계안)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostViewPage(...args) { return WbsPosts.api.renderPostViewPage(...args); }

    // 작성/수정 페이지(p-{type}-form)가 열릴 때마다 호출. 대상(mode·selectedId)이 메모리에 없으면(새로고침 등) 목록으로 되돌린다
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostFormPage(...args) { return WbsPosts.api.renderPostFormPage(...args); }

    // 기존 ensureMailEditor와 같은 Quill 2.0.3 Snow 설정이되, 메일과는 분리된 인스턴스(02 설계서 B절)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postEnsureEditor(...args) { return WbsPosts.api.postEnsureEditor(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postEnsureViewEditor(...args) { return WbsPosts.api.postEnsureViewEditor(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postBodyIsEmpty(...args) { return WbsPosts.api.postBodyIsEmpty(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostView(...args) { return WbsPosts.api.renderPostView(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostAttachViewList(...args) { return WbsPosts.api.renderPostAttachViewList(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function downloadOneAttachment(...args) { return WbsPosts.api.downloadOneAttachment(...args); }
    // 대용량을 한꺼번에 메모리에 올리지 않도록 한 건씩 순서대로 내려받는다(03 설계서 5장)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function downloadAllAttachments(...args) { return WbsPosts.api.downloadAllAttachments(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function startPostEdit(...args) { return WbsPosts.api.startPostEdit(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onClickPostAdd(...args) { return WbsPosts.api.onClickPostAdd(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostForm(...args) { return WbsPosts.api.renderPostForm(...args); }

    // 첨부파일 추가·수정 화면 — 기존 유지분(제거 표시 가능) + 신규 업로드 중인 파일(진행 상태·재시도·제거)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function renderPostAttachEditor(...args) { return WbsPosts.api.renderPostAttachEditor(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onPostFilesSelected(...args) { return WbsPosts.api.onPostFilesSelected(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function addPostFiles(...args) { return WbsPosts.api.addPostFiles(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function uploadPendingAttachment(...args) { return WbsPosts.api.uploadPendingAttachment(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function retryPendingAttachment(...args) { return WbsPosts.api.retryPendingAttachment(...args); }
    // 저장 전 제거 — 이미 Storage에 올라간 파일이면 그 자리에서 바로 지운다(임시 파일 방치 방지)
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function removePendingAttachment(...args) { return WbsPosts.api.removePendingAttachment(...args); }
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function removeExistingAttachment(...args) { return WbsPosts.api.removeExistingAttachment(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function postFormIsDirty(...args) { return WbsPosts.api.postFormIsDirty(...args); }

    // 이번에 올렸지만 저장하지 않은 임시 파일을 정리(03 설계서 5장 "취소·만료된 임시 파일을 정리한다")
    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function cleanupPendingAttachments(...args) { return WbsPosts.api.cleanupPendingAttachments(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function cancelPostForm(...args) { return WbsPosts.api.cancelPostForm(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function savePostForm(...args) { return WbsPosts.api.savePostForm(...args); }

    // COR-003 7단계: 기능 모듈의 임시 호출 연결(8단계 제거).
    function onClickPostDelete(...args) { return WbsPosts.api.onClickPostDelete(...args); }

    /* ===================== 토스트 ===================== */
    // 가이드 5.9: 우측 상단 토스트. 성공·정보는 3초 후 자동으로 닫히고 오류는 사용자가 닫을 때까지 유지합니다.
    // COR-003: 공통 실제 구현은 js/ui/toast.js, 8단계까지 기존 호출 연결.
    function showToast(...args) { return WbsRuntime.toast.showToast(...args); }

    /* ===================== 저장 관련 상태 ===================== */
    CURRENT_FILE_BUFFER = null;

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function showSaveBar(...args) { return WbsManagement.upload.showSaveBar(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function saveCurrentAnalysis(...args) { return WbsManagement.upload.saveCurrentAnalysis(...args); }

    /* ===================== 분석 결과 조회 페이지 ===================== */
    function updateHistoryCount() {
      const request = WbsState.beginRequest('history-count');
      renderUploadHistory();   // 저장·삭제·프로젝트 전환 때마다 업로드 목록도 함께 갱신(DF-023)
      getCombinedHistoryList().then(list => {
        if (!WbsState.isCurrent(request)) return;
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
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function updateSupabaseStatus(...args) { return WbsManagement.upload.updateSupabaseStatus(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function initSupabaseEvents(...args) { return WbsManagement.upload.initSupabaseEvents(...args); }

    // 기준일 선택은 즉시 반영하지 않고 '검색' 버튼을 눌렀을 때만 적용(2026-12-28 사용자 결정 — 초기화 버튼 제거)
    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function onHistSearchClick(...args) { return WbsSchedule.history.onHistSearchClick(...args); }

    /* ===================== 프로젝트 구성원 관리 ===================== */
    /* 연락처 공통 규격: 휴대폰 번호를 숫자만 입력해도 010-1234-5678 형식으로 저장·표시 */
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function isValidMobile(...args) { return WbsManagement.members.isValidMobile(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function formatMobile(...args) { return WbsManagement.members.formatMobile(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function toggleMemberForm(...args) { return WbsManagement.members.toggleMemberForm(...args); }

    /* 기존 구성원 불러오기 — 다른 프로젝트의 정보를 입력칸에 채우고, 저장하면 현재 프로젝트에 별도로 등록 */


    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function setMemberImportVisible(...args) { return WbsManagement.members.setMemberImportVisible(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderMemberImportOptions(...args) { return WbsManagement.members.renderMemberImportOptions(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function applyMemberImport(...args) { return WbsManagement.members.applyMemberImport(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function closeMemberForm(...args) { return WbsManagement.members.closeMemberForm(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function saveMember(...args) { return WbsManagement.members.saveMember(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function editMember(...args) { return WbsManagement.members.editMember(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function deleteMember(...args) { return WbsManagement.members.deleteMember(...args); }

    /* 구성원 검색 — 프로젝트 기본값은 상단 선택 프로젝트(null), 'all'은 전체 프로젝트 */


    // 검색어 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(관리자 전용 메뉴 검색 UI 통일, 2026-12-31)



    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function memberProjectName(...args) { return WbsManagement.members.memberProjectName(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function resetMemberFilter(...args) { return WbsManagement.members.resetMemberFilter(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function onMemberSearchClick(...args) { return WbsManagement.members.onMemberSearchClick(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function onMemberResetClick(...args) { return WbsManagement.members.onMemberResetClick(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderMembersPage(...args) { return WbsManagement.members.renderMembersPage(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderMemberTable(...args) { return WbsManagement.members.renderMemberTable(...args); }

    function fmtSavedAt(iso) { return WbsDomain.date.fmtSavedAt(iso); }

    // 분석 이력은 IndexedDB/클라우드에서 비동기로 불러온다. 이전 요청이 늦게
    // 끝나면 방금 고른 날짜의 결과를 다시 전체 목록으로 덮어쓰지 않도록 한다.

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function renderHistoryPage(...args) { return WbsSchedule.history.renderHistoryPage(...args); }

    function updateUrlParam(id) {
      WbsState.setValue('analysisId', id || null);
      try {
        const url = new URL(window.location.href);
        if (id) url.searchParams.set('id', id);
        else url.searchParams.delete('id');
        history.replaceState(null, '', url.toString());
      } catch(e) {}
    }

    // includeEmpty: true면 세 구역이 모두 비어도 머리글은 남겨 반환(메일 본문의 표 변환이 항상 되게 함) — 기본은 기존처럼 전부 비면 ''
    function buildNextWeekText(data, baseline, sourceName, includeEmpty = false) { return WbsDomain.report.buildNextWeekText(data, baseline, sourceName, includeEmpty); }

    // COR-003 5단계: 실제 일정/UI 모듈로 연결하는 임시 어댑터.
    function copyNextWeekText(...args) { return WbsSchedule.nextWeek.copyNextWeekText(...args); }


    function restoreAnalysis(id) {
      const request = WbsState.beginRequest('analysis-input');
      genDbGet(id).then(r => {
        if (!WbsState.isCurrent(request)) return;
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
            WbsServices.analyses.getCloudRecord(id).then(({ data, error }) => {
              if (!WbsState.isCurrent(request)) return;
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

      WbsState.setAnalysis({ tasks, sourceName: r.fileName, fileBuffer: r.fileData,
        baseline: startOfDay(parseDate(r.wbsDate)), analysisId: r.localOnly ? null : id });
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
            WbsServices.analyses.getCloudFile(id)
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
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function deleteAnalysis(...args) { return WbsManagement.upload.deleteAnalysis(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function doDeleteAnalysis(...args) { return WbsManagement.upload.doDeleteAnalysis(...args); }

    /* ===================== Gen IndexedDB (로컬 캐시) ===================== */
    const { GEN_DB_NAME, GEN_DB_VER } = WbsServices.cache;

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function initGenDB() { return WbsServices.cache.initGenDB(); }

    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genDbGet(id) { return WbsServices.cache.genDbGet(id); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genDbGetAll() { return WbsServices.cache.genDbGetAll(); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genDbAdd(record) { return WbsServices.cache.genDbAdd(record); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genDbUpdate(id, record) { return WbsServices.cache.genDbUpdate(id, record); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genDbDelete(id) { return WbsServices.cache.genDbDelete(id); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genMembersDbGetAll() { return WbsServices.cache.genMembersDbGetAll(); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genMembersDbAdd(record) { return WbsServices.cache.genMembersDbAdd(record); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genMemberDbPut(id, record) { return WbsServices.cache.genMemberDbPut(id, record); }
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function genMemberDbDelete(id) { return WbsServices.cache.genMemberDbDelete(id); }

    /* ===================== 프로젝트 관리 ===================== */
    // 화면 상단 전환 버튼은 등록된(활성) 프로젝트 중 하나를 고르는 단순 팝업만 연다(추가·수정·활성화 등은 "프로젝트 관리" 메뉴, 2026-12-29)
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function onClickProjectSwitch(...args) { return WbsManagement.projects.onClickProjectSwitch(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function openProjectSwitchModal(...args) { return WbsManagement.projects.openProjectSwitchModal(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function closeProjSwitchModal(...args) { return WbsManagement.projects.closeProjSwitchModal(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderProjectSwitchList(...args) { return WbsManagement.projects.renderProjectSwitchList(...args); }

    // 프로젝트 관리의 기본 필터는 '활성 프로젝트'(2단계 P행)

    // 검색어·수행연도·기간 입력은 즉시 반영하지 않고 '검색' 버튼(또는 Enter)을 눌렀을 때만 적용(요구사항 명세서·게시판과 같은 검색 UI 통일, 2026-12-31)




    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function setProjStatusFilter(...args) { return WbsManagement.projects.setProjStatusFilter(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function onProjSearchClick(...args) { return WbsManagement.projects.onProjSearchClick(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function onProjResetClick(...args) { return WbsManagement.projects.onProjResetClick(...args); }

    // 목록·검색·추가·수정 모두 화면 안에서 처리 — 디자인 가이드 6.2.1·E9에 따라 입력 폼은 레이어 팝업으로 두지 않음(2026-12-31)
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderProjectsPage(...args) { return WbsManagement.projects.renderProjectsPage(...args); }

    // 수정 중인 프로젝트의 원본 데이터(상태 전환에 사용) — 목록이 아닌 수정 화면에서 활성화/비활성화를 처리하기 위함(2026-12-31)


    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function openProjAddForm(...args) { return WbsManagement.projects.openProjAddForm(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function closeProjAddForm(...args) { return WbsManagement.projects.closeProjAddForm(...args); }

    // 프로젝트 수정 화면의 "비활성화/재활성화" 버튼 — 목록에서 바로 처리하지 않고 수정 화면에서만 상태를 바꾼다(2026-12-31)
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function onProjFormToggleStatus(...args) { return WbsManagement.projects.onProjFormToggleStatus(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function saveProjForm(...args) { return WbsManagement.projects.saveProjForm(...args); }

    function selectProject(project) {
      WbsState.selectProject(project, startOfDay(new Date()));
      WbsState.rememberProject(project.id);
      updateUrlParam(null); // 다른 프로젝트의 ?id= 파라미터 제거
      updateShareLinkParams(null, null); // 다른 프로젝트의 공유 링크(?project=&item=)도 제거
      updateProjectUI();
      closeProjSwitchModal();
      closeProjAddForm();
      // 분석 초기화는 WbsState.selectProject에서 한 번에 처리합니다.
      // 이전 프로젝트의 파일 정보가 저장 바에 남지 않게 숨김(IR-11)
      document.getElementById('saveBar').classList.remove('visible');
      initFilters(); renderAll();
      resetMemberFilter();
      updateHistoryCount(); populateFileSelect(); renderMembersPage(); renderReqPage(); renderPostPage('weekly'); renderPostPage('minutes');
      const request = WbsState.beginRequest('project-latest');
      getCombinedHistoryList().then(all => {
        if (!WbsState.isCurrent(request)) return;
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

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function renderProjectList(...args) { return WbsManagement.projects.renderProjectList(...args); }

    // 프로젝트 상태 변경 — 목록이 아닌 프로젝트 수정 화면에서만 호출(2026-12-31). 자료는 삭제되지 않고 그대로 보존.
    // 반환값은 상태 변경이 실제로 이뤄졌는지(성공)이며, 호출부(onProjFormToggleStatus)가 수정 화면을 닫을지 판단하는 데 쓴다.
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function toggleProjectActive(...args) { return WbsManagement.projects.toggleProjectActive(...args); }

    // 목록의 삭제는 활성·비활성 상태와 무관하게 바로 제공: 경고 → 확인 → 비밀번호 재확인 → 삭제 진행 → 정리(2026-12-31, 목록 관리는 수정·삭제로 단순화)
    // 경고 문구에 3·4단계에서 추가된 요구사항·게시판·첨부파일도 포함(DF-037)
    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function deleteProjConfirm(...args) { return WbsManagement.projects.deleteProjConfirm(...args); }

    // COR-003 6단계: 기능 모듈로 연결하는 임시 호출 어댑터(8단계 제거).
    function doDeleteProject(...args) { return WbsManagement.projects.doDeleteProject(...args); }

    // 삭제한 프로젝트의 IndexedDB 캐시(분석 결과·구성원)를 함께 지움 — 되살아나 보이는 것을 막음(2단계 캐시 무효화)
    // COR-003: 기존 화면 호출을 유지하는 임시 서비스 어댑터(8단계 제거).
    function purgeProjectCache(projectId) { return WbsServices.cache.purgeProjectCache(projectId).catch(() => {}); }


    /* ===================== 초기 실행 ===================== */
    // COR-003 6단계: 남은 요구사항·게시판 8개 화면의 임시 렌더 포트만 연결합니다.
    function renderLegacyPage() {} // 8단계에서 임시 실행 포트 제거
    WbsRuntime.configure({ renderPage: renderLegacyPage,
      verifyPassword: async value => (await sha256Hex(value)) === ADMIN_PW_SHA256,
      afterLogin: runFileJanitor, closeReqReplaceModal, closeReqUploadErrorModal });
    WbsRuntime.init();
    WbsManagement.init();
    WbsRequirements.init();

    initFilters();
    updateProjectUI();
    renderAll();

    // 구버전 저장소 WbsAnalysisDB는 코드에서 제거하고 사용자 브라우저의 기존 공간은 건드리지 않음(DF-029)
    const startupRequest = WbsState.beginRequest('startup');
    initGenDB().then(() => {
      if (!WbsState.isCurrent(startupRequest)) return;
      updateSupabaseStatus();
      initSupabaseEvents();

      const client = getSupabaseClient();

      // 프로젝트가 로드된 후 분석 데이터를 복원하는 공통 함수
      function afterProjectLoaded(proj, initId) {
        if (!WbsState.isCurrent(startupRequest)) return;
        _currentProject = proj;
        WbsState.rememberProject(proj.id);
        updateProjectUI();
        updateHistoryCount();
        populateFileSelect();
        renderMembersPage();

        const request = WbsState.beginRequest('project-latest');
        const doLoadLatest = () => getCombinedHistoryList().then(all => {
          if (!WbsState.isCurrent(request)) return;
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
          WbsServices.analyses.getProjectRef(initId)
            .then(({ data }) => {
              if (!WbsState.isCurrent(request)) return;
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
        WbsServices.analyses.getProjectRef(initId)
          .then(({ data }) => {
            if (!data || !data.project_id) { fallback(); return; }
            return WbsServices.projects.get(data.project_id, true)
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
        WbsServices.projects.firstActive()
          .then(({ data, error }) => {
            if (error) { notifyFail(error.message); goToStart(); return; }
            if (!data || data.length === 0) { goToStart(); return; }
            afterProjectLoaded(data[0], initId);
          }).catch(e => { notifyFail(e.message); goToStart(); });
      }

      // 숫자가 아닌 ?id=(abc, <script> 등)는 조회하지 않음 — NaN으로 조회하면 Supabase 400 오류(DF-014)
      const rawInitId = new URLSearchParams(window.location.search).get('id');
      const initId = /^\d+$/.test(rawInitId || '') ? rawInitId : null;
      const savedProjId = WbsState.getSavedProject();
      // 새 공유 주소(?project=&item=#메뉴) — 요구사항 명세서·주간보고서·회의록 공통. 기존 ?id= 체계보다 우선(03 설계서 6장)
      const rawLinkProjectId = new URLSearchParams(window.location.search).get('project');
      const linkProjectId = /^\d+$/.test(rawLinkProjectId || '') ? Number(rawLinkProjectId) : null;

      function tryLoadByShareLink(fallback) {
        if (!linkProjectId || !client) { fallback(); return; }
        WbsServices.projects.get(linkProjectId)
          .then(({ data: proj }) => {
            if (!proj) { showToast('해당 자료를 찾을 수 없습니다.', 'err'); fallback(); return; }
            afterProjectLoaded(proj, null);   // WBS 분석 id는 이 링크와 무관하므로 전달하지 않음
          }).catch(() => fallback());
      }

      // 마지막으로 선택한 프로젝트(localStorage)를 열고, 없으면 첫 프로젝트 자동 로드
      function loadSavedProject() {
        if (!savedProjId) { tryAutoLoadFirstProject(initId); return; }
        const load = client
          ? WbsServices.projects.get(savedProjId)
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
            if (e && e.notFound) WbsState.forgetProject();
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
