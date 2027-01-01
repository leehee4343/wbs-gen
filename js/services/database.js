// DF-048: 업무 데이터의 저장·조회는 DB 연결을 필수로 하며 브라우저 저장으로 대체하지 않습니다.
export function requireDatabaseClient(getClient) {
  const client = getClient();
  if (!client) throw new Error('DB 연결이 필요합니다. 연결 설정과 네트워크를 확인한 뒤 다시 시도하세요.');
  return client;
}
