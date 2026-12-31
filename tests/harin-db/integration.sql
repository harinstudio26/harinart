-- TEST ONLY. Executed after bootstrap + migration twice, as postgres.
\set ON_ERROR_STOP on
begin;
select harin_test.ok((select count(*)=10 from public.harin_boards),'10 seeded boards, replay adds no duplicates');
select harin_test.ok((select count(*)=8 from public.harin_categories),'8 resource categories');
select harin_test.ok((select not public and file_size_limit=3145728 from storage.buckets where id='harin-board-files'),'private 3 MiB bucket');
select harin_test.ok(not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'harin_%' and p.prosecdef and (pg_get_userbyid(p.proowner)<>'postgres' or not ('search_path=""'=any(p.proconfig)))),'definer ownership and empty search_path');
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','admin@example.test','{"display_name":"관리자","role":"admin"}'),
 ('00000000-0000-0000-0000-000000000002','member@example.test','{"display_name":"회원","role":"admin"}'),
 ('00000000-0000-0000-0000-000000000003','other@example.test','{}'),
 ('00000000-0000-0000-0000-000000000004','student@example.test','{}');
select harin_test.ok((select role='member' from public.harin_roles where user_id='00000000-0000-0000-0000-000000000002'),'metadata cannot grant admin');
update public.harin_roles set role='admin' where user_id='00000000-0000-0000-0000-000000000001';
update public.harin_roles set role='student' where user_id='00000000-0000-0000-0000-000000000004';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select harin_test.ok(public.harin_is_admin(),'admin helper no RLS recursion');
select harin_test.denied($s$update public.harin_roles set role='member' where user_id=auth.uid()$s$,'cannot demote last admin');
select harin_test.denied($s$delete from public.harin_roles where user_id=auth.uid()$s$,'cannot delete last admin');
insert into public.harin_boards(id,slug,title,kind,nav_group,menu_visible,enabled,read_access) values
 ('20000000-0000-0000-0000-000000000001','hidden-test','숨김','notice','support',false,true,'public'),
 ('20000000-0000-0000-0000-000000000002','disabled-test','비활성','notice','support',true,false,'public'),
 ('20000000-0000-0000-0000-000000000003','members-test','회원','notice','support',true,true,'member'),
 ('20000000-0000-0000-0000-000000000004','students-test','학생','notice','support',true,true,'student'),
 ('20000000-0000-0000-0000-000000000005','purchasers-test','구매','resource','resources',true,true,'purchaser');
insert into public.harin_posts(id,board_id,author_id,author_name,title,body,published,access,details,status) values
 ('10000000-0000-0000-0000-000000000001',(select id from public.harin_boards where slug='notices'),'00000000-0000-0000-0000-000000000001','관리자','공개 글','공개 본문',true,'public','{}',''),
 ('10000000-0000-0000-0000-000000000002',(select id from public.harin_boards where slug='group-applications'),'00000000-0000-0000-0000-000000000002','회원','비공개 신청','개인정보',true,'public','{"consent":true,"phone":"private"}','received'),
 ('10000000-0000-0000-0000-000000000003',(select id from public.harin_boards where slug='resources'),'00000000-0000-0000-0000-000000000001','관리자','구매 자료','유료 본문',true,'purchaser','{}',''),
 ('10000000-0000-0000-0000-000000000004',(select id from public.harin_boards where slug='stories'),'00000000-0000-0000-0000-000000000002','회원','소유자만','비공개',true,'owner','{}',''),
 ('10000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','관리자','숨김 글','비공개',true,'public','{}',''),
 ('10000000-0000-0000-0000-000000000006','20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','관리자','비활성 글','비공개',true,'public','{}',''),
 ('10000000-0000-0000-0000-000000000007','20000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','관리자','회원 게시판 공개표시','회원만',true,'public','{}',''),
 ('10000000-0000-0000-0000-000000000008','20000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','관리자','학생 게시판 공개표시','학생만',true,'public','{}',''),
 ('10000000-0000-0000-0000-000000000009','20000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000001','관리자','구매 게시판 공개표시','구매자만',true,'public','{}',''),
 ('10000000-0000-0000-0000-000000000010',(select id from public.harin_boards where slug='resources'),'00000000-0000-0000-0000-000000000001','관리자','학생 자료','학생만',true,'student','{}',''),
 ('10000000-0000-0000-0000-000000000011',(select id from public.harin_boards where slug='resources'),'00000000-0000-0000-0000-000000000001','관리자','관리자 자료','관리자만',true,'admin','{}','');
