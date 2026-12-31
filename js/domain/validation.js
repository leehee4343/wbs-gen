// COR-003 2단계: 기존 동작을 보존한 순수 업무 모듈. DOM·저장소·전역 상태를 참조하지 않습니다.
export const ATTACH_ALLOWED_EXT = ['hwp', 'hwpx', 'docx', 'xlsx', 'pptx', 'pdf', 'zip', 'jpg', 'jpeg', 'png'];

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

export function isValidMobile(value) {
  return /^(010\d{8}|01[16789]\d{7,8})$/.test(String(value ?? '').replace(/[\s-]/g, ''));
}

export function formatMobile(value) {
  const raw = String(value ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('01')) return digits.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
  if (digits.length === 10 && digits.startsWith('01')) return digits.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
  return raw;
}

export function postEscapeOrFilter(s) { return String(s).replace(/[\\,()]/g, c => '\\' + c); }

export function postBodyIsEmpty(delta) {
  const ops = delta && delta.ops;
  if (!ops || !ops.length) return true;
  return ops.every(op => typeof op.insert === 'string' && op.insert.trim() === '');
}

export function attachExt(name) { const m = /\.([a-z0-9]+)$/i.exec(String(name || '').trim()); return m ? m[1].toLowerCase() : ''; }

export function attachIsAllowed(file) { return ATTACH_ALLOWED_EXT.includes(attachExt(file.name)); }

export function formatBytes(n) {
  if (n == null) return '-';
  if (n < 1024) return n + 'B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + 'KB';
  return (n / 1024 / 1024).toFixed(1) + 'MB';
}
