import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { db, auth, getProvisionerAuth } from './firebase';
import {
  ref, set, update, remove, onValue, off, get, query, orderByChild, limitToLast, serverTimestamp,
} from '@firebase/database';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  signOut,
  onAuthStateChanged,
} from '@firebase/auth';
import {
  LS,
  genId,
  ROLE_EMAILS,
  getRoleFromUser,
  computeRolePermissions,
  sanitizeRemoteCollection,
  toIdMap,
  computeCollectionDiff,
  remapPatchKeys,
  isCheckoutOversubscribed,
} from './helpers';

const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const DEVICE_MEMBER_CRED_KEY = 'workshop_device_member_cred';

const generateRandomHex = (byteLen = 16) => {
  const bytes = new Uint8Array(byteLen);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let out = '';
  for (let i = 0; i < byteLen * 2; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
};

const createEphemeralDeviceCredential = () => {
  const cred = {
    email: `m_${generateRandomHex(10)}@member.workshop.local`,
    secret: `Wm_${generateRandomHex(16)}!9A`,
  };
  LS.set(DEVICE_MEMBER_CRED_KEY, cred);
  return cred;
};

const waitForAuthInit = () => {
  if (typeof auth.authStateReady === 'function') {
    return auth.authStateReady();
  }
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, () => {
      unsub();
      resolve();
    });
  });
};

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