insert into public.harin_attachments(id,post_id,uploader_id,filename,storage_path,mime_type,byte_size) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','public.pdf','00000000-0000-0000-0000-000000000001/10000000-0000-0000-0000-000000000001/30000000-0000-0000-0000-000000000001.pdf','application/pdf',123),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','private.pdf','00000000-0000-0000-0000-000000000001/10000000-0000-0000-0000-000000000002/30000000-0000-0000-0000-000000000002.pdf','application/pdf',123);
reset role;
insert into storage.objects(bucket_id,name) select 'harin-board-files',storage_path from public.harin_attachments;
set local role authenticated;
insert into public.harin_replies(post_id,admin_id,body) values('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','비공개 답변');
select harin_test.denied($s$update public.harin_posts set author_id='00000000-0000-0000-0000-000000000003' where id='10000000-0000-0000-0000-000000000001'$s$,'even admin cannot change author');
select harin_test.denied($s$update public.harin_boards set kind='application' where slug='notices'$s$,'populated board kind cannot change');
select harin_test.denied($s$delete from public.harin_boards where slug='notices'$s$,'nonempty board cannot delete');
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
select harin_test.ok((select count(*)=1 from public.harin_posts),'anon reads public post without entitlement-table permission');
select harin_test.ok((select count(*)=1 from public.harin_posts where id='10000000-0000-0000-0000-000000000001'),'anon can read the public post row directly');
select harin_test.ok((select count(*)=13 from public.harin_boards),'visible board menu metadata includes login invitations');
select harin_test.ok((select count(*)=1 from public.harin_attachments),'private attachment metadata hidden');
select harin_test.ok((select count(*)=1 from storage.objects where bucket_id='harin-board-files'),'storage fence defeats legacy permissive read');
select harin_test.ok((select count(*)=0 from public.harin_replies),'private reply hidden');
select harin_test.denied('select * from public.harin_profiles','anon profiles no privileges');
select harin_test.denied('select * from public.harin_roles','anon roles no privileges');
select harin_test.denied('select * from public.harin_entitlements','anon entitlement no privileges');
select harin_test.denied('select public.harin_stats()','anon stats denied');
select harin_test.denied('select public.harin_rate_limit(''write'')','anon rate RPC no privilege');
select harin_test.denied($s$insert into public.harin_posts(board_id,author_id,author_name,title) values('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','x','x')$s$,'anon insert denied');
select public.harin_record_event('10000000-0000-0000-0000-000000000001','view',null,'visitor-test');
select public.harin_record_event('10000000-0000-0000-0000-000000000001','view',null,'visitor-test');
select public.harin_record_event('10000000-0000-0000-0000-000000000001','download','30000000-0000-0000-0000-000000000001','visitor-test');
select harin_test.denied($s$select public.harin_record_event('10000000-0000-0000-0000-000000000002','view',null,'visitor-test')$s$,'cannot count private post');
select harin_test.denied($s$select public.harin_record_event('10000000-0000-0000-0000-000000000001','download','30000000-0000-0000-0000-000000000002','visitor-test')$s$,'cannot attach other post file event');
select harin_test.denied($s$select public.harin_record_event('10000000-0000-0000-0000-000000000001','view',null,repeat('x',129))$s$,'visitor bounded');
select harin_test.denied($s$insert into storage.objects(bucket_id,name) values('harin-board-files','arbitrary.pdf')$s$,'anon legacy upload fenced');
with d as (delete from storage.objects where bucket_id='harin-board-files' returning id) select harin_test.ok((select count(*)=0 from d),'anon legacy delete fenced');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select harin_test.ok(not public.harin_is_admin(),'normal member not admin');
select harin_test.ok((select count(*)=1 from public.harin_roles),'roles own row only');
select harin_test.ok((select count(*)=1 from public.harin_profiles),'profiles own row only');
select harin_test.ok(public.harin_can_read_post('10000000-0000-0000-0000-000000000002'),'owner can read own private application');
select harin_test.ok(public.harin_can_read_post('10000000-0000-0000-0000-000000000004'),'owner can read owner post');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000008'),'member not student');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000003'),'no unverified purchase access');
select harin_test.ok((select count(*)=1 from public.harin_replies),'private reply visible to owner');
-- UPDATE denied by USING normally returns zero rather than raising.
with x as (update public.harin_roles set role='admin' returning user_id) select harin_test.ok((select count(*)=0 from x),'role UPDATE affects zero');
select harin_test.denied($s$insert into public.harin_roles(user_id,role) values('00000000-0000-0000-0000-000000000003','admin')$s$,'role grant denied');
select harin_test.denied($s$update public.harin_profiles set id='00000000-0000-0000-0000-000000000003'$s$,'profile id immutable via grants');
update public.harin_profiles set display_name='변경 회원' where id=auth.uid();
select harin_test.denied($s$select public.harin_stats()$s$,'member stats denied');
select harin_test.ok((select count(*)=0 from public.harin_events),'raw event rows hidden');
select harin_test.denied($s$insert into public.harin_events(post_id,event_type,visitor_key) values('10000000-0000-0000-0000-000000000001','view','fake')$s$,'raw event inserts denied');
insert into public.harin_posts(id,board_id,author_id,author_name,title,body) select '10000000-0000-0000-0000-000000000012',id,auth.uid(),'spoofed','내 초안','초안' from public.harin_boards where slug='reviews';
select harin_test.ok((select not published and not pinned and author_name='변경 회원' from public.harin_posts where id='10000000-0000-0000-0000-000000000012'),'member submission draft and name from profile');
with inserted as (
 insert into public.harin_posts(id,board_id,author_id,author_name,title,body)
 select '10000000-0000-0000-0000-000000000014',id,auth.uid(),'spoofed','RETURNING 초안','본문'
 from public.harin_boards where slug='reviews'
 returning id,author_id
) select harin_test.ok((select id='10000000-0000-0000-0000-000000000014' and author_id=auth.uid() from inserted),'authenticated draft INSERT RETURNING yields row id and preserves authenticated owner');
update public.harin_posts set body='수정 초안' where id='10000000-0000-0000-0000-000000000012';
select harin_test.denied($s$update public.harin_posts set published=true where id='10000000-0000-0000-0000-000000000012'$s$,'cannot self publish');
select harin_test.denied($s$update public.harin_posts set pinned=true where id='10000000-0000-0000-0000-000000000012'$s$,'cannot self pin');
select harin_test.denied($s$update public.harin_posts set access='owner' where id='10000000-0000-0000-0000-000000000012'$s$,'cannot change access');
select harin_test.denied($s$update public.harin_posts set status='completed' where id='10000000-0000-0000-0000-000000000012'$s$,'cannot change status');
select harin_test.denied($s$update public.harin_posts set board_id=(select id from public.harin_boards where slug='student-works') where id='10000000-0000-0000-0000-000000000012'$s$,'cannot move board');
select harin_test.denied($s$update public.harin_posts set author_id='00000000-0000-0000-0000-000000000003' where id='10000000-0000-0000-0000-000000000012'$s$,'cannot change author');
select harin_test.denied($s$update public.harin_posts set author_name='관리자' where id='10000000-0000-0000-0000-000000000012'$s$,'cannot spoof author name');
select harin_test.denied($s$update public.harin_posts set category_id=(select id from public.harin_categories limit 1) where id='10000000-0000-0000-0000-000000000012'$s$,'cross-board category blocked by composite FK');
select harin_test.denied($s$insert into public.harin_posts(board_id,author_id,author_name,title) select id,auth.uid(),'x','no consent' from public.harin_boards where slug='inquiries'$s$,'private inquiry requires boolean consent');
insert into public.harin_posts(id,board_id,author_id,author_name,title,details) select '10000000-0000-0000-0000-000000000013',id,auth.uid(),'x','비공개 문의','{"consent":true}' from public.harin_boards where slug='inquiries';
select harin_test.ok((select access='owner' and status='received' and not published from public.harin_posts where id='10000000-0000-0000-0000-000000000013'),'private initial state enforced');
with inserted as (
 insert into public.harin_posts(id,board_id,author_id,author_name,title,details)
 select '10000000-0000-0000-0000-000000000015',id,auth.uid(),'spoofed','RETURNING 문의','{"consent":true,"phone":"private"}'
 from public.harin_boards where slug='inquiries'
 returning id,author_id,access,status,published
) select harin_test.ok((select id='10000000-0000-0000-0000-000000000015' and author_id=auth.uid() and access='owner' and status='received' and not published from inserted),'consented private inquiry INSERT RETURNING yields id and enforces private state');
select harin_test.denied($s$insert into public.harin_posts(board_id,author_id,author_name,title,published) select id,auth.uid(),'x','publish bypass',true from public.harin_boards where slug='reviews'$s$,'cannot publish on insert');
select harin_test.denied($s$insert into public.harin_posts(board_id,author_id,author_name,title) select id,auth.uid(),'x','admin-only' from public.harin_boards where slug='notices'$s$,'admin board write blocked');
select harin_test.denied($s$insert into public.harin_posts(board_id,author_id,author_name,title) select id,'00000000-0000-0000-0000-000000000003','x','spoof' from public.harin_boards where slug='reviews'$s$,'cannot spoof author insert');
insert into public.harin_attachments(id,post_id,uploader_id,filename,storage_path,mime_type,byte_size) values('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000012',auth.uid(),'draft.pdf','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000003.pdf','application/pdf',123);
select harin_test.denied($s$insert into storage.objects(bucket_id,name) values('harin-board-files','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000003.pdf')$s$,'direct user upload denied even with valid metadata');
reset role;
insert into storage.objects(bucket_id,name) values('harin-board-files','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000003.pdf');
set local role authenticated;
do $$ declare n integer; fid uuid; begin
 for n in 1..4 loop
  fid:=gen_random_uuid();
  insert into public.harin_attachments(id,post_id,uploader_id,filename,storage_path,mime_type,byte_size)
  values(fid,'10000000-0000-0000-0000-000000000012',auth.uid(),'extra.pdf',auth.uid()::text||'/10000000-0000-0000-0000-000000000012/'||fid::text||'.pdf','application/pdf',1);
 end loop;
