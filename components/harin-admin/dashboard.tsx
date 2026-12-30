'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { Attachment, Board, Category, Entitlement, HarinUser, Post, Profile, Reply, Stats } from '@/lib/harin/types';

type AdminData = { boards: Board[]; categories: Category[]; profiles: Profile[]; posts: Post[]; entitlements: Entitlement[]; stats: Stats };
type PostDetail = { post: Post; attachments: Attachment[]; replies: Reply[]; can_edit: boolean; is_admin: boolean };
type Tab = 'posts' | 'boards' | 'categories' | 'members' | 'entitlements' | 'stats';
const accessOptions = { public: '누구나', member: '회원', student: '수강생', purchaser: '구매 확인 회원', owner: '작성자 본인', admin: '관리자' };
const kinds = { notice: '공지사항', recruitment: '모집공고', application: '단체 수업 신청', inquiry: '문의', resource: '자료실', activity: '활동사진', studentwork: '수강생 작품', review: '후기', story: '이야기', faq: '자주 묻는 질문' };
const groups = { education: '교육', resources: '자료', gallery: '갤러리', story: '이야기', support: '고객지원' };
const roles = { member: '일반 회원', student: '수강생', admin: '관리자' };
const statuses: Record<string, Record<string, string>> = { recruitment: { scheduled: '모집 예정', open: '모집 중', closed: '접수 마감', completed: '진행 완료' }, application: { received: '신청 접수', consulting: '상담 중', confirmed: '확정', completed: '완료', cancelled: '취소' }, inquiry: { received: '문의 접수', answered: '답변 완료', closed: '종료' } };
const tabs: [Tab, string][] = [['posts', '게시글·답변'], ['boards', '게시판 설정'], ['categories', '분류 관리'], ['members', '회원 역할'], ['entitlements', '구매 자료 권한'], ['stats', '조회·다운로드 통계']];
const formatDate = (value: string) => new Date(value).toLocaleString('ko-KR');
const label = (options: Record<string, string>, value: string) => options[value] || value || '미지정';
async function request<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  const response = await fetch('/api/harin' + url, { method: body === undefined ? 'GET' : method, credentials: 'same-origin', cache: 'no-store', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json || json.error) throw new Error(json?.error || `요청을 처리하지 못했습니다 (${response.status}).`);
  return json.data as T;
}
function Select({ value, onChange, options, name, disabled = false }: { value: string; onChange: (value: string) => void; options: Record<string, string>; name: string; disabled?: boolean }) {
  return <select aria-label={name} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>{Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>;
}
function Field({ title, children }: { title: string; children: ReactNode }) { return <label className="ha-field"><span>{title}</span>{children}</label>; }
function Empty({ children }: { children: ReactNode }) { return <p className="ha-empty">{children}</p>; }

export default function AdminDashboard() {
  const [state, setState] = useState<'loading' | 'ready' | 'notconfigured' | 'denied' | 'error'>('loading');
  const [user, setUser] = useState<HarinUser | null>(null);
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>('posts');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setState('loading'); setError('');
    try {
      const auth = await request<{ configured: boolean; user: HarinUser | null }>('/auth');
      setUser(auth.user);
      if (!auth.configured) { setState('notconfigured'); return; }
      if (auth.user?.role !== 'admin') { setData(null); setState('denied'); return; }
      setData(await request<AdminData>('/admin')); setState('ready');
    } catch (e) { setError(e instanceof Error ? e.message : '관리자 정보를 불러오지 못했습니다.'); setState('error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function mutate(action: () => Promise<unknown>, success: string): Promise<boolean> {
    setBusy(true); setError(''); setMessage('');
    try {
      await action();
      setMessage(success);
      try { setData(await request<AdminData>('/admin')); }
      catch { setError('변경은 처리되었지만 최신 목록을 불러오지 못했습니다. 같은 작업을 반복하지 말고 새로고침해 주세요.'); }
      return true;
    }
    catch (e) { setError(e instanceof Error ? e.message : '변경 내용을 저장하지 못했습니다.'); return false; }
    finally { setBusy(false); }
  }
  const admin = (entity: string, operation: string, values: Record<string, unknown>, id?: string) => request('/admin', { entity, operation, id, values });
  return <main className="ha-wrap" id="harin-admin-main">
    <header className="ha-header"><div><p className="ha-eyebrow">HARIN CULTURE & ARTS</p><h1>운영 관리실</h1><p>게시판부터 수강생 자료까지, 안전하게 관리합니다.</p></div><div className="ha-actions"><Link href="/boards">게시판 보기</Link><Link href="/account">내 계정</Link></div></header>
    {state === 'loading' && <section className="ha-panel" role="status" aria-live="polite"><h2>관리자 권한 확인 중</h2><p>로그인 상태와 실제 운영 데이터를 불러오고 있습니다.</p></section>}
    {state === 'notconfigured' && <section className="ha-panel"><h2>게시판 연결이 필요합니다</h2><p>Supabase 설정이 완료되지 않아 관리 기능을 사용할 수 없습니다. 서버 환경 설정과 데이터베이스 마이그레이션을 확인해 주세요.</p><button onClick={() => void load()}>다시 확인</button></section>}
    {state === 'denied' && <section className="ha-panel"><h2>관리자만 이용할 수 있습니다</h2><p>{user ? '현재 계정에는 관리자 권한이 없습니다. 운영자에게 권한 확인을 요청해 주세요.' : '관리자 계정으로 로그인한 뒤 다시 방문해 주세요.'}</p><Link className="ha-button" href="/account">로그인·계정 확인</Link><p className="ha-help">최초 관리자 지정은 가입 후 서버 운영자가 진행합니다. 이 화면에서 스스로 관리자 권한을 얻을 수 없습니다.</p></section>}
    {state === 'error' && <section className="ha-panel"><h2>관리 화면을 불러오지 못했습니다</h2><p role="alert">{error}</p><button onClick={() => void load()}>다시 불러오기</button></section>}
    {state === 'ready' && data && <>
      <div className="ha-session"><span>{user?.display_name || user?.email || '관리자'} 님 · 관리자</span><button className="ha-secondary" disabled={busy} onClick={() => void load()}>새로고침</button></div>
      <div className="ha-metrics"><article><span>게시판</span><strong>{data.boards.length}</strong><small>운영 중 {data.boards.filter(b => b.enabled).length}개</small></article><article><span>게시글</span><strong>{data.posts.length}</strong><small>미발행 {data.posts.filter(p => !p.published).length}개</small></article><article><span>전체 조회</span><strong>{data.stats.totals.views.toLocaleString('ko-KR')}</strong><small>서버 기록 기준</small></article><article><span>전체 다운로드</span><strong>{data.stats.totals.downloads.toLocaleString('ko-KR')}</strong><small>다운로드 링크 발급 기록 기준</small></article></div>
      <nav className="ha-tabs" aria-label="관리 메뉴">{tabs.map(([key, text]) => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => { setTab(key); setError(''); setMessage(''); }}>{text}</button>)}</nav>
      {error && <div className="ha-error" role="alert">{error}</div>}{message && <div className="ha-success" role="status">{message}</div>}
      <div aria-busy={busy}>
        {tab === 'posts' && <Posts data={data} busy={busy} mutate={mutate} />}
        {tab === 'boards' && <Boards data={data} busy={busy} mutate={mutate} admin={admin} />}
        {tab === 'categories' && <Categories data={data} busy={busy} mutate={mutate} admin={admin} />}
        {tab === 'members' && <Members data={data} busy={busy} mutate={mutate} admin={admin} />}
        {tab === 'entitlements' && <Entitlements data={data} busy={busy} mutate={mutate} admin={admin} />}
        {tab === 'stats' && <Statistics stats={data.stats} boards={data.boards} posts={data.posts} />}
      </div><p className="ha-help ha-footnote">관리 화면은 검색에 노출되지 않도록 설정되어 있습니다. 모든 변경과 자료 접근은 서버에서 관리자 권한을 다시 확인합니다.</p>
    </>}
  </main>;
}
type Shared = { data: AdminData; busy: boolean; mutate: (action: () => Promise<unknown>, success: string) => Promise<boolean>; admin?: (entity: string, operation: string, values: Record<string, unknown>, id?: string) => Promise<unknown> };
type Managed = Shared & { admin: NonNullable<Shared['admin']> };

function Boards({ data, busy, mutate, admin }: Managed) {
  const [selected, setSelected] = useState('');
  const [editing, setEditing] = useState(false);
  const blank: Omit<Board, 'id'> = { slug: '', title: '', description: '', kind: 'notice', nav_group: 'support', sort_order: 0, enabled: true, menu_visible: true, read_access: 'public', write_access: 'admin' };
  const [form, setForm] = useState(blank);
  function choose(board?: Board) { setSelected(board?.id || ''); setForm(board ? { ...board } : blank); setEditing(true); }
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(old => ({ ...old, [key]: value }));
  async function save(e: FormEvent) { e.preventDefault(); const values = Object.fromEntries(Object.keys(blank).map(key => [key, form[key as keyof typeof form]])); if (await mutate(() => admin('board', selected ? 'update' : 'create', values, selected || undefined), '게시판 설정을 저장했습니다.')) setEditing(false); }
  return <section className="ha-panel"><div className="ha-section-head"><div><h2>게시판 설정</h2><p>노출 위치, 순서와 읽기·쓰기 권한을 관리합니다.</p></div><button disabled={busy} onClick={() => choose()}>게시판 추가</button></div>
    <div className="ha-table-scroll"><table><caption className="ha-sr">게시판 목록</caption><thead><tr><th>게시판</th><th>메뉴 그룹 / 순서</th><th>운영 / 메뉴</th><th>읽기 / 쓰기</th><th>관리</th></tr></thead><tbody>{[...data.boards].sort((a,b) => a.sort_order-b.sort_order).map(board => <tr key={board.id}><td><b>{board.title}</b><small>{board.slug} · {label(kinds, board.kind)}</small></td><td>{label(groups,board.nav_group)} / {board.sort_order}</td><td>{board.enabled ? '운영 중' : '중지'} / {board.menu_visible ? '표시' : '숨김'}</td><td>{label(accessOptions, board.read_access)} / {label(roles,board.write_access)}</td><td><div className="ha-actions"><button className="ha-secondary" disabled={busy} onClick={() => choose(board)}>설정</button><button className="ha-danger" disabled={busy || data.posts.some(post => post.board_id === board.id) || data.categories.some(category => category.board_id === board.id)} title="게시글·분류가 없는 빈 게시판만 삭제할 수 있습니다" onClick={() => { if (window.confirm(`'${board.title}' 게시판을 삭제할까요? 서버에서 비어 있는지 다시 확인합니다. 글이나 분류가 있다면 운영 중지를 이용하세요.`)) void mutate(() => admin('board','delete',{},board.id),'빈 게시판을 삭제했습니다.'); }}>삭제</button></div></td></tr>)}</tbody></table></div>
    {!data.boards.length && <Empty>등록된 게시판이 없습니다. 새 게시판을 추가해 주세요.</Empty>}
    <p className="ha-help">삭제는 글과 분류가 없는 게시판에만 허용됩니다. 기존 자료를 보존하려면 ‘운영 중지’를 사용하세요. 메뉴 숨김은 접근 권한 설정을 대신하지 않습니다.</p>
    {editing && <form className="ha-form" onSubmit={save}><h3>{selected ? '게시판 수정' : '새 게시판'}</h3><fieldset disabled={busy}><div className="ha-form-grid"><Field title="게시판 이름"><input required maxLength={100} value={form.title} onChange={e => update('title',e.target.value)} /></Field><Field title="주소 슬러그 (영문 소문자·숫자·하이픈)"><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} value={form.slug} onChange={e => update('slug',e.target.value)} /></Field><Field title="게시판 유형"><Select value={form.kind} name="게시판 유형" options={kinds} onChange={v => update('kind',v)} /></Field><Field title="메뉴 그룹"><Select value={form.nav_group} name="메뉴 그룹" options={groups} onChange={v => update('nav_group',v)} /></Field><Field title="정렬 순서 (작을수록 먼저)"><input type="number" required value={form.sort_order} onChange={e => update('sort_order',Number(e.target.value))} /></Field><Field title="읽기 권한"><Select value={form.read_access} name="읽기 권한" options={accessOptions} onChange={v => update('read_access',v)} /></Field><Field title="쓰기 권한"><Select value={form.write_access} name="쓰기 권한" options={roles} onChange={v => update('write_access',v)} /></Field><Field title="게시판 설명"><textarea value={form.description} onChange={e => update('description',e.target.value)} /></Field></div><div className="ha-actions"><label><input type="checkbox" checked={form.enabled} onChange={e => update('enabled',e.target.checked)} /> 운영 중</label><label><input type="checkbox" checked={form.menu_visible} onChange={e => update('menu_visible',e.target.checked)} /> 메뉴에 표시</label></div><p className="ha-help">신청·문의 글은 설정과 관계없이 작성자와 관리자만 볼 수 있도록 서버에서 보호합니다.</p><div className="ha-actions"><button type="submit">저장</button><button type="button" className="ha-secondary" onClick={() => setEditing(false)}>취소</button></div></fieldset></form>}
  </section>;
}
function Categories({data,busy,mutate,admin}: Managed) {
  const [boardId,setBoardId] = useState(data.boards[0]?.id || '');
  const [id,setId] = useState(''); const [name,setName] = useState(''); const [order,setOrder] = useState(0);
  async function submit(e: FormEvent) { e.preventDefault(); if(await mutate(() => admin('category',id?'update':'create',{board_id:boardId,name:name.trim(),sort_order:order},id||undefined),'분류를 저장했습니다.')) {setId('');setName('');setOrder(0);} }
  return <section className="ha-panel"><h2>분류 관리</h2><p>게시판별 분류를 만들고 순서를 지정합니다.</p><Field title="게시판 선택"><Select name="분류를 관리할 게시판" value={boardId} options={Object.fromEntries(data.boards.map(b=>[b.id,b.title]))} onChange={v=>{setBoardId(v);setId('');setName('');setOrder(0);}} /></Field>
    <ul className="ha-list">{data.categories.filter(c=>c.board_id===boardId).sort((a,b)=>a.sort_order-b.sort_order).map(c=><li key={c.id}><span>{c.name} <small>순서 {c.sort_order}</small></span><div className="ha-actions"><button disabled={busy} className="ha-secondary" onClick={()=>{setId(c.id);setName(c.name);setOrder(c.sort_order);}}>수정</button><button disabled={busy} className="ha-danger" onClick={()=>{if(window.confirm('분류를 삭제할까요? 연결된 게시글이 있으면 서버에서 삭제를 거절할 수 있습니다.')) void mutate(()=>admin('category','delete',{},c.id),'분류를 삭제했습니다.');}}>삭제</button></div></li>)}</ul>
    {!data.categories.some(c=>c.board_id===boardId)&&<Empty>이 게시판에 등록된 분류가 없습니다.</Empty>}
    <form className="ha-form" onSubmit={submit}><h3>{id?'분류 수정':'분류 추가'}</h3><fieldset disabled={busy||!boardId}><div className="ha-form-grid"><Field title="분류명"><input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} /></Field><Field title="정렬 순서"><input type="number" required value={order} onChange={e=>setOrder(Number(e.target.value))} /></Field></div><div className="ha-actions"><button type="submit">{id?'수정 저장':'추가'}</button>{id&&<button type="button" className="ha-secondary" onClick={()=>{setId('');setName('');setOrder(0);}}>수정 취소</button>}</div></fieldset></form>
  </section>;
}

