import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import translations from '../src/i18n.js';
import {
  daysDiff,
  isCheckoutOverdue,
  matchesAssetSearch,
  extractLocation,
  migrateAssetToV3,
  getUniqueLocations,
  getAvailableQty,
  getCheckedOutQty,
  getRoleFromEmail,
  getRoleFromUser,
  computeRolePermissions,
  sanitizePhoto,
  sanitizeColor,
  inspectImportRooms,
  parseAndSanitizeImport,
  sanitizeRemoteCollection,
  computeCollectionDiff,
  toIdMap,
  remapPatchKeys,
  isCheckoutOversubscribed,
  getSeedCategories,
  LS,
} from '../src/helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_V2_PATH = path.join(__dirname, '..', 'backups', 'workshop-manager-b1e10-default-rtdb-export.v2.json');
const BACKUP_V3_PATH = path.join(__dirname, '..', 'backups', 'workshop-manager-b1e10-default-rtdb-export.json');

test('daysDiff and isCheckoutOverdue handle time-of-day without -0 or off-by-one bugs', () => {
  const dueYesterdayAfternoon = '2026-12-26T15:38:00.000Z';
  const todayMorning = '2026-12-27T08:00:00.000Z';
  const diff = daysDiff(dueYesterdayAfternoon, todayMorning);
  assert.equal(diff, -1);
  assert.equal(Object.is(diff, -0), false);
  assert.equal(isCheckoutOverdue({ dueDate: dueYesterdayAfternoon, returnedDate: null }, todayMorning), true);

  const dueTodayMorning = '2026-12-27T09:00:00.000Z';
  const todayEvening = '2026-12-27T18:00:00.000Z';
  assert.equal(daysDiff(dueTodayMorning, todayEvening), 0);
  assert.equal(isCheckoutOverdue({ dueDate: dueTodayMorning, returnedDate: null }, todayEvening), false);
  assert.equal(daysDiff('2026-12-30T14:20:00.000Z', '2026-12-27T14:20:00.000Z'), 3);
});

test('migrateAssetToV3 separates physical locations vs genuine descriptions across workshop items', () => {
  // Specific spot checks
  assert.deepEqual(migrateAssetToV3({ id: 'a1', description: 'Kapı yanı beyaz çuval' }), {
    id: 'a1',
    location: 'Kapı yanı beyaz çuval',
    description: '',
  });
  assert.deepEqual(migrateAssetToV3({ id: 'a52', description: 'Beyaz masa altında' }), {
    id: 'a52',
    location: 'Beyaz masa altı',
    description: '',
  });
  assert.deepEqual(migrateAssetToV3({ id: 'a97', description: '4. siyah masa. Bosch GWS 750, 750W' }), {
    id: 'a97',
    location: '4. siyah masa',
    description: 'Bosch GWS 750, 750W',
  });
  // Non-location project notes MUST stay in description with empty location
  assert.deepEqual(
    migrateAssetToV3({ id: 'a112', description: 'Sefine Drone projesi. Sunshine marka, KV1000' }),
    {
      id: 'a112',
      location: '',
      description: 'Sefine Drone projesi. Sunshine marka, KV1000',
    }
  );
  assert.deepEqual(migrateAssetToV3({ id: 'a21', description: 'Ayrı duran 2 koli kablo' }), {
    id: 'a21',
    location: '',
    description: 'Ayrı duran 2 koli kablo',
  });

  if (fs.existsSync(BACKUP_V2_PATH)) {
    const rawV2 = JSON.parse(fs.readFileSync(BACKUP_V2_PATH, 'utf8'));
    const primaryRoom = Object.values(rawV2.rooms).sort((a, b) => (b.assets?.length || 0) - (a.assets?.length || 0))[0];
    const migrated = primaryRoom.assets.map(migrateAssetToV3);
    assert.equal(migrated.length, 144);

    const locOnly = migrated.filter((a) => a.location && !a.description);
    const both = migrated.filter((a) => a.location && a.description);
    const descOnly = migrated.filter((a) => !a.location);

    assert.equal(locOnly.length, 62);
    assert.equal(both.length, 74);
    assert.equal(descOnly.length, 8);
    assert.equal(getUniqueLocations(migrated).length, 14);
  }
});

