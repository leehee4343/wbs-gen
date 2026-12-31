// COR-003 3단계: 업무 모듈·서비스·공통 상태를 조립한 뒤 기존 화면을 한 번 실행합니다.
import * as date from './domain/date.js';
import * as schedule from './domain/schedule.js';
import * as wbsParser from './domain/wbs-parser.js';
import * as requirements from './domain/requirements.js';
import * as report from './domain/report.js';
import * as validation from './domain/validation.js';
import { createAppState } from './core/app-state.js';
import { bindLegacyState } from './core/legacy-state.js';
import { createRuntime } from './core/runtime.js';
import { createSupabaseService } from './services/supabase-client.js';
import { createIndexedDbService } from './services/indexed-db.js';
import { createAnalysesService } from './services/analyses.js';
import { createProjectsService } from './services/projects.js';
import { createMembersService } from './services/members.js';
import { createRequirementsService } from './services/requirements.js';
import { createPostsService } from './services/posts.js';
import { createAttachmentsService } from './services/attachments.js';
import { createEmailService } from './services/email.js';

// 기존 인라인 이벤트와 단위 실행기의 전역 함수는 app.js의 임시 어댑터가 보존합니다.
// 이 연결은 화면 이전 후 8단계에서 제거합니다. 프로젝트 데이터는 넣지 않습니다.
window.WbsDomain = Object.freeze({ date, schedule, wbsParser, requirements, report, validation });
const state = createAppState({ storage: localStorage, session: sessionStorage });
const supabase = createSupabaseService({ storage: localStorage,
  getDeployment: () => window.WBS_SUPABASE_CONFIG, getSdk: () => window.supabase });
const getClient = supabase.getSupabaseClient;
const cache = createIndexedDbService({ getIndexedDB: () => indexedDB });
const services = {
  supabase, cache,
  analyses: createAnalysesService({ getClient, cache }),
  projects: createProjectsService({ getClient }),
  members: createMembersService({ getClient, cache }),
  requirements: createRequirementsService({ getClient }),
  posts: createPostsService({ getClient }),
  attachments: createAttachmentsService({ getClient }),
  email: createEmailService({ storage: localStorage, getDeployment: () => window.WBS_EMAILJS_CONFIG,
    getSdk: () => window.emailjs, getPageUrl: () => location.href })
};
window.WbsState = state;
window.WbsServices = Object.freeze(services);
bindLegacyState(window, state, supabase);
window.WbsRuntime = createRuntime({ document, window, state, services });
// 기존 실행기의 최초 경로 관찰만 보존합니다. 실제 소유자는 router입니다.
Object.defineProperty(window, '_startRoutePending', { configurable: true,
  get: () => window.WbsRuntime.router.isStartPending() });
const legacyScript = document.createElement('script');
legacyScript.src = new URL('./app.js', import.meta.url).href;
document.body.appendChild(legacyScript);
