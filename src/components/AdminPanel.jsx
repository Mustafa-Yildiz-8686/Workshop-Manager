import React, { useState, useEffect } from 'react';
import {
  Trash2, RefreshCw, Database, Shield, LogIn, KeyRound,
  Download, RotateCcw, Activity, Plus, CheckCircle2, MapPin, Upload, Lock
} from 'lucide-react';
import { db } from '../firebase';
import { ref, onValue, off, remove, get, set } from '@firebase/database';
import { Modal, ConfirmDialog, Btn, Badge } from './UI';
import { migrateAssetToV3, toIdMap } from '../helpers';

const countCollection = (col) => {
  if (!col) return 0;
  if (Array.isArray(col)) return col.filter(Boolean).length;
  if (typeof col === 'object') return Object.values(col).filter(Boolean).length;
  return 0;
};

const AdminPanel = ({
  open,
  onClose,
  t,
  lang,
  showToast,
  role,
  onSignInAdmin,
  onLockRole,
  activeRoomCode,
  roomState,
  onJoinRoom,
  onCreateRoom,
  onSetLeaderPassword,
  onChangeAdminPassword,
  onToggleMemberCheckout,
  onRestoreTrashItem,
  onEmptyTrash,
  onClearLogs,
  onTriggerImportJson,
}) => {
  const [adminTab, setAdminTab] = useState('rooms'); // 'rooms' | 'roles' | 'data' | 'logs'
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [confirmDelRoom, setConfirmDelRoom] = useState(null);

  const [newLeaderPass, setNewLeaderPass] = useState('');
  const [currentAdminPass, setCurrentAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [roleBusy, setRoleBusy] = useState(false);
  const [migratingCloud, setMigratingCloud] = useState(false);

  const isAdmin = role === 'admin';

  // Load room summaries (prefers lightweight /roomMeta, falls back to /rooms for legacy rooms)
  useEffect(() => {
    if (!open || !isAdmin) return;
    setLoadingRooms(true);
    const roomsRef = ref(db, 'rooms');
    onValue(
      roomsRef,
      (snapshot) => {
        const val = snapshot.val();
        if (val) {
          const list = Object.entries(val)
            .map(([code, data]) => ({
              code,
              createdAt: data?.createdAt || null,
              workshopCount: countCollection(data?.workshops),
              teamCount: countCollection(data?.teams),
              assetCount: countCollection(data?.assets),
              checkoutCount: countCollection(data?.checkouts),
            }))
            .sort((a, b) => b.assetCount - a.assetCount);
          setRooms(list);
        } else {
          setRooms([]);
        }
        setLoadingRooms(false);
      },
      () => setLoadingRooms(false)
    );
    return () => off(roomsRef);
  }, [open, isAdmin]);

  const handleUnlock = async () => {
    if (!password.trim()) return;
    setAuthLoading(true);
    const res = await onSignInAdmin(password);
    setAuthLoading(false);
    setPassword('');
    if (!res?.success) {
      showToast(t('wrongPassword'), 'error');
    } else {
      showToast(`${t('roleUnlockedToast')} ${t('roleAdmin')}`);
    }
  };

  const handleDeleteRoom = async (code) => {
    try {
      await remove(ref(db, `rooms/${code}`));
      await remove(ref(db, `roomMeta/${code}`)).catch(() => {});
      showToast(t('roomDeleted'));
    } catch (err) {
      showToast(err.message, 'error');
    }
    setConfirmDelRoom(null);
  };

  const handleDownloadRoomJson = async (code) => {
    try {
      const snap = await get(ref(db, `rooms/${code}`));
      if (!snap.exists()) {
        showToast(t('roomNotFound'), 'error');
        return;
      }
      const payload = {
        rooms: { [code]: snap.val() },
        exportDate: new Date().toISOString(),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `room-${code}-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(t('exportSuccess'));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveLeaderPass = async () => {
    if (newLeaderPass.trim().length < 6) {
      showToast(t('passwordMinLength'), 'error');
      return;
    }
    setRoleBusy(true);
    const res = await onSetLeaderPassword(newLeaderPass.trim());
    setRoleBusy(false);
    if (res?.success) {
      setNewLeaderPass('');
      showToast(t('leaderPassUpdated'));
    } else {
      showToast(res?.error || 'Error', 'error');
    }
  };

  const handleSaveAdminPass = async () => {
    if (newAdminPass.trim().length < 6) {
      showToast(t('passwordMinLength'), 'error');
      return;
    }
    setRoleBusy(true);
    const res = await onChangeAdminPassword(newAdminPass.trim(), currentAdminPass.trim());
    setRoleBusy(false);
    if (res?.success) {
      setCurrentAdminPass('');
      setNewAdminPass('');
      showToast(t('adminPassUpdated'));
    } else if (res?.error === 'requires_recent_login') {
      showToast(t('adminPassRequiresRecentLogin'), 'error');
    } else if (res?.error === 'wrong_password') {
      showToast(t('wrongPassword'), 'error');
    } else if (res?.error === 'min_length') {
      showToast(t('passwordMinLength'), 'error');
    } else {
      showToast(res?.error || 'Error', 'error');
    }
  };

  // Persist v3 separated location/description fields directly into Firebase for the active room
  const handleApplyCloudLocationMigration = async () => {
    if (!activeRoomCode) return;
    setMigratingCloud(true);
    try {
      const snap = await get(ref(db, `rooms/${activeRoomCode}/assets`));
      if (snap.exists()) {
        const rawVal = snap.val();
        const list = (Array.isArray(rawVal) ? rawVal : Object.values(rawVal)).filter(Boolean);
        const migrated = list.map(migrateAssetToV3);
        await set(ref(db, `rooms/${activeRoomCode}/assets`), toIdMap(migrated));
      }
      showToast(t('migrateLocationsDone'));
    } catch (err) {
      showToast(err.message, 'error');
    }
    setMigratingCloud(false);
  };

  const handleClose = () => {
    setPassword('');
    onClose();
  };

  const fmtDateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
    return d.toLocaleDateString(locale) + ' ' + d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  };

  const roleBadgeColor = (r) => (r === 'admin' ? '#f59e0b' : r === 'leader' ? '#3b82f6' : '#14b8a6');
  const roleLabel = (r) => (r === 'admin' ? t('roleAdmin') : r === 'leader' ? t('roleLeader') : t('roleMember'));

  const adminTabs = [
    { id: 'rooms', label: t('adminTabRooms'), icon: Database },
    { id: 'roles', label: t('adminTabRoles'), icon: KeyRound },
    { id: 'data', label: t('adminTabData'), icon: RotateCcw },
    { id: 'logs', label: t('adminTabLogs'), icon: Activity },
  ];

  return (
    <Modal open={open} onClose={handleClose} title={t('admin')} size="lg">
      <div className="space-y-4">
        {!isAdmin ? (
          <div className="space-y-4 max-w-md mx-auto py-2">
            <div className="bg-card-alt rounded-2xl p-5 border text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center mx-auto">
                <Shield size={24} className="text-amber-500" />
              </div>
              <p className="text-sm font-bold text-heading">{t('roleAdmin')}</p>
              <p className="text-xs text-muted leading-relaxed">{t('adminSignInDesc')}</p>
            </div>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
              placeholder={t('adminPassword')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <Btn className="w-full" onClick={handleUnlock} disabled={authLoading || !password.trim()}>
              {authLoading ? '...' : t('unlock')}
            </Btn>
          </div>
        ) : (
          <>
            {/* Admin Status Bar + Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-themed">
              <div className="flex items-center gap-2">
                <Badge color="#f59e0b">{t('roleAdmin')}</Badge>
                {activeRoomCode && (
                  <span className="text-xs font-mono-tech font-bold text-teal-500 px-2 py-0.5 rounded-lg bg-teal-500/10 border border-teal-500/25">
                    {activeRoomCode}
                  </span>
                )}
              </div>
              {onLockRole && (
                <button
                  type="button"
                  onClick={() => {
                    onLockRole();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-card-alt border text-xs font-bold text-amber-500 hover:bg-amber-500/15 transition-colors"
                >
                  <Lock size={12} />
                  {t('lockRoleBtn')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-surface-tinted p-1.5 rounded-2xl border">
              {adminTabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAdminTab(id)}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    adminTab === id
                      ? 'bg-card text-heading shadow-sm border border-amber-500/35'
                      : 'text-muted hover:text-heading border border-transparent'
                  }`}
                >
                  <Icon size={14} className={adminTab === id ? 'text-amber-500' : ''} />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            {/* TAB 1: ROOMS */}
            {adminTab === 'rooms' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-muted flex items-center gap-2">
                    <Database size={14} className="text-teal-500" />
                    {rooms.length} {rooms.length === 1 ? t('roomsCountSingle') : t('roomsCountPlural')}
                    {loadingRooms && <RefreshCw size={13} className="text-faint animate-spin" />}
                  </p>
                  {onCreateRoom && (
                    <button
                      type="button"
                      onClick={onCreateRoom}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-workshop-primary text-xs font-bold"
                    >
                      <Plus size={14} />
                      {t('createRoom')}
                    </button>
                  )}
                </div>

                {rooms.length === 0 && !loadingRooms ? (
                  <div className="bg-card-alt rounded-2xl p-6 border text-center">
                    <p className="text-sm text-faint">{t('noRoomsFound')}</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-1">
                    {rooms.map((room) => {
                      const isCurrent = activeRoomCode === room.code;
                      return (
                        <div
                          key={room.code}
                          className="bg-card-alt rounded-2xl p-3.5 border flex flex-wrap sm:flex-nowrap items-center gap-3"
                        >
                          <div className="flex-1 min-w-[140px]">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-extrabold text-heading font-mono-tech tracking-widest">
                                {room.code}
                              </p>
                              {isCurrent && <Badge color="#10b981">{t('activeRoomBadge')}</Badge>}
                            </div>
                            <p className="text-xs text-muted mt-1">
                              <span className="font-mono-tech font-bold text-heading">{room.assetCount}</span>{' '}
                              {t('itemsShown')} · {room.workshopCount} {t('workshops').toLowerCase()} ·{' '}
                              {room.teamCount} {t('teams').toLowerCase()}
                            </p>
                            <p className="text-[11px] text-faint mt-0.5">{fmtDateTime(room.createdAt)}</p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isCurrent && onJoinRoom && (
                              <button
                                type="button"
                                onClick={() => onJoinRoom(room.code)}
                                className="px-3 py-1.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-500 hover:bg-teal-500/25 text-xs font-bold flex items-center gap-1 transition-colors"
                              >
                                <LogIn size={13} />
                                {t('joinRoom')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDownloadRoomJson(room.code)}
                              title={t('downloadRoomBackup')}
                              className="p-2 rounded-xl bg-card border text-muted hover:text-heading transition-colors"
                            >
                              <Download size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelRoom(room.code)}
                              aria-label={t('delete')}
                              className="p-2 rounded-xl text-faint hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ROLES & PASSWORDS */}
            {adminTab === 'roles' && (
              <div className="space-y-4">
                {/* Set Team Leader Password */}
                <div className="bg-card-alt rounded-2xl p-4 border space-y-3">
                  <div className="flex items-center gap-2">
                    <Badge color="#3b82f6">{t('roleLeader')}</Badge>
                    <h3 className="text-sm font-bold text-heading">{t('setLeaderPassTitle')}</h3>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{t('setLeaderPassDesc')}</p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={newLeaderPass}
                      onChange={(e) => setNewLeaderPass(e.target.value)}
                      placeholder={t('newLeaderPassPlaceholder')}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <Btn onClick={handleSaveLeaderPass} disabled={roleBusy || newLeaderPass.trim().length < 6}>
                      {t('save')}
                    </Btn>
                  </div>
                </div>

                {/* Change Admin Password */}
                <div className="bg-card-alt rounded-2xl p-4 border space-y-3">
                  <div className="flex items-center gap-2">
                    <Badge color="#f59e0b">{t('roleAdmin')}</Badge>
                    <h3 className="text-sm font-bold text-heading">{t('changeAdminPassTitle')}</h3>
                  </div>
                  <input
                    type="password"
                    value={currentAdminPass}
                    onChange={(e) => setCurrentAdminPass(e.target.value)}
                    placeholder={t('currentAdminPassPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder={t('newAdminPassPlaceholder')}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <Btn variant="secondary" onClick={handleSaveAdminPass} disabled={roleBusy || newAdminPass.trim().length < 6}>
                      {t('save')}
                    </Btn>
                  </div>
                </div>

                {/* Team Member Room Checkout Permission */}
                <div className="bg-card-alt rounded-2xl p-4 border space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Badge color="#14b8a6">{t('roleMember')}</Badge>
                    <h3 className="text-sm font-bold text-heading">{t('memberPermissionsTitle')}</h3>
                  </div>
                  {!activeRoomCode ? (
                    <p className="text-xs text-faint">{t('noActiveRoomForTab')}</p>
                  ) : (
                    <label className="flex items-start gap-3 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={roomState?.settings?.allowMemberCheckout !== false}
                        onChange={(e) => onToggleMemberCheckout?.(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded"
                      />
                      <div>
                        <p className="text-sm font-semibold text-heading">{t('allowMemberCheckoutLabel')}</p>
                        <p className="text-xs text-muted mt-0.5">{t('allowMemberCheckoutHint')}</p>
                      </div>
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: DATA MIGRATION & TRASH */}
            {adminTab === 'data' && (
              <div className="space-y-4">
                {/* Bulk JSON Import */}
                {onTriggerImportJson && (
                  <div className="bg-card-alt rounded-2xl p-4 border flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-heading">{t('importData')}</p>
                      <p className="text-xs text-muted mt-0.5">
                        {activeRoomCode ? `${t('roomCode')}: ${activeRoomCode}` : t('localModeBadge')}
                      </p>
                    </div>
                    <Btn variant="secondary" onClick={onTriggerImportJson}>
                      <Upload size={15} />
                      {t('importData')}
                    </Btn>
                  </div>
                )}

                {/* Cloud Location / Description Separation Migration */}
                <div className="bg-card-alt rounded-2xl p-4 border space-y-2.5">
                  <div className="flex items-center gap-2">
                    <MapPin size={16} className="text-teal-500" />
                    <h3 className="text-sm font-bold text-heading">{t('migrateLocationsTitle')}</h3>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{t('migrateLocationsDesc')}</p>
                  {activeRoomCode ? (
                    <Btn variant="teal" onClick={handleApplyCloudLocationMigration} disabled={migratingCloud}>
                      <CheckCircle2 size={15} />
                      {migratingCloud ? '...' : `${t('migrateLocationsBtn')} (${activeRoomCode})`}
                    </Btn>
                  ) : (
                    <p className="text-xs text-faint">{t('noActiveRoomForTab')}</p>
                  )}
                </div>

                {/* Soft-Delete Trash */}
                <div className="bg-card-alt rounded-2xl p-4 border space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-heading">
                      {t('trashTitle')} ({roomState?.trash?.length || 0})
                    </h3>
                    {(roomState?.trash?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={onEmptyTrash}
                        className="text-xs font-bold text-rose-500 hover:underline"
                      >
                        {t('emptyTrashBtn')}
                      </button>
                    )}
                  </div>
                  {!activeRoomCode ? (
                    <p className="text-xs text-faint">{t('noActiveRoomForTab')}</p>
                  ) : (roomState?.trash?.length || 0) === 0 ? (
                    <p className="text-xs text-faint py-2">{t('trashEmpty')}</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {roomState.trash.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 bg-card rounded-xl p-2.5 border">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-heading truncate">{item.name}</p>
                            <p className="text-[11px] text-faint">
                              {item.location ? `${item.location} · ` : ''}
                              {fmtDateTime(item.deletedAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRestoreTrashItem?.(item)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs font-bold shrink-0"
                          >
                            {t('restoreBtn')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: ACTIVITY / AUDIT LOGS */}
            {adminTab === 'logs' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                    {t('logsTitle')} ({roomState?.logs?.length || 0})
                  </h3>
                  {(roomState?.logs?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={onClearLogs}
                      className="text-xs font-bold text-rose-500 hover:underline"
                    >
                      {t('clearLogsBtn')}
                    </button>
                  )}
                </div>

                {!activeRoomCode ? (
                  <p className="text-xs text-faint bg-card-alt rounded-2xl p-4 border">{t('noActiveRoomForTab')}</p>
                ) : (roomState?.logs?.length || 0) === 0 ? (
                  <p className="text-xs text-faint bg-card-alt rounded-2xl p-6 border text-center">{t('logsEmpty')}</p>
                ) : (
                  <div className="space-y-1.5 max-h-[46vh] overflow-y-auto pr-1">
                    {roomState.logs.map((entry) => (
                      <div key={entry.id} className="bg-card-alt rounded-xl p-3 border flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge color={roleBadgeColor(entry.role)}>{roleLabel(entry.role)}</Badge>
                            <span className="text-xs font-bold text-heading">{entry.action}</span>
                            {entry.target && (
                              <span className="text-xs text-amber-500 font-semibold truncate">· {entry.target}</span>
                            )}
                          </div>
                          {entry.detail && <p className="text-xs text-muted mt-1">{entry.detail}</p>}
                        </div>
                        <span className="text-[10px] font-mono-tech text-faint shrink-0">
                          {fmtDateTime(entry.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmDelRoom}
        onClose={() => setConfirmDelRoom(null)}
        onConfirm={() => handleDeleteRoom(confirmDelRoom)}
        message={t('deleteRoomConfirm').replace('{code}', confirmDelRoom || '')}
        t={t}
      />
    </Modal>
  );
};

export default AdminPanel;
