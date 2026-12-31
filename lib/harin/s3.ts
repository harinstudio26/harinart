import 'server-only';
import { createHash, createHmac } from 'node:crypto';

// S3 access keys bypass RLS. Callers must authorize every mutation server-side.
// Never log credentials, Authorization headers, or signed request diagnostics.
type Configuration = { endpoint: URL; region: string; accessKeyId: string; secretAccessKey: string };
type WriteInit = { method: 'PUT' | 'DELETE'; body?: Uint8Array; contentType?: string };
const EMPTY = new Uint8Array(0);

function invalid(): never { throw new Error('Invalid S3 configuration or request'); }
function uriEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
function segments(value: string): string[] {
  if (!value || /[\\\x00-\x1f\x7f]/.test(value)) invalid();
  const parts = value.split('/');
  if (parts.some(p => !p || p === '.' || p === '..')) invalid();
  return parts;
}
function endpointUrl(value: string): URL {
  // URL parsing otherwise silently removes dot segments and control characters.
  if (!/^https:\/\//.test(value) || /[\\\s?#]/.test(value)) invalid();
  const match = /^https:\/\/([^/]+)(\/.*)?$/.exec(value);
  if (!match || match[1].includes('@')) invalid();
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.port) invalid();
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:storage\.)?supabase\.co$/.test(url.hostname)) invalid();
  const rawPath = (match[2] || '').replace(/\/$/, '');
  const path = rawPath ? segments(rawPath.slice(1)).map(part => {
    let decoded: string;
    try { decoded = decodeURIComponent(part); } catch { return invalid(); }
    if (decoded.includes('/')) invalid();
    segments(decoded);
    return uriEncode(decoded);
  }).join('/') : '';
  url.pathname = path ? '/' + path : '/';
  return url;
}
function configuration(): Configuration {
  const endpoint = process.env.SUPABASE_S3_ENDPOINT;
  const region = process.env.SUPABASE_S3_REGION;
  const accessKeyId = process.env.SUPABASE_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.SUPABASE_S3_SECRET_ACCESS_KEY;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey) invalid();
  if (!/^[a-z0-9-]+$/.test(region) || !/^[A-Za-z0-9_-]+$/.test(accessKeyId) || !/^[\x21-\x7e]+$/.test(secretAccessKey)) invalid();
  return { endpoint: endpointUrl(endpoint), region, accessKeyId, secretAccessKey };
}
export function hasS3Configuration(): boolean {
  try { configuration(); return true; } catch { return false; }
}
function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}
function hmac(key: string | Uint8Array, value: string): Buffer {
  return createHmac('sha256', key).update(value, 'utf8').digest();
}
function normalizeHeaders(input: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = Object.create(null);
  for (const [rawName, rawValue] of Object.entries(input)) {
    const name = rawName.toLowerCase();
    if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name) || name in result || /[^\x20-\x7e\t]/.test(rawValue)) invalid();
    const value = rawValue.trim().replace(/[ \t]+/g, ' ');
    if (!value) invalid();
    result[name] = value;
  }
  return result;
}
// Pure private calculation: tests expose it only in-memory for the AWS GET
// fixture, without relaxing the production Supabase-only endpoint restriction.
function signRequest(input: {
  method: string; url: URL; region: string; accessKeyId: string; secretAccessKey: string;
  body: Uint8Array; date: Date; headers?: Record<string, string>;
}) {
  const amzDate = input.date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(input.body);
  const headers = normalizeHeaders({ ...input.headers, host: input.url.host,
    'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate });
  const names = Object.keys(headers).sort();
  const signedHeaders = names.join(';');
  const canonicalHeaders = names.map(name => name + ':' + headers[name] + '\n').join('');
  const canonicalRequest = [input.method, input.url.pathname, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = day + '/' + input.region + '/s3/aws4_request';
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac('AWS4' + input.secretAccessKey, day), input.region), 's3'), 'aws4_request');
  const signature = hmac(signingKey, stringToSign).toString('hex');
  const authorization = 'AWS4-HMAC-SHA256 Credential=' + input.accessKeyId + '/' + scope +
    ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;
  return { headers: { ...headers, authorization }, canonicalRequest, stringToSign, signature };
}
export async function s3WriteObject(bucket: string, objectPath: string, init: WriteInit): Promise<Response> {
  const config = configuration();
  if (init.method !== 'PUT' && init.method !== 'DELETE') invalid();
  if (segments(bucket).length !== 1) invalid();
  const object = segments(objectPath);
  if (init.body !== undefined && !(init.body instanceof Uint8Array)) invalid();
  // Snapshot bytes so a caller cannot mutate the payload after it is signed.
  const body = init.method === 'DELETE' ? EMPTY : new Uint8Array(init.body ?? EMPTY);
  const url = new URL(config.endpoint);
  url.pathname = config.endpoint.pathname.replace(/\/$/, '') + '/' + uriEncode(bucket) + '/' + object.map(uriEncode).join('/');
  const extra: Record<string, string> = {};
  if (init.method === 'PUT') extra['cache-control'] = 'private, no-store, max-age=0';
  if (init.contentType !== undefined) extra['content-type'] = init.contentType;
  const signed = signRequest({ ...config, url, method: init.method, body, date: new Date(), headers: extra });
  return fetch(url, { method: init.method, headers: signed.headers, body,
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(25_000) });
}
