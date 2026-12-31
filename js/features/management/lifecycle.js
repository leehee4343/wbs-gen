// COR-003 7단계: 공통 수명 모듈로 이전한 API의 임시 호환 경로.
export { createFeatureLifetime as createManagementLifetime, waitForFeatureTask as waitForManagementTask } from '../../core/feature-lifetime.js';
