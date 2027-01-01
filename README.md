# WBS 일정 분석 프로그램

정적 웹 애플리케이션입니다. 별도 서버 없이 GitHub Pages에서 실행할 수 있으며, WBS 엑셀을 브라우저에서 분석합니다.

## 구성

- 진입점: `index.html` → `js/main.js` (빌드 없는 Vanilla JS, ES modules)
- 업무 로직: `js/domain/`의 날짜·일정·WBS 파싱·요구사항·보고·검증 모듈
- 연동 서비스: `js/services/`의 Supabase·IndexedDB·분석·프로젝트·구성원·요구사항·게시판·첨부·메일 모듈
- 공통 상태: `js/core/app-state.js`에서 선택 프로젝트·분석·인증과 비동기 요청 문맥 관리. 기능 모듈은 주입한 상태 소유자에 직접 접근
- 공통 실행: `js/core/routes.js`, `router.js`, `view-loader.js`, `auth.js`, `runtime.js`에서 주소·화면 생명주기·인증 관리. `application.js`가 상태·서비스·기능을 조립하고 `startup.js`, `project-context.js`, `analysis-workflow.js`가 초기 복원·프로젝트 전환·분석 작업을 소유
- 공통 UI: `js/ui/`의 셸·모달·알림·페이징·인쇄. 공통 이벤트는 위임 방식으로 한 번 등록하고 해제 가능
- 일정 화면 6개: `views/schedule/` 정적 HTML과 `js/features/schedule/` 모델·컨트롤러·이벤트. 관리 화면은 `views/management/`와 `js/features/management/`로 분리했습니다. 요구사항 2개 화면은 `views/requirements/`와 `js/features/requirements/`, 주간보고서·회의록 6개 화면은 `views/posts/`와 `js/features/posts/`로 분리했습니다. 총 18개 화면과 9개 팝업을 검증한 뒤 앱을 실행합니다.
- 스타일: `css/style.css`가 `css/common/` 5개와 `css/features/` 2개를 기존 선언 순서로 불러옵니다.
- 공통 표시 함수: `js/ui/format.js`. 각 기능 모듈에서 직접 사용합니다.
- 설정: `config/supabase.config.js`, `config/emailjs.config.js`, `config/mail-defaults.js` (기존 메일 기본값)
- 데이터베이스: Supabase 스키마 `wbs_gen` (테이블 `wbs_gen_projects`, `wbs_gen_members`, `wbs_gen_analyses`). 새 환경은 `sql/supabase_setup_wbs_gen.sql`로 생성

## 메뉴

- 대시보드: 비밀번호 없이 조회
- 일정·공정율 분석(펼침·접힘): 금주 한 일, 차주 할 일, 지연 업무, WBS 전체 일정 (비밀번호 없이 조회)
- 관리자 전용 서비스(펼침·접힘): 프로젝트 관리, WBS 업데이트, 분석 결과 조회, 구성원 관리, 일정 관련 메일보내기 (관리자 비밀번호 필요)

## GitHub Pages에서 메일 발송 활성화

메일 직접 발송은 EmailJS 브라우저 SDK를 사용합니다. GitHub Pages는 서버 비밀값을 안전하게 보관할 수 없으므로, **EmailJS Public Key만** 사용해야 합니다. Private Key, 메일 비밀번호, API Secret은 저장소에 절대 올리지 마세요.

1. EmailJS에서 메일 서비스와 템플릿을 만듭니다.
2. 템플릿에 아래 변수를 연결합니다.

   - 받는 사람: `{{to_email}}`
   - 참조: `{{cc_email}}`
   - 제목: `{{subject}}`
   - 본문(굵은 글씨 등 서식 포함): HTML 편집 모드에서 `{{{message_html}}}` 사용. 기존 `{{message}}`는 평문이므로 본문에서 제거
   - 회신 주소: `{{reply_to}}`
   - 발신 표시명: `{{from_name}}`

3. [config/emailjs.config.js](config/emailjs.config.js)의 `publicKey`, `serviceId`, `templateId`, `fromName`, `replyTo`를 입력합니다. `replyTo`에는 회신을 받을 업무용 이메일을 입력합니다.
4. EmailJS 대시보드에서 허용 도메인/Origin 제한을 사용 중이라면 다음을 등록합니다.

   - `https://<GitHub-사용자명>.github.io`
   - 프로젝트 사이트: `https://<GitHub-사용자명>.github.io/<저장소명>/`

5. 변경사항을 GitHub 기본 브랜치에 올린 뒤 **Settings → Pages → Deploy from a branch**에서 해당 브랜치와 `/(root)`를 선택합니다.
6. 배포 사이트에서 `구성원 관리`에 수신자를 등록하고, `일정 관련 메일보내기`에서 테스트 메일을 발송합니다.

메일 편집기에서 굵게 보여도 EmailJS 템플릿에 `{{message}}`가 설정되어 있으면 수신 메일에는 서식이 나타나지 않습니다. 기본 메일 앱으로 대체 발송하는 경우에도 본문은 평문으로 전달됩니다.

`config/emailjs.config.js`가 비어 있으면 메일 메뉴에서 브라우저별 임시 설정을 입력할 수 있으며, 이 경우 설정은 해당 브라우저에만 저장됩니다. 배포 환경에서는 설정 파일 방식이 권장됩니다.

### 로컬 테스트