test('3-role permissions matrix enforces Member, Team Leader, and Admin boundaries', () => {
  assert.equal(getRoleFromEmail('admin@workshop.local'), 'admin');
  assert.equal(getRoleFromEmail('leader@workshop.local'), 'leader');
  assert.equal(getRoleFromEmail('member@workshop.local'), 'member');
  assert.equal(getRoleFromEmail('m_a1b2c3d4@member.workshop.local'), 'member');
  assert.equal(getRoleFromEmail('random@example.com'), null);
  assert.equal(getRoleFromUser({ isAnonymous: true, email: null }), 'member');
  assert.equal(getRoleFromUser(null), null);

  // Unauthenticated room state (e.g. network dropped during lockRole) MUST NOT allow checkouts
  const unauthedRoom = computeRolePermissions({
    role: null,
    syncEnabled: true,
    isOnline: true,
    roomSettings: { allowMemberCheckout: true },
  });
  assert.equal(unauthedRoom.canCheckout, false);
  assert.equal(unauthedRoom.canEditInventory, false);

  // Team Member in room: can checkout (unless disabled), cannot edit inventory/teams/workshops/admin
  const memberPerms = computeRolePermissions({
    role: 'member',
    syncEnabled: true,
    isOnline: true,
    roomSettings: { allowMemberCheckout: true },
  });
  assert.equal(memberPerms.canCheckout, true);
  assert.equal(memberPerms.canEditInventory, false);
  assert.equal(memberPerms.canManageTeams, false);
  assert.equal(memberPerms.canManageWorkshops, false);
  assert.equal(memberPerms.canAccessAdmin, false);

  // Team Member when Admin sets room to catalog view-only
  const memberReadOnly = computeRolePermissions({
    role: 'member',
    syncEnabled: true,
    isOnline: true,
    roomSettings: { allowMemberCheckout: false },
  });
  assert.equal(memberReadOnly.canCheckout, false);

  // Team Leader in room: can edit inventory & teams & restore trash, cannot delete workshops or open Site Admin
  const leaderPerms = computeRolePermissions({
    role: 'leader',
    syncEnabled: true,
    isOnline: true,
    roomSettings: { allowMemberCheckout: false },
  });
  assert.equal(leaderPerms.canCheckout, true);
  assert.equal(leaderPerms.canEditInventory, true);
  assert.equal(leaderPerms.canManageTeams, true);
  assert.equal(leaderPerms.canRestoreTrash, true);
  assert.equal(leaderPerms.canManageWorkshops, false);
  assert.equal(leaderPerms.canAccessAdmin, false);

  // Admin: full control
  const adminPerms = computeRolePermissions({
    role: 'admin',
    syncEnabled: true,
    isOnline: true,
    roomSettings: {},
  });
  assert.equal(adminPerms.canEditInventory, true);
  assert.equal(adminPerms.canManageWorkshops, true);
  assert.equal(adminPerms.canAccessAdmin, true);
  assert.equal(adminPerms.canImport, true);
});

test('matchesAssetSearch supports Turkish İ/i folding across separated location + description + name', () => {
  const cats = [{ id: 'cat_hand', name: 'El Aletleri' }, { id: 'cat_drone', name: 'Drone Parçaları' }];
  const izeltas = {
    id: 'a77',
    name: 'İzeltaş Kırmızı El Aletleri Kutusu',
    category: 'cat_hand',
    location: '4. siyah masa',
    description: 'İçinde: 5 tornavida',
  };
  const tmotor = {
    id: 'a134',
    name: 'Mini T-Motor KV1250',
    category: 'cat_drone',
    location: 'Krem şifonyer',
    description: 'T-Motor marka, KV1250',
  };

  assert.equal(matchesAssetSearch(izeltas, 'izeltaş', cats), true);
  assert.equal(matchesAssetSearch(izeltas, '4. siyah masa tornavida', cats), true);
  assert.equal(matchesAssetSearch(tmotor, 'krem motor', cats), true);
  assert.equal(matchesAssetSearch(tmotor, 'krem şifonyer kv1250', cats), true);
  assert.equal(matchesAssetSearch(tmotor, 'beyaz masa', cats), false);
});

