// COR-003: 기존 18개 주소·접근 범위·사이드바 별칭을 단일 목록으로 보존합니다.
export const PAGE_ROUTES = {
  'p-dash': 'dashboard', 'p-this': 'this-week', 'p-next': 'next-week', 'p-delay': 'delay',
  'p-all': 'schedule', 'p-req': 'requirements', 'p-req-table': 'requirements-table',
  'p-weekly': 'weekly', 'p-weekly-view': 'weekly-view', 'p-weekly-form': 'weekly-form',
  'p-minutes': 'minutes', 'p-minutes-view': 'minutes-view', 'p-minutes-form': 'minutes-form',
  'p-projects': 'projects', 'p-upload': 'upload', 'p-history': 'history', 'p-members': 'members', 'p-mail': 'mail'
};
export const NAV_ALIAS = {
  'p-req': 'p-req-table',
  'p-weekly-view': 'p-weekly', 'p-weekly-form': 'p-weekly',
  'p-minutes-view': 'p-minutes', 'p-minutes-form': 'p-minutes'
};
export const PROTECTED_PAGES = new Set(['p-projects', 'p-upload', 'p-members', 'p-mail', 'p-weekly-form', 'p-minutes-form']);   // 관리자 전용 서비스 메뉴 전체(DF-024) + 게시판 작성·수정 페이지(2026-12-29 목록/상세/등록·수정 페이지 분리). 목록·상세는 기존처럼 공개 조회

export function createPageRegistry(controllers = {}, pages = {}) {
  return Object.freeze(Object.entries(PAGE_ROUTES).map(([pageId, route]) => Object.freeze({
    pageId, route, navPageId: NAV_ALIAS[pageId] || pageId, protected: PROTECTED_PAGES.has(pageId),
    templateUrl: pages[pageId]?.templateUrl || null,
    createController: pages[pageId]?.createController || controllers[pageId] || (() => ({}))
  })));
}