const useFirebaseSync = ({ onRoomMissing, onWriteError }) => {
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
  const remoteArraysRef = useRef(new WeakSet()); // arrays that came from the server and must never be echoed back
  const pendingPatchesRef = useRef({});
  const pendingFullSetRef = useRef({});
  const flushTimersRef = useRef({});
  const memberAuthInFlightRef = useRef(null);
  const onRoomMissingRef = useRef(onRoomMissing);
  const onWriteErrorRef = useRef(onWriteError);
  onRoomMissingRef.current = onRoomMissing;
  onWriteErrorRef.current = onWriteError;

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
      setRole(getRoleFromUser(user));
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Ensure an isolated per-device Team Member session exists without any shared hardcoded password
  const ensureMemberSession = useCallback(async () => {
    await waitForAuthInit();
    if (auth.currentUser) return true;
    if (memberAuthInFlightRef.current) return memberAuthInFlightRef.current;

    const run = (async () => {
      // 1. Prefer native Firebase Anonymous Auth (unique UID per browser, zero credentials)
      try {
        await signInAnonymously(auth);
        return true;
      } catch (anonErr) {
        const code = anonErr?.code || '';
        if (code !== 'auth/operation-not-allowed' && code !== 'auth/admin-restricted-operation') {
          return false;
        }
      }

      // 2. Fallback if Anonymous Auth provider isn't enabled in Firebase Console: unique random per-device credential
      let cred = LS.get(DEVICE_MEMBER_CRED_KEY, null);
      if (!cred?.email || !cred?.secret) {
        cred = createEphemeralDeviceCredential();
        try {
          await createUserWithEmailAndPassword(auth, cred.email, cred.secret);
          return true;
        } catch {
          return false;
        }
      }

      try {
        await signInWithEmailAndPassword(auth, cred.email, cred.secret);
        return true;
      } catch (err) {
        if (
          err?.code === 'auth/user-not-found' ||
          err?.code === 'auth/invalid-credential' ||
          err?.code === 'auth/invalid-login-credentials'
        ) {
          const fresh = createEphemeralDeviceCredential();
          try {
            await createUserWithEmailAndPassword(auth, fresh.email, fresh.secret);
            return true;
          } catch {
            return false;
          }
        }
        return false;
      }
    })();

    memberAuthInFlightRef.current = run.finally(() => {
      memberAuthInFlightRef.current = null;
    });
    return memberAuthInFlightRef.current;
  }, []);

  // Auto-establish & retry member session if in a room with no auth token (e.g. reload or after network drop during lockRole)
  useEffect(() => {
    if (!roomCode || !authReady || role || !browserOnline) return;
    let cancelled = false;
    let retryTimer = null;

    const attempt = async () => {
      const ok = await ensureMemberSession();
      if (!cancelled && !ok && !auth.currentUser) {
        retryTimer = setTimeout(attempt, 3000);
      }
    };
    attempt();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [roomCode, authReady, role, browserOnline, fbConnected, ensureMemberSession]);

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

  // Authoritative rollback when Firebase rejects a write (e.g. validation rule or permission error)
  const rollbackRejectedWrite = useCallback(async (code, path, err) => {
    console.error(`Sync write rejected on ${path}:`, err);
    onWriteErrorRef.current?.(path, err);
    try {
      const snap = await get(ref(db, `rooms/${code}/${path}`));
      const { items, isKeyedById, mapById, keyById } = sanitizeRemoteCollection(snap.val(), path);
      remoteStateRef.current[path] = { mapById, isKeyedById, keyById, json: JSON.stringify(mapById) };
      remoteArraysRef.current.add(items);
      setRoomState((prev) => ({ ...prev, [path]: items }));
    } catch {
      // Listener will reconcile on next reconnect
    }
  }, []);

  // Schedule a lossless debounced write (preserves pending legacy array-to-map upgrades across rapid <220ms edits)
  const scheduleWrite = useCallback(
    (code, path, diff) => {
      if (!code || diff.mode === 'noop') return;
      const dbRef = ref(db, `rooms/${code}/${path}`);

      if (diff.mode === 'set' || pendingFullSetRef.current[path]) {
        const baseMap =
          diff.mode === 'set'
            ? { ...diff.payload }
            : { ...pendingFullSetRef.current[path] };
        if (diff.mode === 'update') {
          for (const [id, val] of Object.entries(diff.payload)) {
            if (val === null) delete baseMap[id];
            else baseMap[id] = val;
          }
        }
        pendingFullSetRef.current[path] = baseMap;
        delete pendingPatchesRef.current[path];
        clearTimeout(flushTimersRef.current[path]);

        flushTimersRef.current[path] = setTimeout(() => {
          const fullMap = pendingFullSetRef.current[path];
          delete pendingFullSetRef.current[path];
          set(dbRef, fullMap && Object.keys(fullMap).length > 0 ? fullMap : null).catch((err) => {
            rollbackRejectedWrite(code, path, err);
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
          rollbackRejectedWrite(code, path, err);
        });
      }, 220);
    },
    [rollbackRejectedWrite]
  );

  // Leave room: wipes ALL room data from memory & disk and resets computer back to isolated Local State
  const leaveRoom = useCallback(async (keepAdminAuth = false) => {
    Object.values(flushTimersRef.current).forEach(clearTimeout);
    flushTimersRef.current = {};
    pendingPatchesRef.current = {};
    pendingFullSetRef.current = {};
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

    // Members never see the trash or the activity log, so don't download them on their phones
    const collections = ['workshops', 'assets', 'categories', 'teams', 'checkouts'];
    if (role === 'member') {
      setRoomState((prev) => ({ ...prev, trash: [], logs: [] }));
    } else {
      collections.push('trash', 'logs');
    }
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
        const pathRef = ref(db, `rooms/${roomCode}/${path}`);
        const dbRef = path === 'logs' ? query(pathRef, orderByChild('timestamp'), limitToLast(100)) : pathRef;
        let firstLoad = true;

        onValue(
          dbRef,
          (snapshot) => {
            if (cancelled) return;
            const { items, isKeyedById, mapById, keyById } = sanitizeRemoteCollection(snapshot.val(), path);
            const json = JSON.stringify(mapById);
            remoteStateRef.current[path] = { mapById, isKeyedById, keyById, json };
            remoteArraysRef.current.add(items);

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
      pendingFullSetRef.current = {};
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
      if (!canWritePath(path) || remoteArraysRef.current.has(items)) return;
      const remote = remoteStateRef.current[path] || { mapById: {}, isKeyedById: true };

      if (role === 'member' && !remote.isKeyedById) {
        const memberDiff = computeCollectionDiff(remote.mapById, items, true);
        if (memberDiff.mode === 'noop') return;
        remoteStateRef.current[path] = {
          ...remote,
          mapById: memberDiff.nextMap,
          json: JSON.stringify(memberDiff.nextMap),
        };
        scheduleWrite(roomCode, path, {
          ...memberDiff,
          payload: remapPatchKeys(memberDiff.payload, remote.keyById),
        });
        return;
      }

      const diff = computeCollectionDiff(remote.mapById, items, remote.isKeyedById);
      if (diff.mode === 'noop') return;

      remoteStateRef.current[path] = {
        mapById: diff.nextMap,
        isKeyedById: true,
        json: JSON.stringify(diff.nextMap),
      };
      scheduleWrite(roomCode, path, diff);
    },
    [roomCode, role, canWritePath, scheduleWrite]
  );

  useEffect(() => { pushRoomCollection('workshops', roomState.workshops); }, [roomState.workshops, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('assets', roomState.assets); }, [roomState.assets, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('categories', roomState.categories); }, [roomState.categories, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('teams', roomState.teams); }, [roomState.teams, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('checkouts', roomState.checkouts); }, [roomState.checkouts, pushRoomCollection]);
  useEffect(() => { pushRoomCollection('trash', roomState.trash); }, [roomState.trash, pushRoomCollection]);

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

  // Append-only audit log entry inside the active room (safe for non-admin append-only RTDB rules)
  const logRoomActivity = useCallback(
    (action, target = '', detail = '') => {
      if (!roomCode || !role || !isOnline) return;
      const entry = {
        id: genId(),
        action: String(action).slice(0, 60),
        role,
        target: String(target || '').slice(0, 140),
        detail: String(detail || '').slice(0, 200),
        timestamp: new Date().toISOString(),
      };
      setRoomState((prev) => ({
        ...prev,
        logs: [entry, ...(prev.logs || [])].slice(0, 100),
      }));
      set(ref(db, `rooms/${roomCode}/logs/${entry.id}`), entry).catch((err) => {
        console.error('Audit log append failed:', err);
      });
    },
    [roomCode, role, isOnline]
  );

  // Creates one checkout and confirms it against the server, so two people can't both take the last unit.
  // The server timestamp decides the order; whoever was second gets their record withdrawn again.
  const createRoomCheckout = useCallback(
    async (checkout, totalQuantity) => {
      if (!roomCode || !canWritePath('checkouts') || !auth.currentUser) return { success: false, error: 'rejected' };
      const itemRef = ref(db, `rooms/${roomCode}/checkouts/${checkout.id}`);
      try {
        await set(itemRef, { ...checkout, createdBy: auth.currentUser.uid, createdTs: serverTimestamp() });
      } catch (err) {
        console.error('Checkout rejected:', err);
        return { success: false, error: 'rejected' };
      }
      try {
        const snap = await get(ref(db, `rooms/${roomCode}/checkouts`));
        const { items, mapById } = sanitizeRemoteCollection(snap.val(), 'checkouts');
        const saved = mapById[checkout.id];
        if (saved && isCheckoutOversubscribed(saved, items, totalQuantity)) {
          await remove(itemRef);
          return { success: false, error: 'taken' };
        }
      } catch (err) {
        console.error('Checkout stock re-check failed:', err);
      }
      return { success: true };
    },
    [roomCode, canWritePath]
  );

  // Admin-only: Clear all room activity logs
  const clearRoomLogs = useCallback(async () => {
    if (!roomCode || role !== 'admin') return false;
    try {
      await set(ref(db, `rooms/${roomCode}/logs`), null);
      remoteStateRef.current.logs = { mapById: {}, isKeyedById: true, json: '{}' };
      setRoomState((prev) => ({ ...prev, logs: [] }));
      return true;
    } catch (err) {
      onWriteErrorRef.current?.('logs', err);
      return false;
    }
  }, [roomCode, role]);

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

  // Admin operation: Set or rotate the Team Leader Password directly from Site Admin Panel (with live auth verification)
  const setLeaderPassword = useCallback(async (newPassword, currentLeaderPass = '') => {
    if (auth.currentUser?.email !== ROLE_EMAILS.admin) {
      return { success: false, error: 'admin_required' };
    }
    const cleanPass = String(newPassword || '').trim();
    const cleanPrev = String(currentLeaderPass || '').trim();
    if (cleanPass.length < 6) {
      return { success: false, error: 'min_length' };
    }

    const provAuth = getProvisionerAuth();
    let storedPass = null;
    try {
      const secSnap = await get(ref(db, 'adminSecrets/leaderPass'));
      if (secSnap.exists() && secSnap.val()) {
        storedPass = String(secSnap.val());
      }
    } catch {
      // /adminSecrets may not be readable yet if updated database.rules.json hasn't been pasted into Firebase Console
    }

    const prevToTry = cleanPrev || storedPass;

    try {
      let updated = false;
      if (prevToTry) {
        try {
          const cred = await signInWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, prevToTry);
          await updatePassword(cred.user, cleanPass);
          await signOut(provAuth);
          updated = true;
        } catch {
          if (cleanPrev) {
            return { success: false, error: 'wrong_password' };
          }
        }
      }

      if (!updated) {
        try {
          const cred = await createUserWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, cleanPass);
          if (cred.user) await signOut(provAuth);
        } catch (createErr) {
          if (createErr?.code === 'auth/email-already-in-use') {
            try {
              const cred = await signInWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, cleanPass);
              if (cred.user) await signOut(provAuth);
            } catch {
              return { success: false, error: 'leader_current_pass_needed' };
            }
          } else if (
            createErr?.code === 'auth/operation-not-allowed' ||
            createErr?.code === 'auth/admin-restricted-operation'
          ) {
            return { success: false, error: 'signup_disabled' };
          } else {
            return { success: false, error: createErr?.message || 'unknown' };
          }
        }
      }

      // Verify round-trip login on Firebase Auth servers so success is 100% guaranteed
      const verifyCred = await signInWithEmailAndPassword(provAuth, ROLE_EMAILS.leader, cleanPass);
      if (verifyCred.user) await signOut(provAuth);

      let rulesSynced = true;
      try {
        await set(ref(db, 'adminSecrets/leaderPass'), cleanPass);
        await set(ref(db, 'config/leaderEnabled'), true);
      } catch {
        rulesSynced = false;
      }

      return { success: true, verified: true, rulesSynced };
    } catch (err) {
      return { success: false, error: err?.message || 'unknown' };
    }
  }, []);

  // Admin operation: Rotate Admin Password (requires & re-verifies current password upfront)
  const changeAdminPassword = useCallback(async (newPassword, currentPassword = '') => {
    if (!auth.currentUser || auth.currentUser.email !== ROLE_EMAILS.admin) {
      return { success: false, error: 'admin_required' };
    }
    const cleanPass = String(newPassword || '').trim();
    const cleanCurrent = String(currentPassword || '').trim();
    if (!cleanCurrent) {
      return { success: false, error: 'current_pass_required' };
    }
    if (cleanPass.length < 6) {
      return { success: false, error: 'min_length' };
    }
    try {
      const credential = EmailAuthProvider.credential(ROLE_EMAILS.admin, cleanCurrent);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, cleanPass);
      return { success: true, verified: true };
    } catch (err) {
      if (err?.code === 'auth/requires-recent-login') {
        return { success: false, error: 'requires_recent_login' };
      }
      if (
        err?.code === 'auth/wrong-password' ||
        err?.code === 'auth/invalid-credential' ||
        err?.code === 'auth/invalid-login-credentials'
      ) {
        return { success: false, error: 'wrong_password' };
      }
      return { success: false, error: err?.message || 'unknown' };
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
    createRoomCheckout,
    clearRoomLogs,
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
