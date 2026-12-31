import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
const root = process.env.HARIN_WORK || process.cwd();
const source = await readFile(join(root, 'lib/harin/validation.ts'), 'utf8');
const code = stripTypeScriptTypes(source, { mode: 'strip' });
const v = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('PASS', name); }
function bad(fn) { assert.throws(fn, v.InputError); }
check('private application requires explicit consent', () => bad(() => v.postDetails('application', { consent: false })));
check('inquiry rejects unrecognized topic', () => bad(() => v.postDetails('inquiry', { consent: true, topic: 'admin' })));
check('inquiry ignores injected privilege metadata', () => assert.deepEqual(Object.keys(v.postDetails('inquiry', { consent: true, topic: 'order', role: 'admin' })).sort(), ['consent','consent_version','topic']));
check('recruitment rejects javascript URL', () => bad(() => v.postDetails('recruitment', { location:'청주',schedule:'12월',target:'성인',fee:'무료',capacity:10,application_start:'2027-01-01',application_end:'2027-01-10',application_url:'javascript:alert(1)' })));
check('general status must remain empty', () => {assert.equal(v.statusFor('notice',undefined),'');bad(()=>v.statusFor('notice','published'));});
check('application accepts only valid transitions labels', () => {assert.equal(v.statusFor('application','consulting'),'consulting');bad(()=>v.statusFor('application','open'));});
check('slugs reject query or filter injection', () => {assert.equal(v.slug('student-works'),'student-works');bad(()=>v.slug('a),or=(enabled.eq.true'));});
check('file limit is below Vercel request cap', () => assert.equal(v.MAX_FILE_BYTES,3*1024*1024));
check('PDF actual signature accepted', () => assert.equal(v.validateFile('자료.pdf','application/pdf',new TextEncoder().encode('%PDF-1.7\n%%EOF')).mime,'application/pdf'));
check('file extension cannot disguise executable bytes', () => bad(()=>v.validateFile('자료.pdf','application/pdf',new TextEncoder().encode('MZ executable'))));
check('SVG rejected even if declared image', () => bad(()=>v.validateFile('x.svg','image/svg+xml',new TextEncoder().encode('<svg/>'))));
check('HTML rejected', () => bad(()=>v.validateFile('x.html','text/html',new TextEncoder().encode('<script/>'))));
check('filename traversal rejected', () => bad(()=>v.validateFile('../자료.pdf','application/pdf',new TextEncoder().encode('%PDF-1.7'))));
check('mime mismatch rejected', () => bad(()=>v.validateFile('a.pdf','image/png',new TextEncoder().encode('%PDF-1.7'))));
check('too-large file rejected', () => bad(()=>v.validateFile('a.pdf','application/pdf',new Uint8Array(v.MAX_FILE_BYTES+1))));
check('empty ZIP and fake Office documents rejected', () => {bad(()=>v.validateFile('x.zip','application/zip',new Uint8Array([80,75,3,4])));bad(()=>v.validateFile('x.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',new Uint8Array([80,75,3,4])));});
const auth = await readFile(join(root,'lib/harin/auth.ts'),'utf8');
check('auth token cookies are HttpOnly, SameSite, secure production', () => {assert.match(auth,/httpOnly: true/);assert.match(auth,/sameSite: 'lax'/);assert.match(auth,/secure: process\.env\.NODE_ENV === 'production'/);});
const route = await readFile(join(root,'app/api/harin/[...path]/route.ts'),'utf8');
check('mutations have origin guard and private no-store responses', () => {assert.match(route,/method !== 'GET'\) sameOrigin/);assert.match(route,/private, no-store/);assert.match(route,/X-Robots-Tag/);});
const publicHelper = await readFile(join(root,'lib/harin/public.ts'),'utf8');
check('public metadata excludes private and draft posts',()=>{assert.match(publicHelper,/published: 'eq.true'/);assert.match(publicHelper,/access: 'eq.public'/);assert.doesNotMatch(publicHelper,/getSession|next\/headers/);});
const bootstrap=await readFile(join(root,'app/analytics-bootstrap.ts'),'utf8'), consent=await readFile(join(root,'app/analytics-consent.tsx'),'utf8');
check('GA4 excludes account admin and boards',()=>{assert.match(bootstrap,/contact\|privacy\|account\|admin\|boards/);assert.match(consent,/contact\|privacy\|account\|admin\|boards/);});
async function files(dir){let out=[];for(const entry of await readdir(dir,{withFileTypes:true})){const p=join(dir,entry.name);if(entry.isDirectory())out.push(...await files(p));else if(/\.(tsx?|mjs)$/.test(entry.name))out.push(p);}return out;}
const clientFiles=(await files(join(root,'components'))).filter(p=>p.includes('harin')||p.includes('community-menu'));
check('no service key in client components',()=>{});
for(const file of clientFiles){const t=await readFile(file,'utf8');assert.doesNotMatch(t,/SUPABASE_SERVICE_ROLE_KEY|SUPABASE_S3_|HARIN_EVENT_SECRET|sb_secret_|service_role/);}
const storageHelper=await readFile(join(root,'lib/harin/files.ts'),'utf8');
check('Storage writes use server-only S3 without a legacy JWT key',()=>{assert.match(storageHelper,/s3WriteObject/);assert.match(storageHelper,/hasS3Configuration/);assert.doesNotMatch(storageHelper,/SUPABASE_SERVICE_ROLE_KEY|Bearer \$\{key\}/);});
check('event identifiers use a dedicated server secret',()=>{assert.match(route,/const secret = process\.env\.HARIN_EVENT_SECRET;/);assert.doesNotMatch(route,/process\.env\.SUPABASE_SERVICE_ROLE_KEY/);});
console.log(JSON.stringify({passed,clientFilesScanned:clientFiles.length}));
