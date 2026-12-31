// COR-003 8단계: 기존 메일 담당자·기본 제목의 읽기 전용 설정.
const MAIL_OWNER = { name: '이희성', title: '이사', email: 'leehee4343@gmail.com' };
    const MAIL_DEFAULT_SUBJECT = `안녕하세요. ${MAIL_OWNER.name} ${MAIL_OWNER.title}입니다. (차주 주간보고서 작성요청의 건)`;
export function getMailDefaults() { return { owner: MAIL_OWNER, subject: MAIL_DEFAULT_SUBJECT }; }
