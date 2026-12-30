export const genId = () => {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
};

export const toDayStart = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const today = () => toDayStart(new Date());

export const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + Number(days || 0));
  return d;
};

// Calendar-day difference (DST-safe, avoids -0 and time-of-day off-by-one bugs)
export const daysDiff = (a, b) => {
  const da = toDayStart(a);
  const db = toDayStart(b);
  const diff = Math.round((da.getTime() - db.getTime()) / 86400000);
  return Object.is(diff, -0) ? 0 : diff;
};

export const isCheckoutOverdue = (co, refDate = new Date()) =>
  !co.returnedDate && daysDiff(co.dueDate, refDate) < 0;

export const fmtDate = (d, lang = 'en') => {
  if (!d) return '—';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export const FIELD_LIMITS = {
  workshopName: 120,
  categoryName: 120,
  assetName: 200,
  location: 120,
  description: 500,
  teamName: 120,
  memberName: 120,
  notes: 400,
};

export const MAX_CHECKOUT_DAYS = 365;

export const LS = {
  _quotaListener: null,
  onQuotaError: (fn) => {
    LS._quotaListener = fn;
  },
  get: (k, d) => {
    try {
      if (typeof localStorage === 'undefined') return d;
      const v = localStorage.getItem(k);
      return v !== null ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set: (k, v) => {
    try {
      if (typeof localStorage === 'undefined') return true;
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch (err) {
      LS._quotaListener?.(k, err);
      return false;
    }
  },
  remove: (k) => {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  },
};

export const DATA_VERSION = 3;

export const WORKSHOP_COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
export const TEAM_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];

export const SEED_CATEGORIES = [
  { id: 'cat1', name: 'Hand Tools', color: '#f59e0b' },
  { id: 'cat2', name: 'Power Tools', color: '#ef4444' },
  { id: 'cat3', name: 'Electronics', color: '#3b82f6' },
  { id: 'cat4', name: 'Safety Equipment', color: '#22c55e' },
  { id: 'cat5', name: 'Measurement', color: '#a855f7' },
];

const SEED_CATEGORY_NAMES_TR = {
  cat1: 'El Aletleri',
  cat2: 'Elektrikli Aletler',
  cat3: 'Elektronik & Sensör',
  cat4: 'İş Güvenliği',
  cat5: 'Ölçüm & Test',
};

export const getSeedCategories = (lang = 'en') =>
  SEED_CATEGORIES.map((c) => (lang === 'tr' ? { ...c, name: SEED_CATEGORY_NAMES_TR[c.id] } : c));

export const makeDefaultWorkshop = (name, color = '#f59e0b') => ({
  id: genId(),
  name: String(name || 'Default Workshop').trim(),
  color,
  createdAt: new Date().toISOString(),
});

// Turkish-aware case folding so İ/i and I/ı match naturally
export const normText = (str) =>
  String(str || '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFC')
    .trim();

// Physical workshop storage location detector & normalizer
const PHYSICAL_LOCATION_RE =
  /^(kapı yanı(?:\s+.+)?|\d+\.\s*siyah masa(?:\s+altı|\s+üstü duvar)?|beyaz masa(?:\s+yanı|\s+altında|\s+altı)?|mavi masalar|beyaz tahta altı|krem şifonyer|(?:[\p{L}\d]+\s+){0,3}(?:masa|masalar|şifonyer|dolap|raf|çekmece|tezgah|çuval|oda|depo)(?:\s+(?:altı|üstü|yanı|içi))?)$/iu;

const NON_LOCATION_RE = /(?:^|\s)(projesi|parçası|marka|model|koli kablo)(?:\s|$|\.)/iu;

export const normalizeLocationName = (loc) => {
  const trimmed = String(loc || '').trim();
  if (/^beyaz masa altında$/iu.test(trimmed)) return 'Beyaz masa altı';
  return trimmed;
};

export const isPhysicalLocationPhrase = (phrase) => {
  const p = String(phrase || '').trim();
  if (!p || p.length > 48) return false;
  if (NON_LOCATION_RE.test(p)) return false;
  return PHYSICAL_LOCATION_RE.test(p);
};

// Separates legacy combined description into distinct { location, description } fields without losing genuine descriptions
export const splitLegacyLocationAndDescription = (rawDescription) => {
  const text = String(rawDescription || '').trim();
  if (!text) return { location: '', description: '' };

  let searchFrom = 0;
  while (searchFrom < text.length) {
    const dotIdx = text.indexOf('. ', searchFrom);
    if (dotIdx === -1) break;
    const prefix = text.slice(0, dotIdx).trim();
    // Skip ordinal numbers like "1. siyah masa" where prefix is just digits
    if (!/^\d+$/.test(prefix)) {
      const rest = text.slice(dotIdx + 2).trim();
      if (isPhysicalLocationPhrase(prefix)) {
        return {
          location: normalizeLocationName(prefix),
          description: rest,
        };
      }
      // Not a physical location (e.g. "Sefine Drone projesi. Sunshine marka, KV1000") -> keep full description!
      return { location: '', description: text };
    }
    searchFrom = dotIdx + 2;
  }

  // Single phrase without ". "
  if (isPhysicalLocationPhrase(text)) {
    return { location: normalizeLocationName(text), description: '' };
  }

  return { location: '', description: text };
};

// Ensures an asset object has clean v3 `location` and `description` fields
export const migrateAssetToV3 = (asset) => {
  if (!asset || typeof asset !== 'object') return asset;
  const hasExplicitLocation = typeof asset.location === 'string';
  if (hasExplicitLocation) {
    const loc = normalizeLocationName(asset.location);
    let desc = String(asset.description || '').trim();
    // If description still redundantly repeats the exact location prefix, strip the duplicate prefix
    if (loc && desc) {
      const split = splitLegacyLocationAndDescription(desc);
      if (normText(split.location) === normText(loc)) {
        desc = split.description;
      }
    }
    return { ...asset, location: loc, description: desc };
  }

  const { location, description } = splitLegacyLocationAndDescription(asset.description);
  return { ...asset, location, description };
};

export const getUniqueLocations = (assets = [], lang = 'tr') => {
  const set = new Set();
  for (const a of assets) {
    const loc = String(a?.location || '').trim();
    if (loc) set.add(loc);
  }
  return [...set].sort((a, b) => a.localeCompare(b, lang === 'tr' ? 'tr' : 'en', { numeric: true, sensitivity: 'base' }));
};

// Multi-token search across asset name, location, description, and category name
export const matchesAssetSearch = (asset, query, categories = []) => {
  const q = normText(query);
  if (!q) return true;
  const cat = categories.find((c) => c.id === asset.category);
  const haystack = normText(
    `${asset.name || ''} ${asset.location || ''} ${asset.description || ''} ${cat?.name || ''}`
  );
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => haystack.includes(tok));
};

// Backwards-compatible display helper returning { location, detail }
export const extractLocation = (assetOrDescription) => {
  if (assetOrDescription && typeof assetOrDescription === 'object') {
    const migrated = migrateAssetToV3(assetOrDescription);
    return { location: migrated.location || '', detail: migrated.description || '' };
  }
  const { location, description } = splitLegacyLocationAndDescription(assetOrDescription);
  return { location, detail: description };
};

export const getCheckedOutQty = (assetId, checkouts = []) =>
  checkouts
    .filter((c) => c && !c.returnedDate && c.assetId === assetId)
    .reduce((sum, c) => sum + (Number(c.quantity) || 0), 0);

export const getAvailableQty = (asset, checkouts = []) =>
  Math.max(0, (Number(asset?.totalQuantity) || 0) - getCheckedOutQty(asset?.id, checkouts));

// Migrate legacy flat localStorage keys into isolated `workshop_local_*` namespace (never mixing room data)
export const loadIsolatedLocalState = (lang = 'tr') => {
  const alreadyMigrated = LS.get('workshop_local_migrated_v3', false);
  if (!alreadyMigrated) {
    const hadActiveRoom = !!LS.get('workshop_room_code', null);
    const hadLegacySetup = !!LS.get('workshop_setup_complete', false);

    // Only copy legacy flat keys into local state if they weren't cached from a cloud sync room
    if (hadLegacySetup && !hadActiveRoom) {
      const legacyWs = LS.get('workshop_workshops', []);
      const defaultWs = legacyWs[0] || makeDefaultWorkshop(lang === 'tr' ? 'Varsayılan Atölye' : 'Default Workshop');
      const wsList = legacyWs.length > 0 ? legacyWs : [defaultWs];
      const wsId = LS.get('workshop_active_workshop', null) || wsList[0].id;

      const rawAssets = LS.get('workshop_assets', []);
      const migratedAssets = rawAssets.map((a) =>
        migrateAssetToV3(a.workshopId ? a : { ...a, workshopId: wsId })
      );
      const rawCats = LS.get('workshop_categories', []);
      const migratedCats = rawCats.map((c) => (c.workshopId ? c : { ...c, workshopId: wsId }));
      const rawCheckouts = LS.get('workshop_checkouts', []);
      const migratedCheckouts = rawCheckouts.map((c) => (c.workshopId ? c : { ...c, workshopId: wsId }));

      LS.set('workshop_local_workshops', wsList);
      LS.set('workshop_local_active_workshop', wsId);
      LS.set('workshop_local_assets', migratedAssets);
      LS.set('workshop_local_categories', migratedCats);
      LS.set('workshop_local_teams', LS.get('workshop_teams', []));
      LS.set('workshop_local_checkouts', migratedCheckouts);
      LS.set('workshop_local_setup_complete', true);
    }

    // Purge old shared flat keys so room data never lingers on disk
    [
      'workshop_assets',
      'workshop_categories',
      'workshop_teams',
      'workshop_checkouts',
      'workshop_workshops',
      'workshop_active_workshop',
      'workshop_setup_complete',
      'workshop_data_version',
    ].forEach((k) => LS.remove(k));

    LS.set('workshop_local_migrated_v3', true);
  }

  return {
    setupDone: LS.get('workshop_local_setup_complete', false),
    workshops: LS.get('workshop_local_workshops', []),
    activeWorkshopId: LS.get('workshop_local_active_workshop', null),
    assets: (LS.get('workshop_local_assets', []) || []).map(migrateAssetToV3),
    categories: LS.get('workshop_local_categories', []),
    teams: LS.get('workshop_local_teams', []),
    checkouts: LS.get('workshop_local_checkouts', []),
  };
};

// Security validation helpers for photos, colors, and JSON imports
const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export const sanitizePhoto = (photo) => {
  if (typeof photo !== 'string' || photo.length > 350000) return null;
  return SAFE_DATA_IMAGE_RE.test(photo) ? photo : null;
};

export const sanitizeColor = (color, fallback = '#3b82f6') =>
  typeof color === 'string' && SAFE_HEX_COLOR_RE.test(color.trim()) ? color.trim() : fallback;

const toCleanArray = (val) => {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : typeof val === 'object' ? Object.values(val) : [];
  return arr.filter((item) => item && typeof item === 'object');
};

const cleanStr = (val, maxLen = 200) => String(val ?? '').trim().slice(0, maxLen);

// Inspects a JSON backup or multi-room Firebase RTDB export without mutating state
export const inspectImportRooms = (rawInput) => {
  const parsed = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON root');
  }
  if (parsed.rooms && typeof parsed.rooms === 'object' && !Array.isArray(parsed.rooms)) {
    const rooms = Object.entries(parsed.rooms)
      .filter(([, v]) => v && typeof v === 'object')
      .map(([code, data]) => ({
        code,
        assetCount: toCleanArray(data.assets).length,
        workshopCount: toCleanArray(data.workshops).length,
        teamCount: toCleanArray(data.teams).length,
      }))
      .sort((a, b) => b.assetCount - a.assetCount);
    if (rooms.length === 0) throw new Error('No rooms in export');
    return { isMultiRoom: true, rooms };
  }
  return {
    isMultiRoom: false,
    rooms: [],
  };
};

// Parses & sanitizes either an App Backup JSON OR a Firebase RTDB Export JSON (auto-migrating v2 -> v3 locations)
export const parseAndSanitizeImport = (rawInput, defaultWorkshopName = 'Default Workshop', preferredRoomCode = null) => {
  const parsed = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON root');
  }

  let source = parsed;
  let importedRoomCode = null;

  if (parsed.rooms && typeof parsed.rooms === 'object' && !Array.isArray(parsed.rooms)) {
    const entries = Object.entries(parsed.rooms).filter(([, v]) => v && typeof v === 'object');
    if (entries.length === 0) throw new Error('No rooms in export');
    if (preferredRoomCode) {
      if (!parsed.rooms[preferredRoomCode]) {
        throw new Error(`Requested room ${preferredRoomCode} not found in export`);
      }
      importedRoomCode = preferredRoomCode;
      source = parsed.rooms[preferredRoomCode];
    } else {
      const chosen = entries.sort((a, b) => toCleanArray(b[1].assets).length - toCleanArray(a[1].assets).length)[0];
      importedRoomCode = chosen[0];
      source = chosen[1];
    }
  }

  const hasRecognizedCollection =
    source.assets !== undefined ||
    source.workshops !== undefined ||
    source.teams !== undefined ||
    source.categories !== undefined;

  if (!hasRecognizedCollection) {
    throw new Error('Unrecognized backup structure');
  }

  let workshops = toCleanArray(source.workshops)
    .map((w, idx) => ({
      id: cleanStr(w.id, 64) || genId(),
      name: cleanStr(w.name, 120),
      color: sanitizeColor(w.color, WORKSHOP_COLORS[idx % WORKSHOP_COLORS.length]),
      createdAt: cleanStr(w.createdAt, 40) || new Date().toISOString(),
    }))
    .filter((w) => w.name.length > 0);

  if (workshops.length === 0) {
    workshops = [makeDefaultWorkshop(defaultWorkshopName)];
  }
  const validWsIds = new Set(workshops.map((w) => w.id));
  const fallbackWsId = workshops[0].id;

  const categories = toCleanArray(source.categories)
    .map((c, idx) => ({
      id: cleanStr(c.id, 64) || genId(),
      name: cleanStr(c.name, 120),
      color: sanitizeColor(c.color, TEAM_COLORS[idx % TEAM_COLORS.length]),
      workshopId: validWsIds.has(c.workshopId) ? c.workshopId : fallbackWsId,
    }))
    .filter((c) => c.name.length > 0);

  const validCatIds = new Set(categories.map((c) => c.id));
  const fallbackCatId = categories[0]?.id || '';

  const assets = toCleanArray(source.assets)
    .map((rawAsset) => {
      const a = migrateAssetToV3(rawAsset);
      const photo = sanitizePhoto(a.photo);
      const item = {
        id: cleanStr(a.id, 64) || genId(),
        name: cleanStr(a.name, 200),
        category: validCatIds.has(a.category) ? a.category : cleanStr(a.category, 64) || fallbackCatId,
        location: cleanStr(a.location, 120),
        description: cleanStr(a.description, 500),
        totalQuantity: Math.max(1, parseInt(a.totalQuantity, 10) || 1),
        workshopId: validWsIds.has(a.workshopId) ? a.workshopId : fallbackWsId,
        createdAt: cleanStr(a.createdAt, 40) || new Date().toISOString(),
      };
      if (photo) item.photo = photo;
      return item;
    })
    .filter((a) => a.name.length > 0);

  const teams = toCleanArray(source.teams)
    .map((tm, idx) => ({
      id: cleanStr(tm.id, 64) || genId(),
      name: cleanStr(tm.name, 120),
      color: sanitizeColor(tm.color, TEAM_COLORS[idx % TEAM_COLORS.length]),
      members: toCleanArray(tm.members)
        .map((m) => ({
          id: cleanStr(m.id, 64) || genId(),
          name: cleanStr(m.name, 120),
        }))
        .filter((m) => m.name.length > 0),
    }))
    .filter((tm) => tm.name.length > 0);

  const checkouts = toCleanArray(source.checkouts)
    .map((c) => ({
      id: cleanStr(c.id, 64) || genId(),
      assetId: cleanStr(c.assetId, 64),
      assetName: cleanStr(c.assetName, 200),
      teamId: cleanStr(c.teamId, 64),
      teamName: cleanStr(c.teamName, 120),
      memberId: cleanStr(c.memberId, 64),
      memberName: cleanStr(c.memberName, 120),
      quantity: Math.max(1, parseInt(c.quantity, 10) || 1),
      checkoutDate: cleanStr(c.checkoutDate, 40) || new Date().toISOString(),
      dueDateDays: Math.min(3650, Math.max(1, parseInt(c.dueDateDays, 10) || 1)),
      dueDate: cleanStr(c.dueDate, 40) || new Date().toISOString(),
      returnedDate: c.returnedDate ? cleanStr(c.returnedDate, 40) : null,
      status: c.returnedDate ? 'returned' : 'active',
      notes: cleanStr(c.notes, 400),
      workshopId: validWsIds.has(c.workshopId) ? c.workshopId : fallbackWsId,
    }))
    .filter((c) => c.assetId && c.assetName);

  const activeWorkshopId = validWsIds.has(source.activeWorkshopId)
    ? source.activeWorkshopId
    : fallbackWsId;

  const settings = {};
  if (source.settings?.lang === 'en' || source.settings?.lang === 'tr') {
    settings.lang = source.settings.lang;
  }
  if (source.settings?.theme === 'dark' || source.settings?.theme === 'light') {
    settings.theme = source.settings.theme;
  }

  return {
    workshops,
    categories,
    assets,
    teams,
    checkouts,
    activeWorkshopId,
    settings,
    importedRoomCode,
  };
};

