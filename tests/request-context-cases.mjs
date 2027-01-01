// DF-045: 프로젝트 전환·종료 뒤 이전 요청의 실패/대체 경로도 폐기합니다.
import { createAppState } from '../js/core/app-state.js';
import { createAnalysisWorkflow } from '../js/core/analysis-workflow.js';
import { createStartupCoordinator } from '../js/core/startup.js';
const entries = [];
const tick = () => new Promise(resolve => setTimeout(resolve,0));
function add(item,run){entries.push({id:'TC-U23-'+String(entries.length+1).padStart(3,'0'),group:'U23',item,exp:'true',run});}
function context(){
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
 const state=createAppState({storage,session:storage}),messages=[],navigations=[];state.setProject({id:101});
 const window={location:{search:''},XLSX:{utils:{}}};
 const services={cache:{initGenDB:async()=>{},genDbGet:async()=>null},supabase:{getSupabaseClient:()=>({})},analyses:{getCombinedHistoryList:async()=>[],getProjectRef:async()=>({data:null})},projects:{firstActive:async()=>({data:[]})}};
 const domain={wbsParser:{createWbsParser:()=>({parseWbsWorkbook(){}})},date:{parseDate:x=>x}};
 const ui={toast:{showToast:(...args)=>messages.push(args)}},project={goToStart:()=>navigations.push('start')};
 const features={management:{upload:{updateSupabaseStatus(){},initSupabaseEvents(){}}}};
 const workflow=createAnalysisWorkflow({document:{},window,state,services,domain,ui,getFeatures:()=>features,getProject:()=>project});
 const startup=createStartupCoordinator({window,state,services,domain,ui,workflow,project,getFeatures:()=>features});
 return{state,services,messages,navigations,workflow,startup};
}
add('프로젝트 전환 뒤 이전 DB 읽기 실패 알림 폐기',async()=>{const h=context();let reject;h.services.analyses.getCloudRecord=()=>new Promise((_r,j)=>reject=j);h.workflow.restoreAnalysis(201);h.state.setProject({id:102});reject(Error('[TEST] 이전 오류'));await tick();return h.messages.length===0;});
add('프로젝트 전환 뒤 이전 클라우드 실패 알림 폐기',async()=>{const h=context();let reject;h.services.analyses.getCloudRecord=()=>new Promise((_r,j)=>reject=j);h.workflow.restoreAnalysis(201);await tick();const before=h.messages.length;h.state.setProject({id:102});reject(Error('[TEST] 이전 오류'));await tick();return h.messages.length===before;});
add('앱 종료 요청 무효화 뒤 이전 실패 알림 폐기',async()=>{const h=context();let reject;h.services.analyses.getCloudRecord=()=>new Promise((_r,j)=>reject=j);h.workflow.restoreAnalysis(201);h.state.invalidateRequests();reject(Error('[TEST] 종료 후 오류'));await tick();return h.messages.length===0;});
add('초기 자동 선택의 늦은 실패가 새 화면을 이동하지 않음',async()=>{const h=context();let reject;h.services.projects.firstActive=()=>new Promise((_r,j)=>reject=j);await h.startup.start();h.state.setProject({id:102});reject(Error('[TEST] 초기 응답 오류'));await tick();return h.messages.length===0&&h.navigations.length===0;});
add('이전 저장 프로젝트의 늦은 없음 응답이 새 선택을 지우지 않음',async()=>{const h=context();h.state.rememberProject(101);let resolve;h.services.projects.get=()=>new Promise(r=>resolve=r);await h.startup.start();h.state.setProject({id:102});h.state.rememberProject(102);resolve({data:null,error:{code:'PGRST116'}});await tick();return h.state.getSavedProject()==='102'&&h.navigations.length===0;});
add('초기 자동 선택의 늦은 빈 목록이 새 화면을 이동하지 않음',async()=>{const h=context();let resolve;h.services.projects.firstActive=()=>new Promise(r=>resolve=r);await h.startup.start();h.state.setProject({id:102});resolve({data:[],error:null});await tick();return h.navigations.length===0;});
add('현재 프로젝트 DB 실패는 기존 오류 안내 유지',async()=>{const h=context();h.services.analyses.getCloudRecord=async()=>{throw Error('[TEST] 현재 오류');};h.workflow.restoreAnalysis(201);await tick();return h.messages.length===1&&h.messages[0][0].includes('불러오기 오류:');});
add('현재 초기 자동 선택 실패는 기존 안내와 대체 이동 유지',async()=>{const h=context();h.services.projects.firstActive=async()=>{throw Error('[TEST] 현재 오류');};await h.startup.start();await tick();return h.messages.length===1&&h.navigations.length===1;});
export const requestContextCases=entries.map(({run,...c})=>({...c,code:`RequestContextContractRun('${c.id}')`,needF01:false}));
export async function runRequestContextCase(id){const c=entries.find(c=>c.id===id);if(!c)throw Error('알 수 없는 요청 문맥 사례');return c.run();}
