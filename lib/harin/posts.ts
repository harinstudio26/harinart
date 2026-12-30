import 'server-only';
import { db, HarinError, query, rateLimit, rpc, uuid } from './db';
import type { Session } from './auth';
import type { Attachment, Board, Category, Post, Reply } from './types';
import { canEdit, deleteAttachment } from './files';
import { choice, postDetails, readAccess, slug, statusFor, text } from './validation';
export async function boards(token?: string) {
  return (await db<Board[]>('harin_boards', token, { query: query({ select: '*', order: 'sort_order.asc,title.asc' }) })).data;
}
export async function boardBySlug(value: string, token?: string) {
  const rows = await db<Board[]>('harin_boards', token, { query: query({ select: '*', slug: `eq.${slug(value)}`, limit: '1' }) });
  if (!rows.data[0]) throw new HarinError('게시판이 없거나 접근할 수 없습니다.', 404);
  return rows.data[0];
}
export async function categories(boardId: string, token?: string) {
  return (await db<Category[]>('harin_categories', token, { query: query({ select: '*', board_id: `eq.${uuid(boardId)}`, order: 'sort_order.asc,name.asc' }) })).data;
}
async function withCounts(posts: Post[], token?: string) {
  if (!posts.length) return posts;
  const counts = await rpc<{ post_id: string; views: number; downloads: number }[]>('harin_post_counts', token, { p_post_ids: posts.map(p => p.id) });
  return posts.map(p => { const c = counts.find(n => n.post_id === p.id); return { ...p, views: Number(c?.views || 0), downloads: Number(c?.downloads || 0) }; });
}
export async function listPosts(search: URLSearchParams, token?: string) {
  const board = await boardBySlug(search.get('board') || '', token);
  const rawPage = Number(search.get('page') || '1');
  const page = Number.isSafeInteger(rawPage) ? Math.max(1, Math.min(rawPage, 100000)) : 1, pageSize = 12;
  const params = query({ select: '*', board_id: `eq.${board.id}`, order: 'pinned.desc,created_at.desc', offset: String((page - 1) * pageSize), limit: String(pageSize) });
  const q = (search.get('q') || '').slice(0, 120).replace(/[^\p{L}\p{N}\s_-]/gu, ' ').trim();
  if (q) params.set('or', `(title.ilike.*${q}*,body.ilike.*${q}*)`);
  const cat = search.get('category'); if (cat) params.set('category_id', `eq.${uuid(cat)}`);
  const area = search.get('area');
  if (area && board.kind === 'resource') {
    const groups: Record<string, string[]> = { craft: ['전통매듭','칠보공예','슈링클스','창의공예','어반스케치','캘리그래피'], culture: ['문화예술교육'], ai: ['AI교육'] };
    const names = groups[area]; if (!names) throw new HarinError('자료실 영역을 확인해 주세요.');
    const ids = (await categories(board.id, token)).filter(c => names.includes(c.name)).map(c => c.id);
    if (!ids.length || (cat && !ids.includes(cat))) return { items: [], total: 0, page, pageSize };
    if (!cat) params.set('category_id', `in.(${ids.join(',')})`);
  }
  const status = search.get('status'); if (status) params.set('status', `eq.${statusFor(board.kind, status)}`);
  const result = await db<Post[]>('harin_posts', token, { query: params, count: true });
  return { items: await withCounts(result.data, token), total: result.total, page, pageSize };
}
export async function postById(value: string, token?: string) {
  const rows = await db<Post[]>('harin_posts', token, { query: query({ select: '*', id: `eq.${uuid(value)}`, limit: '1' }) });
  if (!rows.data[0]) throw new HarinError('게시글이 없거나 열람 권한이 없습니다.', 404);
  return rows.data[0];
}
export async function postDetail(id: string, session: Session | null) {
  const post = await postById(id, session?.token);
  const [attachments, replies, counted] = await Promise.all([
    db<Attachment[]>('harin_attachments', session?.token, { query: query({ select: '*', post_id: `eq.${post.id}`, order: 'created_at.asc' }) }),
    db<Reply[]>('harin_replies', session?.token, { query: query({ select: '*', post_id: `eq.${post.id}`, order: 'created_at.asc' }) }), withCounts([post], session?.token),
  ]);
  return { post: counted[0], attachments: attachments.data, replies: replies.data, can_edit: canEdit(post, session), is_admin: session?.user.role === 'admin' };
}
async function mutablePost(input: Record<string, unknown>, board: Board, session: Session, current?: Post) {
  const admin = session.user.role === 'admin';
  const values: Record<string, unknown> = {};
  if (!current || 'title' in input) values.title = text(input.title, '제목', 160);
  if (!current || 'body' in input) values.body = text(input.body, '내용', 20000);
  if ('category_id' in input) values.category_id = input.category_id ? uuid(input.category_id) : null;
  if (!current || 'details' in input) values.details = postDetails(board.kind, input.details);
  const privateKind = ['application','inquiry'].includes(board.kind);
  if (admin) {
    if ('access' in input || !current) values.access = privateKind ? 'owner' : choice(input.access || board.read_access, readAccess, '열람 권한');
    for (const key of ['published','pinned'] as const) if (key in input) { if (typeof input[key] !== 'boolean') throw new HarinError('공개·고정 여부를 확인해 주세요.'); values[key] = input[key]; }
    if ('status' in input || !current) values.status = statusFor(board.kind, input.status);
  } else if (!current) {
    values.access = privateKind ? 'owner' : (['public','member','student'].includes(board.read_access) ? board.read_access : 'member');
    values.published = false; values.pinned = false; values.status = statusFor(board.kind, undefined);
  } else {
    if (input.published === true || input.pinned === true || ('access' in input && input.access !== current.access) || ('status' in input && input.status !== current.status)) throw new HarinError('공개·상단 고정·권한·처리 상태는 관리자만 변경할 수 있습니다.', 403);
  }
  return values;
}
export async function createPost(input: Record<string, unknown>, session: Session) {
  await rateLimit(session.token, 'write');
  const board = await boardBySlug(String(input.board_slug || ''), session.token);
  const values = await mutablePost(input, board, session);
  const result = await db<Post[]>('harin_posts', session.token, { method: 'POST', body: { ...values, board_id: board.id, author_id: session.user.id, author_name: session.user.display_name } });
  if (!result.data[0]) throw new HarinError('글을 저장하지 못했습니다.', 503);
  return result.data[0];
}
export async function updatePost(id: string, input: Record<string, unknown>, session: Session) {
  const current = await postById(id, session.token);
  if (!canEdit(current, session)) throw new HarinError('글을 수정할 권한이 없거나 공개 심의가 완료된 글입니다.', 403);
  await rateLimit(session.token, 'write');
  const boardRows = await db<Board[]>('harin_boards', session.token, { query: query({ select: '*', id: `eq.${current.board_id}`, limit: '1' }) });
  const board = boardRows.data[0]; if (!board) throw new HarinError('게시판에 접근할 수 없습니다.', 403);
  const values = await mutablePost(input, board, session, current);
  const result = await db<Post[]>('harin_posts', session.token, { method: 'PATCH', query: query({ id: `eq.${current.id}` }), body: values });
  if (!result.data[0]) throw new HarinError('수정 권한이 없거나 글 상태가 변경되었습니다.', 409);
  return result.data[0];
}
export async function deletePost(id: string, session: Session) {
  const post = await postById(id, session.token);
  if (!canEdit(post, session)) throw new HarinError('글을 삭제할 권한이 없습니다.', 403);
  await rateLimit(session.token, 'write');
  const attachments = await db<Attachment[]>('harin_attachments', session.token, { query: query({ select: '*', post_id: `eq.${post.id}` }) });
  for (const attachment of attachments.data) await deleteAttachment(session, attachment, post);
  const result = await db<Post[]>('harin_posts', session.token, { method: 'DELETE', query: query({ id: `eq.${post.id}` }) });
  if (!result.data.length) throw new HarinError('글을 삭제하지 못했습니다.', 409);
  return { deleted: true };
}