// Role derivation helper from Firebase Auth user / email
export const ROLE_EMAILS = {
  admin: 'admin@workshop.local',
  leader: 'leader@workshop.local',
};

export const getRoleFromEmail = (email) => {
  const e = String(email || '').toLowerCase().trim();
  if (e === ROLE_EMAILS.admin) return 'admin';
  if (e === ROLE_EMAILS.leader) return 'leader';
  if (e === 'member@workshop.local' || e.endsWith('@member.workshop.local')) return 'member';
  return null;
};

export const getRoleFromUser = (user) => {
  if (!user) return null;
  if (user.isAnonymous) return 'member';
  return getRoleFromEmail(user.email);
};

export const computeRolePermissions = ({ role, syncEnabled, isOnline, roomSettings }) => {
  // Local offline mode: user owns their browser's isolated local workspace
  if (!syncEnabled) {
    return {
      role: role || 'local',
      canCheckout: true,
      canEditInventory: true,
      canManageTeams: true,
      canManageWorkshops: true,
      canExport: true,
      canImport: true,
      canViewLogs: false,
      canRestoreTrash: false,
      canAccessAdmin: role === 'admin',
    };
  }

  // While offline OR before Firebase Auth session is established (role === null), block all cloud mutations
  if (!isOnline || !role) {
    return {
      role: role || 'member',
      canCheckout: false,
      canEditInventory: false,
      canManageTeams: false,
      canManageWorkshops: false,
      canExport: role === 'admin' || role === 'leader',
      canImport: false,
      canViewLogs: role === 'admin' || role === 'leader',
      canRestoreTrash: false,
      canAccessAdmin: false,
    };
  }

  if (role === 'admin') {
    return {
      role: 'admin',
      canCheckout: true,
      canEditInventory: true,
      canManageTeams: true,
      canManageWorkshops: true,
      canExport: true,
      canImport: true,
      canViewLogs: true,
      canRestoreTrash: true,
      canAccessAdmin: true,
    };
  }

  if (role === 'leader') {
    return {
      role: 'leader',
      canCheckout: true,
      canEditInventory: true,
      canManageTeams: true,
      canManageWorkshops: false,
      canExport: true,
      canImport: false,
      canViewLogs: true,
      canRestoreTrash: true,
      canAccessAdmin: false,
    };
  }

  // Default in room: Takım Üyesi ('member')
  const memberCanCheckout = roomSettings?.allowMemberCheckout !== false;
  return {
    role: 'member',
    canCheckout: memberCanCheckout,
    canEditInventory: false,
    canManageTeams: false,
    canManageWorkshops: false,
    canExport: false,
    canImport: false,
    canViewLogs: false,
    canRestoreTrash: false,
    canAccessAdmin: false,
  };
};

