import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { db, auth, getProvisionerAuth } from './firebase';
import { ref, set, update, onValue, off, get } from '@firebase/database';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updatePassword,
  signOut,
  onAuthStateChanged,
} from '@firebase/auth';
import {
  LS,
  genId,
  ROLE_EMAILS,
  getRoleFromEmail,
  computeRolePermissions,
  sanitizeRemoteCollection,
  toIdMap,
  computeCollectionDiff,
} from './helpers';

const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
// Low-privilege service credential used transparently when a Team Member joins by Room Code without typing a password
const MEMBER_SERVICE_PASS = 'Wm_Member_Svc_2026!x9';

const EMPTY_ROOM_STATE = {
  workshops: [],
  activeWorkshopId: null,
  assets: [],
  categories: [],
  teams: [],
  checkouts: [],
  trash: [],
  logs: [],
  settings: { allowMemberCheckout: true },
  loaded: false,
};

const generateRoomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  }
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
};

const useFirebaseSync = ({ onRoomMissing }) => {
  const [roomCode, setRoomCode] = useState(() => {
    const saved = LS.get('workshop_room_code', null);
    return typeof saved === 'string' && ROOM_CODE_RE.test(saved) ? saved : null;
  });
  const [roomState, setRoomState] = useState(EMPTY_ROOM_STATE);

  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [fbConnected, setFbConnected] = useState(true);
  const [syncStatus, setSyncStatus] = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'auth_required'
  const [role, setRole] = useState(null); // null | 'member' | 'leader' | 'admin'
  const [authReady, setAuthReady] = useState(false);

  const initialLoadDone = useRef(false);
  const remoteStateRef = useRef({});
  const pendingPatchesRef = useRef({});
  const flushTimersRef = useRef({});
  const onRoomMissingRef = useRef(onRoomMissing);
  onRoomMissingRef.current = onRoomMissing;

  // Browser online/offline events
  useEffect(() => {
    const onOn = () => setBrowserOnline(true);
    const onOff = () => setBrowserOnline(false);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    return () => {
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
    };
  }, []);

  // Track Firebase Auth user & map to 3 roles ('member' | 'leader' | 'admin')
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setRole(user ? getRoleFromEmail(user.email) : null);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Ensure a low-privilege Team Member session exists when entering a room without a password
  const ensureMemberSession = useCallback(async () => {
    if (auth.currentUser) return true;
    try {
      await signInWithEmailAndPassword(auth, ROLE_EMAILS.member, MEMBER_SERVICE_PASS);
      return true;
    } catch (err) {
      if (
        err?.code === 'auth/user-not-found' ||
        err?.code === 'auth/invalid-credential' ||
        err?.code === 'auth/invalid-login-credentials'
      ) {
        try {
          await createUserWithEmailAndPassword(auth, ROLE_EMAILS.member, MEMBER_SERVICE_PASS);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }, []);

  // Auto-establish member session if user reloaded with an active roomCode but no auth token
  useEffect(() => {
    if (roomCode && authReady && !role) {
      ensureMemberSession();
    }
  }, [roomCode, authReady, role, ensureMemberSession]);

  // Track real Firebase RTDB WebSocket connection when syncing
  useEffect(() => {
    if (!roomCode) {
      setFbConnected(true);
      return;
    }
    let everConnected = false;
    const connRef = ref(db, '.info/connected');
    const graceTimer = setTimeout(() => {
      if (!everConnected) setFbConnected(false);
    }, 4500);

    onValue(connRef, (snap) => {
      const connected = snap.val() === true;
      if (connected) {
        everConnected = true;
        clearTimeout(graceTimer);
        setFbConnected(true);
      } else if (everConnected) {
        setFbConnected(false);
      }
    });

    return () => {
      clearTimeout(graceTimer);
      off(connRef);
    };
  }, [roomCode]);

  const isOnline = browserOnline && fbConnected;

  // Schedule a lossless debounced write (accumulates per-ID patches across rapid edits)
  const scheduleWrite = useCallback((code, path, diff) => {
    if (!code || diff.mode === 'noop') return;
    const dbRef = ref(db, `rooms/${code}/${path}`);

    if (diff.mode === 'set') {
      clearTimeout(flushTimersRef.current[path]);
      delete pendingPatchesRef.current[path];
      flushTimersRef.current[path] = setTimeout(() => {
        set(dbRef, Object.keys(diff.payload).length > 0 ? diff.payload : null).catch((err) => {
          console.error(`Sync set error on ${path}:`, err);
        });
      }, 220);
      return;
    }

    pendingPatchesRef.current[path] = {
      ...(pendingPatchesRef.current[path] || {}),
      ...diff.payload,
    };
    clearTimeout(flushTimersRef.current[path]);
    flushTimersRef.current[path] = setTimeout(() => {
      const patchToFlush = pendingPatchesRef.current[path];
      delete pendingPatchesRef.current[path];
      if (!patchToFlush || Object.keys(patchToFlush).length === 0) return;
      update(dbRef, patchToFlush).catch((err) => {
        console.error(`Sync update error on ${path}:`, err);
      });
    }, 220);
  }, []);

  // Leave room: wipes ALL room data from memory & disk and resets computer back to isolated Local State
  const leaveRoom = useCallback(async (keepAdminAuth = false) => {
    Object.values(flushTimersRef.current).forEach(clearTimeout);
    flushTimersRef.current = {};
    pendingPatchesRef.current = {};
    remoteStateRef.current = {};
    initialLoadDone.current = false;

    setRoomCode(null);
    setRoomState(EMPTY_ROOM_STATE);
    LS.remove('workshop_room_code');
    setSyncStatus('disconnected');

    if (!keepAdminAuth) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut errors
      }
    }
  }, []);

  // Attach Firebase listeners directly into isolated `roomState`
  useEffect(() => {
    if (!roomCode) {
      setSyncStatus('disconnected');
      initialLoadDone.current = false;
      setRoomState(EMPTY_ROOM_STATE);
      return;
    }

    if (!authReady || !role) {
      setSyncStatus('connecting');
      return;
    }

    let cancelled = false;
    setSyncStatus('connecting');
    initialLoadDone.current = false;
    remoteStateRef.current = {};

    const collections = ['workshops', 'assets', 'categories', 'teams', 'checkouts', 'trash', 'logs'];
    const unsubscribers = [];

    const metaRef = ref(db, `rooms/${roomCode}/createdAt`);
    const settingsRef = ref(db, `rooms/${roomCode}/settings`);
    let roomVerified = false;

    const attachCollectionListeners = () => {
      let loadedCount = 0;
      const totalPaths = collections.length;

      // Listen to room-level settings (e.g. allowMemberCheckout)
      onValue(settingsRef, (snap) => {
        if (cancelled) return;
        const val = snap.val();
        setRoomState((prev) => ({
          ...prev,
          settings: {
            allowMemberCheckout: val?.allowMemberCheckout !== false,
          },
        }));
      });
      unsubscribers.push(() => off(settingsRef));

      collections.forEach((path) => {
        const dbRef = ref(db, `rooms/${roomCode}/${path}`);
        let firstLoad = true;

        onValue(
          dbRef,
          (snapshot) => {
            if (cancelled) return;
            const { items, isKeyedById, mapById } = sanitizeRemoteCollection(snapshot.val(), path);
            const json = JSON.stringify(mapById);
            remoteStateRef.current[path] = { mapById, isKeyedById, json };

            setRoomState((prev) => {
              const prevJson = JSON.stringify(toIdMap(prev[path] || []));
              const nextSlice = prevJson === json ? prev[path] : items;
              let nextActiveWs = prev.activeWorkshopId;
              if (path === 'workshops' && items.length > 0 && !items.some((w) => w.id === nextActiveWs)) {
                nextActiveWs = items[0].id;
              }
              const nextLoaded = prev.loaded || loadedCount + (firstLoad ? 1 : 0) >= totalPaths;
              return {
                ...prev,
                [path]: nextSlice,
                activeWorkshopId: nextActiveWs,
                loaded: nextLoaded,
              };
            });

            if (firstLoad) {
              firstLoad = false;
              loadedCount++;
              if (loadedCount >= totalPaths) {
                initialLoadDone.current = true;
              }
            }
            setSyncStatus('connected');
          },
          (error) => {
            if (cancelled) return;
            console.error(`Sync error on ${path}:`, error);
            if (error?.code === 'PERMISSION_DENIED') {
              setSyncStatus('auth_required');
            } else {
              setSyncStatus('disconnected');
            }
          }
        );

        unsubscribers.push(() => off(dbRef));
      });
    };

    onValue(
      metaRef,
      (snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          get(ref(db, `rooms/${roomCode}`))
            .then((roomSnap) => {
              if (cancelled) return;
              if (!roomSnap.exists()) {
                leaveRoom(role === 'admin');
                onRoomMissingRef.current?.();
              } else if (!roomVerified) {
                roomVerified = true;
                attachCollectionListeners();
              }
            })
            .catch(() => {});
          return;
        }
        if (!roomVerified) {
          roomVerified = true;
          attachCollectionListeners();
        }
      },
      (error) => {
        if (cancelled) return;
        if (error?.code === 'PERMISSION_DENIED') {
          setSyncStatus('auth_required');
        } else {
          setSyncStatus('disconnected');
        }
      }
    );
    unsubscribers.push(() => off(metaRef));

    return () => {
      cancelled = true;
      unsubscribers.forEach((unsub) => unsub());
      Object.values(flushTimersRef.current).forEach(clearTimeout);
      flushTimersRef.current = {};
      pendingPatchesRef.current = {};
      initialLoadDone.current = false;
    };
  }, [roomCode, authReady, role, leaveRoom]);

  const permissions = useMemo(
    () =>
      computeRolePermissions({
        role,
        syncEnabled: !!roomCode,
        isOnline,
        roomSettings: roomState.settings,
      }),
    [role, roomCode, isOnline, roomState.settings]
  );

  // Push roomState mutations to Firebase ONLY if current role has permission for that collection
  const canWritePath = useCallback(
    (path) => {
      if (!roomCode || !role || !isOnline || !initialLoadDone.current) return false;
      if (role === 'admin') return true;
      if (role === 'leader') {
        return ['assets', 'categories', 'teams', 'checkouts', 'trash', 'logs'].includes(path);
      }
      if (role === 'member') {
        if (path === 'logs') return true;
        if (path === 'checkouts') return roomState.settings?.allowMemberCheckout !== false;
        return false;
      }
      return false;
    },
    [roomCode, role, isOnline, roomState.settings]
  );

  const pushRoomCollection = useCallback(
    (path, items) => {
      if (!canWritePath(path)) return;
      const remote = remoteStateRef.current[path] || { mapById: {}, isKeyedById: true };
      const diff = computeCollectionDiff(remote.mapById, items, remote.isKeyedById);
      if (diff.mode === 'noop') return;

      remoteStateRef.current[path] = {
        mapById: diff.nextMap,
        isKeyedById: true,
        json: JSON.stringify(diff.nextMap),
      };
      scheduleWrite(roomCode, path, diff);
    },
    [roomCode, canWritePath, scheduleWrite]
  );

  useEffect(() => { pushRoomCollection('workshops', roomState.workshops); }, [roomState.workshops, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('assets', roomState.assets); }, [roomState.assets, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('categories', roomState.categories); }, [roomState.categories, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('teams', roomState.teams); }, [roomState.teams, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('checkouts', roomState.checkouts); }, [roomState.checkouts, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('trash', roomState.trash); }, [roomState.trash, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('logs', roomState.logs); }, [roomState.logs, pushRoomCollection]);

  // Keep lightweight `/roomMeta/<CODE>` summary updated when Admin or Leader modifies counts
  useEffect(() => {
    if (!roomCode || !initialLoadDone.current || (role !== 'admin' && role !== 'leader')) return;
    const timer = setTimeout(() => {
      update(ref(db, `roomMeta/${roomCode}`), {
        updatedAt: new Date().toISOString(),
        workshopCount: roomState.workshops.length,
        teamCount: roomState.teams.length,
        assetCount: roomState.assets.length,
        activeCheckoutCount: roomState.checkouts.filter((c) => !c.returnedDate).length,
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [
    roomCode,
    role,
    roomState.workshops.length,
    roomState.teams.length,
    roomState.assets.length,
    roomState.checkouts,
  ]);

  // Room state setters exposed to App when syncEnabled === true
  const makeRoomSetter = useCallback(
    (key) => (updater) => {
      setRoomState((prev) => {
        const nextVal = typeof updater === 'function' ? updater(prev[key]) : updater;
        return { ...prev, [key]: nextVal };
      });
    },
    []
  );

  const setRoomWorkshops = useMemo(() => makeRoomSetter('workshops'), [makeRoomSetter]);
  const setRoomActiveWorkshopId = useMemo(() => makeRoomSetter('activeWorkshopId'), [makeRoomSetter]);
  const setRoomAssets = useMemo(() => makeRoomSetter('assets'), [makeRoomSetter]);
  const setRoomCategories = useMemo(() => makeRoomSetter('categories'), [makeRoomSetter]);
  const setRoomTeams = useMemo(() => makeRoomSetter('teams'), [makeRoomSetter]);
  const setRoomCheckouts = useMemo(() => makeRoomSetter('checkouts'), [makeRoomSetter]);
  const setRoomTrash = useMemo(() => makeRoomSetter('trash'), [makeRoomSetter]);

  // Append an audit log entry inside the active room (capped at latest 80 entries)
  const logRoomActivity = useCallback(
    (action, target = '', detail = '') => {
      if (!roomCode || !role) return;
      const entry = {
        id: genId(),
        action: String(action).slice(0, 60),
        role,
        target: String(target || '').slice(0, 140),
        detail: String(detail || '').slice(0, 200),
        timestamp: new Date().toISOString(),
      };
      setRoomState((prev) => {
        const trimmed = [entry, ...(prev.logs || [])].slice(0, 80);
        return { ...prev, logs: trimmed };
      });
    },
    [roomCode, role]
  );

  // Authenticate as Team Leader ('leader') or Admin ('admin') using their respective password
  const signInAsRole = useCallback(async (targetRole, password) => {
    const email = targetRole === 'admin' ? ROLE_EMAILS.admin : ROLE_EMAILS.leader;
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return { success: true, role: targetRole };
    } catch {
      return { success: false };
    }
  }, []);

  // Drop elevated Leader/Admin privileges on a shared workshop computer
  const lockRole = useCallback(async () => {
    try {
      await signOut(auth);
      if (roomCode) {
        await ensureMemberSession();
      }
    } catch {
      // Ignore
    }
  }, [roomCode, ensureMemberSession]);

  // Admin operation: Set or rotate the Team Leader Password directly from Site Admin Panel
  const setLeaderPassword = useCallback(async (newPassword) => {
    if (auth.currentUser?.email !== ROLE_EMAILS.admin) {
      return { success: false, error: 'Admin privileges required' };
    }
    const cleanPass = String(newPassword || '').trim();
    if (cleanPass.length < 6) {
      return { success: false, error: 'min_length' };
    }

    const provAuth = getProvisionerAuth();
    try {
      // Check if leader account already exists via stored adminSecrets
      const secSnap = await get(ref(db, 'adminSecrets/leaderPass'));
      if (secSnap.exists() && secSnap.val()) {
        const cred = await signInWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, secSnap.val());
        await updatePassword(cred.user, cleanPass);
        await signOut(provAuth);
      } else {
        try {
          const cred = await createUserWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, cleanPass);
          if (cred.user) await signOut(provAuth);
        } catch (createErr) {
          if (createErr?.code === 'auth/email-already-in-use') {
            // Try signing in with the new password in case it matches existing
            const cred = await signInWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, cleanPass);
            if (cred.user) await signOut(provAuth);
          } else {
            throw createErr;
          }
        }
      }

      await set(ref(db, 'adminSecrets/leaderPass'), cleanPass);
      await set(ref(db, 'config/leaderEnabled'), true);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }, []);

  // Admin operation: Rotate Admin Password
  const changeAdminPassword = useCallback(async (newPassword) => {
    if (!auth.currentUser || auth.currentUser.email !== ROLE_EMAILS.admin) {
      return { success: false, error: 'Admin privileges required' };
    }
    const cleanPass = String(newPassword || '').trim();
    if (cleanPass.length < 6) {
      return { success: false, error: 'min_length' };
    }
    try {
      await updatePassword(auth.currentUser, cleanPass);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }, []);

  // Admin operation: Toggle whether Team Members can check out / return items in active room
  const updateRoomMemberCheckoutSetting = useCallback(
    async (allowMemberCheckout) => {
      if (!roomCode || role !== 'admin') return false;
      try {
        await update(ref(db, `rooms/${roomCode}/settings`), { allowMemberCheckout: !!allowMemberCheckout });
        logRoomActivity('settings_updated', 'allowMemberCheckout', String(!!allowMemberCheckout));
        return true;
      } catch {
        return false;
      }
    },
    [roomCode, role, logRoomActivity]
  );

  // Create a new room (Admin only) seeded from current seedPayload
  const createRoom = useCallback(async (seedPayload) => {
    if (auth.currentUser?.email !== ROLE_EMAILS.admin) {
      return { success: false, error: 'admin_required' };
    }
    try {
      let code = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateRoomCode();
        const snap = await get(ref(db, `rooms/${candidate}/createdAt`));
        if (!snap.exists()) {
          code = candidate;
          break;
        }
      }
      if (!code) return { success: false, error: 'Could not allocate room code' };

      const nowIso = new Date().toISOString();
      const ws = seedPayload?.workshops || [];
      const as = seedPayload?.assets || [];
      const cats = seedPayload?.categories || [];
      const tms = seedPayload?.teams || [];
      const cos = seedPayload?.checkouts || [];

      await set(ref(db, `rooms/${code}`), {
        workshops: toIdMap(ws),
        assets: toIdMap(as),
        categories: toIdMap(cats),
        teams: toIdMap(tms),
        checkouts: toIdMap(cos),
        settings: { allowMemberCheckout: true },
        createdAt: nowIso,
      });
      await set(ref(db, `roomMeta/${code}`), {
        createdAt: nowIso,
        updatedAt: nowIso,
        workshopCount: ws.length,
        teamCount: tms.length,
        assetCount: as.length,
        activeCheckoutCount: cos.filter((c) => !c.returnedDate).length,
      });

      setRoomState({
        ...EMPTY_ROOM_STATE,
        loaded: false,
      });
      setRoomCode(code);
      LS.set('workshop_room_code', code);
      return { success: true, code };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }, []);

  // Join an existing room (works as Team Member with ZERO password, or preserves Leader/Admin role if already signed in!)
  const joinRoom = useCallback(
    async (code) => {
      const upperCode = String(code || '').toUpperCase().trim();
      if (!ROOM_CODE_RE.test(upperCode)) {
        return { success: false, error: 'not_found' };
      }

      const authed = await ensureMemberSession();
      if (!authed) {
        return { success: false, error: 'auth_failed' };
      }

      try {
        // Lightweight existence probe (~30 bytes) instead of downloading full room twice on mobile
        const createdSnap = await get(ref(db, `rooms/${upperCode}/createdAt`));
        if (!createdSnap.exists()) {
          const wsSnap = await get(ref(db, `rooms/${upperCode}/workshops`));
          if (!wsSnap.exists()) {
            return { success: false, error: 'not_found' };
          }
        }
        setRoomState(EMPTY_ROOM_STATE);
        setRoomCode(upperCode);
        LS.set('workshop_room_code', upperCode);
        return { success: true, code: upperCode };
      } catch (err) {
        return { success: false, error: err.message };
      }
    },
    [ensureMemberSession]
  );

  return {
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
    isOnline,
    syncStatus,
    syncEnabled: !!roomCode,
    role,
    permissions,
    authReady,
    createRoom,
    joinRoom,
    leaveRoom,
    signInAsRole,
    lockRole,
    setLeaderPassword,
    changeAdminPassword,
    updateRoomMemberCheckoutSetting,
  };
};

export default useFirebaseSync;