프로젝트 수행연도 저장 시 `year` 컬럼 오류가 나면 해당 DB에 연도 추가가 반영되지 않은 상태입니다. 관리자가 Supabase SQL Editor에서 `sql/migrate_project_year.sql`을 적용한 뒤 저장을 다시 시도합니다(DF-047). 이 SQL은 `wbs_gen.wbs_gen_projects`에 nullable 정수 컬럼과 인덱스를 추가하고 API 스키마를 갱신합니다. 기존 프로젝트 값은 자동으로 채우거나 변경하지 않습니다. 2027-01-01 사용자 승인에 따라 대상 DB에 적용했으며, `[TEST]` 프로젝트에서 연도 등록·수정·null 삭제와 전체 업무 저장·재조회 18항목을 검증했습니다.

macOS에서는 프로젝트 폴더의 **`로컬 프로그램 시작.command`를 더블클릭**합니다. Python 3으로 로컬 서버를 실행하고 기본 브라우저에서 `http://localhost:8777/index.html`을 엽니다. 종료하려면 실행된 터미널에서 `Ctrl+C`를 누릅니다.

같은 프로젝트의 캐시 방지 서버가 이미 실행 중이면 브라우저만 다시 엽니다. 이전 방식의 서버가 있으면 기존 터미널에서 `Ctrl+C`로 종료하고 실행 파일을 다시 엽니다. 다른 프로그램이 8777 포트를 사용 중이면 안내 후 종료합니다. Python 3이 설치되어 있어야 하며, 실행 파일은 프로젝트 폴더에 둡니다.

터미널에서는 프로젝트 폴더에서 `./로컬\ 프로그램\ 시작.command`를 실행합니다. 실행 파일은 HTML·JavaScript·CSS 등의 응답에 `Cache-Control: no-store`를 적용해 수정 전후 파일이 섞이는 것을 방지합니다(DF-046). 이전 서버에서 접속한 탭은 서버 교체 후 `Command+Shift+R`로 한 번 새로고침합니다. 일반 `python3 -m http.server`에는 이 캐시 방지 처리가 없습니다. ES module을 사용하므로 `index.html`을 더블클릭하지 않습니다. 로컬에서도 기존 Supabase 설정을 사용하므로 저장·삭제 시험은 `[TEST]` 프로젝트에서만 진행합니다.

업무·상태·서비스 모듈은 브라우저나 DB 없이 Node.js 22 이상에서 검증할 수 있습니다. 서비스 시험은 가상 포트만 사용합니다.

```sh
node --test tests/domain.test.mjs tests/services.test.mjs tests/core.test.mjs tests/schedule.test.mjs tests/management.test.mjs tests/content.test.mjs tests/integration.test.mjs tests/request-context.test.mjs tests/database.test.mjs
```

<!-- PE-017: 삭제된 app.js 실행·미완료 단계라는 과거 설명을 최종 모듈 구조로 정정. -->
배포할 때는 `index.html`, `js/main.js`, `js/domain/`, `js/core/`, `js/services/`, `js/ui/`, `js/features/`, `views/`, `css/`, `config/`를 포함한 검증된 파일 묶음을 함께 반영합니다. GitHub Pages의 `/wbs-gen/` 하위 경로에서도 상대 import 경로를 사용합니다.

현재 18개 화면과 9개 팝업은 모두 정적 HTML과 기능 컨트롤러로 분리되어 있습니다. main과 application이 준비·조립하며, 삭제된 `app.js`를 실행하거나 기존 함수·상태를 운영 전역에 연결하지 않습니다. 초기 준비 실패 시 “다시 시도” 버튼을 제공합니다.

공통 `js/core/screen-controller.js`와 AbortSignal로 화면별 이벤트를 등록·해제합니다. 기능별 요청·타이머·파일 읽기와 편집기·첨부 수명은 각 기능 모듈이 관리하고, 앱 종료 시 공통 이벤트와 진행 요청도 정리합니다.

로컬에서도 같은 방식으로 실제 발송을 시험할 수 있습니다. `config/emailjs.config.js` 또는 메일 메뉴의 브라우저 설정에 세 식별자를 입력하고, EmailJS의 허용 도메인에 `http://localhost`를 추가한 뒤 로컬 서버 주소로 접속하세요. `file://` 주소는 EmailJS의 도메인 제한에 걸릴 수 있어 권장하지 않습니다.

## 주의

- GitHub Pages는 정적 호스팅입니다. 프로젝트·구성원·WBS 원본/분석·요구사항·주간보고서·회의록·첨부 메타데이터는 Supabase DB에, 게시판 첨부 원본은 Supabase Storage에 저장합니다. 업무 저장은 DB 성공을 확인해야 완료되며 연결 실패나 저장 실패를 브라우저 저장으로 대체하지 않습니다(DF-048). WBS 불러오기·다운로드도 DB의 최신 값을 조회합니다. IndexedDB는 DB 저장 후의 사본만 보관하며 사용이 차단되어도 DB 업무를 실행할 수 있습니다. 기존 브라우저 자료를 자동 삭제하지 않습니다. 로그인 상태·선택 프로젝트·연결 설정 등 사용자 환경 설정은 브라우저에 유지합니다.
- EmailJS 공개 식별자는 클라이언트에 노출됩니다. EmailJS 쪽에서 도메인 제한, 발송 한도 및 스팸 방지 옵션을 설정하세요.
- 관리자 메뉴 비밀번호는 현재 클라이언트 코드 기반의 간단한 화면 보호입니다. 실제 권한 관리는 서버 인증이 필요합니다.

요구사항·게시판의 DOM 조회와 이벤트 위임은 `js/ui/feature-dom.js`, 요청·화면 수명은 `js/core/feature-lifetime.js`를 사용합니다. 첨부파일은 게시판별 임시 소유권을 추적하고, 화면 이탈 후 늦게 끝난 업로드를 정리합니다. 초기화는 한 번만 수행하며 종료 시 화면·공통 이벤트와 진행 요청을 정리합니다. `app.js`와 전역 함수/상태 연결 및 재내보내기 호환 파일은 제거했습니다.
