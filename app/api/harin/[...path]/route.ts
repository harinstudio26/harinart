import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { authAction, getSession, requireSession } from '../../../../lib/harin/auth';
import { configuration, db, HarinError, query, rpc, uuid } from '../../../../lib/harin/db';
import { adminData, adminMutation } from '../../../../lib/harin/admin';
import { attachmentUrl, deleteAttachment, uploadAttachment } from '../../../../lib/harin/files';
import { boardBySlug, boards, categories, createPost, deletePost, listPosts, postById, postDetail, updatePost } from '../../../../lib/harin/posts';
import { InputError, text, MAX_FILE_BYTES } from '../../../../lib/harin/validation';
import type { Attachment, Reply } from '../../../../lib/harin/types';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const headers = { 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', Vary: 'Cookie' };
function ok(data: unknown, status = 200) { return NextResponse.json({ data }, { status, headers }); }
async function boundedBody(request: Request, max: number) {
  const length = Number(request.headers.get('content-length'));
  if (length > max) throw new HarinError('요청 용량이 너무 큽니다.', 413);
  const reader = request.body?.getReader(); if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = []; let count = 0;
  try { while (true) { const { done, value } = await reader.read(); if (done) break; count += value.byteLength; if (count > max) { await reader.cancel(); throw new HarinError('요청 용량이 너무 큽니다.', 413); } chunks.push(value); } } finally { reader.releaseLock(); }
  const body = new Uint8Array(count); let offset = 0; for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; } return body;
}
async function input(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new HarinError('JSON 형식의 요청이 필요합니다.', 415);
  const body = await boundedBody(request, 128 * 1024);
  let value: unknown; try { value = JSON.parse(new TextDecoder().decode(body)); } catch { throw new HarinError('입력 내용을 확인해 주세요.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HarinError('입력 내용을 확인해 주세요.');
  return value as Record<string, unknown>;
}
function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') throw new HarinError('허용되지 않은 요청입니다. 홈페이지에서 다시 시도해 주세요.', 403);
}
function visitorKey(request: Request, userId?: string) {
  const secret = process.env.HARIN_EVENT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return null; // Do not persist raw IP addresses or derive identifiers with a public key.
  const address = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 100);
  const source = userId ? `user:${userId}` : address ? `ip:${address}` : '';
  if (!source) return null;
  return createHmac('sha256', secret).update(`${new Date().toISOString().slice(0, 10)}|${source}`).digest('hex');
}
async function getAttachment(id: string, token?: string) {
  const result = await db<Attachment[]>('harin_attachments', token, { query: query({ select: '*', id: `eq.${uuid(id)}`, limit: '1' }) });
  if (!result.data[0]) throw new HarinError('첨부파일이 없거나 접근 권한이 없습니다.', 404);
  return result.data[0];
}
async function handler(request: Request, context: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await context.params; const method = request.method, url = new URL(request.url), route = path.join('/');
    if (method !== 'GET') sameOrigin(request);
    if (route === 'auth') {
      if (method === 'GET') return ok({ configured: Boolean(configuration()), user: (await getSession(true))?.user || null });
      if (method === 'POST') return ok(await authAction(await input(request), request));
    }
    if (route === 'boards' && method === 'GET') return ok(await boards((await getSession(true))?.token));
    if (route === 'categories' && method === 'GET') return ok(await categories(url.searchParams.get('board') || '', (await getSession(true))?.token));
    if (route === 'posts') {
      if (method === 'GET') return ok(await listPosts(url.searchParams, (await getSession(true))?.token));
      if (method === 'POST') return ok(await createPost(await input(request), await requireSession()), 201);
    }
    if (path[0] === 'posts' && path.length === 2) {
      const id = uuid(path[1]);
      if (method === 'GET') return ok(await postDetail(id, await getSession(true)));
      if (method === 'PATCH') return ok(await updatePost(id, await input(request), await requireSession()));
      if (method === 'DELETE') return ok(await deletePost(id, await requireSession()));
    }
    if (path[0] === 'posts' && path[2] === 'replies' && path.length === 3 && method === 'POST') {
      const session = await requireSession(true), post = await postById(uuid(path[1]), session.token), body = text((await input(request)).body, '답변 내용', 10000);
      const reply = await db<Reply[]>('harin_replies', session.token, { method: 'POST', body: { post_id: post.id, admin_id: session.user.id, body } });
      return ok(reply.data[0], 201);
    }
    if (path[0] === 'replies' && path.length === 2 && ['PATCH','DELETE'].includes(method)) {
      const session = await requireSession(true), id = uuid(path[1]);
      const result = await db<Reply[]>('harin_replies', session.token, { method, query: query({ id: `eq.${id}` }), body: method === 'PATCH' ? { body: text((await input(request)).body, '답변 내용', 10000) } : undefined });
      if (!result.data.length) throw new HarinError('답변을 찾을 수 없습니다.', 404);
      return ok(method === 'DELETE' ? { deleted: true } : result.data[0]);
    }
    if (route === 'attachments' && method === 'POST') {
      const session = await requireSession();
      const contentType = request.headers.get('content-type'); if (!contentType?.startsWith('multipart/form-data;')) throw new HarinError('파일 업로드 형식이 올바르지 않습니다.', 415);
      const bytes = await boundedBody(request, MAX_FILE_BYTES + 256 * 1024);
      const form = await new Response(new Uint8Array(bytes).buffer, { headers: { 'Content-Type': contentType } }).formData();
      const file = form.get('file'); if (!(file instanceof File)) throw new HarinError('올릴 파일을 선택해 주세요.');
      const post = await postById(uuid(form.get('post_id')), session.token);
      return ok(await uploadAttachment(session, post, file, form.get('alt_text')), 201);
    }
    if (path[0] === 'attachments' && path.length === 2) {
      const session = method === 'DELETE' ? await requireSession() : await getSession(true), attachment = await getAttachment(path[1], session?.token);
      const post = await postById(attachment.post_id, session?.token);
      if (method === 'GET') {
        const signed = await attachmentUrl(attachment, session?.token), key = visitorKey(request, session?.user.id);
        if (key) await rpc('harin_record_event', session?.token, { p_post_id: post.id, p_event_type: 'download', p_attachment_id: attachment.id, p_visitor_key: key }).catch(() => undefined);
        return ok({ url: signed });
      }
      if (method === 'DELETE' && session) { await deleteAttachment(session, attachment, post); return ok({ deleted: true }); }
    }
    if (route === 'events' && method === 'POST') {
      const value = await input(request); if (value.event_type !== 'view') throw new HarinError('지원하지 않는 통계 요청입니다.');
      const session = await getSession(true), post = await postById(uuid(value.post_id), session?.token), key = visitorKey(request, session?.user.id);
      if (!key) return ok({ recorded: false });
      await rpc('harin_record_event', session?.token, { p_post_id: post.id, p_event_type: 'view', p_attachment_id: null, p_visitor_key: key }); return ok({ recorded: true });
    }
    if (route === 'admin') {
      const session = await requireSession(true);
      if (method === 'GET') return ok(await adminData(session));
      if (method === 'POST') return ok(await adminMutation(await input(request), session));
    }
    throw new HarinError('요청한 기능을 찾을 수 없습니다.', 404);
  } catch (error) {
    const known = error instanceof HarinError || error instanceof InputError;
    return NextResponse.json({ error: known ? error.message : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: error instanceof HarinError ? error.status : error instanceof InputError ? 400 : 500, headers });
  }
}
export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const DELETE = handler;
