import 'server-only';
import { randomUUID } from 'node:crypto';
import { db, HarinError, query, rateLimit, requireConfiguration, supabaseRequest } from './db';
import type { Session } from './auth';
import type { Attachment, Post } from './types';
import { MAX_ATTACHMENTS, validateFile, text } from './validation';
const BUCKET = 'harin-board-files';
function storagePath(path: string) {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]+$/i.test(path)) throw new HarinError('첨부파일 경로가 올바르지 않습니다.', 400);
  return path.split('/').map(encodeURIComponent).join('/');
}
async function storageWrite(path: string, init: RequestInit) {
  const config = requireConfiguration();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || key === config.key) throw new HarinError('첨부파일 저장소의 서버 전용 연결 설정이 필요합니다. 관리자에게 문의해 주세요.', 503);
  const headers = new Headers(init.headers); headers.set('apikey', key);
  // Storage requires this header even when the server key uses the newer opaque format.
  headers.set('Authorization', `Bearer ${key}`);
  return fetch(`${config.url}/storage/v1${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(25000) });
}
export function canEdit(post: Post, session: Session | null) {
  return Boolean(session && (session.user.role === 'admin' || (session.user.id === post.author_id && (!post.published || post.access === 'owner'))));
}
export async function uploadAttachment(session: Session, post: Post, file: File, alt: unknown) {
  if (!canEdit(post, session)) throw new HarinError('이 게시글에 파일을 추가할 권한이 없습니다.', 403);
  await rateLimit(session.token, 'upload');
  const existing = await db<Attachment[]>('harin_attachments', session.token, { query: query({ select: 'id', post_id: `eq.${post.id}` }) });
  if (existing.data.length >= MAX_ATTACHMENTS) throw new HarinError('게시글마다 첨부파일은 5개까지 올릴 수 있습니다.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const valid = validateFile(file.name, file.type, bytes);
  const altText = text(alt, '이미지 설명', 300, false);
  if (valid.mime.startsWith('image/') && !altText) throw new HarinError('이미지의 내용을 설명하는 대체 텍스트를 입력해 주세요.');
  // Check server-only Storage configuration BEFORE creating an attachment row.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new HarinError('첨부파일 서버 연결 설정이 필요합니다.', 503);
  const id = randomUUID(), objectPath = `${session.user.id}/${post.id}/${id}.${valid.extension}`;
  const rows = await db<Attachment[]>('harin_attachments', session.token, { method: 'POST', body: { id, post_id: post.id, uploader_id: session.user.id, filename: file.name, storage_path: objectPath, mime_type: valid.mime, byte_size: bytes.byteLength, alt_text: altText } });
  try {
    const response = await storageWrite(`/object/${BUCKET}/${storagePath(objectPath)}`, { method: 'POST', headers: { 'Content-Type': valid.mime, 'x-upsert': 'false', 'Cache-Control': 'private, no-store' }, body: new Uint8Array(bytes).buffer });
    if (!response.ok) throw new HarinError('파일 업로드를 완료하지 못했습니다. 다시 시도해 주세요.', 503);
  } catch (error) {
    await db('harin_attachments', session.token, { method: 'DELETE', query: query({ id: `eq.${id}` }) }).catch(() => undefined);
    throw error;
  }
  return rows.data[0];
}
export async function deleteAttachment(session: Session, attachment: Attachment, parent: Post) {
  if (!canEdit(parent, session)) throw new HarinError('파일을 삭제할 권한이 없습니다.', 403);
  const result = await storageWrite(`/object/${BUCKET}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [attachment.storage_path] }) });
  if (!result.ok && result.status !== 404) throw new HarinError('저장된 파일을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.', 503);
  await db('harin_attachments', session.token, { method: 'DELETE', query: query({ id: `eq.${attachment.id}` }) });
}
export async function attachmentUrl(attachment: Attachment, token?: string) {
  const response = await supabaseRequest(`/storage/v1/object/sign/${BUCKET}/${storagePath(attachment.storage_path)}`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 60 }) });
  if (!response.ok) throw new HarinError('첨부파일을 열 권한이 없거나 파일이 존재하지 않습니다.', response.status === 403 ? 403 : 404);
  const result = await response.json() as { signedURL?: string; signedUrl?: string };
  const signed = result.signedURL || result.signedUrl;
  if (!signed || !signed.startsWith('/object/sign/')) throw new HarinError('다운로드 주소를 만들지 못했습니다.', 503);
  return `${requireConfiguration().url}/storage/v1${signed}${signed.includes('?') ? '&' : '?'}download=${encodeURIComponent(attachment.filename)}`;
}
