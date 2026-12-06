(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});

  const FIREBASE_VERSION = '11.6.0';
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBtalkxNguaaIHRsBU1X3rIlfYasWh-wwk',
    authDomain: 'el-marcador-sebas-26.firebaseapp.com',
    projectId: 'el-marcador-sebas-26',
    storageBucket: 'el-marcador-sebas-26.firebasestorage.app',
    messagingSenderId: '648911196438',
    appId: '1:648911196438:web:5687048a2fed5d24f78037',
  };

  let sdkPromise = null;
  let unsubscribeAuth = null;
  let unsubscribeSnapshot = null;
  let pushTimer = null;
  let isApplyingRemote = false;
  let hasRemoteDoc = false;
  let pendingExplicitSignIn = false;
  let lastAppliedSig = '';
  const MERGE_FLAG_KEY = 'elmarcador:merge-on-signin';
  let currentUser = null;
  let currentStatus = 'idle'; // 'idle' | 'connecting' | 'synced' | 'error' | 'unauthorized' | 'unsupported'
  let onAuthChangeCb = null;
  let onRemoteChangeCb = null;
  let onStatusChangeCb = null;
  let onErrorCb = null;

  function isSupportedEnvironment() {
    const proto = window.location.protocol;
    if (proto === 'https:') return true;
    if (proto === 'http:' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  }

  function setStatus(next) {
    currentStatus = next;
    if (onStatusChangeCb) onStatusChangeCb(next);
  }

  function setUser(firebaseUser) {
    currentUser = firebaseUser
      ? {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || '',
          photoURL: firebaseUser.photoURL || '',
        }
      : null;
    if (onAuthChangeCb) onAuthChangeCb(currentUser);
  }

  function sanitizeTeamForCloud(t) {
    const rawLogo = String(t?.logo || '').trim();
    const safeLogo = /^https?:\/\//i.test(rawLogo) ? rawLogo.slice(0, 512) : '';
    const sport = t?.sport && App.config.SPORT_MAP.has(t.sport) ? t.sport : 'soccer';
    return {
      id: String(t?.id || '').slice(0, 64),
      name: String(t?.name || t?.shortName || 'Equipo').slice(0, 120),
      shortName: String(t?.shortName || t?.name || 'Equipo').slice(0, 120),
      abbreviation: String(t?.abbreviation || t?.abbr || '').slice(0, 20),
      logo: safeLogo,
      sport,
      leagueSlug: String(t?.leagueSlug || 'all').slice(0, 64),
      leagueName: String(t?.leagueName || 'Fútbol').slice(0, 120),
    };
  }

  function buildProfileData() {
    const prefs = App.storage.getPreferences();
    const validSlugs = new Set(App.config.LEAGUES.map((l) => l.slug));
    const validSports = App.config.SPORT_MAP;

    const teams = App.storage
      .getFollowedTeams()
      .filter((t) => t && t.id && (t.name || t.shortName))
      .slice(0, 60)
      .map(sanitizeTeamForCloud);

    const favoriteLeagues = App.storage
      .getFavoriteLeagues()
      .filter((s) => validSlugs.has(s))
      .slice(0, 20);

    const enabledLeagues = (prefs.enabledLeagues || [])
      .filter((s) => validSlugs.has(s))
      .slice(0, 20);

    const leagueOrder = (prefs.leagueOrder || [])
      .filter((s) => validSlugs.has(s))
      .slice(0, 20);

    const fallbackLeagues = App.config.LEAGUES.map((l) => l.slug);

    const favoriteSports = App.storage
      .getFavoriteSports()
      .filter((s) => validSports.has(s))
      .slice(0, 12);

    const enabledSports = App.storage
      .getEnabledSports()
      .filter((s) => validSports.has(s))
      .slice(0, 12);

    const fallbackSports = App.config.SPORTS.map((s) => s.id);

    return {
      version: 1,
      teams,
      favoriteLeagues,
      enabledLeagues: enabledLeagues.length > 0 ? enabledLeagues : fallbackLeagues,
      leagueOrder: leagueOrder.length > 0 ? leagueOrder : fallbackLeagues,
      favoriteSports,
      enabledSports: enabledSports.length > 0 ? enabledSports : fallbackSports,
      alertsEnabled: Boolean(prefs.alertsEnabled),
      alertSound: Boolean(prefs.alertSound),
      alertScope: prefs.alertScope === 'all' ? 'all' : 'following',
    };
  }

  function computeDataSignature(data) {
    const validSlugs = new Set(App.config.LEAGUES.map((l) => l.slug));
    const validSports = App.config.SPORT_MAP;
    const fallbackLeagues = App.config.LEAGUES.map((l) => l.slug);
    const fallbackSports = App.config.SPORTS.map((s) => s.id);

    const teams = Array.isArray(data?.teams)
      ? data.teams
          .filter((x) => x && x.id && (x.name || x.shortName))
          .slice(0, 60)
          .map((x) => `${x.sport && validSports.has(x.sport) ? x.sport : 'soccer'}:${String(x.id)}`)
      : [];

    const favoriteLeagues = Array.isArray(data?.favoriteLeagues)
      ? data.favoriteLeagues.filter((s) => validSlugs.has(s)).slice(0, 20)
      : [];

    const rawEnabledLeagues = Array.isArray(data?.enabledLeagues)
      ? data.enabledLeagues.filter((s) => validSlugs.has(s)).slice(0, 20)
      : [];
    const enabledLeagues = rawEnabledLeagues.length > 0 ? rawEnabledLeagues : fallbackLeagues;

    const savedOrder = Array.isArray(data?.leagueOrder)
      ? data.leagueOrder.filter((s) => validSlugs.has(s)).slice(0, 20)
      : [];
    const leagueOrder =
      savedOrder.length > 0
        ? [...savedOrder, ...fallbackLeagues.filter((s) => !savedOrder.includes(s))]
        : fallbackLeagues;

    const favoriteSports = Array.isArray(data?.favoriteSports)
      ? data.favoriteSports.filter((s) => validSports.has(s)).slice(0, 12)
      : ['soccer'];

    const rawEnabledSports = Array.isArray(data?.enabledSports)
      ? data.enabledSports.filter((s) => validSports.has(s)).slice(0, 12)
      : [];
    const enabledSports = rawEnabledSports.length > 0 ? rawEnabledSports : fallbackSports;

    return JSON.stringify({
      t: teams,
      f: favoriteLeagues,
      e: enabledLeagues,
      o: leagueOrder,
      fs: favoriteSports,
      es: enabledSports,
      a: [
        Boolean(data?.alertsEnabled),
        data?.alertSound !== undefined ? Boolean(data.alertSound) : true,
        data?.alertScope === 'all' ? 'all' : 'following',
      ],
    });
  }

  async function ensureFirebase() {
    if (!sdkPromise) {
      sdkPromise = (async () => {
        const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
        const [appMod, authMod, fsMod] = await Promise.all([
          import(`${base}/firebase-app.js`),
          import(`${base}/firebase-auth.js`),
          import(`${base}/firebase-firestore.js`),
        ]);

        const app = appMod.initializeApp(FIREBASE_CONFIG);
        const auth = authMod.getAuth(app);
        auth.useDeviceLanguage();
        const db = fsMod.getFirestore(app);

        return { app, auth, db, authMod, fsMod };
      })().catch((err) => {
        sdkPromise = null;
        throw err;
      });
    }

    return sdkPromise;
  }

  function applyCloudDocumentLocally(data) {
    if (!data || data.version !== 1) return false;

    const sig = computeDataSignature(data);
    const beforeSig = computeDataSignature(buildProfileData());
    if (sig === beforeSig) {
      lastAppliedSig = beforeSig;
      return false;
    }

    isApplyingRemote = true;
    try {
      const validSlugs = new Set(App.config.LEAGUES.map((l) => l.slug));
      const validSports = App.config.SPORT_MAP;
      const teams = Array.isArray(data.teams)
        ? data.teams.filter((t) => t && t.id && t.name).slice(0, 60).map(sanitizeTeamForCloud)
        : [];
      const favLeagues = Array.isArray(data.favoriteLeagues)
        ? data.favoriteLeagues.filter((s) => validSlugs.has(s))
        : [];
      const favoriteSports = Array.isArray(data.favoriteSports)
        ? data.favoriteSports.filter((s) => validSports.has(s))
        : undefined;
      const enabledSports = Array.isArray(data.enabledSports) && data.enabledSports.length > 0
        ? data.enabledSports.filter((s) => validSports.has(s))
        : undefined;

      const currentPrefs = App.storage.getPreferences();
      const nextPrefs = {
        enabledLeagues:
          Array.isArray(data.enabledLeagues) && data.enabledLeagues.length > 0
            ? data.enabledLeagues
            : currentPrefs.enabledLeagues,
        leagueOrder:
          Array.isArray(data.leagueOrder) && data.leagueOrder.length > 0
            ? data.leagueOrder
            : currentPrefs.leagueOrder,
        alertsEnabled: Boolean(data.alertsEnabled),
        alertSound: data.alertSound !== undefined ? Boolean(data.alertSound) : true,
        alertScope: data.alertScope === 'all' ? 'all' : 'following',
      };

      App.storage.replaceSyncedState({
        teams,
        favoriteLeagues: favLeagues,
        favoriteSports,
        enabledSports,
        preferences: nextPrefs,
      });

      const afterSig = computeDataSignature(buildProfileData());
      lastAppliedSig = afterSig;
      return afterSig !== beforeSig;
    } finally {
      isApplyingRemote = false;
    }
  }

  function stopRealtimeListener() {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
  }

  function mapAuthError(err) {
    const code = err?.code || '';
    if (code === 'auth/unauthorized-domain') {
      return 'Falta autorizar este dominio en Firebase Console (Authentication → Settings → Authorized domains).';
    }
    if (code === 'auth/network-request-failed') {
      return 'Sin conexión a internet para iniciar sesión con Google.';
    }
    if (code === 'auth/operation-not-supported-in-this-environment') {
      return 'Google Sign-In requiere abrir la página por HTTPS (GitHub Pages).';
    }
    if (code === 'permission-denied') {
      return 'No se pudo validar el permiso de tu cuenta Google. Intenta iniciar sesión de nuevo.';
    }
    return err?.message || 'No se pudo completar el inicio de sesión con Google.';
  }

  async function rejectUnauthorizedAccount(ctx) {
    stopRealtimeListener();
    hasRemoteDoc = false;
    lastAppliedSig = '';
    try {
      await ctx.authMod.signOut(ctx.auth);
    } catch {
      // Ignorar si ya cerró sesión
    }
    setUser(null);
    setStatus('unauthorized');
    if (onErrorCb) {
      onErrorCb('No se pudo validar el permiso de tu cuenta Google. Intenta iniciar sesión de nuevo.');
    }
  }

  function consumeMergeFlag() {
    let fromSession = false;
    try {
      fromSession = sessionStorage.getItem(MERGE_FLAG_KEY) === '1';
      if (fromSession) sessionStorage.removeItem(MERGE_FLAG_KEY);
    } catch {
      // Ignorar si sessionStorage está restringido
    }
    const shouldMerge = pendingExplicitSignIn || fromSession;
    pendingExplicitSignIn = false;
    return shouldMerge;
  }

  function mergeLocalIntoCloudData(localData, cloudData) {
    const validSlugs = new Set(App.config.LEAGUES.map((l) => l.slug));
    const validSports = App.config.SPORT_MAP;

    const teamMap = new Map();
    for (const t of [...(cloudData.teams || []), ...(localData.teams || [])]) {
      if (!t || !t.id || !t.name) continue;
      const clean = sanitizeTeamForCloud(t);
      const key = `${clean.sport}:${clean.id}`;
      if (!teamMap.has(key) && teamMap.size < 60) {
        teamMap.set(key, clean);
      }
    }

    const favSet = new Set();
    for (const s of [...(cloudData.favoriteLeagues || []), ...(localData.favoriteLeagues || [])]) {
      if (validSlugs.has(s) && favSet.size < 20) favSet.add(s);
    }

    const favSportSet = new Set();
    for (const s of [...(cloudData.favoriteSports || []), ...(localData.favoriteSports || [])]) {
      if (validSports.has(s) && favSportSet.size < 12) favSportSet.add(s);
    }

    const enabledSports =
      Array.isArray(cloudData.enabledSports) && cloudData.enabledSports.length > 0
        ? cloudData.enabledSports.filter((s) => validSports.has(s))
        : localData.enabledSports;

    const merged = {
      version: 1,
      teams: Array.from(teamMap.values()),
      favoriteLeagues: Array.from(favSet),
      enabledLeagues:
        Array.isArray(cloudData.enabledLeagues) && cloudData.enabledLeagues.length > 0
          ? cloudData.enabledLeagues
          : localData.enabledLeagues,
      leagueOrder:
        Array.isArray(cloudData.leagueOrder) && cloudData.leagueOrder.length > 0
          ? cloudData.leagueOrder
          : localData.leagueOrder,
      favoriteSports: Array.from(favSportSet),
      enabledSports: enabledSports.length > 0 ? enabledSports : localData.enabledSports,
      alertsEnabled: Boolean(cloudData.alertsEnabled),
      alertSound: cloudData.alertSound !== undefined ? Boolean(cloudData.alertSound) : true,
      alertScope: cloudData.alertScope === 'all' ? 'all' : 'following',
    };

    const cloudSig = computeDataSignature(cloudData);
    const mergedSig = computeDataSignature(merged);
    return { merged, addedLocalItems: mergedSig !== cloudSig };
  }

  async function bootstrapAndListenForUser(ctx, firebaseUser) {
    stopRealtimeListener();
    setStatus('connecting');

    const { db, fsMod } = ctx;
    const uid = firebaseUser.uid;
    const ref = fsMod.doc(db, 'users', uid);
    const shouldMergeLocal = consumeMergeFlag();

    try {
      const snap = await fsMod.getDoc(ref);

      // Verificar que el usuario siga activo mientras esperaba la red
      if (!ctx.auth.currentUser || ctx.auth.currentUser.uid !== uid) return;

      if (snap.exists()) {
        hasRemoteDoc = true;
        const cloudData = snap.data();
        let effectiveData = cloudData;

        // Solo al iniciar sesión explícitamente en un dispositivo con favoritos locales previos:
        // fusionar favoritos locales + nube para no perder ningún equipo o liga marcada antes de entrar
        if (shouldMergeLocal) {
          const localData = buildProfileData();
          const { merged, addedLocalItems } = mergeLocalIntoCloudData(localData, cloudData);
          if (addedLocalItems) {
            await fsMod.updateDoc(ref, {
              ...merged,
              updatedBy: uid,
              updatedAt: fsMod.serverTimestamp(),
            });
            effectiveData = merged;
          }
        }

        const changed = applyCloudDocumentLocally(effectiveData);
        if (changed && onRemoteChangeCb) {
          onRemoteChangeCb({
            teamsCount: (effectiveData.teams || []).length,
            favLeaguesCount: (effectiveData.favoriteLeagues || []).length,
            initial: true,
          });
        }
      } else {
        const baseData = buildProfileData();
        await fsMod.setDoc(ref, {
          ...baseData,
          createdBy: uid,
          updatedBy: uid,
          updatedAt: fsMod.serverTimestamp(),
        });
        hasRemoteDoc = true;
        lastAppliedSig = computeDataSignature(baseData);
      }

      setStatus('synced');

      let isFirstSnapshot = true;
      unsubscribeSnapshot = fsMod.onSnapshot(
        ref,
        (liveSnap) => {
          const first = isFirstSnapshot;
          isFirstSnapshot = false;
          if (!liveSnap.exists()) return;
          hasRemoteDoc = true;
          setStatus('synced');
          if (liveSnap.metadata.hasPendingWrites) return;
          if (first && liveSnap.metadata.fromCache) return;

          const data = liveSnap.data();
          const changed = applyCloudDocumentLocally(data);
          if (changed && onRemoteChangeCb) {
            onRemoteChangeCb({
              teamsCount: (data.teams || []).length,
              favLeaguesCount: (data.favoriteLeagues || []).length,
              initial: first,
            });
          }
        },
        (err) => {
          if (err?.code === 'permission-denied') {
            rejectUnauthorizedAccount(ctx);
            return;
          }
          setStatus('error');
        },
      );
    } catch (err) {
      if (err?.code === 'permission-denied') {
        await rejectUnauthorizedAccount(ctx);
        return;
      }
      setStatus('error');
    }
  }

  async function signInWithGoogle() {
    if (!isSupportedEnvironment()) {
      throw new Error(
        'Para iniciar sesión con Google y sincronizar, abre tu enlace de GitHub Pages (HTTPS). En archivo local tus favoritos siguen guardándose en este navegador.',
      );
    }

    const ua = navigator.userAgent || '';
    if (/FBAN|FBAV|Instagram|WhatsApp|Line|MicroMessenger|WebView|; wv\)/i.test(ua)) {
      throw new Error(
        'Google bloquea el inicio de sesión dentro de navegadores integrados (WhatsApp/Instagram). Abre este enlace en Chrome o Safari para iniciar sesión.',
      );
    }

    setStatus('connecting');
    pendingExplicitSignIn = true;
    const ctx = await ensureFirebase();
    const provider = new ctx.authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await ctx.authMod.signInWithPopup(ctx.auth, provider);
      return { signedIn: true };
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        pendingExplicitSignIn = false;
        setStatus(currentUser ? 'synced' : 'idle');
        return { cancelled: true };
      }
      if (code === 'auth/popup-blocked') {
        try {
          sessionStorage.setItem(MERGE_FLAG_KEY, '1');
        } catch {
          // Ignorar si sessionStorage no está disponible
        }
        await ctx.authMod.signInWithRedirect(ctx.auth, provider);
        return { redirected: true };
      }
      pendingExplicitSignIn = false;
      setStatus('error');
      throw new Error(mapAuthError(err), { cause: err });
    }
  }

  async function signOutGoogle() {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    stopRealtimeListener();
    hasRemoteDoc = false;
    lastAppliedSig = '';

    if (sdkPromise) {
      try {
        const ctx = await sdkPromise;
        await ctx.authMod.signOut(ctx.auth);
      } catch {
        // Continuar limpieza local
      }
    }

    setUser(null);
    setStatus('idle');
  }

  async function pushNow({ force = false } = {}) {
    if (!currentUser || isApplyingRemote || !isSupportedEnvironment()) return false;

    const data = buildProfileData();
    const sig = computeDataSignature(data);
    if (!force && sig === lastAppliedSig) return false;

    try {
      const ctx = await ensureFirebase();
      const user = ctx.auth.currentUser;
      if (!user) return false;

      const uid = user.uid;
      const ref = ctx.fsMod.doc(ctx.db, 'users', uid);

      if (hasRemoteDoc) {
        try {
          await ctx.fsMod.updateDoc(ref, {
            ...data,
            updatedBy: uid,
            updatedAt: ctx.fsMod.serverTimestamp(),
          });
        } catch (updateErr) {
          if (updateErr?.code === 'not-found') {
            await ctx.fsMod.setDoc(ref, {
              ...data,
              createdBy: uid,
              updatedBy: uid,
              updatedAt: ctx.fsMod.serverTimestamp(),
            });
            hasRemoteDoc = true;
          } else {
            throw updateErr;
          }
        }
      } else {
        await ctx.fsMod.setDoc(ref, {
          ...data,
          createdBy: uid,
          updatedBy: uid,
          updatedAt: ctx.fsMod.serverTimestamp(),
        });
        hasRemoteDoc = true;
      }

      lastAppliedSig = sig;
      setStatus('synced');
      return true;
    } catch (err) {
      if (err?.code === 'permission-denied' && sdkPromise) {
        const ctx = await sdkPromise;
        await rejectUnauthorizedAccount(ctx);
        return false;
      }
      setStatus('error');
      return false;
    }
  }

  function schedulePush() {
    if (!currentUser || isApplyingRemote) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      pushNow();
    }, 650);
  }

  async function initCloudSync({ onAuthChange, onRemoteChange, onStatusChange, onError } = {}) {
    onAuthChangeCb = onAuthChange || null;
    onRemoteChangeCb = onRemoteChange || null;
    onStatusChangeCb = onStatusChange || null;
    onErrorCb = onError || null;

    if (!isSupportedEnvironment()) {
      setStatus('unsupported');
      return;
    }

    try {
      const ctx = await ensureFirebase();

      // Completar sesión si regresó desde signInWithRedirect (ej. móvil con popup bloqueado)
      ctx.authMod.getRedirectResult(ctx.auth).catch((err) => {
        if (err && onErrorCb) {
          onErrorCb(mapAuthError(err));
        }
      });

      if (unsubscribeAuth) unsubscribeAuth();
      unsubscribeAuth = ctx.authMod.onAuthStateChanged(ctx.auth, (firebaseUser) => {
        if (!firebaseUser) {
          stopRealtimeListener();
          hasRemoteDoc = false;
          lastAppliedSig = '';
          setUser(null);
          if (currentStatus !== 'unauthorized') {
            setStatus('idle');
          }
          return;
        }

        setUser(firebaseUser);
        bootstrapAndListenForUser(ctx, firebaseUser);
      });
    } catch {
      setStatus('error');
    }
  }

  function getUser() {
    return currentUser;
  }

  function getStatus() {
    return currentStatus;
  }

  App.cloud = {
    isSupportedEnvironment,
    initCloudSync,
    signInWithGoogle,
    signOutGoogle,
    pushNow,
    schedulePush,
    getUser,
    getStatus,
  };
})();
