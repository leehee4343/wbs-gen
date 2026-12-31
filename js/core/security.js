// COR-003 8단계: 기존 화면 확인 방식을 유지하는 검증 모듈. 서버 권한 인증을 대신하지 않습니다.
const ADMIN_PW_SHA256 = '3e7c3d4cf5be91eca62500b41e292c3474ecc0329156d11f682b609c42828df7';
    async function sha256Hex(text) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
export async function verifyAdministratorPassword(value) { return (await sha256Hex(value)) === ADMIN_PW_SHA256; }
