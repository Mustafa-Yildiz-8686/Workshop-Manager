import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Sun, Moon, Globe, Download, Upload, RotateCcw, Settings,
  Cloud, CloudOff, WifiOff, Link, Unlink, Copy, Database, Lock, Share2, Shield, KeyRound, RefreshCw,
  CheckCircle2, AlertCircle
} from 'lucide-react';
import translations from './i18n';
import {
  LS,
  DATA_VERSION,
  loadIsolatedLocalState,
  makeDefaultWorkshop,
  inspectImportRooms,
  parseAndSanitizeImport,
  isCheckoutOverdue,
} from './helpers';
import { Toast, ConfirmDialog, Modal, Btn, Badge, PasswordField } from './components/UI';
import { NavIllustration } from './components/Illustrations';
import DashboardScreen from './components/Dashboard';
import AssetsScreen from './components/Assets';
import CheckoutScreen from './components/Checkout';
import TeamsScreen from './components/Teams';
import HistoryScreen from './components/History';
import FirstRunWizard from './components/FirstRunWizard';
import WorkshopSwitcher from './components/WorkshopSwitcher';
import AdminPanel from './components/AdminPanel';
import RoomLoading from './components/RoomLoading';
import useFirebaseSync from './useFirebaseSync';

const BRAND_CREST = `${import.meta.env.BASE_URL}illustrations/brand-crest.webp`;

const LOCAL_LS_KEYS = [
  'workshop_local_workshops',
  'workshop_local_active_workshop',
  'workshop_local_assets',
  'workshop_local_categories',
  'workshop_local_teams',
  'workshop_local_checkouts',
  'workshop_local_setup_complete',
  'workshop_local_migrated_v3',
];

const VALID_TABS = new Set(['dashboard', 'assets', 'checkout', 'teams', 'history']);

