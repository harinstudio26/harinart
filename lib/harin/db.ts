import 'server-only';

export class HarinError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function configuration() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  try { const u = new URL(url); if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') return null; } catch { return null; }
  if (key.startsWith('sb_secret_')) return null;
  if (key.split('.').length === 3) {
    try { if (JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'service_role') return null; } catch { return null; }
  }
  return { url, key };
}
export function requireConfiguration() {
  const config = configuration();
  if (!config) throw new HarinError('게시판 데이터베이스 연결을 준비 중입니다. 관리자가 Supabase 연결 설정을 완료해야 합니다.', 503);
  return config;
}
export async function supabaseRequest(path: string, token?: string, init: RequestInit = {}) {
  const config = requireConfiguration();
  const headers = new Headers(init.headers);
  headers.set('apikey', config.key);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  else if (config.key.split('.').length === 3) headers.set('Authorization', `Bearer ${config.key}`);
  const result = await fetch(`${config.url}${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(25000) });
  return result;
}
function failure(status: number, detail?: { code?: string }) {
  if (status === 401) return new HarinError('로그인이 만료됐습니다. 다시 로그인해 주세요.', 401);
  if (status === 403 || detail?.code === '42501') return new HarinError('이 작업을 수행할 권한이 없습니다.', 403);
  if (status === 409 || detail?.code === '23503') return new HarinError('연결된 데이터가 있어 처리할 수 없습니다. 삭제 대신 비공개로 전환해 주세요.', 409);
  if (detail?.code === '23505') return new HarinError('동일한 항목이 이미 등록되어 있습니다.', 409);
  if (status === 404) return new HarinError('항목을 찾을 수 없습니다.', 404);
  return new HarinError('데이터를 처리하지 못했습니다. 입력값과 연결 상태를 확인해 주세요.', status >= 500 ? 503 : 400);
}
export async function db<T>(table: string, token?: string, options: { query?: URLSearchParams; method?: string; body?: unknown; count?: boolean } = {}): Promise<{ data: T; total: number }> {
  const response = await supabaseRequest(`/rest/v1/${table}${options.query?.size ? `?${options.query}` : ''}`, token, {
    method: options.method || 'GET', headers: { 'Content-Type': 'application/json', Prefer: `return=representation${options.count ? ',count=exact' : ''}` },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) { const detail = await response.json().catch(() => ({})); throw failure(response.status, detail); }
  const data = response.status === 204 ? [] : await response.json();
  const range = response.headers.get('content-range')?.split('/')[1];
  return { data: data as T, total: range && range !== '*' ? Number(range) : Array.isArray(data) ? data.length : 0 };
}
export async function rpc<T>(name: string, token: string | undefined, body: Record<string, unknown> = {}) {
  return (await db<T>(`rpc/${name}`, token, { method: 'POST', body })).data;
}
export const query = (values: Record<string, string>) => new URLSearchParams(values);
export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new HarinError('올바른 항목 주소가 아닙니다.');
  return value;
}
export async function rateLimit(token: string, action: string) {
  const allowed = await rpc<boolean>('harin_rate_limit', token, { p_action: action });
  if (!allowed) throw new HarinError('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', 429);
}
