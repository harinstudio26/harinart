# 하린 게시판 Supabase 설치·보안 안내

## 적용 전
- 운영 배포는 이 작업에 포함하지 않습니다. 먼저 별도 Supabase 테스트 프로젝트에서 검증하세요.
- SQL Editor의 postgres 또는 postgres 권한 마이그레이션 연결로 migrations/202612300001_harin_board.sql 전체를 실행합니다. anon/authenticated로 실행하지 마세요.
- 기존 서비스 테이블은 건드리지 않으며 harin_ 신규 테이블/함수/정책을 추가합니다. 재실행해도 게시글·역할·게시판 설정을 초기화하지 않습니다. 시드 INSERT는 충돌 시 기존 값을 유지합니다.
- 버킷 harin-board-files가 기존에 있으면 공개 여부를 false, 용량 제한을 3MiB로 고정합니다. 기존 파일을 삭제하지 않습니다. 동일 버킷을 다른 용도로 재사용하지 마세요.

## 관리자 지정: 반드시 회원가입 이후
앱에서 관리자 계정으로 사용할 정확한 이메일로 먼저 가입하고 필요한 이메일 인증을 마칩니다. 첫 가입자를 자동 관리자로 만들지 않습니다. 아래 이메일을 본인의 가입 이메일로 수정하고 SQL Editor에서 실행합니다. 소문자 변환이나 부분 일치 없이 정확한 이메일을 한 명만 찾습니다.

~~~sql
do $$
declare wanted_email text := '여기에_실제_가입한_이메일'; target uuid; n integer;
begin
 select count(*) into n from auth.users where email = wanted_email;
 if n <> 1 then raise exception '정확히 한 명의 가입 계정을 확인해야 합니다. 발견: %', n; end if;
 select id into target from auth.users where email = wanted_email;
 insert into public.harin_roles(user_id,role) values(target,'admin')
 on conflict(user_id) do update set role='admin',updated_at=now();
end $$;
~~~

로그인한 관리자는 관리자 화면에서 학생·회원·관리자 역할을 관리합니다. 마지막 관리자 한 명을 강등하거나 삭제할 수 없습니다. 먼저 다른 계정을 관리자로 지정해야 합니다. auth 메타데이터 role 값은 어떤 권한도 부여하지 않습니다. 역할 행의 사용자 식별자는 변경할 수 없고 변경 시각은 DB에서 기록합니다.

## 서버 환경과 Storage 흐름
- 공개 Supabase URL/publishable key와 서버 전용 SUPABASE_S3_ENDPOINT, SUPABASE_S3_REGION, SUPABASE_S3_ACCESS_KEY_ID, SUPABASE_S3_SECRET_ACCESS_KEY가 필요합니다. Storage → S3에서 표시된 접속 정보를 사용합니다. HARIN_EVENT_SECRET은 비식별 통계용으로 별도 생성합니다. 비밀 키는 NEXT_PUBLIC_ 접두사를 쓰지 않으며 브라우저·응답·로그에 노출하지 마세요.
- DB 조회/변경은 사용자의 JWT로 요청합니다. 서버 자격 증명으로 앱 DB 조회를 대신하지 마세요. S3 키는 모든 버킷에 접근하고 RLS를 우회하므로 서버에서 검증을 끝낸 Storage 쓰기/삭제에만 사용합니다. 레거시 service_role JWT나 sb_secret_ Bearer 전달은 사용하지 않습니다.
- 파일은 1개당 3MiB(3,145,728바이트), 게시글당 최대 5개입니다. 파일 개수는 부모 게시글 행 잠금으로 동시 업로드 때도 제한합니다.
- 허용 MIME: JPEG, PNG, WebP, GIF, PDF, ZIP, DOCX, PPTX. HTML, SVG, JS, 임의 octet-stream, XLSX, HWP는 거부합니다. ZIP/Office 실제 내용 및 파일 서명 검증은 서버 책임입니다.
- 먼저 사용자 JWT로 attachment 행을 만듭니다. 경로는 uploader UUID/post UUID/attachment UUID.확장자입니다. 업로더·부모·경로·MIME·크기는 생성 후 변경할 수 없습니다.
- 그 다음 서버가 본문 바이트/서명/압축 파일 구조/권한을 검증하고 서버 전용 S3 인증으로 Storage에 업로드합니다. 실패하면 생성한 메타데이터를 삭제하고 실패를 사용자에게 표시합니다.
- anon/authenticated는 정확히 일치하는 메타데이터가 있어도 Storage INSERT/UPDATE/DELETE를 직접 못 합니다. 기존 다른 permissive 정책이 있어도 Harin 버킷 restrictive 정책이 우회를 차단합니다. SELECT는 게시글/게시판 권한을 따릅니다.
- 삭제는 사용자 JWT로 권한 확인 → 서버 전용 S3 인증으로 Storage 객체 삭제 → 사용자 JWT로 attachment 행 삭제 순서입니다. 글 삭제 전에 첨부 객체들을 먼저 삭제하세요. DB cascade는 Storage 객체를 자동 정리하지 않습니다.
- 서명 URL은 60초처럼 짧게 발급합니다. 이미 발급한 URL은 그 만료까지 유효할 수 있습니다. bucket은 절대 public으로 바꾸지 마세요.

