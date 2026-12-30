// Exercises database.rules.json against the official Firebase Realtime Database emulator.
// Run with: npm run test:rules   (needs Java; uses a throwaway demo project, never the live database)
import fs from 'node:fs';
import assert from 'node:assert/strict';

const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!HOST) throw new Error('Run this through `firebase emulators:exec` (npm run test:rules)');
const NS = 'rules-test';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (uid, email) => {
  const iat = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: 'https://securetoken.google.com/demo-workshop', aud: 'demo-workshop', auth_time: iat, iat, exp: iat + 3600,
    sub: uid, user_id: uid, ...(email ? { email } : {}),
    firebase: { sign_in_provider: email ? 'password' : 'anonymous', identities: {} },
  })}.`;
};
const TOKENS = {
  owner: 'owner',
  admin: token('admin', 'admin@workshop.local'),
  leader: token('leader', 'leader@workshop.local'),
  ali: token('ali'),
  veli: token('veli'),
};
const req = async (who, method, path, body, query = '') => {
  // Only the emulator owner uses a Bearer header (it bypasses rules); user ID tokens go in `auth`
  const authQuery = who && who !== 'owner' ? `&auth=${TOKENS[who]}` : '';
  const res = await fetch(`http://${HOST}/${path}.json?ns=${NS}${query}${authQuery}`, {
    method,
    headers: who === 'owner' ? { Authorization: 'Bearer owner' } : {},
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
};

let failed = 0;
let passed = 0;
const check = async (label, expected, promise) => {
  const res = await promise;
  try {
    assert.equal(res.ok, expected);
    passed++;
  } catch {
    failed++;
    console.error(`FAIL ${label}: expected ${expected ? 'allowed' : 'denied'}, got ${res.status} ${JSON.stringify(res.data)?.slice(0, 160)}`);
  }
};
const ALLOW = true;
const DENY = false;

