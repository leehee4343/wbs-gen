// COR-003 2단계: 업무 모듈을 먼저 준비한 뒤 기존 화면을 한 번 실행합니다.
import * as date from './domain/date.js';
import * as schedule from './domain/schedule.js';
import * as wbsParser from './domain/wbs-parser.js';
import * as requirements from './domain/requirements.js';
import * as report from './domain/report.js';
import * as validation from './domain/validation.js';

// 기존 인라인 이벤트와 단위 실행기의 전역 함수는 app.js의 임시 어댑터가 보존합니다.
// 이 연결은 화면 이전 후 8단계에서 제거합니다. 프로젝트 데이터는 넣지 않습니다.
window.WbsDomain = Object.freeze({ date, schedule, wbsParser, requirements, report, validation });
const legacyScript = document.createElement('script');
legacyScript.src = new URL('./app.js', import.meta.url).href;
document.body.appendChild(legacyScript);
