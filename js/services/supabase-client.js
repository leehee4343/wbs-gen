// COR-003 3단계: 주입한 연동 포트만 사용하며 화면 DOM과 현재 프로젝트 전역을 참조하지 않습니다.
export function createSupabaseService({ storage, getDeployment, getSdk, logger = console }) {
  let _supabaseClient = null;
  function getSupabaseConfig() {
    const localUrl = storage.getItem('WBS_SUPABASE_URL');
    const localKey = storage.getItem('WBS_SUPABASE_ANON_KEY');
    if (localUrl && localKey) {
      // 배포 설정과 같은 프로젝트 주소면 배포 설정의 전용 스키마(wbs_gen)도 함께 사용 — 없으면 public을 찾아 연동 실패(DF-021)
      const deployed = getDeployment() || {};
      const schema = deployed.schema && deployed.url === localUrl ? deployed.schema : undefined;
      return { url: localUrl, anonKey: localKey, schema };
    }
    if (getDeployment() && getDeployment().url && getDeployment().anonKey) {
      return getDeployment();
    }
    return { url: '', anonKey: '' };
  }

  function getSupabaseClient() {
    if (_supabaseClient) return _supabaseClient;
    const config = getSupabaseConfig();
    if (config.url && config.anonKey) {
      try {
        // 배포 설정에 schema가 있으면 그 스키마의 테이블을 사용(Pro 프로젝트의 전용 스키마 wbs_gen)
        _supabaseClient = getSdk().createClient(config.url, config.anonKey, config.schema ? { db: { schema: config.schema } } : undefined);
        return _supabaseClient;
      } catch (e) {
        logger.error("Supabase client init error:", e);
      }
    }
    return null;
  }
  function saveBrowserConfig(url, key) { storage.setItem('WBS_SUPABASE_URL', url); storage.setItem('WBS_SUPABASE_ANON_KEY', key); _supabaseClient = null; }
  function clearBrowserConfig() { storage.removeItem('WBS_SUPABASE_URL'); storage.removeItem('WBS_SUPABASE_ANON_KEY'); _supabaseClient = null; }
  function usesBrowserConfig() { return !!(storage.getItem('WBS_SUPABASE_URL') && storage.getItem('WBS_SUPABASE_ANON_KEY')); }
  function testConnection(client = getSupabaseClient()) { return client.from('wbs_gen_projects').select('id').limit(1); }
  function getCachedClient() { return _supabaseClient; }
  function setCachedClient(client) { _supabaseClient = client; }
    return { getSupabaseConfig, getSupabaseClient, saveBrowserConfig, clearBrowserConfig, usesBrowserConfig, testConnection, getCachedClient, setCachedClient };
}
