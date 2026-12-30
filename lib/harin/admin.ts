import 'server-only';
import { db, HarinError, query, rpc, uuid } from './db';
import type { Session } from './auth';
import type { Board, Category, Entitlement, Post, Profile, Stats } from './types';
import { choice, integer, readAccess, slug, text, writeAccess } from './validation';
function isAdmin(session: Session) { if (session.user.role !== 'admin') throw new HarinError('관리자만 이용할 수 있습니다.', 403); }
export async function adminData(session: Session) {
  isAdmin(session);
  const [boards, categories, profiles, roles, posts, entitlements, stats] = await Promise.all([
    db<Board[]>('harin_boards', session.token, { query: query({ select: '*', order: 'sort_order.asc' }) }),
    db<Category[]>('harin_categories', session.token, { query: query({ select: '*', order: 'sort_order.asc' }) }),
    db<Profile[]>('harin_profiles', session.token, { query: query({ select: '*', order: 'created_at.desc', limit: '1000' }) }),
    db<{ user_id: string; role: string }[]>('harin_roles', session.token, { query: query({ select: 'user_id,role', limit: '1000' }) }),
    db<Post[]>('harin_posts', session.token, { query: query({ select: '*', order: 'created_at.desc', limit: '1000' }) }),
    db<Entitlement[]>('harin_entitlements', session.token, { query: query({ select: '*', order: 'created_at.desc', limit: '1000' }) }),
    rpc<Stats>('harin_stats', session.token),
  ]);
  return { boards: boards.data, categories: categories.data, profiles: profiles.data.map(p => ({ ...p, role: roles.data.find(r => r.user_id === p.id)?.role || 'member' })), posts: posts.data, entitlements: entitlements.data, stats };
}
function bool(value: unknown, field: string) { if (typeof value !== 'boolean') throw new HarinError(`${field} 설정을 확인해 주세요.`); return value; }
export async function adminMutation(input: Record<string, unknown>, session: Session) {
  isAdmin(session);
  const entity = choice(input.entity, ['board','category','role','entitlement'], '관리 항목');
  const operation = choice(input.operation, ['create','update','delete'], '작업 방식');
  const values = input.values && typeof input.values === 'object' && !Array.isArray(input.values) ? input.values as Record<string, unknown> : {};
  const id = input.id ? uuid(input.id) : undefined;
  if (operation !== 'create' && !id) throw new HarinError('수정·삭제할 항목을 선택해 주세요.');
  if (entity === 'board') {
    if (operation === 'delete') {
      const children = await db<Post[]>('harin_posts', session.token, { query: query({ select: 'id', board_id: `eq.${id}`, limit: '1' }) });
      if (children.data.length) throw new HarinError('글이 있는 게시판은 삭제할 수 없습니다. 게시판 사용 여부를 해제해 주세요.', 409);
      await db('harin_boards', session.token, { method: 'DELETE', query: query({ id: `eq.${id}` }) }); return { deleted: true };
    }
    const body: Record<string, unknown> = {};
    if (operation === 'create' || 'slug' in values) body.slug = slug(values.slug);
    if (operation === 'create' || 'title' in values) body.title = text(values.title, '게시판 이름', 80);
    if ('description' in values) body.description = text(values.description, '게시판 설명', 500, false);
    if (operation === 'create' || 'kind' in values) body.kind = choice(values.kind, ['notice','recruitment','application','inquiry','resource','activity','studentwork','review','story','faq'], '게시판 유형');
    if (operation === 'create' || 'nav_group' in values) body.nav_group = choice(values.nav_group || 'support', ['education','resources','gallery','story','support'], '메뉴 그룹');
    if ('sort_order' in values) body.sort_order = integer(values.sort_order, '정렬 순서', -10000, 10000);
    for (const field of ['enabled','menu_visible']) if (field in values) body[field] = bool(values[field], field);
    if ('read_access' in values) body.read_access = choice(values.read_access, readAccess, '읽기 권한');
    if ('write_access' in values) body.write_access = choice(values.write_access, writeAccess, '쓰기 권한');
    return (await db<Board[]>('harin_boards', session.token, { method: operation === 'create' ? 'POST' : 'PATCH', query: id ? query({ id: `eq.${id}` }) : undefined, body })).data[0];
  }
  if (entity === 'category') {
    const body: Record<string, unknown> = {};
    if (operation !== 'delete') {
      if (operation === 'create' || 'board_id' in values) body.board_id = uuid(values.board_id);
      if (operation === 'create' || 'name' in values) body.name = text(values.name, '분류명', 80);
      if ('sort_order' in values) body.sort_order = integer(values.sort_order, '정렬 순서', -10000, 10000);
    }
    const result = await db<Category[]>('harin_categories', session.token, { method: operation === 'create' ? 'POST' : operation === 'update' ? 'PATCH' : 'DELETE', query: id ? query({ id: `eq.${id}` }) : undefined, body: operation === 'delete' ? undefined : body });
    return operation === 'delete' ? { deleted: true } : result.data[0];
  }
  if (entity === 'role') {
    if (operation === 'delete') throw new HarinError('역할은 삭제 대신 일반 회원으로 변경해 주세요.');
    const userId = uuid(values.user_id || id);
    const role = choice(values.role, ['member','student','admin'], '회원 역할');
    const old = await db<{ user_id: string; role: string }[]>('harin_roles', session.token, { query: query({ select: 'user_id,role', user_id: `eq.${userId}` }) });
    const result = await db<{ user_id: string; role: string }[]>('harin_roles', session.token, { method: old.data.length ? 'PATCH' : 'POST', query: old.data.length ? query({ user_id: `eq.${userId}` }) : undefined, body: { user_id: userId, role } });
    return result.data[0];
  }
  if (operation === 'delete') { await db('harin_entitlements', session.token, { method: 'DELETE', query: query({ id: `eq.${id}` }) }); return { deleted: true }; }
  const expiry = values.expires_at ? text(values.expires_at, '권한 만료일', 50) : null;
  if (expiry && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())) throw new HarinError('만료일은 미래 날짜로 입력해 주세요.');
  const body = { user_id: uuid(values.user_id), post_id: uuid(values.post_id), order_reference: text(values.order_reference, '실제 주문번호', 150), verification_note: text(values.verification_note, '실제 구매 확인 근거', 1000), verified_by: session.user.id, expires_at: expiry };
  return (await db<Entitlement[]>('harin_entitlements', session.token, { method: operation === 'create' ? 'POST' : 'PATCH', query: id ? query({ id: `eq.${id}` }) : undefined, body })).data[0];
}
