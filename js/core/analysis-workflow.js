// COR-003 8단계: 분석 복원·파일 선택·다운로드의 공통 작업.
export function createAnalysisWorkflow({ document, window, state, services, domain, ui, getFeatures, getProject }) {
  const parser = domain.wbsParser.createWbsParser({ decodeRange: window.XLSX.utils.decode_range, sheetToJson: window.XLSX.utils.sheet_to_json });
  const parseWbsWorkbook = parser.parseWbsWorkbook;
    function populateFileSelect(activeId) {
      const request = state.beginRequest('file-select');
      services.analyses.getCombinedHistoryList(state.getSnapshot().project?.id).then(all => {
        if (!state.isCurrent(request)) return;
        const sel = document.getElementById('fileSelect');
        if (!sel) return;
        const dates = [...new Set(all.map(r => r.wbsDate))].sort((a, b) => b.localeCompare(a));
        sel.innerHTML = '<option value="">날짜 선택</option>' +
          dates.map(d => {
            const rec = all.find(r => r.wbsDate === d);
            return `<option value="${rec.id}"${rec.id === activeId ? ' selected' : ''}>${domain.date.fmtDot(d)}</option>`;
          }).join('');
      });
    }

    function onFileSelectChange(idStr) {
      if (!idStr) return;
      restoreAnalysis(Number(idStr));
    }

    function updateHistoryCount() {
      const request = state.beginRequest('history-count');
      getFeatures().management.upload.renderUploadHistory();   // 저장·삭제·프로젝트 전환 때마다 업로드 목록도 함께 갱신(DF-023)
      services.analyses.getCombinedHistoryList(state.getSnapshot().project?.id).then(list => {
        if (!state.isCurrent(request)) return;
        const badge = document.getElementById('navCountHistory');
        if (list.length > 0) {
          badge.textContent = list.length;
          badge.hidden = false;
        } else {
          badge.hidden = true;
        }
      });
    }

    function updateUrlParam(id) {
      state.setValue('analysisId', id || null);
      try {
        const url = new URL(window.location.href);
        if (id) url.searchParams.set('id', id);
        else url.searchParams.delete('id');
        window.history.replaceState(null, '', url.toString());
      } catch(e) {}
    }

    function restoreAnalysis(id) {
      const request = state.beginRequest('analysis-input');
      services.cache.genDbGet(id).then(r => {
        if (!state.isCurrent(request)) return;
        if (r && r.tasks) {
          // 프로젝트를 빠르게 전환한 뒤 뒤늦게 도착한 호출이 다른 프로젝트 화면에 이전 프로젝트 데이터를 덮어쓰지 않도록 함(DF-034)
          if (state.getSnapshot().project && r.project_id != null && r.project_id !== state.getSnapshot().project.id) {
            updateUrlParam(null);
            getProject().goToStart();
            return;
          }
          loadAnalysisRecord(r, id);
        } else {
          const client = services.supabase.getSupabaseClient();
          if (client) {
            ui.toast.showToast('클라우드에서 데이터를 불러오는 중...', 'info');
            services.analyses.getCloudRecord(id).then(({ data, error }) => {
              if (!state.isCurrent(request)) return;
              if (error) throw error;
              if (!data) { ui.toast.showToast('저장 레코드를 찾을 수 없습니다.', 'err'); return; }
              if (state.getSnapshot().project && data.project_id !== state.getSnapshot().project.id) {
                updateUrlParam(null);
                getProject().goToStart();
                return;
              }
              const fileData = data.file_data ? services.analyses.base64ToArrayBuffer(data.file_data) : null;
              const record = {
                id: data.id, savedAt: data.saved_at, wbsDate: data.wbs_date,
                fileName: data.file_name, fileData, tasks: data.tasks, summary: data.summary
              };
              services.cache.genDbUpdate(data.id, record).catch(() => {});
              loadAnalysisRecord(record, data.id);
              updateHistoryCount();
              populateFileSelect(data.id);
            // DF-045: 전환·종료 뒤 늦은 실패 알림도 현재 문맥에 적용하지 않습니다.
            }).catch(err => { if (state.isCurrent(request)) ui.toast.showToast('클라우드 불러오기 오류: ' + err.message, 'err'); });
          } else {
            ui.toast.showToast('저장 레코드를 찾을 수 없습니다 (클라우드 미연동).', 'err');
          }
        }
      // DF-045: 캐시 읽기 실패에도 성공 응답과 동일한 문맥 검사를 적용합니다.
      }).catch(err => { if (state.isCurrent(request)) ui.toast.showToast('불러오기 오류: ' + err.message, 'err'); });
    }

    function warnIfSummaryChanged(saved) {
      if (!saved || saved.total == null) return;
      const now = {
        total: state.getSnapshot().tasks.length,
        planRate: +domain.schedule.calcPlanRate(state.getSnapshot().tasks, state.getSnapshot().baseline).toFixed(1),
        actualRate: +domain.schedule.calcActualRate(state.getSnapshot().tasks).toFixed(1)
      };
      const diffs = [];
      if (now.total !== saved.total) diffs.push(`TASK ${saved.total}→${now.total}건`);
      if (saved.planRate != null && Math.abs(now.planRate - saved.planRate) > 0.1) diffs.push(`계획 공정율 ${saved.planRate}→${now.planRate}%`);
      if (saved.actualRate != null && Math.abs(now.actualRate - saved.actualRate) > 0.1) diffs.push(`실적 공정율 ${saved.actualRate}→${now.actualRate}%`);
      if (diffs.length) ui.toast.showToast(`저장 당시 요약과 다시 분석한 결과가 다릅니다(${diffs.join(', ')}). 원본 파일 인식을 확인하세요.`, 'err');
    }

    function loadAnalysisRecord(r, id) {
      let tasks = r.tasks;
      // 예전 버전에서 저장된 분석 결과는 계획 시트의 완료값을 들고 있을 수 있습니다.
      // 원본 엑셀 데이터가 있으면 다시 파싱해 완료 여부를 실적 시트 기준으로 보정합니다.
      if (r.fileData && window.XLSX) {
        try {
          const workbook = window.XLSX.read(new Uint8Array(r.fileData), { type: 'array', cellDates: true });
          const reparsed = parseWbsWorkbook(workbook);
          if (reparsed.tasks && reparsed.tasks.length > 0) tasks = reparsed.tasks;
        } catch (e) {
          console.warn('Saved workbook reparse failed:', e);
        }
      }

      state.setAnalysis({ tasks, sourceName: r.fileName, fileBuffer: r.fileData,
        baseline: domain.date.startOfDay(domain.date.parseDate(r.wbsDate)), analysisId: r.localOnly ? null : id });
      getFeatures().schedule.tree.initFilters();
      getFeatures().schedule.renderAll();
      document.getElementById('saveBar').classList.remove('visible');   // 이미 저장된 결과를 불러온 것이므로 최종 저장 안내를 띄우지 않음(DF-023)
      ui.toast.showToast(`"${r.fileName}" (기준일 ${domain.date.fmtDot(r.wbsDate)})을 불러왔습니다.`, 'ok');
      warnIfSummaryChanged(r.summary);
      updateUrlParam(r.localOnly ? null : id);   // 브라우저에만 저장된 결과는 공유 링크를 만들지 않음(IR-14)
      if (!ui.router.openStartRoute()) ui.auth.requireAuth('p-dash');
    }

    function downloadAnalysisFile(id) {
      const request = state.beginRequest('analysis-download');
      services.cache.genDbGet(id).then(r => {
        if (!state.isCurrent(request)) return;
        if (r && r.fileData) {
          triggerFileDownload(r.fileName, r.fileData);
        } else {
          const client = services.supabase.getSupabaseClient();
          if (client) {
            ui.toast.showToast('클라우드에서 파일 데이터를 가져오는 중...', 'info');
            services.analyses.getCloudFile(id)
              .then(({ data, error }) => {
                if (!state.isCurrent(request)) return;
                if (error) throw error;
                if (!data || !data.file_data) { ui.toast.showToast('저장된 파일 데이터가 없습니다.', 'err'); return; }
                triggerFileDownload(data.file_name, services.analyses.base64ToArrayBuffer(data.file_data));
              }).catch(err => { if (state.isCurrent(request)) ui.toast.showToast('다운로드 오류: ' + err.message, 'err'); });
          } else {
            ui.toast.showToast('저장된 파일 데이터가 없습니다.', 'err');
          }
        }
      }).catch(err => { if (state.isCurrent(request)) ui.toast.showToast('다운로드 오류: ' + err.message, 'err'); });
    }

    function triggerFileDownload(fileName, fileBuffer) {
      const blob = new Blob([fileBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      ui.toast.showToast(`"${fileName}" 다운로드 시작`, 'ok');
    }
 return { populateFileSelect, onFileSelectChange, updateHistoryCount, updateUrlParam, restoreAnalysis, warnIfSummaryChanged, loadAnalysisRecord, downloadAnalysisFile, triggerFileDownload , parseWbsWorkbook };
}
