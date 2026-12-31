import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const root = process.env.HARIN_WORK || process.cwd();
const source = await readFile(join(root, 'lib/harin/s3.ts'), 'utf8');
assert.match(source, /^import 'server-only';/);
// Only remove the Next.js runtime guard for this isolated Node test. Expose
// private pure helpers in-memory; no generated files or production API changes.
const code = stripTypeScriptTypes(source.replace("import 'server-only';", ''), { mode: 'strip' });
const s3 = await import('data:text/javascript;base64,' + Buffer.from(code + '\nexport {signRequest, uriEncode, normalizeHeaders};').toString('base64'));
let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log('PASS', name); }
const bytes = text => new TextEncoder().encode(text);
const EMPTY_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
// Public, deliberately non-secret AWS documentation credentials and fixture:
// https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html
const fixture = {
  method: 'GET', url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
  region: 'us-east-1', accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  body: new Uint8Array(), date: new Date('2013-05-24T00:00:00Z'), headers: { Range: 'bytes=0-9' },
};
const signed = s3.signRequest(fixture);
await check('AWS official canonical request, string-to-sign and signature', () => {
  assert.equal(signed.canonicalRequest, ['GET','/test.txt','','host:examplebucket.s3.amazonaws.com','range:bytes=0-9', 'x-amz-content-sha256:' + EMPTY_HASH,'x-amz-date:20130524T000000Z','','host;range;x-amz-content-sha256;x-amz-date',EMPTY_HASH].join('\n'));
  assert.equal(signed.stringToSign, 'AWS4-HMAC-SHA256\n20130524T000000Z\n20130524/us-east-1/s3/aws4_request\n7344ae5b7ee6c3e7e6b0fe0640412a37625d1fbfff95c48bbb2dc43964946972');
  assert.equal(signed.signature, 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  assert.equal(signed.headers.authorization, 'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=' + signed.signature);
});
await check('signature deterministic and sensitive to method/date/path/body/region/key/header', () => {
  assert.equal(s3.signRequest(fixture).signature, signed.signature);
  for (const delta of [{method:'PUT'},{method:'DELETE'},{date:new Date('2013-05-25T00:00:00Z')},{url:new URL('https://examplebucket.s3.amazonaws.com/other.txt')},{body:bytes('hello')},{region:'us-west-2'},{secretAccessKey:'public-test-key'},{headers:{Range:'bytes=1-9'}}]) {
    assert.notEqual(s3.signRequest({...fixture,...delta}).signature, signed.signature);
  }
});
await check('AWS RFC3986 encoding and UTF-8', () => {
  assert.equal(s3.uriEncode("AZaz09-_.~ !'()*+/한글%"), 'AZaz09-_.~%20%21%27%28%29%2A%2B%2F%ED%95%9C%EA%B8%80%25');
});
await check('header case, whitespace normalization, sorting and unsafe rejection', () => {
  assert.deepEqual({...s3.normalizeHeaders({'X-Test':'  one\t two  '})}, {'x-test':'one two'});
  const a=s3.signRequest({...fixture,headers:{'Z-Test':' z ', 'A-Test':' a\t b '}});
  const b=s3.signRequest({...fixture,headers:{'a-test':'a b','z-test':'z'}});
  assert.equal(a.signature,b.signature);
  assert.match(a.headers.authorization,/SignedHeaders=a-test;host;x-amz-content-sha256;x-amz-date;z-test/);
  for(const headers of [{'X-Test':'a\r\nx:y'},{'X-Test':'a\u0000'},{'bad name':'x'},{A:'a',a:'b'},{A:'  '},{A:'한글'}]) assert.throws(()=>s3.normalizeHeaders(headers));
});
// Overwrite only the four named variables with public fakes BEFORE invoking
// configuration. Never read, save, or print any pre-existing credential value.
const envNames=['SUPABASE_S3_ENDPOINT','SUPABASE_S3_REGION','SUPABASE_S3_ACCESS_KEY_ID','SUPABASE_S3_SECRET_ACCESS_KEY'];
function configure(endpoint='https://fixture.storage.supabase.co/storage/v1/s3') {
  Object.assign(process.env,{SUPABASE_S3_ENDPOINT:endpoint,SUPABASE_S3_REGION:'ap-northeast-2',SUPABASE_S3_ACCESS_KEY_ID:'public-fixture-id',SUPABASE_S3_SECRET_ACCESS_KEY:'public-fixture-secret'});
}
const realFetch=globalThis.fetch, RealDate=globalThis.Date, realTimeout=AbortSignal.timeout;
const requests=[];
let timeout;
const response=new Response(null,{status:204});
globalThis.fetch=async (url,init)=>{requests.push({url:String(url),init});return response;};
globalThis.Date=class extends RealDate { constructor(...args){super(...(args.length?args:['2026-12-30T15:04:05.123Z']));} };
AbortSignal.timeout=ms=>{timeout=ms;return realTimeout(ms);};
try {
  configure();
  await check('complete valid configuration and missing fields', () => {
    assert.equal(s3.hasS3Configuration(),true);
    for(const name of envNames){configure();delete process.env[name];assert.equal(s3.hasS3Configuration(),false);}
    configure();
  });
  await check('HTTPS Supabase hosts only; reject URL credentials/query/hash/ports/normalization', async () => {
    for(const endpoint of ['http://fixture.supabase.co/storage/v1/s3','https://example.com/storage/v1/s3','https://supabase.co/storage/v1/s3','https://fixture.supabase.co.evil.test/storage/v1/s3','https://user:pass@fixture.supabase.co/storage/v1/s3','https://@fixture.supabase.co/storage/v1/s3','https://:@fixture.supabase.co/storage/v1/s3','https://fixture.supabase.co/storage/v1/s3?','https://fixture.supabase.co/storage/v1/s3?x=1','https://fixture.supabase.co/storage/v1/s3#','https://fixture.supabase.co:8443/storage/v1/s3','https://fixture.supabase.co/storage/../s3','https://fixture.supabase.co/storage/%2e%2e/s3','https://fixture.supabase.co/storage/%2F/s3','https://fixture.supabase.co/storage//s3','https://fixture.supabase.co/storage\\v1/s3',' https://fixture.supabase.co/storage/v1/s3','https://fixture.supabase.co/storage/%ZZ/s3']) {
      configure(endpoint);assert.equal(s3.hasS3Configuration(),false);await assert.rejects(()=>s3.s3WriteObject('files','a',{method:'PUT'}));
    }
    assert.equal(requests.length,0);
    for(const endpoint of ['https://fixture.supabase.co/storage/v1/s3','https://fixture.storage.supabase.co/storage/v1/s3/']){configure(endpoint);assert.equal(s3.hasS3Configuration(),true);}
    configure();
  });
  await check('PUT preserves endpoint prefix, path-style and encoded key; returns Response', async () => {
    const body=bytes('hello');
    assert.equal(await s3.s3WriteObject('files',"uuid/한글 !'()*+%?.txt",{method:'PUT',body,contentType:'  text/plain;\t charset=utf-8  '}),response);
    const request=requests.at(-1);
    assert.equal(request.url,'https://fixture.storage.supabase.co/storage/v1/s3/files/uuid/%ED%95%9C%EA%B8%80%20%21%27%28%29%2A%2B%25%3F.txt');
    assert.equal(request.init.method,'PUT');
    assert.deepEqual(request.init.body,body);assert.notEqual(request.init.body,body);
    assert.equal(request.init.headers['content-type'],'text/plain; charset=utf-8');
    assert.equal(request.init.headers['cache-control'],'private, no-store, max-age=0');
    assert.equal(request.init.headers['x-amz-date'],'20261230T150405Z');
    assert.equal(request.init.headers['x-amz-content-sha256'],'2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
    assert.match(request.init.headers.authorization,/20261230\/ap-northeast-2\/s3\/aws4_request/);
    assert.equal(request.init.cache,'no-store');assert.equal(request.init.redirect,'error');assert.equal(timeout,25000);
    assert.ok(request.init.signal instanceof AbortSignal);
  });
  await check('DELETE always signs/sends empty bytes; empty PUT supported', async () => {
    await s3.s3WriteObject('files','uuid/file.pdf',{method:'DELETE',body:bytes('ignored')});
    const request=requests.at(-1);assert.equal(request.init.body.length,0);assert.equal(request.init.headers['x-amz-content-sha256'],EMPTY_HASH);
    assert.equal(request.init.method,'DELETE');assert.equal(request.init.headers['content-type'],undefined);
    assert.equal(request.init.headers['cache-control'],undefined);
    await s3.s3WriteObject('files','uuid/file.pdf',{method:'PUT'});assert.equal(requests.at(-1).init.body.length,0);
  });
  await check('reject empty/dot/traversal/backslash/control paths and invalid methods without fetch', async () => {
    const count=requests.length;
    for(const path of ['', '/a','a/','a//b','.','..','a/./b','a/../b','a\\b','a\n']) await assert.rejects(()=>s3.s3WriteObject('files',path,{method:'PUT'}));
    for(const bucket of ['', '.', '..','a/b','/a','a\\b']) await assert.rejects(()=>s3.s3WriteObject(bucket,'file',{method:'PUT'}));
    await assert.rejects(()=>s3.s3WriteObject('files','a',{method:'GET'}));
    await assert.rejects(()=>s3.s3WriteObject('files','a',{method:'PUT',body:'not bytes'}));
    for(const contentType of ['text/plain\r\nx-injected: yes','\u0000','']) await assert.rejects(()=>s3.s3WriteObject('files','a',{method:'PUT',contentType}));
    assert.equal(requests.length,count);
  });
  await check('literal percent paths are not decoded into traversal and endpoint prefix is retained', async () => {
    configure('https://fixture.supabase.co/storage/v1/s3/');
    await s3.s3WriteObject('files','uuid/%2e%2e.txt',{method:'DELETE'});
    assert.equal(requests.at(-1).url,'https://fixture.supabase.co/storage/v1/s3/files/uuid/%252e%252e.txt');
  });
  await check('invalid scope/header configuration rejected; no network', async () => {
    for(const [name,value] of [['SUPABASE_S3_REGION','region/escape'],['SUPABASE_S3_ACCESS_KEY_ID','key\r\n'],['SUPABASE_S3_SECRET_ACCESS_KEY','bad\nsecret']]) {
      configure();process.env[name]=value;assert.equal(s3.hasS3Configuration(),false);
      await assert.rejects(()=>s3.s3WriteObject('files','a',{method:'DELETE'}));
    }
  });
  await check('upstream errors are returned; network/timeout failures propagate', async () => {
    configure();const failure=new Response(null,{status:403});
    globalThis.fetch=async()=>failure;assert.equal(await s3.s3WriteObject('files','a',{method:'DELETE'}),failure);
    globalThis.fetch=async()=>{throw new DOMException('Timed out','TimeoutError');};
    await assert.rejects(()=>s3.s3WriteObject('files','a',{method:'DELETE'}),{name:'TimeoutError'});
  });
} finally {
  globalThis.fetch=realFetch;globalThis.Date=RealDate;AbortSignal.timeout=realTimeout;
  for(const name of envNames) delete process.env[name];
}
console.log(JSON.stringify({passed,networkCalls:0}));
