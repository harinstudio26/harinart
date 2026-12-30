// Pure validation helpers shared by the server and security regression tests.
// Keep each multipart request below the Vercel function 4.5MB body limit.
export const MAX_FILE_BYTES = 3 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
export class InputError extends Error {}
export function text(value: unknown, name: string, max: number, required = true): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if ((required && !s) || s.length > max || s.includes('\u0000')) throw new InputError(`${name}을(를) ${required ? '1' : '0'}~${max}자로 입력해 주세요.`);
  return s;
}
export function choice(value: unknown, values: readonly string[], name: string) {
  if (typeof value !== 'string' || !values.includes(value)) throw new InputError(`${name}을(를) 확인해 주세요.`);
  return value;
}
export function slug(value: unknown) {
  const s = text(value, '게시판 주소', 64);
  if (!/^[a-z][a-z0-9-]{1,63}$/.test(s)) throw new InputError('게시판 주소는 영문 소문자·숫자·하이픈으로 입력해 주세요.');
  return s;
}
export function integer(value: unknown, name: string, min = 0, max = 1000000) {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new InputError(`${name}은(는) ${min}~${max} 사이 정수로 입력해 주세요.`);
  return n;
}
function webUrl(value: unknown) {
  const s = text(value, '신청 링크', 2048, false); if (!s) return '';
  let url: URL; try { url = new URL(s); } catch { throw new InputError('신청 링크는 올바른 HTTPS 주소로 입력해 주세요.'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new InputError('신청 링크는 안전한 HTTPS 주소만 사용할 수 있습니다.');
  return url.href;
}
export const readAccess = ['public', 'member', 'student', 'purchaser', 'owner', 'admin'] as const;
export const writeAccess = ['member', 'student', 'admin'] as const;
export function postDetails(kind: string, raw: unknown): Record<string, unknown> {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  if (kind === 'application') {
    if (v.consent !== true) throw new InputError('개인정보 수집 및 이용 동의가 필요합니다.');
    const email = text(v.email, '이메일', 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('이메일 주소를 확인해 주세요.');
    const phone = text(v.phone, '연락처', 30);
    if (!/^[+\d()\s-]{7,30}$/.test(phone)) throw new InputError('연락처를 확인해 주세요.');
    return { organization: text(v.organization, '기관명', 120), contact_name: text(v.contact_name, '담당자명', 60), phone, email,
      program: text(v.program, '희망 교육 프로그램', 200), target: text(v.target, '교육 대상', 200), participants: integer(v.participants, '참여 인원', 1, 10000), location: text(v.location, '교육 장소', 300), schedule: text(v.schedule, '희망 일정', 200), budget: text(typeof v.budget === 'number' ? String(v.budget) : v.budget, '예상 예산', 120), requests: text(v.requests, '기타 요청사항', 3000, false), consent: true, consent_version: 'harin-board-2026-12-30' };
  }
  if (kind === 'inquiry') {
    if (v.consent !== true) throw new InputError('문의 처리를 위한 개인정보 수집 및 이용 동의가 필요합니다.');
    return { topic: choice(v.topic, ['education','experience','group','product','order','shipping','resource'], '문의 유형'), consent: true, consent_version: 'harin-board-2026-12-30' };
  }
  if (kind === 'recruitment') return {
    image_alt: text(v.image_alt, '대표 이미지 설명', 300, false), image_attachment_id: text(v.image_attachment_id, '대표 이미지 ID', 36, false),
    location: text(v.location, '교육 장소', 300), schedule: text(v.schedule, '교육 일정', 300), target: text(v.target, '교육 대상', 300),
    fee: text(typeof v.fee === 'number' ? String(v.fee) : v.fee, '참가비', 120), capacity: integer(v.capacity, '모집 인원', 1, 10000),
    application_start: text(v.application_start, '신청 시작일', 100), application_end: text(v.application_end, '신청 마감일', 100), application_url: webUrl(v.application_url),
  };
  return {};
}
export function statusFor(kind: string, value: unknown) {
  if (kind === 'application') return choice(value || 'received', ['received','consulting','confirmed','completed','cancelled'], '접수 상태');
  if (kind === 'inquiry') return choice(value || 'received', ['received','answered','closed'], '문의 상태');
  if (kind === 'recruitment') return choice(value || 'scheduled', ['scheduled','open','closed','completed'], '모집 상태');
  if (value !== undefined && value !== null && value !== '') throw new InputError('일반 게시글은 공개 여부로 상태를 관리합니다.');
  return '';
}
function same(bytes: Uint8Array, prefix: number[], offset = 0) { return prefix.every((b, i) => bytes[offset + i] === b); }
function ascii(bytes: Uint8Array, start: number, end: number) { return new TextDecoder().decode(bytes.subarray(start, end)); }
function inspectZip(bytes: Uint8Array, extension: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new InputError('ZIP 또는 문서 파일이 손상되었습니다.');
  if (view.getUint16(eocd + 4, true) || view.getUint16(eocd + 6, true)) throw new InputError('분할 ZIP 파일은 올릴 수 없습니다.');
  const count = view.getUint16(eocd + 10, true), size = view.getUint32(eocd + 12, true), offset = view.getUint32(eocd + 16, true);
  if (!count || count > 5000 || offset + size > eocd) throw new InputError('파일 내부 구조 또는 압축 항목 수가 허용 범위를 초과합니다.');
  let p = offset, total = 0; const names = new Set<string>();
  for (let i = 0; i < count; i++) {
    if (p + 46 > offset + size || view.getUint32(p, true) !== 0x02014b50) throw new InputError('ZIP 내부 구조를 확인할 수 없습니다.');
    const flags = view.getUint16(p + 8, true), compressed = view.getUint32(p + 20, true), expanded = view.getUint32(p + 24, true), nameLen = view.getUint16(p + 28, true), extraLen = view.getUint16(p + 30, true), commentLen = view.getUint16(p + 32, true);
    if (p + 46 + nameLen + extraLen + commentLen > offset + size) throw new InputError('ZIP 파일 길이가 올바르지 않습니다.');
    const name = ascii(bytes, p + 46, p + 46 + nameLen).replace(/\\/g, '/');
    if (flags & 1 || /(^|\/)\.\.(\/|$)|^\/|^[a-z]:|\u0000/i.test(name) || /\.(exe|com|bat|cmd|ps1|vbs|js|html?|svg|scr|msi|jar|sh|php|aspx?|dll|docm|pptm|xlsm)$/i.test(name) || /vbaProject\.bin$/i.test(name)) throw new InputError('암호화·실행 파일·매크로 또는 안전하지 않은 경로가 포함된 ZIP은 올릴 수 없습니다.');
    total += expanded; if (total > 100 * 1024 * 1024 || expanded > 50 * 1024 * 1024 || (expanded > 1024 * 1024 && expanded / Math.max(compressed, 1) > 200)) throw new InputError('압축 해제 용량이 지나치게 큰 파일은 올릴 수 없습니다.');
    names.add(name); p += 46 + nameLen + extraLen + commentLen;
  }
  if (extension === 'docx' && (!names.has('[Content_Types].xml') || !names.has('word/document.xml'))) throw new InputError('실제 DOCX 문서가 아닙니다.');
  if (extension === 'pptx' && (!names.has('[Content_Types].xml') || !names.has('ppt/presentation.xml'))) throw new InputError('실제 PPTX 문서가 아닙니다.');
}
export function validateFile(name: string, declaredMime: string, bytes: Uint8Array) {
  if (!name || name.length > 180 || /[\/\\\u0000-\u001f]/.test(name)) throw new InputError('파일명을 확인해 주세요.');
  if (!bytes.length || bytes.length > MAX_FILE_BYTES) throw new InputError('파일은 0바이트 초과, 3MB 이하만 올릴 수 있습니다.');
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const mimes: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', zip: 'application/zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  const mime = mimes[ext]; if (!mime) throw new InputError('PDF·PNG·JPG·GIF·WEBP·PPTX·DOCX·ZIP 파일만 올릴 수 있습니다.');
  if (declaredMime && declaredMime !== mime && declaredMime !== 'application/octet-stream' && !(ext === 'zip' && declaredMime === 'application/x-zip-compressed')) throw new InputError('파일 확장자와 형식이 일치하지 않습니다.');
  if (mime.startsWith('image/') && bytes.length > MAX_IMAGE_BYTES) throw new InputError('이미지는 3MB 이하만 올릴 수 있습니다.');
  const valid = ext === 'pdf' ? ascii(bytes, 0, 5) === '%PDF-' : ext === 'png' ? same(bytes, [137,80,78,71,13,10,26,10]) : ['jpg','jpeg'].includes(ext) ? same(bytes,[255,216,255]) : ext === 'gif' ? ['GIF87a','GIF89a'].includes(ascii(bytes,0,6)) : ext === 'webp' ? ascii(bytes,0,4) === 'RIFF' && ascii(bytes,8,12) === 'WEBP' : same(bytes,[80,75,3,4]);
  if (!valid) throw new InputError('파일의 실제 형식과 확장자가 일치하지 않습니다.');
  if (['zip','docx','pptx'].includes(ext)) inspectZip(bytes, ext);
  return { extension: ext, mime };
}