test('sanitizeRemoteCollection auto-migrates legacy remote assets to v3 and clears null collections', () => {
  const empty = sanitizeRemoteCollection(null, 'checkouts');
  assert.deepEqual(empty.items, []);

  const legacyAssets = [
    { id: 'a134', name: 'Mini T-Motor KV1250', description: 'Krem şifonyer. T-Motor marka, KV1250', totalQuantity: 2 },
  ];
  const res = sanitizeRemoteCollection(legacyAssets, 'assets');
  assert.equal(res.needsLocationUpgrade, true);
  assert.equal(res.items[0].location, 'Krem şifonyer');
  assert.equal(res.items[0].description, 'T-Motor marka, KV1250');
});

test('computeCollectionDiff emits granular per-item patches for concurrent edit safety', () => {
  const initial = [
    { id: 'a1', name: 'Item 1', totalQuantity: 2 },
    { id: 'a2', name: 'Item 2', totalQuantity: 5 },
    { id: 'a3', name: 'Item 3', totalQuantity: 1 },
  ];
  const prevMap = toIdMap(initial);
  assert.equal(computeCollectionDiff(prevMap, initial, true).mode, 'noop');

  const next = [
    { id: 'a1', name: 'Item 1', totalQuantity: 2 },
    { id: 'a2', name: 'Item 2 Updated', totalQuantity: 6 },
  ];
  const diff = computeCollectionDiff(prevMap, next, true);
  assert.equal(diff.mode, 'update');
  assert.deepEqual(Object.keys(diff.payload).sort(), ['a2', 'a3']);
  assert.equal(diff.payload.a2.totalQuantity, 6);
  assert.equal(diff.payload.a3, null);
});

