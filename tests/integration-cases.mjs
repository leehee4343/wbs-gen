// COR-003 8단계: 공통 분석 작업과 요청 폐기의 실제 모듈 계약. 운영 서비스는 사용하지 않습니다.
import { createAppState } from '../js/core/app-state.js';
import { createAnalysisWorkflow } from '../js/core/analysis-workflow.js';
import * as date from '../js/domain/date.js';
import * as schedule from '../js/domain/schedule.js';
import * as wbsParser from '../js/domain/wbs-parser.js';
const entries = [];
function add(item, run, expected) { entries.push({ id: 'TC-U22-' + String(entries.length + 1).padStart(3,'0'), group:'U22', item, exp:JSON.stringify(expected), run }); }
const tick = () => new Promise(resolve => setTimeout(resolve,0));
function harness() {
  const values=new Map(), storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const state=createAppState({baseline:date.parseDate('2026-10-14'),storage,session:storage});state.setProject({id:101,is_active:true});
  const nodes=new Map(), calls=[], messages=[];
  const document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:'기존',hidden:false,classList:{remove:()=>calls.push('hide-save')}});return nodes.get(id);}};
  let url=new URL('https://example.com/wbs-gen/?project=101&item=401#requirements-table');
  const window={XLSX:{utils:{decode_range(){},sheet_to_json(){}}},location:{get href(){return url.href;}},history:{replaceState:(_a,_b,v)=>{url=new URL(v);}}};
  const services={supabase:{getSupabaseClient:()=>({})},cache:{genDbGet:async()=>null,genDbUpdate:async()=>{}},analyses:{getCombinedHistoryList:async()=>[],getCloudRecord:async()=>({data:null}),base64ToArrayBuffer:()=>null}};
  const features={schedule:{tree:{initFilters:()=>calls.push('filters')},renderAll:()=>calls.push('render')},management:{upload:{renderUploadHistory:()=>calls.push('upload-list')}}};
  const ui={toast:{showToast:(...a)=>messages.push(a)},router:{openStartRoute:()=>false},auth:{requireAuth:page=>calls.push(page)}};
  const project={goToStart:()=>calls.push('start')};
  const workflow=createAnalysisWorkflow({document,window,state,services,domain:{date,schedule,wbsParser},ui,getFeatures:()=>features,getProject:()=>project});
  return {state,document,window,services,workflow,calls,messages,getUrl:()=>url};
}
add('종료 시 모든 진행 요청을 무효화',()=>{const h=harness(),a=h.state.beginRequest('a'),b=h.state.beginRequest('b');h.state.invalidateRequests();return[h.state.isCurrent(a),h.state.isCurrent(b)];},[false,false]);
add('무효화 후 새 요청은 정상 문맥',()=>{const h=harness();h.state.beginRequest('a');h.state.invalidateRequests();return h.state.isCurrent(h.state.beginRequest('a'));},true);
add('요청 무효화는 선택 데이터와 인증을 보존',()=>{const h=harness();h.state.setValue('authed',true);h.state.invalidateRequests();return[h.state.getSnapshot().project.id,h.state.getSnapshot().authed];},[101,true]);
add('파일 선택 목록은 현재 프로젝트만 조회',async()=>{const h=harness();let id;h.services.analyses.getCombinedHistoryList=async x=>{id=x;return[{id:201,wbsDate:'2026-10-14'}];};h.workflow.populateFileSelect(201);await tick();return[id,h.document.getElementById('fileSelect').innerHTML.includes('selected'),h.document.getElementById('fileSelect').innerHTML.includes('2026.10.14')];},[101,true,true]);
add('프로젝트 전환 뒤 이전 파일 목록 응답 폐기',async()=>{const h=harness();let done;h.services.analyses.getCombinedHistoryList=()=>new Promise(r=>done=r);h.workflow.populateFileSelect();h.state.setProject({id:102});done([{id:201,wbsDate:'2026-10-14'}]);await tick();return h.document.getElementById('fileSelect').innerHTML;},'기존');
add('같은 프로젝트의 나중 파일 목록 요청 우선',async()=>{const h=harness(),replies=[];h.services.analyses.getCombinedHistoryList=()=>new Promise(r=>replies.push(r));h.workflow.populateFileSelect();h.workflow.populateFileSelect();replies[1]([{id:202,wbsDate:'2026-10-21'}]);await tick();replies[0]([{id:201,wbsDate:'2026-10-14'}]);await tick();const t=h.document.getElementById('fileSelect').innerHTML;return[t.includes('2026.10.21'),t.includes('2026.10.14')];},[true,false]);
add('이력이 없으면 공통 건수 배지 숨김',async()=>{const h=harness();h.workflow.updateHistoryCount();await tick();return h.document.getElementById('navCountHistory').hidden;},true);
add('이력 건수 배지와 업로드 목록 동시 갱신',async()=>{const h=harness();h.services.analyses.getCombinedHistoryList=async()=>[{},{}];h.workflow.updateHistoryCount();await tick();return[h.document.getElementById('navCountHistory').textContent,h.calls.includes('upload-list')];},[2,true]);
add('이전 프로젝트의 이력 배지 응답 폐기',async()=>{const h=harness();let done;h.services.analyses.getCombinedHistoryList=()=>new Promise(r=>done=r);h.workflow.updateHistoryCount();h.state.setProject({id:102});done([{}]);await tick();return h.document.getElementById('navCountHistory').textContent;},'');
add('분석 주소 갱신은 프로젝트·항목·화면 보존',()=>{const h=harness();h.workflow.updateUrlParam(201);return[h.state.getSnapshot().analysisId,h.getUrl().searchParams.get('project'),h.getUrl().searchParams.get('item'),h.getUrl().hash];},[201,'101','401','#requirements-table']);
add('분석 ID 해제는 다른 공유 인자 보존',()=>{const h=harness();h.workflow.updateUrlParam(201);h.workflow.updateUrlParam(null);return[h.state.getSnapshot().analysisId,h.getUrl().searchParams.has('id'),h.getUrl().searchParams.get('project')];},[null,false,'101']);
add('빈 파일 선택은 분석 조회를 실행하지 않음',async()=>{const h=harness();let n=0;h.services.cache.genDbGet=async()=>{n++;};h.workflow.onFileSelectChange('');await tick();return n;},0);
add('파일 선택 문자열은 숫자 분석 ID로 조회',async()=>{const h=harness();let id;h.services.analyses.getCloudRecord=async x=>{id=x;return {data:null};};h.workflow.onFileSelectChange('201');await tick();return id;},201);
add('다른 프로젝트의 DB 분석은 적용 차단',async()=>{const h=harness();h.services.analyses.getCloudRecord=async()=>({data:{project_id:102,tasks:[{}]}});h.workflow.restoreAnalysis(201);await tick();return[h.state.getSnapshot().tasks.length,h.calls.includes('start')];},[0,true]);
add('같은 프로젝트 DB 분석은 공통 상태와 화면 갱신',async()=>{const h=harness();h.services.analyses.getCloudRecord=async()=>({data:{id:201,project_id:101,tasks:[],file_name:'[TEST] 분석',wbs_date:'2026-10-14'}});h.workflow.restoreAnalysis(201);await tick();return[h.state.getSnapshot().sourceName,h.state.getSnapshot().analysisId,h.calls.includes('render'),h.calls.includes('hide-save')];},['[TEST] 분석',201,true,true]);
add('전환 뒤 늦은 DB 분석 결과는 화면 적용 차단',async()=>{const h=harness();let done;h.services.analyses.getCloudRecord=()=>new Promise(r=>done=r);h.workflow.restoreAnalysis(201);h.state.setProject({id:102});done({data:{project_id:101,tasks:[{}],file_name:'[TEST] 이전'}});await tick();return[h.state.getSnapshot().tasks.length,h.messages.length];},[0,0]);
add('종료 뒤 늦은 분석 결과는 적용 차단',async()=>{const h=harness();let done;h.services.analyses.getCloudRecord=()=>new Promise(r=>done=r);h.workflow.restoreAnalysis(201);h.state.invalidateRequests();done({data:{project_id:101,tasks:[{}]}});await tick();return h.state.getSnapshot().tasks.length;},0);
add('저장 요약과 같으면 경고 없음',()=>{const h=harness();h.workflow.warnIfSummaryChanged({total:0,planRate:0,actualRate:0});return h.messages.length;},0);
add('저장 요약과 다르면 기존 비교 안내 표시',()=>{const h=harness();h.workflow.warnIfSummaryChanged({total:2});return h.messages.some(x=>x[0].includes('TASK 2→0건')&&x[1]==='err');},true);
add('이전 로컬 전용 분석은 저장 완료 자료로 적용하지 않음',()=>{const h=harness();h.workflow.loadAnalysisRecord({tasks:[],fileName:'[TEST] 로컬',wbsDate:'2026-10-14',localOnly:true},201);return[h.state.getSnapshot().sourceName,h.state.getSnapshot().analysisId,h.getUrl().searchParams.has('id')];},['',null,false]);
export const integrationCases=entries.map(({run,...c})=>({...c,code:`IntegrationContractRun('${c.id}')`,needF01:false}));
export async function runIntegrationCase(id){const c=entries.find(c=>c.id===id);if(!c)throw Error('알 수 없는 통합 사례');return c.run();}