const App = () => {
  const [lang, setLang] = useState(() =>
    LS.get('workshop_lang', typeof navigator !== 'undefined' && navigator.language?.startsWith('tr') ? 'tr' : 'en')
  );
  const [theme, setTheme] = useState(() => LS.get('workshop_theme', 'dark'));
  const [tab, setTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get('tab');
    return VALID_TABS.has(urlTab) ? urlTab : 'dashboard';
  });
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [syncLoading, setSyncLoading] = useState(false);
  const [pendingUrlRoom, setPendingUrlRoom] = useState(() => {
    const r = new URLSearchParams(window.location.search).get('room')?.toUpperCase().trim();
    return r && /^[A-Z0-9]{4,8}$/.test(r) ? r : null;
  });
  const [selectedLoginRole, setSelectedLoginRole] = useState('leader'); // 'leader' | 'admin'
  const [rolePasswordInput, setRolePasswordInput] = useState('');
  const [roleLoginFeedback, setRoleLoginFeedback] = useState(null);

  const [quickCheckoutAsset, setQuickCheckoutAsset] = useState(null);
  const [jumpCategoryId, setJumpCategoryId] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);

  const importRef = useRef(null);
  const settingsRef = useRef(null);

  // Isolated Local Workspace State (persisted ONLY under `workshop_local_*`, untouched by cloud rooms)
  const initialLocal = useMemo(() => loadIsolatedLocalState(lang), []);
  const [localSetupDone, setLocalSetupDone] = useState(initialLocal.setupDone);
  const [localWorkshops, setLocalWorkshops] = useState(initialLocal.workshops);
  const [localActiveWorkshopId, setLocalActiveWorkshopId] = useState(initialLocal.activeWorkshopId);
  const [localAssets, setLocalAssets] = useState(initialLocal.assets);
  const [localCategories, setLocalCategories] = useState(initialLocal.categories);
  const [localTeams, setLocalTeams] = useState(initialLocal.teams);
  const [localCheckouts, setLocalCheckouts] = useState(initialLocal.checkouts);

  const t = useCallback(
    (key) => translations[lang]?.[key] || translations.en[key] || key,
    [lang]
  );

  const showToast = useCallback((message, type = 'success') => {
    clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    LS.onQuotaError(() => showToast(t('storageFullError'), 'error'));
    return () => LS.onQuotaError(null);
  }, [showToast, t]);

  // Isolated Cloud Room Sync & 3-Role Auth Hook
  const {
    roomCode,
    roomState,
    setRoomWorkshops,
    setRoomActiveWorkshopId,
    setRoomAssets,
    setRoomCategories,
    setRoomTeams,
    setRoomCheckouts,
    setRoomTrash,
    logRoomActivity,
    createRoomCheckout,
    clearRoomLogs,
    isOnline,
    syncStatus,
    syncEnabled,
    role,
    permissions,
    createRoom,
    joinRoom,
    leaveRoom,
    signInAsRole,
    lockRole,
    setLeaderPassword,
    changeAdminPassword,
    updateRoomMemberCheckoutSetting,
  } = useFirebaseSync({
    onRoomMissing: () => showToast(t('roomDeletedRemote'), 'error'),
    onWriteError: () => showToast(t('syncWriteFailed'), 'error'),
  });

  // Route active workspace between isolated `roomState` (when in a room) vs `localState` (when offline/local)
  const workshops = syncEnabled ? roomState.workshops : localWorkshops;
  const activeWorkshopId = syncEnabled ? roomState.activeWorkshopId : localActiveWorkshopId;
  const assets = syncEnabled ? roomState.assets : localAssets;
  const categories = syncEnabled ? roomState.categories : localCategories;
  const teams = syncEnabled ? roomState.teams : localTeams;
  const checkouts = syncEnabled ? roomState.checkouts : localCheckouts;

  const setWorkshops = syncEnabled ? setRoomWorkshops : setLocalWorkshops;
  const setActiveWorkshopId = syncEnabled ? setRoomActiveWorkshopId : setLocalActiveWorkshopId;
  const setAssets = syncEnabled ? setRoomAssets : setLocalAssets;
  const setCategories = syncEnabled ? setRoomCategories : setLocalCategories;
  const setTeams = syncEnabled ? setRoomTeams : setLocalTeams;
  const setCheckouts = syncEnabled ? setRoomCheckouts : setLocalCheckouts;

  // Persist ONLY isolated local state + UI preferences to localStorage
  useEffect(() => { LS.set('workshop_local_workshops', localWorkshops); }, [localWorkshops]);
  useEffect(() => { LS.set('workshop_local_active_workshop', localActiveWorkshopId); }, [localActiveWorkshopId]);
  useEffect(() => { LS.set('workshop_local_assets', localAssets); }, [localAssets]);
  useEffect(() => { LS.set('workshop_local_categories', localCategories); }, [localCategories]);
  useEffect(() => { LS.set('workshop_local_teams', localTeams); }, [localTeams]);
  useEffect(() => { LS.set('workshop_local_checkouts', localCheckouts); }, [localCheckouts]);
  useEffect(() => { LS.set('workshop_local_setup_complete', localSetupDone); }, [localSetupDone]);
  useEffect(() => { LS.set('workshop_lang', lang); document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { LS.set('workshop_theme', theme); document.documentElement.setAttribute('data-theme', theme); }, [theme]);

  // Auto-correct activeWorkshopId if it no longer exists in active workspace
  useEffect(() => {
    if (workshops.length > 0 && !workshops.some((w) => w.id === activeWorkshopId)) {
      setActiveWorkshopId(workshops[0].id);
    }
  }, [workshops, activeWorkshopId, setActiveWorkshopId]);

  // Handle ?room=CODE direct join links without polluting local state!
  const handleJoinRoomByCode = useCallback(
    async (codeToJoin) => {
      const clean = String(codeToJoin || '').trim();
      if (!clean) return false;
      setSyncLoading(true);
      const result = await joinRoom(clean);
      setSyncLoading(false);
      if (result.success) {
        showToast(`${t('roomJoined')} (${result.code})`);
        setJoinCode('');
        return true;
      }
      if (result.error === 'not_found') {
        showToast(t('roomNotFound'), 'error');
      } else {
        console.error('Joining room failed:', result.error);
        showToast(t('connectionFailed'), 'error');
      }
      return false;
    },
    [joinRoom, showToast, t]
  );

  useEffect(() => {
    if (!pendingUrlRoom) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('room')) {
      params.delete('room');
      const cleanQuery = params.toString();
      const cleanUrl = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '');
      window.history.replaceState({}, '', cleanUrl);
    }
    if (roomCode === pendingUrlRoom) {
      setPendingUrlRoom(null);
      return;
    }
    let cancelled = false;
    (async () => {
      await handleJoinRoomByCode(pendingUrlRoom);
      if (!cancelled) setPendingUrlRoom(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [pendingUrlRoom, roomCode, handleJoinRoomByCode]);

  useEffect(() => {
    if (!showSettings) return;
    const onPointerDown = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setShowSettings(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showSettings]);

  const wsAssets = useMemo(() => assets.filter((a) => a.workshopId === activeWorkshopId), [assets, activeWorkshopId]);
  const wsCategories = useMemo(() => categories.filter((c) => c.workshopId === activeWorkshopId), [categories, activeWorkshopId]);
  const wsCheckouts = useMemo(() => checkouts.filter((c) => c.workshopId === activeWorkshopId), [checkouts, activeWorkshopId]);
  const activeWorkshop = useMemo(() => workshops.find((w) => w.id === activeWorkshopId), [workshops, activeWorkshopId]);
  const overdueCount = useMemo(() => wsCheckouts.filter((c) => isCheckoutOverdue(c)).length, [wsCheckouts]);

  const handleReturn = useCallback(
    (co) => {
      if (!permissions.canCheckout) {
        showToast(syncEnabled && !isOnline ? t('offlineReadOnly') : t('memberViewOnlyNotice'), 'error');
        return;
      }
      setCheckouts((p) =>
        p.map((c) => (c.id === co.id ? { ...c, returnedDate: new Date().toISOString(), status: 'returned' } : c))
      );
      if (syncEnabled) {
        logRoomActivity('checkout_returned', co.assetName, `${co.memberName} (×${co.quantity})`);
      }
      showToast(t('returnSuccess'));
    },
    [permissions.canCheckout, syncEnabled, isOnline, setCheckouts, logRoomActivity, showToast, t]
  );

  const handleMoveAssetToTrash = useCallback(
    (asset) => {
      if (syncEnabled) {
        const trashed = { ...asset, deletedAt: new Date().toISOString(), deletedByRole: role || 'leader' };
        setRoomTrash((prev) => [trashed, ...(prev || [])].slice(0, 50));
        logRoomActivity('asset_deleted', asset.name, asset.location || '');
      }
    },
    [syncEnabled, role, setRoomTrash, logRoomActivity]
  );

  const handleRestoreTrashItem = useCallback(
    (trashedItem) => {
      if (!syncEnabled || !trashedItem || !permissions.canRestoreTrash) return;
      const { deletedAt, deletedByRole, ...rawRestored } = trashedItem;
      const hasValidWs = roomState.workshops.some((w) => w.id === rawRestored.workshopId);
      const targetWsId = hasValidWs
        ? rawRestored.workshopId
        : roomState.activeWorkshopId || roomState.workshops[0]?.id || null;
      const restored = targetWsId ? { ...rawRestored, workshopId: targetWsId } : rawRestored;
      setRoomAssets((prev) => [...prev.filter((a) => a.id !== restored.id), restored]);
      setRoomTrash((prev) => (prev || []).filter((x) => x.id !== restored.id));
      logRoomActivity('asset_restored', restored.name, restored.location || '');
      showToast(t('assetRestored'));
    },
    [
      syncEnabled,
      permissions.canRestoreTrash,
      roomState.workshops,
      roomState.activeWorkshopId,
      setRoomAssets,
      setRoomTrash,
      logRoomActivity,
      showToast,
      t,
    ]
  );

  const handleClearLogs = useCallback(async () => {
    const ok = await clearRoomLogs();
    if (ok) showToast(t('logsCleared'), 'info');
  }, [clearRoomLogs, showToast, t]);

  const handleQuickCheckout = useCallback((asset) => {
    setQuickCheckoutAsset(asset);
    setTab('checkout');
  }, []);

  const handleJumpToCategory = useCallback((catId) => {
    setJumpCategoryId(catId);
    setTab('assets');
  }, []);

  const toggleTheme = () => setTheme((p) => (p === 'dark' ? 'light' : 'dark'));
  const toggleLang = () => setLang((p) => (p === 'en' ? 'tr' : 'en'));

  const handleRoleLogin = async () => {
    if (!rolePasswordInput.trim()) return;
    setSyncLoading(true);
    setRoleLoginFeedback(null);
    const res = await signInAsRole(selectedLoginRole, rolePasswordInput.trim());
    setSyncLoading(false);
    if (res.success) {
      setRolePasswordInput('');
      const label = selectedLoginRole === 'admin' ? t('roleAdmin') : t('roleLeader');
      const msg = `${t('roleUnlockedToast')} ${label}`;
      setRoleLoginFeedback({ type: 'success', text: msg });
      showToast(msg);
    } else {
      setRoleLoginFeedback({ type: 'error', text: t('wrongPassword') });
      showToast(t('wrongPassword'), 'error');
    }
  };

  const handleLockRole = async () => {
    await lockRole();
    setRoleLoginFeedback({ type: 'info', text: t('roleLockedToast') });
    showToast(t('roleLockedToast'), 'info');
  };

  const handleCreateRoom = async () => {
    if (role !== 'admin') {
      setSelectedLoginRole('admin');
      setShowSyncModal(true);
      return;
    }
    setSyncLoading(true);
    const seed =
      localWorkshops.length > 0
        ? {
            workshops: localWorkshops,
            assets: localAssets,
            categories: localCategories,
            teams: localTeams,
            checkouts: localCheckouts,
          }
        : {
            workshops: [makeDefaultWorkshop(t('defaultWorkshop'))],
            assets: [],
            categories: [],
            teams: [],
            checkouts: [],
          };
    const result = await createRoom(seed);
    setSyncLoading(false);
    if (result.success) {
      showToast(`${t('roomCreated')} (${result.code})`);
    } else {
      showToast(result.error, 'error');
    }
  };

  const handleLeaveRoom = async () => {
    await leaveRoom(false);
    showToast(t('disconnected'), 'info');
    setShowSyncModal(false);
  };

  const handleCopyCode = () => {
    if (roomCode) {
      navigator.clipboard?.writeText(roomCode).then(() => showToast(t('codeCopied'))).catch(() => {});
    }
  };

  const handleCopyJoinLink = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard?.writeText(url).then(() => showToast(t('linkCopied'))).catch(() => {});
  };

  const handleWizardComplete = (data) => {
    const ws = data.workshop || makeDefaultWorkshop(t('defaultWorkshop'));
    setLocalWorkshops([ws]);
    setLocalActiveWorkshopId(ws.id);
    setLocalAssets((data.assets || []).map((a) => ({ ...a, location: a.location || '', workshopId: ws.id })));
    setLocalCategories((data.categories || []).map((c) => ({ ...c, workshopId: ws.id })));
    setLocalTeams(data.teams || []);
    setLocalCheckouts([]);
    setLocalSetupDone(true);
  };

  const handleExport = () => {
    if (!permissions.canExport) return;
    const data = {
      version: DATA_VERSION,
      exportDate: new Date().toISOString(),
      workshops,
      assets,
      categories,
      teams,
      checkouts,
      activeWorkshopId,
      settings: { lang, theme },
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workshop-backup-${roomCode || 'local'}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('exportSuccess'));
    setShowSettings(false);
  };

  // Step 1 of JSON Import: inspect & stage confirmation (never overwrites silently, and honors active room on multi-room backups)
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (syncEnabled && !permissions.canImport) {
      showToast(t('leaderRequiredNotice'), 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const rawText = evt.target.result;
        const info = inspectImportRooms(rawText);
        let initialRoom = null;
        if (info.isMultiRoom) {
          initialRoom =
            roomCode && info.rooms.some((r) => r.code === roomCode)
              ? roomCode
              : info.rooms[0]?.code || null;
        }
        const preview = parseAndSanitizeImport(rawText, t('defaultWorkshop'), initialRoom);
        setPendingImport({
          rawText,
          isMultiRoom: info.isMultiRoom,
          rooms: info.rooms,
          selectedRoomCode: initialRoom,
          preview,
        });
      } catch {
        showToast(t('importError'), 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setShowSettings(false);
  };

  const handleSelectImportRoom = (nextCode) => {
    if (!pendingImport) return;
    try {
      const preview = parseAndSanitizeImport(pendingImport.rawText, t('defaultWorkshop'), nextCode);
      setPendingImport({ ...pendingImport, selectedRoomCode: nextCode, preview });
    } catch {
      showToast(t('importError'), 'error');
    }
  };

  const handleConfirmPendingImport = () => {
    if (!pendingImport?.preview) return;
    if (syncEnabled && !permissions.canImport) {
      showToast(t('leaderRequiredNotice'), 'error');
      setPendingImport(null);
      return;
    }
    const clean = pendingImport.preview;
    if (syncEnabled) {
      setRoomWorkshops(clean.workshops);
      setRoomActiveWorkshopId(clean.activeWorkshopId);
      setRoomCategories(clean.categories);
      setRoomAssets(clean.assets);
      setRoomTeams(clean.teams);
      setRoomCheckouts(clean.checkouts);
      logRoomActivity('json_imported', clean.importedRoomCode || 'backup', `${clean.assets.length} items`);
    } else {
      setLocalWorkshops(clean.workshops);
      setLocalActiveWorkshopId(clean.activeWorkshopId);
      setLocalCategories(clean.categories);
      setLocalAssets(clean.assets);
      setLocalTeams(clean.teams);
      setLocalCheckouts(clean.checkouts);
      setLocalSetupDone(true);
    }
    if (clean.settings.lang) setLang(clean.settings.lang);
    if (clean.settings.theme) setTheme(clean.settings.theme);
    const msg = clean.importedRoomCode
      ? `${t('importSuccess')} (${clean.importedRoomCode} · ${clean.assets.length})`
      : `${t('importSuccess')} (${clean.assets.length})`;
    showToast(msg);
    setPendingImport(null);
  };

  const renderImportConfirmModal = () => (
    <Modal open={!!pendingImport} onClose={() => setPendingImport(null)} title={t('importConfirmTitle')}>
      {pendingImport && (
        <div className="space-y-4">
          <div className="bg-surface-tinted rounded-2xl p-3.5 border space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('importTargetLabel')}</p>
            <p className="text-sm font-extrabold text-heading">
              {syncEnabled ? `${t('roomCode')}: ${roomCode}` : t('localModeBadge')}
            </p>
          </div>

          {pendingImport.isMultiRoom && pendingImport.rooms.length > 1 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                {t('importSelectRoomLabel')}
              </label>
              <select
                value={pendingImport.selectedRoomCode || ''}
                onChange={(e) => handleSelectImportRoom(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {pendingImport.rooms.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.assetCount} {t('itemsShown')}, {r.workshopCount} {t('workshops').toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-center bg-card-alt rounded-2xl p-3 border">
            <div>
              <p className="text-lg font-extrabold font-mono-tech text-amber-500">
                {pendingImport.preview.workshops.length}
              </p>
              <p className="text-[11px] text-muted">{t('workshops')}</p>
            </div>
            <div>
              <p className="text-lg font-extrabold font-mono-tech text-emerald-500">
                {pendingImport.preview.assets.length}
              </p>
              <p className="text-[11px] text-muted">{t('assets')}</p>
            </div>
            <div>
              <p className="text-lg font-extrabold font-mono-tech text-sky-400">
                {pendingImport.preview.teams.length}
              </p>
              <p className="text-[11px] text-muted">{t('teams')}</p>
            </div>
          </div>

          <p className="text-xs text-amber-500 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 font-medium">
            {t('importOverwriteWarn')}
          </p>

          <div className="flex gap-2.5 pt-1">
            <Btn variant="secondary" className="flex-1" onClick={() => setPendingImport(null)}>
              {t('cancel')}
            </Btn>
            <Btn className="flex-1" onClick={handleConfirmPendingImport}>
              {t('importConfirmBtn')}
            </Btn>
          </div>
        </div>
      )}
    </Modal>
  );

  const handleResetLocal = () => {
    LOCAL_LS_KEYS.forEach((k) => LS.remove(k));
    setLocalWorkshops([]);
    setLocalActiveWorkshopId(null);
    setLocalAssets([]);
    setLocalCategories([]);
    setLocalTeams([]);
    setLocalCheckouts([]);
    setLocalSetupDone(false);
    setShowResetConfirm(false);
    setShowSettings(false);
    showToast(t('resetSuccess'), 'info');
  };

  const roleInfo = useMemo(() => {
    if (role === 'admin') return { label: t('roleAdmin'), color: '#f59e0b', pillClass: 'bg-amber-500/15 border-amber-500/35 text-amber-500' };
    if (role === 'leader') return { label: t('roleLeader'), color: '#3b82f6', pillClass: 'bg-blue-500/15 border-blue-500/35 text-blue-400' };
    return { label: t('roleMember'), color: '#14b8a6', pillClass: 'bg-teal-500/15 border-teal-500/30 text-teal-500' };
  }, [role, t]);

  // When opened via a direct ?room=CODE invite link, connect immediately without flashing FirstRunWizard
  if (pendingUrlRoom && !syncEnabled) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Toast toast={toast} onClose={() => setToast(null)} />
        <div className="bg-card rounded-3xl border p-10 text-center space-y-3 max-w-sm w-full shadow-xl">
          <RefreshCw size={28} className="text-amber-500 animate-spin mx-auto" />
          <p className="text-sm font-bold text-heading">{t('loadingRoomData')}</p>
          <p className="text-xs font-mono-tech text-teal-500 tracking-widest">{pendingUrlRoom}</p>
        </div>
      </div>
    );
  }

  // Show FirstRunWizard ONLY when not connected to any room AND local setup hasn't been created
  if (!syncEnabled && !localSetupDone) {
    return (
      <>
        <Toast toast={toast} onClose={() => setToast(null)} />
        <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
        <FirstRunWizard
          onComplete={handleWizardComplete}
          onJoinRoomCode={handleJoinRoomByCode}
          onOpenAdmin={() => setShowAdmin(true)}
          onImportJson={() => importRef.current?.click()}
          syncLoading={syncLoading}
          t={t}
          lang={lang}
          theme={theme}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
        />
        <AdminPanel
          open={showAdmin}
          onClose={() => setShowAdmin(false)}
          t={t}
          lang={lang}
          showToast={showToast}
          role={role}
          onSignInAdmin={(pass) => signInAsRole('admin', pass)}
          onLockRole={handleLockRole}
          activeRoomCode={roomCode}
          roomState={roomState}
          onJoinRoom={async (code) => {
            const ok = await handleJoinRoomByCode(code);
            if (ok) setShowAdmin(false);
          }}
          onCreateRoom={handleCreateRoom}
          onSetLeaderPassword={setLeaderPassword}
          onChangeAdminPassword={changeAdminPassword}
          onToggleMemberCheckout={updateRoomMemberCheckoutSetting}
          onRestoreTrashItem={handleRestoreTrashItem}
          onEmptyTrash={() => setRoomTrash([])}
          onClearLogs={handleClearLogs}
          onTriggerImportJson={() => importRef.current?.click()}
        />
        {renderImportConfirmModal()}
      </>
    );
  }

  const tabs = [
    { id: 'dashboard', label: t('dashboard'), badge: overdueCount > 0 ? overdueCount : 0 },
    { id: 'assets', label: t('assets'), badge: 0 },
    { id: 'checkout', label: t('checkout'), badge: 0 },
    { id: 'teams', label: t('teams'), badge: 0 },
    { id: 'history', label: t('history'), badge: 0 },
  ];

  return (
    <div className="min-h-screen pb-24 lg:pb-12">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />

      {/* Top Multi-Accent Studio Hairline */}
      <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-teal-400 to-indigo-500" />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-nav backdrop-blur-xl border-b">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Illustrated Crest & Workshop Switcher (no overflow-hidden here so dropdown opens cleanly!) */}
          <div className="flex-1 lg:flex-initial min-w-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('dashboard')}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden border border-amber-500/35 shadow-md shrink-0 hover:scale-105 transition-transform bg-[#0d1526]"
              title="Workshop Manager"
            >
              <img src={BRAND_CREST} alt="Workshop" className="w-full h-full object-cover" />
            </button>

            <WorkshopSwitcher
              workshops={workshops}
              activeWorkshopId={activeWorkshopId}
              setActiveWorkshopId={setActiveWorkshopId}
              setWorkshops={setWorkshops}
              checkouts={checkouts}
              setAssets={setAssets}
              setCategories={setCategories}
              setCheckouts={setCheckouts}
              onLogActivity={syncEnabled ? logRoomActivity : null}
              showToast={showToast}
              t={t}
              canWrite={permissions.canManageWorkshops}
            />
          </div>

          {/* Center: Illustrated Desktop Navigation Tabs */}
          <nav className="hidden lg:flex items-center gap-1 bg-surface-tinted p-1.5 rounded-2xl border shrink-0">
            {tabs.map(({ id, label, badge }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    active
                      ? 'bg-card text-heading shadow-sm border border-amber-500/35'
                      : 'text-muted hover:text-heading border border-transparent'
                  }`}
                >
                  <span className="hidden xl:block">
                    <NavIllustration id={id} size={17} />
                  </span>
                  <span>{label}</span>
                  {badge > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500 text-white font-mono-tech">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Room & Role Pill + Theme / Lang / Settings */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {syncEnabled && !isOnline && (
              <button
                type="button"
                onClick={() => setShowSyncModal(true)}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-bold"
              >
                <WifiOff size={13} />
                <span className="hidden sm:inline">{t('offline')}</span>
              </button>
            )}

            {syncEnabled && isOnline && (
              <button
                type="button"
                onClick={() => setShowSyncModal(true)}
                className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all hover:brightness-110 ${roleInfo.pillClass}`}
              >
                {role === 'admin' ? <Shield size={13} /> : role === 'leader' ? <KeyRound size={13} /> : <Cloud size={13} />}
                <span className="hidden sm:inline lg:hidden xl:inline">{roleInfo.label} ·</span>
                <span className="font-mono-tech tracking-wider">{roomCode}</span>
              </button>
            )}

            {!syncEnabled && (
              <button
                type="button"
                onClick={() => setShowSyncModal(true)}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-card border text-xs font-bold text-muted hover:text-heading transition-colors"
              >
                <CloudOff size={13} className="text-teal-500" />
                <span className="hidden sm:inline">{t('localModeBadge')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleLang}
              className="hidden sm:flex items-center gap-1 px-2.5 py-2 rounded-xl bg-card border text-xs font-bold text-muted hover:text-heading transition-colors"
              title={t('language')}
            >
              <Globe size={14} className="text-teal-500" />
              <span>{lang === 'en' ? 'TR' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-card border text-amber-500 hover:scale-105 transition-all"
              title={theme === 'dark' ? t('lightMode') : t('darkMode')}
              aria-label={t('theme')}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} className="text-indigo-500" />}
            </button>

            <div className="relative" ref={settingsRef}>
              <button
                type="button"
                onClick={() => setShowSettings((p) => !p)}
                className={`p-2 rounded-xl border transition-colors ${
                  showSettings ? 'btn-workshop-primary border-amber-500' : 'bg-card text-muted hover:text-heading'
                }`}
                title={t('settings')}
                aria-label={t('settings')}
              >
                <Settings size={15} />
              </button>

              {showSettings && (
                <div
                  className="absolute right-0 mt-2 w-64 bg-card-solid rounded-2xl border p-2 space-y-1 shadow-2xl z-50"
                  style={{ animation: 'fadeIn 0.16s ease' }}
                >
                  <button
                    type="button"
                    onClick={() => { setShowSyncModal(true); setShowSettings(false); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-heading hover:bg-hover transition-colors"
                  >
                    {syncEnabled ? <Cloud size={16} className="text-teal-500" /> : <CloudOff size={16} className="text-faint" />}
                    <span className="flex-1 text-left">{t('sync')}</span>
                    {syncEnabled && (
                      <span className="text-[11px] font-mono-tech font-bold text-teal-500">{roomCode}</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setShowAdmin(true); setShowSettings(false); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-amber-500 hover:bg-amber-500/10 transition-colors"
                  >
                    <Database size={16} />
                    <span className="flex-1 text-left">{t('admin')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { toggleLang(); setShowSettings(false); }}
                    className="sm:hidden w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-heading hover:bg-hover transition-colors"
                  >
                    <Globe size={16} className="text-teal-500" />
                    <span className="flex-1 text-left">{t('language')}</span>
                    <span className="text-[11px] font-mono-tech font-bold text-teal-500">
                      {lang === 'en' ? 'TR' : 'EN'}
                    </span>
                  </button>

                  {(permissions.canExport || permissions.canImport) && <hr className="border-themed !my-1.5" />}

                  {permissions.canExport && (
                    <button
                      type="button"
                      onClick={handleExport}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-heading hover:bg-hover transition-colors"
                    >
                      <Download size={16} className="text-indigo-500" />
                      <span className="flex-1 text-left">{t('exportData')}</span>
                    </button>
                  )}

                  {permissions.canImport && (
                    <button
                      type="button"
                      onClick={() => importRef.current?.click()}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-heading hover:bg-hover transition-colors"
                    >
                      <Upload size={16} className="text-emerald-500" />
                      <span className="flex-1 text-left">{t('importData')}</span>
                    </button>
                  )}

                  <hr className="border-themed !my-1.5" />

                  {syncEnabled ? (
                    <button
                      type="button"
                      onClick={() => { handleLeaveRoom(); setShowSettings(false); }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors"
                    >
                      <Unlink size={16} />
                      <span className="flex-1 text-left">{t('leaveRoom')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setShowResetConfirm(true); setShowSettings(false); }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors"
                    >
                      <RotateCcw size={16} />
                      <span className="flex-1 text-left">{t('resetApp')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Offline Banner */}
      {syncEnabled && !isOnline && (
        <div className="max-w-6xl mx-auto px-4 pt-3">
          <div className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-500 font-semibold">
            <WifiOff size={14} />
            <span>{t('offlineReadOnly')}</span>
          </div>
        </div>
      )}

      {/* Main Content (shows clean room loading skeleton until Firebase delivers initial room snapshot) */}
      <main className="max-w-6xl mx-auto px-4 pt-5">
        {syncEnabled && !roomState.loaded ? (
          <RoomLoading
            roomCode={roomCode}
            isOnline={isOnline}
            denied={syncStatus === 'auth_required'}
            onLeave={handleLeaveRoom}
            t={t}
          />
        ) : (
          <>
            {tab === 'dashboard' && (
              <DashboardScreen
                assets={wsAssets}
                categories={wsCategories}
                checkouts={wsCheckouts}
                teams={teams}
                onReturn={handleReturn}
                onNavigate={setTab}
                onSelectCategory={handleJumpToCategory}
                t={t}
                workshopName={activeWorkshop?.name}
                workshopColor={activeWorkshop?.color}
                canWrite={permissions.canCheckout}
              />
            )}
            {tab === 'assets' && (
              <AssetsScreen
                assets={wsAssets}
                allWorkshopAssets={assets}
                categories={wsCategories}
                checkouts={wsCheckouts}
                setAssets={setAssets}
                setCategories={setCategories}
                setCheckouts={setCheckouts}
                initialCategory={jumpCategoryId}
                onClearInitialCategory={() => setJumpCategoryId(null)}
                onQuickCheckout={handleQuickCheckout}
                onMoveToTrash={handleMoveAssetToTrash}
                onLogActivity={syncEnabled ? logRoomActivity : null}
                showToast={showToast}
                t={t}
                lang={lang}
                activeWorkshopId={activeWorkshopId}
                canWrite={permissions.canEditInventory}
                canCheckout={permissions.canCheckout}
                trash={syncEnabled ? roomState.trash : []}
                canRestoreTrash={permissions.canRestoreTrash}
                onRestoreTrashItem={handleRestoreTrashItem}
                onEmptyTrash={role === 'admin' ? () => setRoomTrash([]) : null}
              />
            )}
            {tab === 'checkout' && (
              <CheckoutScreen
                assets={wsAssets}
                teams={teams}
                checkouts={wsCheckouts}
                setCheckouts={setCheckouts}
                onCreateCheckout={syncEnabled ? createRoomCheckout : null}
                categories={wsCategories}
                initialAsset={quickCheckoutAsset}
                onClearInitialAsset={() => setQuickCheckoutAsset(null)}
                onLogActivity={syncEnabled ? logRoomActivity : null}
                showToast={showToast}
                t={t}
                lang={lang}
                activeWorkshopId={activeWorkshopId}
                canWrite={permissions.canCheckout}
                readOnlyReason={syncEnabled && !isOnline ? t('offlineReadOnly') : t('memberViewOnlyNotice')}
              />
            )}
            {tab === 'teams' && (
              <TeamsScreen
                teams={teams}
                setTeams={setTeams}
                checkouts={checkouts}
                setCheckouts={setCheckouts}
                onLogActivity={syncEnabled ? logRoomActivity : null}
                showToast={showToast}
                t={t}
                canWrite={permissions.canManageTeams}
              />
            )}
            {tab === 'history' && (
              <HistoryScreen
                checkouts={wsCheckouts}
                teams={teams}
                t={t}
                lang={lang}
                workshopName={activeWorkshop?.name}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-nav backdrop-blur-xl border-t z-40 safe-bottom">
        <div className="max-w-lg mx-auto flex px-1.5 pt-1">
          {tabs.map(({ id, label, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex-1 flex flex-col items-center py-1.5 gap-0.5 rounded-xl transition-all ${
                  active ? 'text-heading' : 'text-faint hover:text-body opacity-75'
                }`}
              >
                <div
                  className={`relative px-3.5 py-1 rounded-2xl transition-all ${
                    active ? 'bg-amber-500/18 border border-amber-500/35 scale-105' : 'border border-transparent'
                  }`}
                >
                  <NavIllustration id={id} size={20} />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-0.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold font-mono-tech flex items-center justify-center">
                      {badge}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] tracking-tight ${active ? 'font-extrabold text-amber-500' : 'font-semibold'}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Room & 3-Role Access Modal */}
      <Modal
        open={showSyncModal}
        onClose={() => {
          setShowSyncModal(false);
          setRoleLoginFeedback(null);
        }}
        title={t('sync')}
      >
        <div className="space-y-5">
          {/* SECTION 1: ROOM CONNECTION */}
          {syncEnabled ? (
            <div className="space-y-3">
              <div className="bg-teal-500/10 rounded-2xl p-4 border border-teal-500/30 text-center space-y-1.5">
                <div className="flex items-center justify-center gap-2">
                  <Badge color={roleInfo.color}>{roleInfo.label}</Badge>
                </div>
                <p className="text-3xl font-extrabold text-heading font-mono-tech tracking-[0.25em] pt-1">{roomCode}</p>
                <p className="text-xs text-muted">{t('roomCode')}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-card-alt border text-xs font-bold text-heading hover:bg-card transition-colors"
                >
                  <Copy size={14} />
                  {t('copyCode')}
                </button>
                <button
                  type="button"
                  onClick={handleCopyJoinLink}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-xs font-bold text-teal-500 hover:bg-teal-500/25 transition-colors"
                >
                  <Share2 size={14} />
                  {t('copyLink')}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted">{t('roleMemberDesc')}</p>
              <div className="flex flex-col gap-2.5">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && joinCode.trim().length >= 4 && handleJoinRoomByCode(joinCode)}
                  placeholder={t('enterRoomCode')}
                  maxLength={8}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm text-center font-mono-tech font-bold tracking-[0.25em] uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <Btn
                  variant="teal"
                  className="w-full"
                  onClick={() => handleJoinRoomByCode(joinCode)}
                  disabled={syncLoading || joinCode.trim().length < 4}
                >
                  {syncLoading ? t('connecting') : t('joinRoom')}
                </Btn>
              </div>
              {role === 'admin' && (
                <Btn className="w-full" onClick={handleCreateRoom} disabled={syncLoading}>
                  <Link size={15} />
                  {t('createRoom')}
                </Btn>
              )}
            </div>
          )}

          {/* SECTION 2: 3-ROLE ELEVATION / LOCK (2 Passwords, No Account Needed) */}
          <div className="pt-4 border-t border-themed space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">{t('elevateRole')}</p>
              {(role === 'leader' || role === 'admin') && (
                <button
                  type="button"
                  onClick={handleLockRole}
                  className="inline-flex items-center gap-1 text-xs font-bold text-amber-500 hover:underline"
                >
                  <Lock size={12} />
                  {t('lockRoleBtn')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-surface-tinted p-1 rounded-xl border">
              <button
                type="button"
                onClick={() => {
                  setSelectedLoginRole('leader');
                  setRoleLoginFeedback(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                  selectedLoginRole === 'leader'
                    ? 'bg-card text-blue-400 border border-blue-500/35 shadow-sm'
                    : 'text-muted hover:text-heading'
                }`}
              >
                {t('roleLeader')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedLoginRole('admin');
                  setRoleLoginFeedback(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                  selectedLoginRole === 'admin'
                    ? 'bg-card text-amber-500 border border-amber-500/35 shadow-sm'
                    : 'text-muted hover:text-heading'
                }`}
              >
                {t('roleAdmin')}
              </button>
            </div>

            <p className="text-xs text-muted">
              {selectedLoginRole === 'admin' ? t('roleAdminDesc') : t('roleLeaderDesc')}
            </p>

            <div className="space-y-2.5">
              <PasswordField
                value={rolePasswordInput}
                onChange={(e) => {
                  setRolePasswordInput(e.target.value);
                  if (roleLoginFeedback) setRoleLoginFeedback(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleRoleLogin()}
                placeholder={selectedLoginRole === 'admin' ? t('adminPassword') : t('leaderPassword')}
                showToggleLabel={t('showPassword')}
                hideToggleLabel={t('hidePassword')}
                autoComplete="current-password"
              />
              {roleLoginFeedback && (
                <div
                  className={`flex items-start gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold ${
                    roleLoginFeedback.type === 'error'
                      ? 'bg-rose-500/12 border-rose-500/30 text-rose-500'
                      : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-500'
                  }`}
                >
                  {roleLoginFeedback.type === 'error' ? (
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                  )}
                  <span>{roleLoginFeedback.text}</span>
                </div>
              )}
              <Btn className="w-full" onClick={handleRoleLogin} disabled={syncLoading || !rolePasswordInput.trim()}>
                {syncLoading ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    {t('signingInBtn')}
                  </>
                ) : (
                  t('unlock')
                )}
              </Btn>
            </div>

            {role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setShowSyncModal(false);
                  setShowAdmin(true);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-bold text-amber-500 hover:bg-amber-500/25 transition-colors"
              >
                <Database size={14} />
                {t('admin')}
              </button>
            )}
          </div>

          {/* SECTION 3: LEAVE ROOM & RESET THIS PC */}
          {syncEnabled && (
            <div className="pt-3 border-t border-themed space-y-1.5">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/25 text-xs font-bold text-rose-500 hover:bg-rose-500/20 transition-colors"
              >
                <Unlink size={14} />
                {t('leaveRoom')}
              </button>
              <p className="text-[11px] text-faint text-center">{t('leaveRoomHint')}</p>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        onConfirm={handleResetLocal}
        message={t('resetConfirm')}
        t={t}
      />

      <AdminPanel
        open={showAdmin}
        onClose={() => setShowAdmin(false)}
        t={t}
        lang={lang}
        showToast={showToast}
        role={role}
        onSignInAdmin={(pass) => signInAsRole('admin', pass)}
        onLockRole={handleLockRole}
        activeRoomCode={roomCode}
        roomState={roomState}
        onJoinRoom={async (code) => {
          const ok = await handleJoinRoomByCode(code);
          if (ok) setShowAdmin(false);
        }}
        onCreateRoom={handleCreateRoom}
        onSetLeaderPassword={setLeaderPassword}
        onChangeAdminPassword={changeAdminPassword}
        onToggleMemberCheckout={updateRoomMemberCheckoutSetting}
        onRestoreTrashItem={handleRestoreTrashItem}
        onEmptyTrash={() => setRoomTrash([])}
        onClearLogs={handleClearLogs}
        onTriggerImportJson={() => importRef.current?.click()}
      />
      {renderImportConfirmModal()}
    </div>
  );
};

export default App;