end $$;
select harin_test.denied($s$insert into public.harin_attachments(id,post_id,uploader_id,filename,storage_path,mime_type,byte_size) values('30000000-0000-0000-0000-000000000098','10000000-0000-0000-0000-000000000012',auth.uid(),'sixth.pdf','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000098.pdf','application/pdf',1)$s$,'sixth attachment rejected');
delete from public.harin_attachments where post_id='10000000-0000-0000-0000-000000000012' and id<>'30000000-0000-0000-0000-000000000003';
select harin_test.denied($s$insert into storage.objects(bucket_id,name) values('harin-board-files','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000099.pdf')$s$,'upload without matching metadata blocked');
with x as (update storage.objects set name=name where bucket_id='harin-board-files' returning id) select harin_test.ok((select count(*)=0 from x),'even legacy UPDATE cannot overwrite objects');
select harin_test.denied($s$update public.harin_attachments set post_id='10000000-0000-0000-0000-000000000001' where id='30000000-0000-0000-0000-000000000003'$s$,'attachment parent immutable');
select harin_test.denied($s$insert into public.harin_attachments(post_id,uploader_id,filename,storage_path,mime_type,byte_size) values('10000000-0000-0000-0000-000000000012',auth.uid(),'large','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000099.pdf','application/pdf',3145729)$s$,'file over 3MiB rejected');
select harin_test.denied($s$insert into public.harin_replies(post_id,admin_id,body) values('10000000-0000-0000-0000-000000000013',auth.uid(),'fake admin reply')$s$,'members cannot reply as admin');
select harin_test.denied($s$insert into public.harin_entitlements(user_id,post_id,order_reference,verification_note,verified_by) values(auth.uid(),'10000000-0000-0000-0000-000000000003','unverified','claim',auth.uid())$s$,'cannot self grant purchase access');
select harin_test.ok((select bool_and(public.harin_rate_limit('write')) from generate_series(1,30)),'first 30 writes allowed');
select harin_test.ok(not public.harin_rate_limit('write'),'31st write denied atomically');
select harin_test.ok((select bool_and(public.harin_rate_limit('upload')) from generate_series(1,60)),'first 60 uploads allowed');
select harin_test.ok(not public.harin_rate_limit('upload'),'61st upload denied');
select harin_test.denied($s$select public.harin_rate_limit('invented')$s$,'rate limit actions bounded');
select harin_test.denied('select * from public.harin_rate_limits','rate counters not directly exposed');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
set local role authenticated;
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000002'),'other member cannot read private application');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000004'),'owner access not a generic member permission');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000012'),'other cannot read draft');
select harin_test.ok((select count(*)=0 from public.harin_replies),'other cannot read private replies');
with x as (update public.harin_posts set body='stolen' where id='10000000-0000-0000-0000-000000000012' returning id) select harin_test.ok((select count(*)=0 from x),'cannot edit another author');
with x as (delete from storage.objects where bucket_id='harin-board-files' returning id) select harin_test.ok((select count(*)=0 from x),'other cannot delete files despite legacy policy');
select harin_test.denied($s$insert into storage.objects(bucket_id,name) values('harin-board-files','00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000003.pdf')$s$,'other cannot upload matching owner metadata');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',true);
set local role authenticated;
select harin_test.ok(public.harin_can_read_post('10000000-0000-0000-0000-000000000008'),'student board permission');
select harin_test.ok(public.harin_can_read_post('10000000-0000-0000-0000-000000000010'),'student post permission');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000011'),'student cannot read admin post');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000003'),'student not automatically purchaser');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select harin_test.ok((public.harin_stats()->'totals'->>'views')::integer=1,'view visitor/day deduped');
select harin_test.ok((public.harin_stats()->'totals'->>'downloads')::integer=1,'download counted');
insert into public.harin_entitlements(id,user_id,post_id,order_reference,verification_note,verified_by) values
 ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','ORDER-123','외부 주문을 관리자가 확인','00000000-0000-0000-0000-000000000003'),
 ('40000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000009','ORDER-456','외부 주문을 관리자가 확인','00000000-0000-0000-0000-000000000001');
