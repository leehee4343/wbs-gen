// COR-003 8단계: 프로젝트 전환과 공통 셸 상태.
export function createProjectContext({ document, window, state, services, domain, ui, getFeatures, getWorkflow }) {
    function goToStart() {
      if (ui.router.openStartRoute()) return;
      ui.auth.requireAuth(state.getSnapshot().authed ? 'p-upload' : 'p-dash');
    }

    function selectProject(project) {
      state.selectProject(project, domain.date.startOfDay(new Date()));
      state.rememberProject(project.id);
      getWorkflow().updateUrlParam(null); // 다른 프로젝트의 ?id= 파라미터 제거
      ui.router.updateShareLinkParams(null, null); // 다른 프로젝트의 공유 링크(?project=&item=)도 제거
      updateProjectUI();
      getFeatures().management.projects.closeProjSwitchModal();
      getFeatures().management.projects.closeProjAddForm();
      // UI-18: 프로젝트가 바뀌면 이전 구성원·WBS·연동 입력 레이어를 닫는다.
      getFeatures().management.members.closeMemberForm();
      getFeatures().management.upload.closeUploadDialog();
      getFeatures().management.upload.closeSupabaseDialog();
      // 분석 초기화는 state.selectProject에서 한 번에 처리합니다.
      // 이전 프로젝트의 파일 정보가 저장 바에 남지 않게 숨김(IR-11)
      document.getElementById('saveBar').classList.remove('visible');
      getFeatures().schedule.tree.initFilters(); getFeatures().schedule.renderAll();
      getFeatures().management.members.resetMemberFilter();
      getWorkflow().updateHistoryCount(); getWorkflow().populateFileSelect(); getFeatures().management.members.renderMembersPage(); getFeatures().requirements.api.renderReqPage(); getFeatures().posts.api.renderPostPage('weekly'); getFeatures().posts.api.renderPostPage('minutes');
      const request = state.beginRequest('project-latest');
      services.analyses.getCombinedHistoryList(state.getSnapshot().project?.id).then(all => {
        if (!state.isCurrent(request)) return;
        const latest = all
          .filter(r => r.wbsDate && domain.date.parseDate(r.wbsDate))
          .sort((a, b) => b.wbsDate.localeCompare(a.wbsDate))[0];
        if (latest) getWorkflow().restoreAnalysis(latest.id);
        else goToStart();
      }).catch(error => { if (state.isCurrent(request)) { ui.toast.showToast('DB 분석 목록 조회 오류: ' + error.message, 'err'); goToStart(); } });
    }

    function updateProjectUI() {
      const name = state.getSnapshot().project ? state.getSnapshot().project.name : '프로젝트 미선택';
      const el = document.getElementById('sidebarProjectName');
      if (el) { el.textContent = name; el.title = name; }   // 말줄임된 긴 이름은 마우스 오버(title)로 전체 확인(가이드 긴 값 처리, DF-016)
      document.title = state.getSnapshot().project ? `${state.getSnapshot().project.name} | 프로젝트 관리` : '프로젝트 관리';
      const banner = document.getElementById('inactiveProjectBanner');
      if (banner) banner.hidden = !(state.getSnapshot().project && state.getSnapshot().project.is_active === false);
    }
 return { goToStart, selectProject, updateProjectUI };
}
