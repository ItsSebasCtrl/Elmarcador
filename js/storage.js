(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});

  const KEYS = {
    FOLLOWED: 'elmarcador:followed-teams',
    FAVORITE_LEAGUES: 'elmarcador:favorite-leagues',
    FAVORITE_SPORTS: 'elmarcador:favorite-sports',
    ENABLED_SPORTS: 'elmarcador:enabled-sports',
    ACTIVE_SPORT: 'elmarcador:active-sport',
    THEME: 'elmarcador:color-scheme',
    PREFS: 'elmarcador:preferences',
    CACHE_PREFIX: 'elmarcador:cache:v2:',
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

  function normalizeTeamSport(team) {
    return team?.sport && App.config.SPORT_MAP.has(team.sport) ? team.sport : 'soccer';
  }

  function getFollowedTeams(sportId = null) {
    const raw = safeGetItem(KEYS.FOLLOWED);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const normalized = parsed.map((t) => ({ ...t, sport: normalizeTeamSport(t) }));
      if (sportId) {
        return normalized.filter((t) => t.sport === sportId);
      }
      return normalized;
    } catch {
      return [];
    }
  }

  function saveFollowedTeams(list) {
    safeSetItem(KEYS.FOLLOWED, JSON.stringify(list));
  }

  function isTeamFollowed(teamId, sportId = null) {
    const idStr = String(teamId);
    const list = getFollowedTeams();
    if (sportId) {
      return list.some((team) => String(team.id) === idStr && team.sport === sportId);
    }
    return list.some((team) => String(team.id) === idStr);
  }

  function toggleFollowTeam(team) {
    const idStr = String(team.id);
    const sport = normalizeTeamSport(team);
    const current = getFollowedTeams();
    const existsIndex = current.findIndex((item) => String(item.id) === idStr && item.sport === sport);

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
      sport,
      leagueSlug: team.leagueSlug || 'all',
      leagueName: team.leagueName || App.config.getSportMeta(sport).name,
    };

    const next = [...current, entry];
    saveFollowedTeams(next);
    return { followed: true, teams: next };
  }

  // === Deportes favoritos, visibles y deporte activo ===
  function getDefaultEnabledSports() {
    return App.config.SPORTS.map((s) => s.id);
  }

  function getFavoriteSports() {
    const raw = safeGetItem(KEYS.FAVORITE_SPORTS);
    if (!raw) return ['soccer'];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return ['soccer'];
      return parsed.filter((id) => App.config.SPORT_MAP.has(id));
    } catch {
      return ['soccer'];
    }
  }

  function saveFavoriteSports(ids) {
    const valid = ids.filter((id) => App.config.SPORT_MAP.has(id));
    safeSetItem(KEYS.FAVORITE_SPORTS, JSON.stringify(valid));
    return valid;
  }

  function toggleFavoriteSport(sportId) {
    if (!App.config.SPORT_MAP.has(sportId)) {
      return { favorite: false, sports: getFavoriteSports() };
    }
    const current = getFavoriteSports();
    const idx = current.indexOf(sportId);
    if (idx >= 0) {
      const next = current.toSpliced(idx, 1);
      saveFavoriteSports(next);
      return { favorite: false, sports: next };
    }
    // Al marcar favorito también aseguramos que el deporte esté visible en la barra
    const enabled = getEnabledSports();
    if (!enabled.includes(sportId)) {
      saveEnabledSports([...enabled, sportId]);
    }
    const next = [...current, sportId];
    saveFavoriteSports(next);
    return { favorite: true, sports: next };
  }

  function getEnabledSports() {
    const defaults = getDefaultEnabledSports();
    const raw = safeGetItem(KEYS.ENABLED_SPORTS);
    if (!raw) return defaults;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return defaults;
      const valid = parsed.filter((id) => App.config.SPORT_MAP.has(id));
      return valid.length > 0 ? valid : defaults;
    } catch {
      return defaults;
    }
  }

  function saveEnabledSports(ids) {
    const valid = Array.from(new Set(ids.filter((id) => App.config.SPORT_MAP.has(id))));
    const next = valid.length > 0 ? valid : ['soccer'];
    safeSetItem(KEYS.ENABLED_SPORTS, JSON.stringify(next));
    return next;
  }

  function getOrderedVisibleSports() {
    const enabled = getEnabledSports();
    const favSet = new Set(getFavoriteSports());
    const ordered = enabled.toSorted((a, b) => (favSet.has(a) ? 0 : 1) - (favSet.has(b) ? 0 : 1));
    return ordered.map((id) => App.config.SPORT_MAP.get(id)).filter(Boolean);
  }

  function getActiveSport() {
    const saved = safeGetItem(KEYS.ACTIVE_SPORT);
    const enabled = getEnabledSports();
    if (saved && enabled.includes(saved)) return saved;
    const favs = getFavoriteSports();
    const firstFav = favs.find((id) => enabled.includes(id));
    return firstFav || enabled[0] || 'soccer';
  }

  function setActiveSport(sportId) {
    if (App.config.SPORT_MAP.has(sportId)) {
      safeSetItem(KEYS.ACTIVE_SPORT, sportId);
    }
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

  function replaceSyncedState({ teams, favoriteLeagues, favoriteSports, enabledSports, preferences }) {
    if (Array.isArray(teams)) saveFollowedTeams(teams);
    if (Array.isArray(favoriteLeagues)) saveFavoriteLeagues(favoriteLeagues);
    if (Array.isArray(favoriteSports)) saveFavoriteSports(favoriteSports);
    if (Array.isArray(enabledSports) && enabledSports.length > 0) saveEnabledSports(enabledSports);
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
    getFavoriteSports,
    saveFavoriteSports,
    toggleFavoriteSport,
    getEnabledSports,
    saveEnabledSports,
    getOrderedVisibleSports,
    getActiveSport,
    setActiveSport,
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