select harin_test.ok((select bool_and(verified_by=auth.uid()) from public.harin_entitlements),'verified_by derives from authenticated admin');
select harin_test.denied($s$insert into public.harin_entitlements(user_id,post_id,order_reference,verification_note,verified_by) values('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003',' ','note',auth.uid())$s$,'order reference required');
select harin_test.denied($s$update public.harin_posts set status='impossible' where id='10000000-0000-0000-0000-000000000002'$s$,'status enumeration enforced for admin too');
update public.harin_posts set published=true,pinned=true where id='10000000-0000-0000-0000-000000000012';
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select harin_test.ok(public.harin_can_read_post('10000000-0000-0000-0000-000000000003'),'verified resource entitlement grants access');
select harin_test.ok(public.harin_can_read_post('10000000-0000-0000-0000-000000000009'),'verified purchaser board and post gate');
select harin_test.ok((select count(*)=2 from public.harin_entitlements),'member own entitlement view');
with x as (update public.harin_posts set body='bypass moderation' where id='10000000-0000-0000-0000-000000000012' returning id) select harin_test.ok((select count(*)=0 from x),'published content needs admin edits');
-- Owner can delete objects, then metadata. Reverse order intentionally loses object authorization.
with x as (delete from storage.objects where name='00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000003.pdf' returning id) select harin_test.ok((select count(*)=0 from x),'direct owner Storage delete denied; server-only');
reset role;
delete from storage.objects where name='00000000-0000-0000-0000-000000000002/10000000-0000-0000-0000-000000000012/30000000-0000-0000-0000-000000000003.pdf';
set local role authenticated;
delete from public.harin_attachments where id='30000000-0000-0000-0000-000000000003';
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
set local role authenticated;
update public.harin_entitlements set expires_at=now()-interval '1 second' where id='40000000-0000-0000-0000-000000000001';
delete from public.harin_entitlements where id='40000000-0000-0000-0000-000000000002';
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000003'),'expired entitlement no access');
select harin_test.ok(not public.harin_can_read_post('10000000-0000-0000-0000-000000000009'),'revoked entitlement no board access');
select harin_test.ok((select count(*)=0 from public.harin_post_counts(array['10000000-0000-0000-0000-000000000003'::uuid])),'counts RPC hides inaccessible posts');
select harin_test.denied($s$select * from public.harin_post_counts(array_fill('10000000-0000-0000-0000-000000000001'::uuid,array[101]))$s$,'counts maximum 100 ids');
reset role;
rollback;
\echo 'Harin behavioral integration tests passed (all fixtures rolled back).'