## 접근 규칙
- 모든 신규 테이블에 RLS를 켭니다. SECURITY DEFINER 함수는 postgres 소유/빈 search_path로 고정하고 모든 테이블·함수 참조는 스키마를 명시합니다. 트리거 함수 직접 실행 권한은 회수합니다.
- 메뉴용 게시판 제목/설명은 활성+메뉴 표시인 경우 비회원에게 공개합니다. 숨김/비활성 게시판은 관리자만 확인합니다. 메뉴 메타데이터 공개가 본문 접근 허용을 뜻하지 않습니다.
- 본문은 게시판 read_access와 글 access를 모두 만족해야 합니다. 구매 권한은 해당 자료에 대한 유효한 관리자 확인 entitlements만 인정하며 학생/회원 역할을 구매자로 간주하지 않습니다.
- 신청·문의는 access를 owner로 강제하고 JSON consent가 실제 boolean true일 때만 저장합니다. 제목·본문·상세 개인정보·첨부·답변 모두 본인/관리자에게만 보입니다.
- 본인 초안은 본인이 볼 수 있습니다. 비관리자는 초안을 수정할 수 있지만 공개·고정·접근·상태·게시판·작성자 명의를 변경할 수 없습니다. 이미 공개된 글의 본문 변경도 관리자만 허용하여 승인 후 내용을 바꾸는 우회를 막습니다.
- author_id는 관리자도 변경 불가합니다. 다른 게시판 카테고리 연결은 복합 FK로 차단합니다. 자료가 있는 게시판 kind는 변경할 수 없습니다.
- 모집 상태: scheduled/open/closed/completed. 신청: received/consulting/confirmed/completed/cancelled. 문의: received/answered/closed. 나머지는 빈 문자열입니다. 모집 기본 scheduled, 신청·문의 기본 received입니다.
- 구매 권한은 자료 게시판 글에만 부여하며 주문번호·실제 확인 메모가 필수입니다. verified_by는 요청한 관리자의 auth.uid()로 DB가 덮어씁니다. 외부 주문 진위는 관리자가 직접 검증해야 합니다.
- 조회 원본/방문자 키는 관리자만 조회합니다. 익명에게도 허용된 counts RPC는 읽을 수 있는 글의 집계만 반환합니다.

## RPC 사용
- harin_is_admin(), harin_can_read_post(uuid): 현재 요청 사용자 기준 boolean.
- harin_record_event(p_post_id,p_event_type,p_attachment_id,p_visitor_key): view/download, 방문자 키 1~128자 필수. 서버는 별도 HARIN_EVENT_SECRET으로 사용자 식별자 또는 IP와 UTC 날짜를 HMAC 처리한 비식별 값을 사용합니다. view는 글/방문자/UTC일당 1회, download는 유효한 같은 글의 첨부를 지정해야 합니다. IP/이메일을 visitor_key에 넣지 마세요. 익명 통계 조작 방지는 별도 서버 속도 제한도 병행하세요.
- harin_post_counts(p_post_ids uuid[]): 최대 100개 ID. 읽을 수 있는 글만 post_id/views/downloads 반환합니다.
- harin_stats(): 관리자 전용 totals 및 per_post 집계.
- harin_rate_limit('write'|'upload'): 로그인 전용 시간당 write 30회/upload 60회. 원자적으로 증분하며 초과하면 false. 서버에서 각 변경 전에 호출하세요. 비공개 카운터는 클라이언트가 읽거나 초기화하지 못합니다. 오래된 카운터의 운영상 보존/삭제는 관리 작업으로 별도 수행하세요.

## PostgreSQL CI 실행
로컬 인터넷 설치는 수행하지 않았습니다. PostgreSQL 15+ 및 psql이 준비된 CI에서 반드시 폐기 가능한 빈 DB를 사용합니다.

~~~sh
DATABASE_URL='postgresql://postgres:TEST_PASSWORD@localhost:5432/harin_test' sh tests/harin-db/run.sh
~~~

bootstrap.sql은 CI 전용 auth.uid/auth.users/storage 스텁 및 의도적으로 위험한 기존 Storage 정책을 만듭니다. 운영 Supabase에서 실행하면 안 됩니다. run.sh는 마이그레이션을 두 번 적용한 다음 integration.sql의 실제 role/JWT 시뮬레이션 테스트를 수행합니다. 권한 없는 UPDATE/DELETE가 예외 대신 0행이 되는 PostgreSQL RLS 동작도 검증합니다. 데이터 픽스처는 마지막에 rollback합니다.

검증 범위: 시드 멱등성, 안전한 함수 소유권/search_path, 메타데이터 역할 상승 차단, 마지막 관리자 보존, 비공개 개인정보·소유자 전용·초안·숨김/학생/구매 접근, 카테고리 교차 연결, 작성자 불변, 발행/고정/상태 제한, 본인 프로필 범위, 첨부 3MiB/5개/경로, 서버 전용 Storage 쓰기와 기존 정책 우회 방어, 관리자 답변, 검증 주문/만료/취소, 일별 조회 중복 제거, 집계 접근, 시간당 쓰기·업로드 제한.

검증 기록: GitHub Actions 실행 #2(a51f57c)에서 폐기용 PostgreSQL 16에 마이그레이션을 2회 적용하고 integration.sql의 RLS 행동 검사가 통과했습니다. TypeScript, 입력·파일·개인정보 21개 회귀 검사, Next production build와 미설정 경로 검사도 통과했습니다. 실행 증거: https://github.com/harinstudio26/harinart/actions/runs/52757116995 . 실제 Supabase 프로젝트·Auth 메일·Storage 연결에 대한 검증은 아직 수행하지 않았으므로 운영 적용 전 별도로 확인하세요.
