// DF-048: DB 실패를 캐시 성공으로 바꾸지 않는 업무 저장 계약.
import { createAnalysesService } from '../js/services/analyses.js';
import { createMembersService } from '../js/services/members.js';
import { createProjectsService } from '../js/services/projects.js';
import { createPostsService } from '../js/services/posts.js';
import { createRequirementsService } from '../js/services/requirements.js';
import { createAttachmentsService } from '../js/services/attachments.js';
import { createStartupCoordinator } from '../js/core/startup.js';
import { createAppState } from '../js/core/app-state.js';
const entries=[];
function add(item,run){entries.push({id:'TC-U24-'+String(entries.length+1).padStart(3,'0'),group:'U24',item,exp:'true',run});}
function port(responses=[]){
 const calls=[];const client={from(table){const call={table,steps:[]};calls.push(call);const q={};
  for(const name of ['select','insert','update','delete','eq','order','limit','single','maybeSingle'])q[name]=(...args)=>{call.steps.push([name,...args]);return q;};
  q.then=(ok,fail)=>Promise.resolve(responses.shift()??{data:[],error:null}).then(ok,fail);return q;
 },storage:{from(){return{upload:async()=>({error:Error('[TEST] 저장 실패')})};}}};return{calls,client,getClient:()=>client};
}
async function fails(run,part){try{await run();return false;}catch(e){return e.message.includes(part);}}
add('분석 저장 DB 미연결은 캐시 쓰기 없이 차단',async()=>{let writes=0;const a=createAnalysesService({getClient:()=>null,cache:{genDbAdd:async()=>writes++}});return await fails(()=>a.saveFinal({},101,null),'DB 연결')&&writes===0;});
for(const op of ['mdbAdd','mdbPut','mdbDelete'])add('구성원 '+op+' DB 미연결은 브라우저 변경 없이 차단',async()=>{let writes=0;const a=createMembersService({getClient:()=>null,cache:{genMembersDbAdd:async()=>writes++,genMemberDbPut:async()=>writes++,genMemberDbDelete:async()=>writes++}});return await fails(()=>op==='mdbAdd'?a[op]({},101):a[op](301,{},101),'DB 연결')&&writes===0;});
add('구성원 조회 실패는 캐시 자료로 숨기지 않음',async()=>{let reads=0;const a=createMembersService({...port([{error:Error('[TEST] 조회 실패')}]),cache:{genMembersDbGetAll:async()=>{reads++;return[{}];}}});return await fails(()=>a.mdbGetAll(101),'조회 실패')&&reads===0;});
add('구성원 전체 조회 DB 미연결은 빈 목록으로 성공하지 않음',async()=>fails(()=>createMembersService({getClient:()=>null}).mdbGetEveryMember(),'DB 연결'));
add('분석 목록은 DB 값만 반환하고 캐시 조회 없음',async()=>{let reads=0;const a=createAnalysesService({...port([{data:[{id:201,file_name:'[TEST] DB',wbs_date:'2027-01-01'}]}]),cache:{genDbGetAll:async()=>{reads++;return[{id:999}];}}});const rows=await a.getCombinedHistoryList(101);return rows[0].id===201&&reads===0;});
add('메일 분석 상세도 DB 최신 값·원본·소속 사용',async()=>{let reads=0;const a=createAnalysesService({...port([{data:{id:201,project_id:101,file_name:'[TEST] 최신',file_data:'AQID',tasks:[],summary:{}}}]),cache:{genDbGet:async()=>{reads++;return{fileName:'[TEST] 과거'};}}});const r=await a.fetchFullRecord(201);return r.fileName==='[TEST] 최신'&&r.project_id===101&&new Uint8Array(r.fileData)[2]===3&&reads===0;});
add('DB에서 삭제된 분석은 이전 캐시로 복원하지 않음',async()=>{const a=createAnalysesService({...port([{data:null}]),cache:{genDbGet:async()=>({tasks:[1]})}});return await a.fetchFullRecord(201)===null;});
add('DB 분석 저장 실패는 로컬 대체 저장과 공유 ID 생성 없음',async()=>{let writes=0;const a=createAnalysesService({...port([{error:Error('[TEST] DB 실패')}]),cache:{genDbAdd:async()=>writes++}});return await fails(()=>a.saveFinal({},101,null),'DB 실패')&&writes===0;});
add('DB 저장 후 캐시 실패는 DB 성공을 취소하지 않음',async()=>{const a=createAnalysesService({...port([{data:[{id:201}]}]),cache:{genDbUpdate(){throw Error('[TEST] 캐시 차단');}}});const r=await a.saveFinal({},101,null);return r.id===201&&r.localOnly===false;});
add('DB 수정 결과0건은 추가 삽입하지 않고 오류',async()=>{const p=port([{data:[]}]);return await fails(()=>createAnalysesService({...p,cache:{}}).saveFinal({},101,201),'확인하지 못했습니다')&&p.calls.length===1&&p.calls[0].steps.some(s=>s[0]==='update');});
add('프로젝트 저장도 DB 미연결 명시 오류',async()=>fails(()=>createProjectsService({getClient:()=>null}).save({name:'[TEST] 입력'}),'DB 연결'));
add('게시판 저장도 DB 미연결 명시 오류',async()=>fails(()=>createPostsService({getClient:()=>null}).add(101,'weekly','[TEST]',{},''),'DB 연결'));
add('요구사항 저장도 DB 미연결 명시 오류',async()=>fails(()=>createRequirementsService({getClient:()=>null}).add(101,{code:'TEST',title:'[TEST]'},0),'DB 연결'));
add('첨부 메타데이터 조회 오류를 첨부0개로 숨기지 않음',async()=>fails(()=>createAttachmentsService(port([{error:Error('[TEST] 첨부 실패')}])).postFetchAttachments(501),'첨부 실패'));
add('첨부 원본 Storage 업로드 실패는 성공 키를 반환하지 않음',async()=>fails(()=>createAttachmentsService({...port(),randomUUID:()=> 'test'}).attachUploadFile(101,{name:'[TEST].pdf'}),'저장 실패'));
add('구성원용 프로젝트 목록 DB 오류도 전달',async()=>fails(()=>createProjectsService(port([{error:Error('[TEST] 목록 실패')}])).memberOptions(),'목록 실패'));
add('구성원 수정 결과0건은 저장 성공으로 처리하지 않음',async()=>fails(()=>createMembersService(port([{data:[]}])).mdbPut(301,{},101),'찾지 못했습니다'));
add('IndexedDB 차단 환경도 DB 초기 조회를 계속함',async()=>{let queries=0;const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};const state=createAppState({storage,session:storage});const startup=createStartupCoordinator({window:{location:{search:''}},state,services:{cache:{initGenDB:async()=>{throw Error('[TEST] 캐시 차단');}},supabase:{getSupabaseClient:()=>({})},projects:{firstActive:async()=>{queries++;return{data:[]};}}},ui:{toast:{showToast(){}}},project:{goToStart(){}},getFeatures:()=>({management:{upload:{updateSupabaseStatus(){},initSupabaseEvents(){}}}})});await startup.start();return queries===1;});
export const databaseCases=entries.map(({run,...c})=>({...c,code:`DatabaseContractRun('${c.id}')`,needF01:false}));
export async function runDatabaseCase(id){const c=entries.find(c=>c.id===id);if(!c)throw Error('알 수 없는 DB 계약 사례');return c.run();}
