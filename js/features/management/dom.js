// COR-003 7단계: 공통 DOM 모듈로 이전한 API의 임시 호환 경로.
export { createFeatureDom as createManagementDom, bindFeatureEvents as bindManagementEvents, toggleFeaturePanel as toggleManagementPanel } from '../../ui/feature-dom.js';
