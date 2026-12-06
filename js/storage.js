(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});

  const KEYS = {
    FOLLOWED: 'elmarcador:followed-teams',
    FAVORITE_LEAGUES: 'elmarcador:favorite-leagues',
    THEME: 'elmarcador:color-scheme',
    PREFS: 'elmarcador:preferences',
    CACHE_PREFIX: 'elmarcador:cache:v1:',
  };

  const memoryCache = new Map();

  function safeGetItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSetItem(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function safeRemoveItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignorar si almacenamiento está bloqueado
    }
  }

  function getFollowedTeams() {
    const raw = safeGetItem(KEYS.FOLLOWED);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveFollowedTeams(list) {
    safeSetItem(KEYS.FOLLOWED, JSON.stringify(list));
  }

  function isTeamFollowed(teamId) {
    const idStr = String(teamId);
    return getFollowedTeams().some((team) => String(team.id) === idStr);
  }

  function toggleFollowTeam(team) {
    const idStr = String(team.id);
    const current = getFollowedTeams();
    const existsIndex = current.findIndex((item) => String(item.id) === idStr);

    if (existsIndex >= 0) {
      const next = current.toSpliced(existsIndex, 1);
      saveFollowedTeams(next);
      return { followed: false, teams: next };
    }

    const entry = {
      id: idStr,
      name: team.name || team.shortName || 'Equipo',
      shortName: team.shortName || team.name || 'Equipo',
      abbreviation: team.abbreviation || team.abbr || '',
      logo: team.logo || '',
      leagueSlug: team.leagueSlug || 'all',
      leagueName: team.leagueName || 'Fútbol',
    };

    const next = [...current, entry];
    saveFollowedTeams(next);
    return { followed: true, teams: next };
  }

  function getFavoriteLeagues() {
    const raw = safeGetItem(KEYS.FAVORITE_LEAGUES);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const valid = new Set(App.config.LEAGUES.map((l) => l.slug));
      return parsed.filter((slug) => valid.has(slug));
    } catch {
      return [];
    }
  }

  function saveFavoriteLeagues(slugs) {
    safeSetItem(KEYS.FAVORITE_LEAGUES, JSON.stringify(slugs));
  }

  function isLeagueFavorite(slug) {
    return getFavoriteLeagues().includes(slug);
  }

  function toggleFavoriteLeague(slug) {
    if (!App.config.LEAGUE_MAP.has(slug)) {
      return { favorite: false, leagues: getFavoriteLeagues() };
    }
    const current = getFavoriteLeagues();
    const idx = current.indexOf(slug);
    if (idx >= 0) {
      const next = current.toSpliced(idx, 1);
      saveFavoriteLeagues(next);
      return { favorite: false, leagues: next };
    }
    const next = [...current, slug];
    saveFavoriteLeagues(next);
    return { favorite: true, leagues: next };
  }

  function cacheGet(key) {
    const now = Date.now();
    const mem = memoryCache.get(key);
    if (mem) {
      if (now < mem.expiresAt) return mem.value;
      memoryCache.delete(key);
    }

    const raw = safeGetItem(KEYS.CACHE_PREFIX + key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (now < parsed.expiresAt) {
        memoryCache.set(key, parsed);
        return parsed.value;
      }
      safeRemoveItem(KEYS.CACHE_PREFIX + key);
    } catch {
      safeRemoveItem(KEYS.CACHE_PREFIX + key);
    }
    return null;
  }

  function cacheSet(key, value, ttlMs) {
    const entry = {
      expiresAt: Date.now() + ttlMs,
      value,
    };
    memoryCache.set(key, entry);
    safeSetItem(KEYS.CACHE_PREFIX + key, JSON.stringify(entry));
  }

  function clearApiCache() {
    memoryCache.clear();
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(KEYS.CACHE_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignorar errores de cuota/permisos
    }
  }

  function getStoredTheme() {
    return safeGetItem(KEYS.THEME);
  }

  function setStoredTheme(value) {
    if (!value) {
      safeRemoveItem(KEYS.THEME);
    } else {
      safeSetItem(KEYS.THEME, value);
    }
  }

  function getDefaultPreferences() {
    return {
      enabledLeagues: App.config.LEAGUES.map((l) => l.slug),
      leagueOrder: App.config.LEAGUES.map((l) => l.slug),
      alertsEnabled: false,
      alertSound: true,
      alertScope: 'following', // 'following' | 'all'
    };
  }

  function getPreferences() {
    const defaults = getDefaultPreferences();
    const raw = safeGetItem(KEYS.PREFS);
    if (!raw) return defaults;
    try {
      const parsed = JSON.parse(raw);
      const validSlugs = new Set(App.config.LEAGUES.map((l) => l.slug));

      // Conservar orden guardado y anexar cualquier liga nueva definida en config
      const savedOrder = Array.isArray(parsed.leagueOrder)
        ? parsed.leagueOrder.filter((slug) => validSlugs.has(slug))
        : [];
      const missingFromOrder = defaults.leagueOrder.filter((slug) => !savedOrder.includes(slug));
      const leagueOrder = [...savedOrder, ...missingFromOrder];

      const enabledLeagues = Array.isArray(parsed.enabledLeagues)
        ? parsed.enabledLeagues.filter((slug) => validSlugs.has(slug))
        : defaults.enabledLeagues;

      return {
        enabledLeagues: enabledLeagues.length > 0 ? enabledLeagues : defaults.enabledLeagues,
        leagueOrder,
        alertsEnabled: Boolean(parsed.alertsEnabled),
        alertSound: parsed.alertSound !== undefined ? Boolean(parsed.alertSound) : true,
        alertScope: parsed.alertScope === 'all' ? 'all' : 'following',
      };
    } catch {
      return defaults;
    }
  }

  function savePreferences(nextPrefs) {
    safeSetItem(KEYS.PREFS, JSON.stringify(nextPrefs));
    return getPreferences();
  }

  function resetPreferences() {
    safeRemoveItem(KEYS.PREFS);
    return getDefaultPreferences();
  }

  function getOrderedEnabledLeagues() {
    const prefs = getPreferences();
    const enabledSet = new Set(prefs.enabledLeagues);
    return prefs.leagueOrder
      .filter((slug) => enabledSet.has(slug))
      .map((slug, idx) => {
        const meta = App.config.LEAGUE_MAP.get(slug);
        return meta ? { ...meta, userPriority: idx + 1 } : null;
      })
      .filter(Boolean);
  }

  function replaceSyncedState({ teams, favoriteLeagues, preferences }) {
    if (Array.isArray(teams)) saveFollowedTeams(teams);
    if (Array.isArray(favoriteLeagues)) saveFavoriteLeagues(favoriteLeagues);
    if (preferences && typeof preferences === 'object') savePreferences(preferences);
  }

  App.storage = {
    KEYS,
    getFollowedTeams,
    isTeamFollowed,
    toggleFollowTeam,
    getFavoriteLeagues,
    isLeagueFavorite,
    toggleFavoriteLeague,
    replaceSyncedState,
    cacheGet,
    cacheSet,
    clearApiCache,
    getStoredTheme,
    setStoredTheme,
    getPreferences,
    savePreferences,
    resetPreferences,
    getOrderedEnabledLeagues,
  };
})();