const rules = await req('owner', 'PUT', '.settings/rules', fs.readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'));
assert.ok(rules.ok, `Rules failed to compile: ${JSON.stringify(rules.data)}`);

const co = (id, extra = {}) => ({
  id, assetId: 'a1', assetName: 'Matkap', teamId: 't1', teamName: 'Ekip', memberId: 'm1', memberName: 'Ali', quantity: 1,
  checkoutDate: '2026-12-30T10:00:00.000Z', dueDateDays: 3, dueDate: '2027-01-02T10:00:00.000Z', status: 'active', notes: '',
  workshopId: 'w1', ...extra,
});
const asset = { id: 'a1', name: 'Matkap', category: 'c1', totalQuantity: 2, workshopId: 'w1' };
await req('owner', 'PUT', '', {
  config: { leaderEnabled: true },
  rooms: {
    ROOM1: { createdAt: '2026-12-30', workshops: { w1: { id: 'w1', name: 'A', color: '#fff' } }, assets: { a1: asset }, checkouts: { old: co('old') } },
    LEGACY: { createdAt: '2026-12-30', workshops: [{ id: 'w1', name: 'A', color: '#fff' }], assets: [asset], checkouts: [co('c1'), co('c2')] },
    CLOSED: { createdAt: '2026-12-30', settings: { allowMemberCheckout: false }, assets: { a1: asset }, checkouts: { old: co('old') } },
  },
});
const C = 'rooms/ROOM1/checkouts';
const returned = { returnedDate: '2026-12-30T11:00:00.000Z', status: 'returned' };
const now = { '.sv': 'timestamp' };

await check('signed-out read', DENY, req(null, 'GET', 'rooms/ROOM1'));
await check('member lists rooms', DENY, req('ali', 'GET', 'rooms'));
await check('member reads secrets', DENY, req('ali', 'GET', 'adminSecrets'));
await check('member reads room', ALLOW, req('ali', 'GET', 'rooms/ROOM1'));

await check('member creates checkout', ALLOW, req('ali', 'PUT', `${C}/n1`, co('n1', { createdBy: 'ali', createdTs: now })));
await check('member creates checkout via patch', ALLOW, req('ali', 'PATCH', C, { n2: co('n2') }));
await check('member forges creator', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', { createdBy: 'veli', createdTs: now })));
await check('member forges timestamp', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', { createdBy: 'ali', createdTs: 1 })));
await check('member exceeds stock size', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', { quantity: 3 })));
await check('member uses unknown asset', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', { assetId: 'nope' })));
await check('member writes 1 MB note', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', { notes: 'x'.repeat(1e6) })));
await check('member adds unknown field', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', { junk: 'x' })));
await check('member creates pre-returned record', DENY, req('ali', 'PUT', `${C}/x1`, co('x1', returned)));
await check('member writes to missing room', DENY, req('ali', 'PUT', 'rooms/GHOST1/checkouts/x1', co('x1')));
await check('member checkout in closed room', DENY, req('ali', 'PUT', 'rooms/CLOSED/checkouts/x1', co('x1')));
await check('member return in closed room', DENY, req('ali', 'PUT', 'rooms/CLOSED/checkouts/old', co('old', returned)));

await check('member deletes all checkouts', DENY, req('ali', 'DELETE', C));
await check('member replaces all checkouts', DENY, req('ali', 'PUT', C, { x1: co('x1') }));
await check('member deletes old checkout', DENY, req('ali', 'DELETE', `${C}/old`));
await check('other member cancels fresh checkout', DENY, req('veli', 'DELETE', `${C}/n1`));
await check('creator cancels fresh checkout', ALLOW, req('ali', 'DELETE', `${C}/n1`));
await check('member edits quantity while returning', DENY, req('ali', 'PUT', `${C}/old`, co('old', { ...returned, quantity: 2 })));
await check('member renames borrower', DENY, req('ali', 'PATCH', C, { old: co('old', { memberName: 'Veli' }) }));
await check('member returns checkout', ALLOW, req('veli', 'PATCH', C, { old: co('old', returned) }));
await check('member reopens returned checkout', DENY, req('ali', 'PUT', `${C}/old`, co('old')));

await check('legacy list: member creates', ALLOW, req('ali', 'PUT', 'rooms/LEGACY/checkouts/n1', co('n1', { createdBy: 'ali', createdTs: now })));
await check('legacy list: member returns by original key', ALLOW, req('ali', 'PATCH', 'rooms/LEGACY/checkouts', { 0: co('c1', returned) }));
await check('legacy list: member wipes', DENY, req('ali', 'DELETE', 'rooms/LEGACY/checkouts'));

for (const p of ['assets/a1', 'teams/t1', 'categories/c1', 'workshops/w1', 'trash/a1', 'settings/allowMemberCheckout', 'createdAt']) {
  await check(`member writes ${p}`, DENY, req('ali', 'PUT', `rooms/ROOM1/${p}`, p === 'createdAt' ? 'x' : { ...asset, color: '#fff', deletedAt: 'x' }));
}
const log = (id, role, extra = {}) => ({ id, action: 'checkout_created', role, target: 'x', detail: 'y', timestamp: '2026-12-30T10:00:00.000Z', ...extra });
const L = 'rooms/ROOM1/logs';
await check('member appends log', ALLOW, req('ali', 'PUT', `${L}/l1`, log('l1', 'member')));
await check('member overwrites log', DENY, req('ali', 'PUT', `${L}/l1`, log('l1', 'member', { target: 'z' })));
await check('member deletes log', DENY, req('ali', 'DELETE', `${L}/l1`));
await check('member forges admin log', DENY, req('ali', 'PUT', `${L}/l2`, log('l2', 'admin')));
await check('member log with extra field', DENY, req('ali', 'PUT', `${L}/l2`, log('l2', 'member', { junk: 'x'.repeat(1000) })));
await check('member log in missing room', DENY, req('ali', 'PUT', 'rooms/GHOST1/logs/l2', log('l2', 'member')));
await check('leader appends log', ALLOW, req('leader', 'PUT', `${L}/l3`, log('l3', 'leader')));
await check('leader queries indexed logs', ALLOW, req('leader', 'GET', L, undefined, '&orderBy="timestamp"&limitToLast=100'));

await check('leader edits asset', ALLOW, req('leader', 'PUT', 'rooms/ROOM1/assets/a1', { ...asset, totalQuantity: 5 }));
await check('leader edits checkout', ALLOW, req('leader', 'PATCH', C, { n2: co('n2', { teamName: 'Yeni' }) }));
await check('leader upgrades legacy list', ALLOW, req('leader', 'PUT', 'rooms/LEGACY/checkouts', { c1: co('c1'), c2: co('c2') }));
await check('leader edits workshops', DENY, req('leader', 'PUT', 'rooms/ROOM1/workshops/w1', { id: 'w1', name: 'B', color: '#fff' }));
await check('leader changes settings', DENY, req('leader', 'PUT', 'rooms/ROOM1/settings', { allowMemberCheckout: true }));
await check('leader reads secrets', DENY, req('leader', 'GET', 'adminSecrets'));
await check('leader deletes room', DENY, req('leader', 'DELETE', 'rooms/ROOM1'));
await check('leader wipes logs', DENY, req('leader', 'DELETE', L));

await check('admin creates room', ALLOW, req('admin', 'PUT', 'rooms/NEW123', {
  createdAt: '2026-12-30', settings: { allowMemberCheckout: true }, workshops: { w1: { id: 'w1', name: 'A', color: '#fff' } },
  assets: { a1: asset }, checkouts: { c1: co('c1') },
}));
await check('admin wipes logs', ALLOW, req('admin', 'DELETE', L));
await check('admin deletes room', ALLOW, req('admin', 'DELETE', 'rooms/NEW123'));
await check('admin disables leader', ALLOW, req('admin', 'PUT', 'config/leaderEnabled', false));
await check('disabled leader edits asset', DENY, req('leader', 'PUT', 'rooms/ROOM1/assets/a1', asset));

console.log(`Rules: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
