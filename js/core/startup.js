// COR-003 8단계: 공유 주소 → 분석 주소 → 저장 프로젝트 → 첫 활성 프로젝트 순서의 초기 복원.
export function createStartupCoordinator({ window, state, services, domain, ui, workflow, project, getFeatures }) {
 function start() {
    const startupRequest = state.beginRequest('startup');
    // DF-048: 브라우저 캐시가 차단되어도 DB 업무를 시작할 수 있습니다.
    return services.cache.initGenDB().catch(() => {}).then(() => {
      if (!state.isCurrent(startupRequest)) return;
      getFeatures().management.upload.updateSupabaseStatus();
      getFeatures().management.upload.initSupabaseEvents();

      const client = services.supabase.getSupabaseClient();

      // 프로젝트가 로드된 후 분석 데이터를 복원하는 공통 함수
      function afterProjectLoaded(proj, initId) {
        if (!state.isCurrent(startupRequest)) return;
        state.setProject(proj);
        state.rememberProject(proj.id);
        project.updateProjectUI();
        workflow.updateHistoryCount();
        workflow.populateFileSelect();
        getFeatures().management.members.renderMembersPage();

        const request = state.beginRequest('project-latest');
        const doLoadLatest = () => {
          // DF-045: 초기 복원의 대체 조회도 현재 프로젝트 요청에서만 시작합니다.
          if (!state.isCurrent(request)) return;
          return services.analyses.getCombinedHistoryList(state.getSnapshot().project?.id).then(all => {
            if (!state.isCurrent(request)) return;
            const latest = all
              .filter(r => r.wbsDate && domain.date.parseDate(r.wbsDate))
              .sort((a, b) => {
                const byWbsDate = b.wbsDate.localeCompare(a.wbsDate);
                return byWbsDate || String(b.savedAt || '').localeCompare(String(a.savedAt || ''));
              })[0];
            if (latest) workflow.restoreAnalysis(latest.id);
            else project.goToStart();
          }).catch(error => { if (state.isCurrent(request)) { ui.toast.showToast('DB 분석 목록 조회 오류: ' + error.message, 'err'); project.goToStart(); } });
        };

        if (initId && client) {
          services.analyses.getProjectRef(initId)
            .then(({ data }) => {
              if (!state.isCurrent(request)) return;
              if (data && data.project_id === proj.id) workflow.restoreAnalysis(Number(initId));
              else { workflow.updateUrlParam(null); doLoadLatest(); }
            }).catch(() => doLoadLatest());
        } else {
          doLoadLatest();
        }
      }

      // ?id= 파라미터로 분석 레코드를 역추적해 프로젝트 자동 로드 (인증 불요)
      function tryLoadByAnalysisId(initId, fallback) {
        // DF-045: 이미 전환·종료된 초기 실행의 성공/실패/대체 처리를 중단합니다.
        if (!state.isCurrent(startupRequest)) return;
        if (!initId || !client) { fallback(); return; }
        services.analyses.getProjectRef(initId)
          .then(({ data }) => {
            if (!state.isCurrent(startupRequest)) return;
            if (!data || !data.project_id) { fallback(); return; }
            return services.projects.get(data.project_id, true)
              .then(({ data: proj, error }) => {
                if (error || !proj) { fallback(); return; }
                afterProjectLoaded(proj, initId);
              });
          }).catch(() => { if (state.isCurrent(startupRequest)) fallback(); });
      }

      // Supabase에서 첫 번째 프로젝트를 자동 로드 (프로젝트 미선택 브라우저용)
      function tryAutoLoadFirstProject(initId) {
        // DF-045: 이미 전환·종료된 초기 실행의 성공/실패/대체 처리를 중단합니다.
        if (!state.isCurrent(startupRequest)) return;
        if (!client) { project.goToStart(); return; }
        // 접속 실패는 "프로젝트 없음"과 구분해 알림 — 빈 화면만 보이지 않게(IR-16)
        const notifyFail = msg => ui.toast.showToast('클라우드(Supabase)에 접속하지 못했습니다. 네트워크 또는 연결 설정을 확인하세요. (' + msg + ')', 'err');
        // 자동 선택에서도 비활성 프로젝트가 노출되지 않도록 활성 프로젝트만 대상으로 함(2단계)
        services.projects.firstActive()
          .then(({ data, error }) => {
            if (!state.isCurrent(startupRequest)) return;
            if (error) { notifyFail(error.message); project.goToStart(); return; }
            if (!data || data.length === 0) { project.goToStart(); return; }
            afterProjectLoaded(data[0], initId);
          }).catch(e => { if (state.isCurrent(startupRequest)) { notifyFail(e.message); project.goToStart(); } });
      }

      // 숫자가 아닌 ?id=(abc, <script> 등)는 조회하지 않음 — NaN으로 조회하면 Supabase 400 오류(DF-014)
      const rawInitId = new URLSearchParams(window.location.search).get('id');
      const initId = /^\d+$/.test(rawInitId || '') ? rawInitId : null;
      const savedProjId = state.getSavedProject();
      // 새 공유 주소(?project=&item=#메뉴) — 요구사항 명세서·주간보고서·회의록 공통. 기존 ?id= 체계보다 우선(03 설계서 6장)
      const rawLinkProjectId = new URLSearchParams(window.location.search).get('project');
      const linkProjectId = /^\d+$/.test(rawLinkProjectId || '') ? Number(rawLinkProjectId) : null;

      function tryLoadByShareLink(fallback) {
        // DF-045: 이미 전환·종료된 초기 실행의 성공/실패/대체 처리를 중단합니다.
        if (!state.isCurrent(startupRequest)) return;
        if (!linkProjectId || !client) { fallback(); return; }
        services.projects.get(linkProjectId)
          .then(({ data: proj }) => {
            if (!state.isCurrent(startupRequest)) return;
            if (!proj) { ui.toast.showToast('해당 자료를 찾을 수 없습니다.', 'err'); fallback(); return; }
            afterProjectLoaded(proj, null);   // WBS 분석 id는 이 링크와 무관하므로 전달하지 않음
          }).catch(() => { if (state.isCurrent(startupRequest)) fallback(); });
      }

      // 마지막으로 선택한 프로젝트(localStorage)를 열고, 없으면 첫 프로젝트 자동 로드
      function loadSavedProject() {
        // DF-045: 이미 전환·종료된 초기 실행의 성공/실패/대체 처리를 중단합니다.
        if (!state.isCurrent(startupRequest)) return;
        if (!savedProjId) { tryAutoLoadFirstProject(initId); return; }
        const load = client
          ? services.projects.get(savedProjId)
              .then(({ data, error }) => {
                if (!state.isCurrent(startupRequest)) return;
                if (data) return data;
                // 프로젝트가 실제로 없을 때(0건, PGRST116)만 저장값을 지우고, 접속 오류면 다음 접속을 위해 유지(DF-019)
                const err = new Error('not found');
                err.notFound = !error || error.code === 'PGRST116';
                throw err;
              })
          : Promise.reject(new Error('no client'));

        load.then(proj => afterProjectLoaded(proj, initId))
          .catch(e => {
            if (!state.isCurrent(startupRequest)) return;
            if (e && e.notFound) state.forgetProject();
            tryAutoLoadFirstProject(initId);
          });
      }

      // 공유 링크가 있으면 그 결과의 프로젝트를 먼저 엶 — 마지막 선택 프로젝트가 달라도 공유 링크가 그 프로젝트로 열리게(DF-033)
      // 우선순위: ?project=(신규 공유 주소) → ?id=(기존 분석 결과 주소) → 마지막 선택 프로젝트 → 첫 프로젝트
      const fallbackChain = () => { if (initId) tryLoadByAnalysisId(initId, loadSavedProject); else loadSavedProject(); };
      if (linkProjectId) tryLoadByShareLink(fallbackChain);
      else fallbackChain();
    }).catch(() => {
      if (state.isCurrent(startupRequest)) project.goToStart();
    });

 }
 return { start };
}