// Firebase Realtime Database sync helpers (pure & unit-testable)
export const sanitizeRemoteCollection = (val, path) => {
  if (val === null || val === undefined) {
    return { items: [], isKeyedById: true, mapById: {}, keyById: {} };
  }

  const isArr = Array.isArray(val);
  const rawEntries = isArr ? val.map((item, idx) => [String(idx), item]) : Object.entries(val);

  let isKeyedById = !isArr;
  const items = [];
  const mapById = {};
  const keyById = {};
  let needsLocationUpgrade = false;

  for (const [key, rawItem] of rawEntries) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    let item = rawItem;
    if (path === 'teams') {
      item = {
        ...rawItem,
        members: toCleanArray(rawItem.members),
      };
    } else if (path === 'assets') {
      if (typeof rawItem.location !== 'string') {
        needsLocationUpgrade = true;
      }
      item = migrateAssetToV3(rawItem);
    }

    const id = String(item.id || key);
    if (key !== id) isKeyedById = false;
    const normalized = item.id ? item : { ...item, id };
    items.push(normalized);
    mapById[id] = normalized;
    keyById[id] = key;
  }

  if (!isArr) {
    if (path === 'logs' || path === 'trash') {
      items.sort((a, b) => String(b.timestamp || b.deletedAt || '').localeCompare(String(a.timestamp || a.deletedAt || '')));
    } else {
      items.sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
    }
  }

  return { items, isKeyedById, mapById, keyById, needsLocationUpgrade };
};

