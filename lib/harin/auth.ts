import 'server-only';
import { cookies } from 'next/headers';
import { configuration, db, HarinError, query, supabaseRequest } from './db';
import type { HarinUser, Profile } from './types';

const ACCESS = 'harin_access';
const REFRESH = 'harin_refresh';
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };
type GoTrueUser = { id: string; email?: string; user_metadata?: { display_name?: string } };
type AuthResult = { access_token?: string; refresh_token?: string; expires_in?: number; user?: GoTrueUser; msg?: string; error_description?: string };
export type Session = { token: string; user: HarinUser };
async function saveSession(result: AuthResult) {
  if (!result.access_token || !result.refresh_token) throw new HarinError('인증 정보를 받지 못했습니다. 다시 로그인해 주세요.', 401);
  const jar = await cookies();
  jar.set(ACCESS, result.access_token, { ...cookieOptions, maxAge: Math.max(60, Math.min(result.expires_in || 3600, 3600)) });
  jar.set(REFRESH, result.refresh_token, { ...cookieOptions, maxAge: 60 * 60 * 24 * 30 });
}
export async function clearSession() {
  const jar = await cookies();
  jar.set(ACCESS, '', { ...cookieOptions, maxAge: 0 }); jar.set(REFRESH, '', { ...cookieOptions, maxAge: 0 });
}
export async function getSession(allowRefresh = false): Promise<Session | null> {
  if (!configuration()) return null;
  const jar = await cookies();
  let token = jar.get(ACCESS)?.value;
  let raw: GoTrueUser | null = null;
  if (token) {
    const response = await supabaseRequest('/auth/v1/user', token);
    if (response.ok) raw = await response.json();
  }
  if (!raw && allowRefresh && jar.get(REFRESH)?.value) {
    const response = await supabaseRequest('/auth/v1/token?grant_type=refresh_token', undefined, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: jar.get(REFRESH)!.value }) });
    if (response.ok) {
      const result: AuthResult = await response.json();
      await saveSession(result); token = result.access_token; raw = result.user || null;
    } else await clearSession();
  }
  if (!raw || !token) return null;
  const [roles, profiles] = await Promise.all([
    db<{ role: string }[]>('harin_roles', token, { query: query({ select: 'role', user_id: `eq.${raw.id}`, limit: '1' }) }),
    db<Profile[]>('harin_profiles', token, { query: query({ select: '*', id: `eq.${raw.id}`, limit: '1' }) }),
  ]);
  return { token, user: { id: raw.id, email: raw.email || '', role: roles.data[0]?.role || 'member', display_name: profiles.data[0]?.display_name || raw.user_metadata?.display_name || '회원' } };
}
export async function requireSession(admin = false) {
  const session = await getSession(true);
  if (!session) throw new HarinError('로그인 후 이용해 주세요.', 401);
  if (admin && session.user.role !== 'admin') throw new HarinError('관리자만 이용할 수 있습니다.', 403);
  return session;
}
const attempts = new Map<string, { count: number; until: number }>();
export function limitAuth(request: Request) {
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim().slice(0, 100);
  const now = Date.now();
  if (attempts.size > 2000) for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
  const value = attempts.get(ip);
  if (value && value.until > now) { if (value.count >= 20) throw new HarinError('로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.', 429); value.count++; }
  else attempts.set(ip, { count: 1, until: now + 15 * 60 * 1000 });
}
function emailInput(input: unknown) {
  if (typeof input !== 'string' || input.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) throw new HarinError('이메일 주소를 확인해 주세요.');
  return input.trim().toLowerCase();
}
function passwordInput(input: unknown) {
  if (typeof input !== 'string' || input.length < 12 || input.length > 128) throw new HarinError('비밀번호는 12~128자로 입력해 주세요.');
  return input;
}
function baseUrl() { return (process.env.HARIN_APP_URL || 'https://www.harinarts.com').replace(/\/$/, ''); }
export async function authAction(input: Record<string, unknown>, request: Request) {
  const action = input.action;
  if (action === 'logout') {
    const jar = await cookies(); const token = jar.get(ACCESS)?.value;
    if (token && configuration()) await supabaseRequest('/auth/v1/logout?scope=local', token, { method: 'POST' }).catch(() => undefined);
    await clearSession(); return { message: '로그아웃했습니다.' };
  }
  limitAuth(request);
  if (action === 'login') {
    const response = await supabaseRequest('/auth/v1/token?grant_type=password', undefined, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: emailInput(input.email), password: typeof input.password === 'string' ? input.password.slice(0, 128) : '' }) });
    if (!response.ok) throw new HarinError('로그인하지 못했습니다. 이메일·비밀번호와 이메일 인증 여부를 확인해 주세요.', 401);
    await saveSession(await response.json()); return (await getSession())?.user || { message: '로그인했습니다.' };
  }
  if (action === 'signup') {
    const name = typeof input.display_name === 'string' ? input.display_name.trim() : '';
    if (name.length < 2 || name.length > 40) throw new HarinError('표시 이름을 2~40자로 입력해 주세요.');
    const response = await supabaseRequest(`/auth/v1/signup?redirect_to=${encodeURIComponent(baseUrl() + '/account?confirmed=1')}`, undefined, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: emailInput(input.email), password: passwordInput(input.password), data: { display_name: name } }) });
    if (!response.ok) throw new HarinError('가입 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.', 400);
    const result: AuthResult = await response.json();
    if (result.access_token && result.refresh_token) await saveSession(result);
    return { message: '가입 요청을 접수했습니다. 이메일로 온 인증 링크를 확인한 뒤 로그인해 주세요.' };
  }
  if (action === 'recover') {
    await supabaseRequest(`/auth/v1/recover?redirect_to=${encodeURIComponent(baseUrl() + '/account?mode=recovery')}`, undefined, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: emailInput(input.email) }) });
    return { message: '해당 이메일로 가입된 계정이 있으면 비밀번호 재설정 안내를 보냈습니다.' };
  }
  if (action === 'password') {
    const session = await requireSession();
    const response = await supabaseRequest('/auth/v1/user', session.token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: passwordInput(input.password) }) });
    if (!response.ok) throw new HarinError('비밀번호를 변경하지 못했습니다. 재설정 링크로 다시 시도해 주세요.');
    await clearSession(); return { message: '비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.' };
  }
  if (action === 'session') {
    const access = typeof input.access_token === 'string' ? input.access_token : '';
    const refresh = typeof input.refresh_token === 'string' ? input.refresh_token : '';
    if (access.length > 8000 || refresh.length > 8000 || !access || !refresh) throw new HarinError('인증 링크가 올바르지 않습니다.');
    // Validate BOTH tokens by exchange, never store an arbitrary refresh token supplied with a valid access token.
    const response = await supabaseRequest('/auth/v1/token?grant_type=refresh_token', undefined, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: refresh }) });
    if (!response.ok) throw new HarinError('인증 링크가 만료됐습니다. 다시 요청해 주세요.', 401);
    const result: AuthResult = await response.json();
    const provided = await supabaseRequest('/auth/v1/user', access);
    const suppliedUser: GoTrueUser | null = provided.ok ? await provided.json() : null;
    if (!suppliedUser || suppliedUser.id !== result.user?.id) throw new HarinError('인증 계정이 일치하지 않습니다.', 401);
    await saveSession(result); return (await getSession())?.user || { message: '인증했습니다.' };
  }
  throw new HarinError('지원하지 않는 인증 요청입니다.');
}
