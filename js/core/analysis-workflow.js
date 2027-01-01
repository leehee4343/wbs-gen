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
      }).catch(err => { if (state.isCurrent(request)) { const sel = document.getElementById('fileSelect'); if (sel) sel.innerHTML = '<option value="">날짜 조회 실패</option>'; ui.toast.showToast('DB 분석 목록 조회 오류: ' + err.message, 'err'); } });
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
      }).catch(err => { if (state.isCurrent(request)) ui.toast.showToast('DB 분석 건수 조회 오류: ' + err.message, 'err'); });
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
      // DF-048: 캐시 존재 여부와 무관하게 DB의 최신 레코드를 조회합니다.
      if (!services.supabase.getSupabaseClient()) {
        ui.toast.showToast('DB 연결이 필요합니다. 연결 설정과 네트워크를 확인한 뒤 다시 시도하세요.', 'err');
        return;
      }
      return services.analyses.getCloudRecord(id).then(({ data, error }) => {
        if (!state.isCurrent(request)) return;
        if (error) throw error;
        if (!data) { ui.toast.showToast('저장 레코드를 찾을 수 없습니다.', 'err'); return; }
        if (state.getSnapshot().project && data.project_id !== state.getSnapshot().project.id) {
          updateUrlParam(null); getProject().goToStart(); return;
        }
        const record = {
          id: data.id, project_id: data.project_id, savedAt: data.saved_at, wbsDate: data.wbs_date,
          fileName: data.file_name, fileData: data.file_data ? services.analyses.base64ToArrayBuffer(data.file_data) : null,
          tasks: data.tasks, summary: data.summary, localOnly: false
        };
        Promise.resolve().then(() => services.cache.genDbUpdate(data.id, record)).catch(() => {});
        loadAnalysisRecord(record, data.id);
        updateHistoryCount(); populateFileSelect(data.id);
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
      // DF-048: 이전 브라우저 전용 자료는 DB 저장 완료로 취급하지 않습니다.
      if (r.localOnly) { ui.toast.showToast('브라우저 전용 분석은 원본 파일을 다시 업로드해 DB에 저장하세요.', 'err'); return; }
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
        baseline: domain.date.startOfDay(domain.date.parseDate(r.wbsDate)), analysisId: id });
      getFeatures().schedule.tree.initFilters();
      getFeatures().schedule.renderAll();
      document.getElementById('saveBar').classList.remove('visible');   // 이미 저장된 결과를 불러온 것이므로 최종 저장 안내를 띄우지 않음(DF-023)
      ui.toast.showToast(`"${r.fileName}" (기준일 ${domain.date.fmtDot(r.wbsDate)})을 불러왔습니다.`, 'ok');
      warnIfSummaryChanged(r.summary);
      updateUrlParam(id);   // DF-048: DB에서 확인한 분석에만 공유 ID를 부여합니다.
      if (!ui.router.openStartRoute()) ui.auth.requireAuth('p-dash');
    }

    function downloadAnalysisFile(id) {
      const request = state.beginRequest('analysis-download');
      // DF-048: 파일 원본도 DB에서 받아 삭제·갱신된 데이터를 캐시로 되살리지 않습니다.
      if (!services.supabase.getSupabaseClient()) {
        ui.toast.showToast('DB 연결이 필요합니다. 연결 설정과 네트워크를 확인한 뒤 다시 시도하세요.', 'err'); return;
      }
      return services.analyses.getCloudFile(id).then(({ data, error }) => {
        if (!state.isCurrent(request)) return;
        if (error) throw error;
        if (!data?.file_data) { ui.toast.showToast('저장된 파일 데이터가 없습니다.', 'err'); return; }
        triggerFileDownload(data.file_name, services.analyses.base64ToArrayBuffer(data.file_data));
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