function Posts({data,busy,mutate}: Shared) {
  const [boardId,setBoardId] = useState(''); const [query,setQuery] = useState(''); const [published,setPublished] = useState(''); const [pinned,setPinned] = useState(''); const [access,setAccess] = useState(''); const [status,setStatus] = useState(''); const [category,setCategory] = useState(''); const [page,setPage]=useState(1); const [selected,setSelected]=useState('');
  const boardMap = useMemo(()=>new Map(data.boards.map(b=>[b.id,b])),[data.boards]);
  const filtered = data.posts.filter(post=>(!boardId||post.board_id===boardId)&&(!query||`${post.title} ${post.author_name}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))&&(!published||String(post.published)===published)&&(!pinned||String(post.pinned)===pinned)&&(!access||post.access===access)&&(!status||post.status===status)&&(!category||post.category_id===category));
  const visible = filtered.slice((page-1)*20,page*20);
  const filterChange=(setter:(v:string)=>void)=>(value:string)=>{setter(value);setPage(1);};
  return <section className="ha-panel"><div className="ha-section-head"><div><h2>게시글·답변 관리</h2><p>비공개 신청과 문의를 포함한 실제 게시글입니다.</p></div>{boardId&&boardMap.get(boardId)&&<Link className="ha-button" href={`/boards/${boardMap.get(boardId)!.slug}/new`}>선택 게시판에 글쓰기</Link>}</div>
    <div className="ha-filter-grid"><Field title="게시판"><Select value={boardId} name="게시판 필터" options={{'':'전체 게시판',...Object.fromEntries(data.boards.map(b=>[b.id,b.title]))}} onChange={v=>{filterChange(setBoardId)(v);setCategory('');setStatus('');}} /></Field><Field title="제목·작성자 검색"><input type="search" value={query} onChange={e=>filterChange(setQuery)(e.target.value)} /></Field><Field title="발행"><Select value={published} name="발행 필터" options={{'':'전체',true:'발행',false:'미발행'}} onChange={filterChange(setPublished)} /></Field><Field title="상단 고정"><Select value={pinned} name="상단 고정 필터" options={{'':'전체',true:'고정',false:'일반'}} onChange={filterChange(setPinned)} /></Field><Field title="공개 범위"><Select value={access} name="공개 범위 필터" options={{'':'전체',...accessOptions}} onChange={filterChange(setAccess)} /></Field><Field title="진행 상태"><Select value={status} name="진행 상태 필터" options={{'':'전체',...Object.assign({},...Object.values(statuses)),...Object.fromEntries(data.posts.filter(p=>!boardId||p.board_id===boardId).filter(p=>p.status).map(p=>[p.status,label(statuses[boardMap.get(p.board_id)?.kind||'']||{},p.status)]))}} onChange={filterChange(setStatus)} /></Field><Field title="분류"><Select value={category} name="분류 필터" options={{'':'전체',...Object.fromEntries(data.categories.filter(c=>!boardId||c.board_id===boardId).map(c=>[c.id,c.name]))}} onChange={filterChange(setCategory)} /></Field></div>
    <p className="ha-help">검색 결과 {filtered.length}개 · 파일 업로드·사진·자료 수정은 각 게시글 편집기에서 진행합니다. 게시판을 선택하면 새 글쓰기 링크가 나타납니다.</p>
    <div className="ha-table-scroll"><table><caption className="ha-sr">관리 게시글 목록</caption><thead><tr><th>제목 / 게시판</th><th>작성자 / 등록일</th><th>발행 / 공개</th><th>진행 상태</th><th>관리</th></tr></thead><tbody>{visible.map(post=>{const board=boardMap.get(post.board_id);return <tr key={post.id}><td><b>{post.pinned?'[고정] ':''}{post.title}</b><small>{board?.title||'게시판 확인 필요'}</small></td><td>{post.author_name}<small>{formatDate(post.created_at)}</small></td><td>{post.published?'발행':'미발행'}<small>{label(accessOptions,post.access)}</small></td><td>{label(statuses[board?.kind||'']||{},post.status)}</td><td><div className="ha-actions"><button disabled={busy} className="ha-secondary" onClick={()=>setSelected(post.id)}>상태·답변</button>{board&&<Link href={`/boards/${board.slug}/${post.id}/edit`}>편집·업로드</Link>}</div></td></tr>;})}</tbody></table></div>
    {!filtered.length&&<Empty>조건에 맞는 게시글이 없습니다.</Empty>}<div className="ha-pagination"><button className="ha-secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.max(1,Math.ceil(filtered.length/20))}</span><button className="ha-secondary" disabled={page*20>=filtered.length} onClick={()=>setPage(p=>p+1)}>다음</button></div>
    {selected&&<PostManager key={selected} id={selected} data={data} busy={busy} mutate={mutate} close={()=>setSelected('')} />}
  </section>;
}
function PostManager({id,data,busy,mutate,close}: Shared & {id:string;close:()=>void}) {
  const [detail,setDetail]=useState<PostDetail|null>(null); const [failure,setFailure]=useState(''); const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [reply,setReply]=useState(''); const [replyId,setReplyId]=useState('');
  const [published,setPublished]=useState(false); const [pinned,setPinned]=useState(false); const [access,setAccess]=useState(''); const [status,setStatus]=useState('');
  const load=useCallback(async()=>{setLoading(true);setFailure('');try {const value=await request<PostDetail>(`/posts/${id}`);setDetail(value);setPublished(value.post.published);setPinned(value.post.pinned);setAccess(value.post.access);setStatus(value.post.status);}catch(e){setFailure(e instanceof Error?e.message:'글을 불러오지 못했습니다.');}finally{setLoading(false);}},[id]);
  useEffect(()=>{void load();},[load]);
  const board=data.boards.find(b=>b.id===detail?.post.board_id); const privateBoard=board?.kind==='application'||board?.kind==='inquiry';
  async function save(e:FormEvent) {e.preventDefault();setSaving(true);try{if(await mutate(()=>request(`/posts/${id}`,{published,pinned,access:privateBoard?'owner':access,status:statuses[board?.kind||'']?status:''},'PATCH'),'게시글 상태를 저장했습니다.')) await load();}finally{setSaving(false);}}
  async function send(e:FormEvent) {e.preventDefault();setSaving(true);try{if(await mutate(()=>request(replyId?`/replies/${replyId}`:`/posts/${id}/replies`,{body:reply.trim()},replyId?'PATCH':'POST'),'답변을 저장했습니다.')){setReply('');setReplyId('');await load();}}finally{setSaving(false);}}
  return <section className="ha-detail" aria-label="선택 게시글 관리"><div className="ha-section-head"><h3>게시글 상태·답변</h3><button className="ha-secondary" onClick={close}>닫기</button></div>{loading&&<p role="status">게시글과 첨부·답변을 불러오는 중입니다.</p>}{failure&&<div role="alert" className="ha-error">{failure}<button className="ha-secondary" onClick={()=>void load()}>다시 시도</button></div>}
    {detail&&!loading&&<><h3>{detail.post.title}</h3><div className="ha-actions">{board&&<><Link href={`/boards/${board.slug}/${id}`}>원문·사진·자료 보기</Link><Link href={`/boards/${board.slug}/${id}/edit`}>본문 편집·파일 업로드</Link></>}</div><p className="ha-pre">{detail.post.body}</p>{privateBoard&&<details><summary>비공개 신청·문의 세부정보</summary><dl className="ha-details">{Object.entries(detail.post.details).map(([key,value])=><div key={key}><dt>{({organization:'기관명',contact_name:'담당자',phone:'연락처',email:'이메일',program:'프로그램',target:'대상',participants:'참여 인원',location:'장소',schedule:'일정',budget:'예산',requests:'요청사항',consent:'개인정보 동의',topic:'문의 유형'} as Record<string,string>)[key]||key}</dt><dd>{typeof value==='boolean'?(value?'동의':'미동의'):typeof value==='object'?JSON.stringify(value):String(value??'')}</dd></div>)}</dl></details>}
      <form className="ha-form" onSubmit={save}><fieldset disabled={busy||saving}><div className="ha-actions"><label><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> 발행</label><label><input type="checkbox" checked={pinned} onChange={e=>setPinned(e.target.checked)}/> 상단 고정</label></div><div className="ha-form-grid"><Field title="공개 범위"><Select value={privateBoard?'owner':access} name="게시글 공개 범위" disabled={privateBoard} options={accessOptions} onChange={setAccess}/></Field><Field title="진행 상태">{statuses[board?.kind||'']?<Select value={status} name="게시글 진행 상태" options={statuses[board?.kind||'']} onChange={setStatus}/>:<input readOnly value="일반 게시글은 발행 여부로 관리합니다"/>}</Field></div>{privateBoard&&<p className="ha-help">신청·문의는 발행 여부와 관계없이 작성자 본인과 관리자에게만 표시됩니다.</p>}<div className="ha-actions"><button type="submit">상태 저장</button><button type="button" className="ha-danger" onClick={()=>{if(window.confirm('이 게시글과 연결 자료를 삭제할까요? 되돌릴 수 없습니다.')) void mutate(()=>request(`/posts/${id}`,{},'DELETE'),'게시글을 삭제했습니다.').then(ok=>{if(ok)close();});}}>게시글 삭제</button></div></fieldset></form>
      <h4>첨부 사진·자료 {detail.attachments.length}개</h4><ul className="ha-list">{detail.attachments.map(file=><li key={file.id}><span>{file.filename}<small>{(file.byte_size/1024).toFixed(1)} KB · {file.alt_text||'설명 없음'}</small></span><AttachmentLink id={file.id}/></li>)}</ul>{!detail.attachments.length&&<Empty>첨부된 사진이나 자료가 없습니다. 편집기에서 업로드할 수 있습니다.</Empty>}
      <h4>관리자 답변 {detail.replies.length}개</h4>{detail.replies.map(item=><article className="ha-reply" key={item.id}><p className="ha-pre">{item.body}</p><small>{formatDate(item.updated_at)}</small><div className="ha-actions"><button disabled={busy||saving} className="ha-secondary" onClick={()=>{setReplyId(item.id);setReply(item.body);}}>답변 수정</button><button disabled={busy||saving} className="ha-danger" onClick={()=>{if(window.confirm('이 답변을 삭제할까요?')) void mutate(()=>request(`/replies/${item.id}`,{},'DELETE'),'답변을 삭제했습니다.').then(ok=>{if(ok){setReplyId('');setReply('');void load();}});}}>삭제</button></div></article>)}
      <form onSubmit={send}><fieldset disabled={busy||saving}><Field title={replyId?'답변 수정':'새 관리자 답변'}><textarea required maxLength={20000} rows={5} value={reply} onChange={e=>setReply(e.target.value)}/></Field><div className="ha-actions"><button type="submit" disabled={!reply.trim()}>{replyId?'답변 수정 저장':'답변 등록'}</button>{replyId&&<button type="button" className="ha-secondary" onClick={()=>{setReplyId('');setReply('');}}>수정 취소</button>}</div></fieldset></form>
    </>}
  </section>;
}
function AttachmentLink({id}:{id:string}) { const [url,setUrl]=useState('');const [error,setError]=useState('');const [loading,setLoading]=useState(false);return <div><button className="ha-secondary" disabled={loading} onClick={async()=>{setLoading(true);setError('');setUrl('');try{const result=await request<{url:string}>(`/attachments/${id}`);setUrl(result.url);}catch(e){setError(e instanceof Error?e.message:'파일을 열지 못했습니다.');}finally{setLoading(false);}}}>{loading?'권한 확인 중':'파일 링크 발급'}</button>{url&&<a href={url} target="_blank" rel="noopener noreferrer">파일 열기 (60초 유효)</a>}{error&&<span role="alert">{error}</span>}</div>; }

function Members({data,busy,mutate,admin}:Managed) {
  const [query,setQuery]=useState('');
  return <section className="ha-panel"><h2>회원 역할</h2><p>수강생 자료 접근은 역할로, 구매 자료는 게시글별 구매 권한으로 구분합니다.</p><Field title="이름·회원 ID 검색"><input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></Field><div className="ha-table-scroll"><table><caption className="ha-sr">회원 역할 관리</caption><thead><tr><th>회원</th><th>가입일</th><th>역할</th></tr></thead><tbody>{data.profiles.filter(p=>`${p.display_name} ${p.id}`.toLowerCase().includes(query.toLowerCase())).map(profile=><tr key={`${profile.id}:${profile.role}`}><td><b>{profile.display_name||'이름 미등록'}</b><small>{profile.id}</small></td><td>{formatDate(profile.created_at)}</td><td><RoleForm profile={profile} busy={busy} save={role=>mutate(()=>admin('role','update',{user_id:profile.id,role},profile.id),'회원 역할을 변경했습니다.')}/></td></tr>)}</tbody></table></div>{!data.profiles.length&&<Empty>가입한 회원이 없습니다. 최초 관리자 지정은 서버 운영자가 처리해야 합니다.</Empty>}<p className="ha-help">관리자는 모든 비공개 신청과 자료를 열람할 수 있습니다. 신뢰할 수 있는 운영자에게만 관리자 역할을 부여하세요. 회원 계정 삭제 기능은 제공하지 않습니다.</p></section>;
}
function RoleForm({profile,busy,save}:{profile:Profile;busy:boolean;save:(role:string)=>Promise<boolean>}) {const [role,setRole]=useState(profile.role||'member');return <form className="ha-actions" onSubmit={e=>{e.preventDefault();if(window.confirm(`${profile.display_name||profile.id} 님의 역할을 '${label(roles,role)}'으로 변경할까요?`))void save(role);}}><Select name={`${profile.display_name||profile.id} 역할`} options={roles} value={role} disabled={busy} onChange={setRole}/><button type="submit" disabled={busy||role===(profile.role||'member')}>변경</button></form>;}

function Entitlements({data,busy,mutate,admin}:Managed) {
  const [userId,setUserId]=useState('');const [postId,setPostId]=useState('');const [order,setOrder]=useState('');const [note,setNote]=useState('');const [expires,setExpires]=useState('');const [verified,setVerified]=useState(false);
  const boardMap=new Map(data.boards.map(b=>[b.id,b]));
  const resources=data.posts.filter(post=>boardMap.get(post.board_id)?.kind==='resource');
  async function submit(e:FormEvent){e.preventDefault();if(!verified||!order.trim()||!note.trim())return;if(await mutate(()=>admin('entitlement','create',{user_id:userId,post_id:postId,order_reference:order.trim(),verification_note:note.trim(),expires_at:expires?new Date(expires).toISOString():null}),'확인된 구매 자료 접근 권한을 부여했습니다.')){setOrder('');setNote('');setExpires('');setVerified(false);}}
  return <section className="ha-panel"><h2>구매 자료 접근 권한</h2><div className="ha-warning"><strong>실제 외부 주문을 먼저 확인하세요.</strong><p>스마트스토어 등 실제 주문 내역에서 구매자·결제·상품을 운영자가 직접 검증한 경우에만 권한을 부여합니다. 주문 API 자동 연동이나 결제 확인 기능이 아니며, 입력한 주문번호만으로 구매가 검증되지 않습니다. 결제정보·비밀번호·카드번호를 입력하지 마세요.</p></div>
    <form className="ha-form" onSubmit={submit}><h3>게시글별 권한 부여</h3><fieldset disabled={busy}><div className="ha-form-grid"><Field title="회원"><select required value={userId} onChange={e=>setUserId(e.target.value)}><option value="">회원 선택</option>{data.profiles.map(p=><option key={p.id} value={p.id}>{p.display_name||'이름 미등록'} ({p.id})</option>)}</select></Field><Field title="구매 자료 게시글"><select required value={postId} onChange={e=>setPostId(e.target.value)}><option value="">자료 선택</option>{resources.map(p=><option key={p.id} value={p.id}>{p.title} · {label(accessOptions,p.access)}</option>)}</select></Field><Field title="외부 주문번호 / 주문 참조 (필수)"><input required maxLength={200} value={order} onChange={e=>setOrder(e.target.value)}/></Field><Field title="만료 시각 (선택, 현지 시간)"><input type="datetime-local" value={expires} onChange={e=>setExpires(e.target.value)}/></Field><Field title="확인 근거·검증 메모 (필수)"><textarea required maxLength={3000} value={note} onChange={e=>setNote(e.target.value)}/></Field></div><label className="ha-confirm"><input type="checkbox" required checked={verified} onChange={e=>setVerified(e.target.checked)}/> 실제 외부 주문의 구매자, 결제 완료, 해당 자료 상품을 직접 확인했습니다.</label><button type="submit" disabled={!verified||!order.trim()||!note.trim()||!userId||!postId}>구매 확인 권한 부여</button></fieldset></form>
    <h3>부여된 권한</h3><p className="ha-help">권한 부여 후에도 게시판 읽기 권한을 충족해야 합니다. 환불·오지급 시 해당 권한을 회수하세요.</p><div className="ha-table-scroll"><table><caption className="ha-sr">구매 자료 권한 목록</caption><thead><tr><th>회원 / 자료</th><th>주문 참조 / 확인 근거</th><th>부여 / 만료</th><th>관리</th></tr></thead><tbody>{data.entitlements.map(item=><tr key={item.id}><td>{data.profiles.find(p=>p.id===item.user_id)?.display_name||item.user_id}<small>{data.posts.find(p=>p.id===item.post_id)?.title||item.post_id}</small></td><td>{item.order_reference}<small className="ha-pre">{item.verification_note}</small></td><td>{formatDate(item.created_at)}<small>{item.expires_at?`만료 ${formatDate(item.expires_at)}`:'만료 없음'}</small></td><td><button disabled={busy} className="ha-danger" onClick={()=>{if(window.confirm('이 회원의 해당 게시글 구매 권한을 회수할까요?'))void mutate(()=>admin('entitlement','delete',{},item.id),'구매 자료 권한을 회수했습니다.');}}>회수</button></td></tr>)}</tbody></table></div>{!data.entitlements.length&&<Empty>부여된 구매 자료 권한이 없습니다.</Empty>}
  </section>;
}
function Statistics({stats,boards,posts}:{stats:Stats;boards:Board[];posts:Post[]}) {const [sort,setSort]=useState('views');return <section className="ha-panel"><div className="ha-section-head"><div><h2>조회·다운로드 통계</h2><p>실제 서버 이벤트 집계입니다. 조회는 방문자별 하루 중복을 제외하며, 다운로드는 접근 확인 후 링크 발급 건수로 실제 저장 완료를 보장하지 않습니다.</p></div><Select name="통계 정렬" value={sort} onChange={setSort} options={{views:'조회 많은 순',downloads:'다운로드 많은 순'}}/></div><div className="ha-metrics"><article><span>전체 조회</span><strong>{stats.totals.views.toLocaleString('ko-KR')}</strong></article><article><span>전체 다운로드</span><strong>{stats.totals.downloads.toLocaleString('ko-KR')}</strong></article></div><div className="ha-table-scroll"><table><caption className="ha-sr">게시글별 통계</caption><thead><tr><th>게시글</th><th>조회</th><th>다운로드</th></tr></thead><tbody>{[...stats.per_post].sort((a,b)=>sort==='views'?b.views-a.views:b.downloads-a.downloads).map(row=>{const post=posts.find(p=>p.id===row.post_id);const board=boards.find(b=>b.id===post?.board_id);return <tr key={row.post_id}><td>{board?<Link href={`/boards/${board.slug}/${row.post_id}`}>{row.title}</Link>:row.title}<small>{board?.title||row.post_id}</small></td><td>{row.views.toLocaleString('ko-KR')}</td><td>{row.downloads.toLocaleString('ko-KR')}</td></tr>;})}</tbody></table></div>{!stats.per_post.length&&<Empty>아직 집계된 게시글별 기록이 없습니다.</Empty>}</section>;}
