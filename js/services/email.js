// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
export function createEmailService({ storage, getDeployment, getSdk, getPageUrl, now = () => new Date() }) {

  function getEjsConfig() {
    // emailjs.config.js는 GitHub Pages 배포용 공통 설정입니다.
    // 값이 모두 있으면 로컬 설정보다 우선하여 모든 방문자에게 동일하게 적용합니다.
    const deployed = getDeployment() || {};
    const local = {
      publicKey:  storage.getItem('ejs_pub') || '',
      serviceId:  storage.getItem('ejs_svc') || '',
      templateId: storage.getItem('ejs_tpl') || '',
      fromName:   storage.getItem('ejs_from_name') || '',
      replyTo:    storage.getItem('ejs_reply_to') || ''
    };
    const isDeployed = !!(deployed.publicKey && deployed.serviceId && deployed.templateId);
    const source = isDeployed ? deployed : local;
    return {
      publicKey: source.publicKey || '',
      serviceId: source.serviceId || '',
      templateId: source.templateId || '',
      fromName: source.fromName || '',
      replyTo: source.replyTo || '',
      source: isDeployed ? 'deployment' : 'browser'
    };
  }

  function isEjsConfigured() {
    const c = getEjsConfig();
    // EmailJS 발송에 필수인 값은 공개 키·서비스 ID·템플릿 ID뿐입니다.
    // 발신 표시명과 회신 주소는 템플릿에서 선택적으로 사용할 수 있으므로,
    // 이전 버전에서 저장한 3개 항목 설정도 계속 사용할 수 있게 둡니다.
    return !!(c.publicKey && c.serviceId && c.templateId);
  }

  function getEmailJsErrorMessage(err) {
    const raw = String((err && (err.text || err.message)) || JSON.stringify(err) || '알 수 없는 오류');
    const msg = raw.toLowerCase();
    if (msg.includes('origin') || msg.includes('domain') || msg.includes('block')) {
      return '도메인이 허용되지 않았습니다. EmailJS에 현재 주소(localhost 또는 GitHub Pages)를 허용 도메인으로 등록하세요.';
    }
    if (msg.includes('public key') || msg.includes('service') || msg.includes('template') || msg.includes('not found')) {
      return 'EmailJS Public Key, Service ID, Template ID와 템플릿 상태를 확인하세요.';
    }
    return raw;
  }
  function saveBrowserConfig({ publicKey, serviceId, templateId, fromName, replyTo }) {
    const values = [publicKey, serviceId, templateId, fromName, replyTo];
    ['ejs_pub','ejs_svc','ejs_tpl','ejs_from_name','ejs_reply_to'].forEach((key, i) => storage.setItem(key, values[i]));
  }
  function clearBrowserConfig() { ['ejs_pub','ejs_svc','ejs_tpl','ejs_from_name','ejs_reply_to'].forEach(key => storage.removeItem(key)); }
  function hasSdk() { return !!getSdk(); }
  function buildPayload(toEmails, ccEmails, subject, body, bodyHtml, cfg = getEjsConfig()) {
    return { to_email: toEmails.join(', '), cc_email: ccEmails.join(', '), from_name: cfg.fromName,
      reply_to: cfg.replyTo, subject, message: body, message_html: bodyHtml,
      sent_at: now().toLocaleString('ko-KR'), page_url: getPageUrl().split('#')[0] };
  }
  function send(cfg, payload) {
    return Promise.resolve().then(() => {
      const sdk = getSdk();
      sdk.init({ publicKey: cfg.publicKey });
      return sdk.send(cfg.serviceId, cfg.templateId, payload);
    });
  }
  function buildMailto(toEmails, ccEmails, subject, body) {
    const params = [];
    if (ccEmails.length) params.push('cc=' + encodeURIComponent(ccEmails.join(',')));
    params.push('subject=' + encodeURIComponent(subject)); params.push('body=' + encodeURIComponent(body));
    return 'mailto:' + toEmails.join(',') + '?' + params.join('&');
  }
    return { getEjsConfig, isEjsConfigured, getEmailJsErrorMessage, saveBrowserConfig, clearBrowserConfig, hasSdk, buildPayload, send, buildMailto };
}
