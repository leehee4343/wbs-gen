// COR-003 8단계: 단일 모듈 진입점. 화면·공통 작업의 실제 소유자는 core/application입니다.
import { createApplication } from './core/application.js';
export const application = createApplication({ document, window });
let starting = null, started = false;
function showStartupError(error) {
  console.error('화면 준비 오류:', error);
  document.querySelector('[data-startup-error]')?.remove();
  const box = document.createElement('div'); box.className = 'card'; box.dataset.startupError = ''; box.setAttribute('role', 'alert');
  const message = document.createElement('p'); message.textContent = '해당 자료를 찾을 수 없습니다.';
  const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'btn btn-primary'; retry.textContent = '다시 시도';
  retry.addEventListener('click', () => { retry.disabled = true; startApplication(); });
  box.append(message, retry); document.querySelector('main').prepend(box);
}
export function startApplication() {
  if (started || starting) return starting;
  starting = application.init().then(() => { started = true; document.querySelector('[data-startup-error]')?.remove(); })
    .catch(showStartupError).finally(() => { starting = null; });
  return starting;
}
startApplication();
