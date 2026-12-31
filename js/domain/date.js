// COR-003 2단계: 기존 동작을 보존한 순수 업무 모듈. DOM·저장소·전역 상태를 참조하지 않습니다.
export function parseDate(s) { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }

export function fmt(d) { if (!d) return '-'; const y = d.getFullYear(), m = ('0' + (d.getMonth() + 1)).slice(-2), dd = ('0' + d.getDate()).slice(-2); return `${y}-${m}-${dd}`; }

export function fmtDot(v) { const s = v instanceof Date ? fmt(v) : (v || ''); return s ? s.replace(/-/g, '.') : '-'; }

export function fmtShort(d) { return d ? fmtDot(d) : '-'; }

export function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

export function startOfDay(d) { const r = new Date(d); r.setHours(0, 0, 0, 0); return r; }

export function getWeekRange(date) {
  const d = startOfDay(date);
  const day = d.getDay();
  const diffToMon = (day === 0 ? -6 : 1 - day);
  const mon = addDays(d, diffToMon);
  const sun = addDays(mon, 6);
  return [mon, sun];
}

export function rangesOverlap(s1, e1, s2, e2) { return s1 <= e2 && s2 <= e1; }

export function fmtDateTime(value) {
  const d = new Date(value);
  if (!value || isNaN(d)) return '-';
  return fmtDot(startOfDay(d)) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}

export function fmtSavedAt(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}.${('0'+(d.getMonth()+1)).slice(-2)}.${('0'+d.getDate()).slice(-2)} ${('0'+d.getHours()).slice(-2)}:${('0'+d.getMinutes()).slice(-2)}`;
}