test('parseAndSanitizeImport neutralizes XSS payloads and preserves separated locations', () => {
  assert.equal(sanitizePhoto('javascript:alert(1)'), null);
  assert.equal(sanitizePhoto('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(sanitizeColor('expression(alert(1))', '#123456'), '#123456');

  if (fs.existsSync(BACKUP_V3_PATH)) {
    const raw = fs.readFileSync(BACKUP_V3_PATH, 'utf8');
    const cnz = parseAndSanitizeImport(raw, 'Varsayılan');
    assert.ok(cnz.importedRoomCode && cnz.importedRoomCode.length === 6);
    assert.equal(cnz.assets.length, 144);

    const tmotor = cnz.assets.find((a) => a.id === 'a134');
    assert.equal(tmotor.location, 'Krem şifonyer');
    assert.equal(tmotor.description, 'T-Motor marka, KV1250');

    const sefine = cnz.assets.find((a) => a.id === 'a112');
    assert.equal(sefine.location, '');
    assert.equal(sefine.description, 'Sefine Drone projesi. Sunshine marka, KV1000');
  }
});

test('extractLocation works on both v3 asset objects and legacy strings', () => {
  assert.deepEqual(extractLocation({ location: 'Krem şifonyer', description: 'KV1250' }), {
    location: 'Krem şifonyer',
    detail: 'KV1250',
  });
  assert.deepEqual(getAvailableQty({ id: 'a1', totalQuantity: 4 }, [{ assetId: 'a1', quantity: 3 }]), 1);
  assert.equal(getCheckedOutQty('a1', [{ assetId: 'a1', quantity: 3 }]), 3);
});

test('i18n EN and TR dictionaries have 100% key parity and no empty translations', () => {
  const enKeys = Object.keys(translations.en).sort();
  const trKeys = Object.keys(translations.tr).sort();
  assert.deepEqual(trKeys, enKeys);
  for (const k of enKeys) {
    assert.ok(String(translations.en[k]).trim().length > 0, `Empty EN key: ${k}`);
    assert.ok(String(translations.tr[k]).trim().length > 0, `Empty TR key: ${k}`);
  }
});

test('multi-room import honors preferredRoomCode and LS reports storage quota errors', () => {
  const multiRoomPayload = {
    rooms: {
      ROOMAA: {
        workshops: [{ id: 'w1', name: 'Small WS', color: '#3b82f6' }],
        assets: [{ id: 'a1', name: 'Drill', category: 'c1', totalQuantity: 1 }],
      },
      ROOMBB: {
        workshops: [{ id: 'w2', name: 'Big WS', color: '#f59e0b' }],
        assets: [
          { id: 'b1', name: 'Motor 1', category: 'c1', totalQuantity: 2 },
          { id: 'b2', name: 'Motor 2', category: 'c1', totalQuantity: 4 },
        ],
      },
    },
  };

  const info = inspectImportRooms(multiRoomPayload);
  assert.equal(info.isMultiRoom, true);
  assert.equal(info.rooms.length, 2);

  // Requesting ROOMAA must load ROOMAA even though ROOMBB has more assets
  const picked = parseAndSanitizeImport(multiRoomPayload, 'Default', 'ROOMAA');
  assert.equal(picked.importedRoomCode, 'ROOMAA');
  assert.equal(picked.assets.length, 1);
  assert.equal(picked.assets[0].name, 'Drill');

  // Requesting a non-existent room code must throw instead of silently loading ROOMBB
  assert.throws(() => parseAndSanitizeImport(multiRoomPayload, 'Default', 'MISSING'));

  // QuotaExceededError notification check
  const prevStorage = globalThis.localStorage;
  let quotaKey = null;
  LS.onQuotaError((key) => {
    quotaKey = key;
  });
  globalThis.localStorage = {
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.equal(LS.set('workshop_local_assets', [{ id: 'x' }]), false);
  assert.equal(quotaKey, 'workshop_local_assets');
  LS.onQuotaError(null);
  globalThis.localStorage = prevStorage;
});

test('source files contain no hardcoded password constants', () => {
  const syncSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'useFirebaseSync.js'), 'utf8');
  assert.equal(/PASS(?:WORD)?\s*=\s*['"][^'"]+['"]/i.test(syncSrc), false);
});

test('member patches address legacy list records by their stored key', () => {
  const { keyById, isKeyedById, mapById, items } = sanitizeRemoteCollection([{ id: 'c1' }, { id: 'c2' }], 'checkouts');
  assert.equal(isKeyedById, false);
  const diff = computeCollectionDiff(mapById, [items[0], { id: 'c2', returnedDate: 'x' }], true);
  assert.deepEqual(remapPatchKeys(diff.payload, keyById), { 1: { id: 'c2', returnedDate: 'x' } });
  assert.deepEqual(remapPatchKeys({ new1: { id: 'new1' } }, keyById), { new1: { id: 'new1' } });
});

test('isCheckoutOversubscribed only rejects the later of two competing checkouts', () => {
  const first = { id: 'a', assetId: 'x', quantity: 1, createdTs: 100 };
  const second = { id: 'b', assetId: 'x', quantity: 1, createdTs: 105 };
  const all = [first, second, { id: 'c', assetId: 'x', quantity: 1, returnedDate: 'y' }, { id: 'd', assetId: 'z', quantity: 9 }];
  assert.equal(isCheckoutOversubscribed(first, all, 1), false);
  assert.equal(isCheckoutOversubscribed(second, all, 1), true);
  assert.equal(isCheckoutOversubscribed(second, all, 2), false);
  // Records from before server timestamps existed always count as earlier
  assert.equal(isCheckoutOversubscribed(first, [{ id: 'old', assetId: 'x', quantity: 1 }, first], 1), true);
});

test('default categories are localized with matching ids', () => {
  assert.equal(getSeedCategories('tr')[0].name, 'El Aletleri');
  assert.equal(getSeedCategories('en')[0].name, 'Hand Tools');
  assert.deepEqual(getSeedCategories('tr').map((c) => c.id), getSeedCategories('en').map((c) => c.id));
});

test('every t() key used in the source exists in both languages', () => {
  const root = path.join(__dirname, '..', 'src');
  const files = [path.join(root, 'App.jsx'), ...fs.readdirSync(path.join(root, 'components')).map((f) => path.join(root, 'components', f))];
  const actions = new Set();
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    for (const [, key] of src.matchAll(/[^\w.]t\('([A-Za-z_]+)'\)/g)) {
      assert.ok(translations.tr[key] && translations.en[key], `${path.basename(file)}: ${key}`);
    }
    for (const [, action] of src.matchAll(/(?:onLogActivity\?\.|logRoomActivity)\('([a-z_]+)'/g)) actions.add(action);
  }
  for (const action of actions) assert.ok(translations.tr[`log_${action}`], `log_${action}`);
});