// Members may only write single checkout records, never replace a whole legacy list, so their patches
// must address each record by the key it is actually stored under (e.g. "0" instead of "c1")
export const remapPatchKeys = (patch = {}, keyById = {}) =>
  Object.fromEntries(Object.entries(patch).map(([id, val]) => [keyById[id] ?? id, val]));

// Units of an asset already claimed on the server before the given checkout was committed
export const isCheckoutOversubscribed = (checkout, allCheckouts = [], totalQuantity = 0) => {
  const claimedBefore = allCheckouts
    .filter(
      (c) =>
        c &&
        c.id !== checkout.id &&
        !c.returnedDate &&
        c.assetId === checkout.assetId &&
        (Number(c.createdTs) || 0) <= (Number(checkout.createdTs) || 0)
    )
    .reduce((sum, c) => sum + (Number(c.quantity) || 0), 0);
  return claimedBefore + (Number(checkout.quantity) || 0) > totalQuantity;
};

export const toIdMap = (items = []) => {
  const map = {};
  for (const item of items) {
    if (item && item.id) {
      map[String(item.id)] = item;
    }
  }
  return map;
};

export const computeCollectionDiff = (prevMap = {}, nextItems = [], isRemoteKeyedById = true) => {
  const nextMap = toIdMap(nextItems);

  if (!isRemoteKeyedById) {
    const prevJson = JSON.stringify(prevMap);
    const nextJson = JSON.stringify(nextMap);
    if (prevJson === nextJson) {
      return { mode: 'noop', nextMap, patch: null };
    }
    return { mode: 'set', nextMap, payload: nextMap };
  }

  const patch = {};
  let changed = 0;

  for (const [id, item] of Object.entries(nextMap)) {
    if (!prevMap[id] || JSON.stringify(prevMap[id]) !== JSON.stringify(item)) {
      patch[id] = item;
      changed++;
    }
  }

  for (const id of Object.keys(prevMap)) {
    if (!(id in nextMap)) {
      patch[id] = null;
      changed++;
    }
  }

  if (changed === 0) {
    return { mode: 'noop', nextMap, patch: null };
  }

  return { mode: 'update', nextMap, payload: patch };
};
