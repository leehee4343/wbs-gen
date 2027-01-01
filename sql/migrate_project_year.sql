-- DF-047: 기존 설치에 누락된 프로젝트 수행연도 컬럼만 추가합니다.
-- Supabase personal-projects의 SQL Editor에서 승인 후 실행합니다.
-- 대상: wbs_gen.wbs_gen_projects. 기존 프로젝트 값과 다른 스키마는 변경하지 않습니다.
begin;
set local lock_timeout = '5s';
alter table wbs_gen.wbs_gen_projects add column if not exists year integer;
create index if not exists wbs_gen_projects_year_idx on wbs_gen.wbs_gen_projects (year);
notify pgrst, 'reload schema';
commit;

-- 실행 후 확인: year 컬럼이 조회되면 API 스키마 갱신까지 완료된 상태입니다.
select year from wbs_gen.wbs_gen_projects limit 0;
