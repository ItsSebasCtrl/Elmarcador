(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});

  const initialPrefs = App.storage.getPreferences();
  const initialSport = App.storage.getActiveSport();
  const initialSportMeta = App.config.getSportMeta(initialSport);

  const state = {
    activeSport: initialSport,
    favoriteSports: App.storage.getFavoriteSports(),
    enabledSports: App.storage.getEnabledSports(),
    followingScope: 'all', // 'all' | 'sport'
    activeView: 'today', // 'today' | 'results' | 'standings' | 'following' | 'search'
    selectedDate: App.config.getTodayKey(),
    recentRangeMode: false,
    selectedLeague: initialSport === 'soccer' ? 'featured' : initialSportMeta.defaultLeague,
    statusFilter: 'all', // 'all' | 'live' | 'following' | 'finished' | 'scheduled'
    matches: [],
    matchesById: new Map(),
    scoreSnapshot: new Map(), // matchId -> { state, homeScore, awayScore } para detectar goles
    loadingMatches: false,
    matchesError: null,
    demoMode: false,
    preferences: initialPrefs,
    favoriteLeagues: App.storage.getFavoriteLeagues(),
    lineupMode: 'pitch', // 'pitch' | 'list'
    standingsLeague:
      initialSport === 'soccer'
        ? App.storage.getFavoriteLeagues()[0] || initialPrefs.enabledLeagues[0] || 'esp.1'
        : initialSportMeta.defaultStandingsLeague,
    standingsMode: 'table', // 'table' | 'upcoming' | 'scorers' | 'assists'
    standingsData: null,
    upcomingRoundsData: null,
    leadersData: null,
    standingsLoading: false,
    standingsError: null,
    followedTeams: App.storage.getFollowedTeams(),
    soccerSuggestedTeams: App.config.FALLBACK_SUGGESTED_TEAMS.map((t) => ({ ...t, sport: 'soccer' })),
    suggestedTeams:
      initialSport === 'soccer'
        ? App.config.FALLBACK_SUGGESTED_TEAMS.map((t) => ({ ...t, sport: 'soccer' }))
        : initialSportMeta.suggestedTeams || [],
    cloudUser: null,
    cloudBusy: false,
    cloudStatus: 'idle',
    scheduleCache: new Map(),
    playerCache: new Map(),
    searchMode: initialSportMeta.supportsFollowTeams ? 'all' : 'players', // 'all' | 'teams' | 'players'
    searchQuery: '',
    searchLeagueShortcut: null,
    searchResults: [],
    playerSearchResults: [],
    searchLoading: false,
    activeMatchDialog: null, // { match, summaryState, activeTab }
    activeTeamDialog: null, // { team, scheduleState }
    activePlayerDialog: null, // { playerSeed, profileState }
    deferredInstallPrompt: null,
    fetchController: null,
    standingsController: null,
    searchController: null,
    liveIntervalId: null,
  };

  const ui = {};

  // === Soporte para animaciones de salida en top-layer (Firefox / Safari) ===
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
  }

  async function closeTopLayer(dialog) {
    if (!dialog.open) return;
    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, 400)),
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
    }
    dialog.close();
  }

  function setupDialog(dialog, onClosed) {
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) {
          closeTopLayer(dialog);
        }
      });
    }

    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeTopLayer(dialog);
    });

    dialog.addEventListener('click', (event) => {
      if (event.target.closest('[data-dialog-close]')) {
        closeTopLayer(dialog);
      }
    });

    dialog.addEventListener('close', () => {
      dialog.removeAttribute('data-closing');
      if (onClosed) onClosed();
    });
  }

  // === Tema Claro / Oscuro ===
  function getEffectiveTheme() {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'dark' || attr === 'light') return attr;
    const meta = document.querySelector('meta[name="color-scheme"]');
    const content = meta?.content || 'light';
    if (content === 'dark' || content === 'light') return content;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(scheme) {
    const resolved = scheme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = resolved;
  }

  function toggleTheme() {
    const current = getEffectiveTheme();
    const target = current === 'dark' ? 'light' : 'dark';
    App.storage.setStoredTheme(target);
    applyTheme(target);
    showToast(target === 'dark' ? 'Modo oscuro activado' : 'Modo claro editorial activado');
  }

  // === Notificaciones breves (Toast) y Alertas de Gol ===
  let toastTimer = null;
  function showToast(message, options = {}) {
    const { isGoalAlert = false, duration = 2800 } = options;
    const toast = App.dom.el('div', {
      className: `toast${isGoalAlert ? ' is-goal-alert' : ''}`,
      text: message,
    });
    ui.toastRegion.replaceChildren(toast);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      ui.toastRegion.replaceChildren();
    }, duration);
  }

  function playGoalChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq, startOffset, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };

      playTone(587.33, 0, 0.16); // D5
      playTone(880.0, 0.14, 0.28); // A5
      setTimeout(() => ctx.close().catch(() => {}), 700);
    } catch {
      // Audio bloqueado hasta interacción previa del usuario
    }
  }

  function getNotificationSupportInfo() {
    const isFileProtocol = window.location.protocol === 'file:';
    const hasApi = typeof window.Notification !== 'undefined';
    const isSecure = window.isSecureContext || window.location.hostname === 'localhost';
    return {
      isFileProtocol,
      canRequestNative: hasApi && !isFileProtocol && isSecure,
      permission: hasApi ? window.Notification.permission : 'denied',
    };
  }

  function dispatchGoalAlert(title, body) {
    showToast(`${title} · ${body}`, { isGoalAlert: true, duration: 5500 });
    if (state.preferences.alertSound) {
      playGoalChime();
    }
    const notifInfo = getNotificationSupportInfo();
    if (notifInfo.canRequestNative && notifInfo.permission === 'granted') {
      try {
        new Notification(title, { body, icon: 'icons/icon-192.png' });
      } catch {
        // Fallback visual ya mostrado
      }
    }
  }

  function detectScoreAlerts(nextMatches) {
    if (!state.preferences.alertsEnabled || state.scoreSnapshot.size === 0) return;

    const followedSet = getFollowedIdSet();
    for (const m of nextMatches) {
      const prev = state.scoreSnapshot.get(m.id);
      if (!prev) continue;

      const isRelevant =
        state.preferences.alertScope === 'all' ||
        followedSet.has(String(m.home.id)) ||
        followedSet.has(String(m.away.id));
      if (!isRelevant) continue;

      if (prev.state === 'pre' && m.state === 'in') {
        dispatchGoalAlert('¡Comenzó el partido!', `${m.home.shortName} vs ${m.away.shortName} (${m.leagueShortName})`);
        continue;
      }

      if (m.state === 'in' || m.state === 'post') {
        const prevHome = Number(prev.homeScore) || 0;
        const prevAway = Number(prev.awayScore) || 0;
        const nextHome = Number(m.home.score) || 0;
        const nextAway = Number(m.away.score) || 0;

        if (nextHome > prevHome) {
          dispatchGoalAlert(
            `¡GOL de ${m.home.shortName}!`,
            `${m.home.shortName} ${nextHome} – ${nextAway} ${m.away.shortName} (${m.statusText})`,
          );
        } else if (nextAway > prevAway) {
          dispatchGoalAlert(
            `¡GOL de ${m.away.shortName}!`,
            `${m.home.shortName} ${nextHome} – ${nextAway} ${m.away.shortName} (${m.statusText})`,
          );
        }
      }
    }
  }

  function updateScoreSnapshot(matches) {
    const nextMap = new Map();
    for (const m of matches) {
      nextMap.set(m.id, {
        state: m.state,
        homeScore: m.home.score,
        awayScore: m.away.score,
      });
    }
    state.scoreSnapshot = nextMap;
  }

  // === Utilidades de deporte y equipo ===
  function getActiveSportMeta() {
    return App.config.getSportMeta(state.activeSport);
  }

  function getScheduleCacheKey(team) {
    const sport = team?.sport || state.activeSport || 'soccer';
    return `${sport}:${String(team?.id || '')}`;
  }

  function getPlayerCacheKey(seed) {
    const sport = seed?.sport || state.activeSport || 'soccer';
    return `${sport}:${String(seed?.id || '')}`;
  }

  function extractTeamFromElement(target) {
    const sport = target.dataset.sport || state.activeSport || 'soccer';
    return {
      id: target.dataset.teamId,
      sport,
      name: target.dataset.teamName || 'Equipo',
      shortName: target.dataset.teamShort || target.dataset.teamName || 'Equipo',
      abbreviation: target.dataset.teamAbbr || '',
      logo: target.dataset.teamLogo || '',
      leagueSlug: target.dataset.leagueSlug || 'all',
      leagueName: target.dataset.leagueName || App.config.getSportMeta(sport).name,
    };
  }

  function getFollowedIdSet(sportId = state.activeSport) {
    return new Set(
      state.followedTeams
        .filter((t) => (t.sport || 'soccer') === sportId)
        .map((t) => String(t.id)),
    );
  }

  function getFavoriteLeagueSet() {
    return new Set(state.favoriteLeagues);
  }

  // === Barra de deportes y adaptación de interfaz ===
  function renderSportBar(scrollActive = false) {
    if (!ui.sportBarList) return;
    const visibleSports = App.storage.getOrderedVisibleSports();
    const favSet = new Set(state.favoriteSports);
    const items = App.dom.createSportBarItems(visibleSports, state.activeSport, favSet);
    ui.sportBarList.replaceChildren(...items);
    if (scrollActive) {
      ui.sportBarList.querySelector('.sport-pill.is-active')?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }

  function syncSportChrome() {
    const sportMeta = getActiveSportMeta();
    if (ui.headerSearchInput) {
      ui.headerSearchInput.placeholder = sportMeta.searchPlaceholder;
    }
    if (ui.pageSearchInput) {
      ui.pageSearchInput.placeholder = sportMeta.searchPlaceholder;
    }
    if (ui.sidebarFavLeaguesCard) {
      ui.sidebarFavLeaguesCard.hidden = state.activeSport !== 'soccer';
    }

    // Adaptar encabezados de búsqueda según deporte (equipo vs individual)
    if (ui.searchHeading && ui.searchSubtitle && ui.searchPanelLabel) {
      if (sportMeta.supportsFollowTeams) {
        ui.searchHeading.textContent = `Buscar en ${sportMeta.name}`;
        ui.searchSubtitle.textContent = `Encuentra equipos o jugadores de ${sportMeta.name} para ver su ficha y estadísticas.`;
        ui.searchPanelLabel.textContent = 'Nombre del jugador o equipo';
      } else {
        const athleteTerm =
          sportMeta.id === 'racing' ? 'pilotos' : sportMeta.id === 'mma' ? 'peleadores' : 'tenistas';
        ui.searchHeading.textContent = `Buscar ${athleteTerm}`;
        ui.searchSubtitle.textContent = `Encuentra ${athleteTerm} de ${sportMeta.name} para ver su perfil y estadísticas.`;
        ui.searchPanelLabel.textContent = `Nombre del ${athleteTerm.slice(0, -1)}`;
      }
    }

    if (ui.searchModeToggle) {
      ui.searchModeToggle.hidden = !sportMeta.supportsFollowTeams;
    }

    // Adaptar encabezado y pestañas de Posiciones / Rankings / Calendario
    if (ui.standingsHeading) {
      if (sportMeta.kind === 'tennis') ui.standingsHeading.textContent = 'Ranking y torneos';
      else if (sportMeta.kind === 'racing') ui.standingsHeading.textContent = 'Campeonato y calendario';
      else if (sportMeta.kind === 'mma') ui.standingsHeading.textContent = 'Calendario UFC';
      else ui.standingsHeading.textContent = 'Posiciones y líderes';
    }

    if (ui.standingsModeToggle) {
      const btnTable = ui.standingsModeToggle.querySelector('[data-standings-mode="table"]');
      const btnUpcoming = ui.standingsModeToggle.querySelector('[data-standings-mode="upcoming"]');
      const btnScorers = ui.standingsModeToggle.querySelector('[data-standings-mode="scorers"]');
      const btnAssists = ui.standingsModeToggle.querySelector('[data-standings-mode="assists"]');

      if (sportMeta.kind === 'mma') {
        if (btnTable) { btnTable.hidden = false; btnTable.textContent = 'Calendario'; }
        if (btnUpcoming) btnUpcoming.hidden = true;
        if (btnScorers) btnScorers.hidden = true;
        if (btnAssists) btnAssists.hidden = true;
      } else if (sportMeta.kind === 'racing') {
        if (btnTable) { btnTable.hidden = false; btnTable.textContent = 'Campeonato'; }
        if (btnUpcoming) { btnUpcoming.hidden = false; btnUpcoming.textContent = 'Calendario'; }
        if (btnScorers) btnScorers.hidden = true;
        if (btnAssists) btnAssists.hidden = true;
      } else if (sportMeta.kind === 'tennis') {
        if (btnTable) { btnTable.hidden = false; btnTable.textContent = 'Ranking'; }
        if (btnUpcoming) { btnUpcoming.hidden = false; btnUpcoming.textContent = 'Torneos'; }
        if (btnScorers) btnScorers.hidden = true;
        if (btnAssists) btnAssists.hidden = true;
      } else {
        const m0 = sportMeta.leaderModes?.[0];
        const m1 = sportMeta.leaderModes?.[1];
        if (btnTable) { btnTable.hidden = false; btnTable.textContent = 'Tabla'; }
        if (btnUpcoming) { btnUpcoming.hidden = false; btnUpcoming.textContent = 'Jornadas'; }
        if (btnScorers) { btnScorers.hidden = !m0; if (m0) btnScorers.textContent = m0.label; }
        if (btnAssists) { btnAssists.hidden = !m1; if (m1) btnAssists.textContent = m1.label; }
      }
    }
  }

  function switchSport(sportId, options = {}) {
    const { force = false } = options;
    if (!App.config.SPORT_MAP.has(sportId)) return;
    if (!force && state.activeSport === sportId) return;

    if (state.fetchController) state.fetchController.abort();
    if (state.standingsController) state.standingsController.abort();
    if (state.searchController) state.searchController.abort();

    state.activeSport = sportId;
    App.storage.setActiveSport(sportId);

    const meta = getActiveSportMeta();
    state.selectedLeague = sportId === 'soccer' ? 'featured' : meta.defaultLeague;
    state.standingsLeague =
      sportId === 'soccer'
        ? state.favoriteLeagues[0] || state.preferences.enabledLeagues[0] || 'esp.1'
        : meta.defaultStandingsLeague;
    state.standingsMode = 'table';
    state.statusFilter = state.activeView === 'results' ? 'finished' : 'all';
    state.matches = [];
    state.matchesById = new Map();
    state.scoreSnapshot = new Map();
    state.matchesError = null;
    state.demoMode = false;
    state.standingsData = null;
    state.upcomingRoundsData = null;
    state.leadersData = null;
    state.standingsError = null;
    state.searchQuery = '';
    state.searchLeagueShortcut = null;
    state.searchResults = [];
    state.playerSearchResults = [];
    state.searchMode = meta.supportsFollowTeams ? 'all' : 'players';
    state.suggestedTeams = sportId === 'soccer' ? state.soccerSuggestedTeams : meta.suggestedTeams || [];

    if (ui.pageSearchInput) ui.pageSearchInput.value = '';
    if (ui.headerSearchInput) ui.headerSearchInput.value = '';

    syncSportChrome();
    renderSportBar(true);
    renderLeagueFilters();
    renderSidebar();

    if (state.activeView === 'today' || state.activeView === 'results') {
      loadMatches();
    } else if (state.activeView === 'standings') {
      loadStandings();
    } else if (state.activeView === 'following') {
      renderFollowingView();
      ensureFollowedSchedulesLoaded();
    } else if (state.activeView === 'search') {
      renderSearchView();
    }
  }

  // === Render: cabecera, pestañas y filtros ===
  function renderMastheadDate() {
    const todayKey = App.config.getTodayKey();
    ui.editionDate.textContent = App.config.formatLongDate(todayKey);
    ui.userTimezone.textContent = App.config.getUserTimezone();
  }

  function renderFollowingBadge() {
    ui.followingBadge.textContent = String(state.followedTeams.length);
  }

  function renderAlertIndicator() {
    ui.alertsActiveDot.hidden = !state.preferences.alertsEnabled;
  }

  function renderLiveSummary() {
    const sportMeta = getActiveSportMeta();
    const liveCount = state.matches.filter((m) => m.state === 'in').length;
    if (liveCount > 0 && state.activeView === 'today' && state.selectedDate === App.config.getTodayKey()) {
      const label =
        liveCount === 1
          ? `1 ${sportMeta.eventUnit} en vivo`
          : `${liveCount} ${sportMeta.eventUnitPlural} en vivo`;
      ui.liveSummary.replaceChildren(
        App.dom.el('span', { className: 'live-dot', 'aria-hidden': 'true' }),
        document.createTextNode(label),
      );
      ui.liveSummary.classList.add('has-live');
    } else {
      ui.liveSummary.replaceChildren();
      ui.liveSummary.classList.remove('has-live');
    }
  }

  function renderQuickDates() {
    const todayKey = App.config.getTodayKey();
    const yesterdayKey = App.config.addDays(todayKey, -1);
    const tomorrowKey = App.config.addDays(todayKey, 1);
    const twoDaysAgoKey = App.config.addDays(todayKey, -2);
    const items = [];

    if (state.activeView === 'results') {
      items.push({
        kind: 'range7',
        label: 'Últimos 7 días',
        active: state.recentRangeMode,
      });
      items.push({
        kind: 'date',
        dateKey: yesterdayKey,
        label: 'Ayer',
        active: !state.recentRangeMode && state.selectedDate === yesterdayKey,
      });
      if (!state.recentRangeMode && state.selectedDate !== yesterdayKey && state.selectedDate !== twoDaysAgoKey) {
        items.push({
          kind: 'date',
          dateKey: state.selectedDate,
          label: App.config.formatShortDate(state.selectedDate),
          active: true,
        });
      } else {
        items.push({
          kind: 'date',
          dateKey: twoDaysAgoKey,
          label: 'Anteayer',
          active: !state.recentRangeMode && state.selectedDate === twoDaysAgoKey,
        });
      }
    } else {
      const isStandardDay =
        state.selectedDate === yesterdayKey ||
        state.selectedDate === todayKey ||
        state.selectedDate === tomorrowKey;

      if (isStandardDay) {
        items.push(
          { kind: 'date', dateKey: yesterdayKey, label: 'Ayer', active: state.selectedDate === yesterdayKey },
          { kind: 'date', dateKey: todayKey, label: 'Hoy', active: state.selectedDate === todayKey },
          { kind: 'date', dateKey: tomorrowKey, label: 'Mañana', active: state.selectedDate === tomorrowKey },
        );
      } else {
        items.push(
          { kind: 'date', dateKey: todayKey, label: 'Hoy', active: false },
          {
            kind: 'date',
            dateKey: state.selectedDate,
            label: `${App.config.formatWeekdayShort(state.selectedDate)} ${App.config.formatShortDate(state.selectedDate)}`,
            active: true,
          },
        );
      }
    }

    const buttons = items.map((item) =>
      App.dom.el('button', {
        type: 'button',
        className: `quick-date-btn${item.active ? ' is-active' : ''}`,
        text: item.label,
        dataset:
          item.kind === 'range7'
            ? { action: 'select-recent-range' }
            : { action: 'select-date', dateKey: item.dateKey },
      }),
    );

    ui.quickDates.replaceChildren(...buttons);
    ui.dateInput.value = state.selectedDate;
  }

  function getMatchesLeagueGroups() {
    if (state.activeSport !== 'soccer') {
      const sportMeta = getActiveSportMeta();
      const leagues = sportMeta.leagues || [];
      return [
        {
          title: '',
          items: leagues.map((l) => ({ slug: l.slug, label: l.name, sub: l.region || '', isFav: false })),
        },
      ];
    }

    const activeLeagues = App.storage.getOrderedEnabledLeagues();
    const favSet = getFavoriteLeagueSet();
    const isCustom = activeLeagues.length < App.config.LEAGUES.length;
    const sortedActive = activeLeagues.toSorted((a, b) => (favSet.has(a.slug) ? 0 : 1) - (favSet.has(b.slug) ? 0 : 1));

    const feedItems = [
      {
        slug: 'featured',
        label: isCustom ? `Mis ligas (${activeLeagues.length})` : 'Europa + Latam',
        sub: 'Portada principal',
        isFav: false,
      },
      ...(state.favoriteLeagues.length > 0
        ? [{ slug: 'favorites', label: `Favoritas (${state.favoriteLeagues.length})`, sub: 'Solo tus ligas con estrella', isFav: true }]
        : []),
      { slug: 'global', label: 'Global (todas)', sub: 'Todas las ligas del mundo', isFav: false },
    ];

    return [
      { title: 'Portada', items: feedItems },
      {
        title: 'Competiciones',
        items: sortedActive.map((l) => ({
          slug: l.slug,
          label: l.name,
          sub: l.region || '',
          isFav: favSet.has(l.slug),
        })),
      },
    ];
  }

  function getStandingsLeagueGroups() {
    if (state.activeSport !== 'soccer') {
      const sportMeta = getActiveSportMeta();
      const leagues = sportMeta.leagues || [];
      return [
        {
          title: '',
          items: leagues.map((l) => ({ slug: l.slug, label: l.name, sub: l.region || '', isFav: false })),
        },
      ];
    }

    const favSet = getFavoriteLeagueSet();
    const orderedLeagues = state.preferences.leagueOrder
      .map((slug) => App.config.LEAGUE_MAP.get(slug))
      .filter(Boolean)
      .toSorted((a, b) => (favSet.has(a.slug) ? 0 : 1) - (favSet.has(b.slug) ? 0 : 1));

    return [
      {
        title: '',
        items: orderedLeagues.map((l) => ({
          slug: l.slug,
          label: l.name,
          sub: l.region || '',
          isFav: favSet.has(l.slug),
        })),
      },
    ];
  }

  function renderLeagueFilters() {
    if (!ui.leaguePickerLabel) return;

    if (state.activeSport !== 'soccer') {
      const sportMeta = getActiveSportMeta();
      const leagues = sportMeta.leagues || [];
      if (!leagues.some((l) => l.slug === state.selectedLeague)) {
        state.selectedLeague = sportMeta.defaultLeague;
      }
      if (ui.leagueSelectWrap) {
        ui.leagueSelectWrap.hidden = leagues.length <= 1;
      }
      const cur = leagues.find((l) => l.slug === state.selectedLeague) || leagues[0];
      ui.leaguePickerLabel.textContent = cur ? cur.name : sportMeta.name;
      updateMatchesToolbarVisibility();
      return;
    }

    if (ui.leagueSelectWrap) {
      ui.leagueSelectWrap.hidden = false;
    }

    const activeLeagues = App.storage.getOrderedEnabledLeagues();
    const isCustom = activeLeagues.length < App.config.LEAGUES.length;

    if (state.selectedLeague === 'favorites' && state.favoriteLeagues.length === 0) {
      state.selectedLeague = 'featured';
    } else if (
      state.selectedLeague !== 'featured' &&
      state.selectedLeague !== 'favorites' &&
      state.selectedLeague !== 'global' &&
      !activeLeagues.some((l) => l.slug === state.selectedLeague)
    ) {
      state.selectedLeague = 'featured';
    }

    let label;
    if (state.selectedLeague === 'featured') {
      label = isCustom ? `Mis ligas (${activeLeagues.length})` : 'Europa + Latam';
    } else if (state.selectedLeague === 'favorites') {
      label = `★ Favoritas (${state.favoriteLeagues.length})`;
    } else if (state.selectedLeague === 'global') {
      label = 'Global (todas)';
    } else {
      const meta = App.config.LEAGUE_MAP.get(state.selectedLeague);
      label = meta ? meta.name : state.selectedLeague;
    }

    ui.leaguePickerLabel.textContent = label;
    updateMatchesToolbarVisibility();
  }

  function updateMatchesToolbarVisibility() {
    if (!ui.matchesToolbar) return;
    const selectVisible = ui.leagueSelectWrap ? !ui.leagueSelectWrap.hidden : false;
    const anyChipVisible = ui.statusFilters
      ? Array.from(ui.statusFilters.querySelectorAll('[data-status]')).some((b) => !b.hidden)
      : false;
    ui.matchesToolbar.hidden = !selectVisible && !anyChipVisible;
  }

  function renderStatusFilters() {
    const sportMeta = getActiveSportMeta();
    const liveCount = state.matches.filter((m) => m.state === 'in').length;
    const buttons = ui.statusFilters.querySelectorAll('[data-status]');
    buttons.forEach((btn) => {
      const status = btn.dataset.status;
      btn.classList.toggle('is-active', status === state.statusFilter);
      btn.setAttribute('aria-pressed', status === state.statusFilter ? 'true' : 'false');
      if (status === 'following' && !sportMeta.supportsFollowTeams) {
        btn.hidden = true;
      } else if (state.activeView === 'results') {
        btn.hidden = status === 'live';
      } else {
        btn.hidden = false;
      }

      if (status === 'live') {
        const textSpan = btn.querySelector('span:last-child');
        if (textSpan) {
          textSpan.textContent = liveCount > 0 ? `En vivo (${liveCount})` : 'En vivo';
        }
      }
    });
    updateMatchesToolbarVisibility();
  }

  function renderMatchesHeader() {
    const todayKey = App.config.getTodayKey();
    const sportMeta = getActiveSportMeta();
    const isSoccer = state.activeSport === 'soccer';
    if (state.activeView === 'results') {
      ui.matchesHeading.textContent = isSoccer ? 'Resultados pasados' : `${sportMeta.name} · Resultados`;
      ui.matchesSubtitle.textContent = state.recentRangeMode
        ? isSoccer
          ? 'Encuentros finalizados en los últimos 7 días en tus ligas seleccionadas'
          : `Últimos resultados recientes de ${sportMeta.name}`
        : `Resultados del ${App.config.formatLongDate(state.selectedDate)}`;
    } else if (state.selectedDate === todayKey) {
      if (sportMeta.kind === 'racing') {
        ui.matchesHeading.textContent = 'Fórmula 1 · Gran Premio';
        ui.matchesSubtitle.textContent = 'Sesiones, clasificación y carrera en tu hora local';
      } else if (sportMeta.kind === 'mma') {
        ui.matchesHeading.textContent = 'UFC · Cartelera';
        ui.matchesSubtitle.textContent = 'Combates del evento actual en tu hora local';
      } else {
        ui.matchesHeading.textContent = isSoccer ? 'Partidos del día' : `${sportMeta.name} · Hoy`;
        ui.matchesSubtitle.textContent = 'Marcadores en vivo y horarios en tu hora local';
      }
    } else {
      ui.matchesHeading.textContent = isSoccer ? 'Agenda de partidos' : `${sportMeta.name} · Agenda`;
      ui.matchesSubtitle.textContent = `${App.config.formatLongDate(state.selectedDate)} · Hora local`;
    }
  }

  function getFilteredMatches() {
    const followedSet = getFollowedIdSet();
    return state.matches.filter((m) => {
      if (state.activeView === 'results' && !(m.state === 'post' || m.completed)) {
        return false;
      }
      if (state.statusFilter === 'live') return m.state === 'in';
      if (state.statusFilter === 'finished') return m.state === 'post' || m.completed;
      if (state.statusFilter === 'scheduled') return m.state === 'pre' && !m.completed;
      if (state.statusFilter === 'following') {
        return followedSet.has(String(m.home.id)) || followedSet.has(String(m.away.id));
      }
      return true;
    });
  }

  function renderMatchesFeed() {
    renderMatchesHeader();
    renderLiveSummary();
    renderStatusFilters();
    renderQuickDates();

    if (state.demoMode) {
      ui.matchesNotice.replaceChildren(
        App.dom.createNoticeBanner(
          'Mostrando datos de demostración (sin conexión a marcadores en vivo).',
          'Reintentar conexión real',
          'retry-load',
        ),
      );
    } else {
      ui.matchesNotice.replaceChildren();
    }

    if (state.loadingMatches) {
      ui.matchesContainer.setAttribute('aria-busy', 'true');
      ui.matchesContainer.replaceChildren(App.dom.createSkeletonFeed(2, 4));
      return;
    }

    ui.matchesContainer.setAttribute('aria-busy', 'false');

    if (state.matchesError) {
      const errBtns = [{ label: 'Reintentar ahora', primary: true, dataset: { action: 'retry-load' } }];
      if (state.activeSport === 'soccer') {
        errBtns.push({ label: 'Ver demostración', primary: false, dataset: { action: 'enable-demo' } });
      }
      ui.matchesContainer.replaceChildren(
        App.dom.createEmptyState({
          title: 'No pudimos conectar con los marcadores',
          description:
            state.activeSport === 'soccer'
              ? 'Verifica tu conexión a internet o vuelve a intentarlo en unos segundos. También puedes probar el modo demostración para explorar la interfaz.'
              : 'Verifica tu conexión a internet o vuelve a intentarlo en unos segundos.',
          buttons: errBtns,
        }),
      );
      return;
    }

    const sportMeta = getActiveSportMeta();
    const filtered = getFilteredMatches();
    const followedSet = getFollowedIdSet();

    if (filtered.length === 0) {
      if (state.statusFilter === 'following') {
        const sportFollowedCount = followedSet.size;
        if (sportFollowedCount === 0) {
          ui.matchesContainer.replaceChildren(
            App.dom.createEmptyState({
              title: `Todavía no sigues equipos de ${sportMeta.name}`,
              description: `Busca tus equipos favoritos de ${sportMeta.name} y márcalos con la estrella para ver todos sus partidos aquí.`,
              buttons: [{ label: 'Buscar equipos', primary: true, dataset: { action: 'go-search' } }],
            }),
          );
        } else {
          ui.matchesContainer.replaceChildren(
            App.dom.createEmptyState({
              title: 'Tus equipos no juegan en esta fecha',
              description: 'Prueba ver todos los partidos de la jornada o revisa la pestaña "Mis equipos" para ver sus próximos encuentros.',
              buttons: [
                { label: 'Ver todos los partidos', primary: true, dataset: { action: 'reset-status' } },
                { label: 'Ir a Mis equipos', primary: false, dataset: { action: 'go-following' } },
              ],
            }),
          );
        }
        return;
      }

      if (state.statusFilter === 'live') {
        ui.matchesContainer.replaceChildren(
          App.dom.createEmptyState({
            title: `No hay ${sportMeta.eventUnitPlural} en vivo en este momento`,
            description: 'Cuando empiece algún encuentro aparecerá aquí automáticamente.',
            buttons: [{ label: 'Ver toda la jornada', primary: true, dataset: { action: 'reset-status' } }],
          }),
        );
        return;
      }

      const emptyButtons = [];
      const curLeagueMeta = App.config.getLeagueMeta(state.activeSport, state.selectedLeague);
      if (curLeagueMeta) {
        const isCal = sportMeta.kind === 'racing' || sportMeta.kind === 'mma' || sportMeta.kind === 'tennis';
        emptyButtons.push({
          label: isCal ? `Ver calendario de ${curLeagueMeta.shortName}` : `Ver próximas jornadas de ${curLeagueMeta.shortName}`,
          primary: true,
          dataset: { action: 'jump-league-upcoming', leagueSlug: curLeagueMeta.slug },
        });
      }
      if (state.activeSport === 'soccer') {
        if (state.selectedLeague === 'favorites') {
          emptyButtons.push({
            label: 'Ver todas (Europa + Latam)',
            primary: true,
            dataset: { action: 'select-league', leagueSlug: 'featured' },
          });
        } else if (state.selectedLeague !== 'global') {
          emptyButtons.push({
            label: 'Ver feed Global (todas las ligas)',
            primary: emptyButtons.length === 0,
            dataset: { action: 'select-league', leagueSlug: 'global' },
          });
        }
      }
      if (state.activeView === 'today') {
        emptyButtons.push({
          label: 'Ver resultados de ayer',
          primary: false,
          dataset: { action: 'select-date', dateKey: App.config.addDays(App.config.getTodayKey(), -1) },
        });
      }

      ui.matchesContainer.replaceChildren(
        App.dom.createEmptyState({
          title:
            state.selectedLeague === 'favorites'
              ? 'Tus ligas favoritas no tienen partidos en esta fecha'
              : `Sin ${sportMeta.eventUnitPlural} para esta fecha`,
          description:
            'No hay eventos programados para la fecha elegida. Puedes cambiar de día o revisar el calendario y próximas jornadas.',
          buttons: emptyButtons,
        }),
      );
      return;
    }

    const frag = document.createDocumentFragment();
    const favLeagueSet = state.activeSport === 'soccer' ? getFavoriteLeagueSet() : new Set();

    if (sportMeta.supportsFollowTeams && state.statusFilter !== 'following' && followedSet.size > 0) {
      const followedMatches = filtered.filter(
        (m) => followedSet.has(String(m.home.id)) || followedSet.has(String(m.away.id)),
      );
      if (followedMatches.length > 0) {
        frag.appendChild(
          App.dom.createLeagueGroup(
            'Tus equipos en esta jornada',
            'Seguimiento personal',
            followedMatches,
            followedSet,
            { showDateLabel: state.recentRangeMode, sportId: state.activeSport },
          ),
        );
      }
    }

    const groupFn =
      typeof Object.groupBy === 'function'
        ? Object.groupBy
        : (items, fn) => {
            const out = Object.create(null);
            for (const item of items) {
              const key = fn(item);
              if (!out[key]) out[key] = [];
              out[key].push(item);
            }
            return out;
          };

    const grouped = groupFn(filtered, (m) => `${m.leagueSlug}::${m.leagueName}`);
    const leagueBuckets = Object.values(grouped).toSorted((a, b) => {
      const aFav = favLeagueSet.has(a[0]?.leagueSlug) ? 0 : 1;
      const bFav = favLeagueSet.has(b[0]?.leagueSlug) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;
      const pDiff = (a[0]?.leaguePriority ?? 50) - (b[0]?.leaguePriority ?? 50);
      if (pDiff !== 0) return pDiff;
      return (a[0]?.leagueName || '').localeCompare(b[0]?.leagueName || '', 'es');
    });

    for (const bucket of leagueBuckets) {
      const first = bucket[0];
      frag.appendChild(
        App.dom.createLeagueGroup(first.leagueName, first.leagueRegion, bucket, followedSet, {
          showDateLabel: state.recentRangeMode,
          sportId: state.activeSport,
          leagueSlug: first.leagueSlug,
          isFavoriteLeague: favLeagueSet.has(first.leagueSlug),
        }),
      );
    }

    ui.matchesContainer.replaceChildren(frag);
  }

  // === Render: Vista Tablas de Posiciones ===
  function renderStandingsLeagueFilters() {
    if (!ui.standingsLeaguePickerLabel) return;

    if (state.activeSport !== 'soccer') {
      const sportMeta = getActiveSportMeta();
      const leagues = sportMeta.leagues || [];
      if (!leagues.some((l) => l.slug === state.standingsLeague)) {
        state.standingsLeague = sportMeta.defaultStandingsLeague;
      }
      if (ui.standingsLeagueSelectWrap) {
        ui.standingsLeagueSelectWrap.hidden = leagues.length <= 1;
      }
      const cur = leagues.find((l) => l.slug === state.standingsLeague) || leagues[0];
      ui.standingsLeaguePickerLabel.textContent = cur ? cur.name : sportMeta.name;
      return;
    }

    if (ui.standingsLeagueSelectWrap) {
      ui.standingsLeagueSelectWrap.hidden = false;
    }

    const cur = App.config.LEAGUE_MAP.get(state.standingsLeague);
    ui.standingsLeaguePickerLabel.textContent = cur ? cur.name : state.standingsLeague;
  }

  function openLeaguePicker(target = 'matches') {
    if (!ui.leaguePickerDialog || !ui.leaguePickerBody) return;
    const sportMeta = getActiveSportMeta();
    const isStandings = target === 'standings';
    const groups = isStandings ? getStandingsLeagueGroups() : getMatchesLeagueGroups();
    const selected = isStandings ? state.standingsLeague : state.selectedLeague;

    ui.leaguePickerKicker.textContent = sportMeta.name;
    ui.leaguePickerTitle.textContent = isStandings ? 'Elegir competición' : 'Filtrar por competición';
    ui.leaguePickerBody.replaceChildren(
      App.dom.createLeaguePickerBody(groups, selected, target),
    );
    if (!ui.leaguePickerDialog.open) {
      ui.leaguePickerDialog.showModal();
    }
  }

  function renderStandingsModeToggle() {
    if (!ui.standingsModeToggle) return;
    ui.standingsModeToggle.querySelectorAll('[data-standings-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.standingsMode === state.standingsMode ? 'true' : 'false');
    });
  }

  function renderStandingsView() {
    renderStandingsLeagueFilters();
    renderStandingsModeToggle();
    const sportMeta = getActiveSportMeta();
    const meta = App.config.getLeagueMeta(state.activeSport, state.standingsLeague);
    const m0 = sportMeta.leaderModes?.[0];
    const m1 = sportMeta.leaderModes?.[1];
    const modeLabel =
      state.standingsMode === 'upcoming'
        ? sportMeta.kind === 'tennis'
          ? 'Próximos torneos'
          : sportMeta.kind === 'racing'
            ? 'Calendario de Grandes Premios'
            : 'Próximas jornadas'
        : state.standingsMode === 'scorers'
          ? `Líderes en ${m0?.label || 'estadísticas'}`
          : state.standingsMode === 'assists'
            ? `Líderes en ${m1?.label || 'estadísticas'}`
            : sportMeta.kind === 'tennis'
              ? 'Ranking oficial'
              : sportMeta.kind === 'racing'
                ? 'Campeonato de Pilotos y Constructores'
                : sportMeta.kind === 'mma'
                  ? 'Calendario de carteleras'
                  : 'Tabla de posiciones';

    ui.standingsSubtitle.textContent = meta
      ? `${modeLabel} · ${meta.name} (${meta.region})`
      : 'Clasificación, próximas jornadas y líderes por competición.';

    if (state.standingsLoading) {
      ui.standingsContainer.replaceChildren(App.dom.createSkeletonFeed(1, 6));
      return;
    }

    if (state.standingsError) {
      ui.standingsContainer.replaceChildren(
        App.dom.createEmptyState({
          title: 'No se pudieron cargar los datos de esta competición',
          description: 'Verifica tu conexión o intenta nuevamente en unos segundos.',
          buttons: [{ label: 'Reintentar', primary: true, dataset: { action: 'retry-standings' } }],
        }),
      );
      return;
    }

    const isFav = state.activeSport === 'soccer' && getFavoriteLeagueSet().has(state.standingsLeague);

    if (state.standingsMode === 'table') {
      const sd = state.standingsData;
      const hasContent =
        sd &&
        ((sd.groups && sd.groups.length > 0) ||
          (sd.ranks && sd.ranks.length > 0) ||
          (sd.drivers && sd.drivers.length > 0) ||
          (sd.constructors && sd.constructors.length > 0) ||
          (sd.calendarEvents && sd.calendarEvents.length > 0));

      if (!hasContent) {
        ui.standingsContainer.replaceChildren(
          App.dom.createEmptyState({
            title: 'Sin clasificación disponible en este momento',
            description: 'Esta competición aún no tiene fase de tabla activa o se encuentra entre temporadas.',
          }),
        );
        return;
      }

      ui.standingsContainer.replaceChildren(
        App.dom.createStandingsView(state.standingsData, getFollowedIdSet(), isFav),
      );
      return;
    }

    if (state.standingsMode === 'upcoming') {
      const ur = state.upcomingRoundsData;
      const hasUpcoming =
        ur && ((ur.rounds && ur.rounds.length > 0) || (ur.calendarEvents && ur.calendarEvents.length > 0));

      if (!hasUpcoming) {
        ui.standingsContainer.replaceChildren(
          App.dom.createEmptyState({
            title: 'Sin próximos eventos programados',
            description: 'No hay próximas jornadas o fechas publicadas todavía para esta competición.',
            buttons: [
              {
                label: 'Ver clasificación',
                primary: true,
                dataset: { action: 'select-standings-mode', standingsMode: 'table' },
              },
            ],
          }),
        );
        return;
      }

      ui.standingsContainer.replaceChildren(
        App.dom.createUpcomingRoundsView(state.upcomingRoundsData, getFollowedIdSet(), isFav),
      );
      return;
    }

    const list =
      state.standingsMode === 'scorers'
        ? state.leadersData?.scorers || []
        : state.leadersData?.assists || [];

    if (!state.leadersData || list.length === 0) {
      ui.standingsContainer.replaceChildren(
        App.dom.createEmptyState({
          title: 'Sin líderes disponibles para esta competición',
          description: 'Prueba ver la tabla de posiciones o seleccionar otra liga.',
          buttons: [
            {
              label: 'Ver tabla de posiciones',
              primary: true,
              dataset: { action: 'select-standings-mode', standingsMode: 'table' },
            },
          ],
        }),
      );
      return;
    }

    ui.standingsContainer.replaceChildren(
      App.dom.createLeadersView(state.leadersData, state.standingsMode, getFollowedIdSet(), isFav),
    );
  }

  async function loadStandings(options = {}) {
    const { forceRefresh = false } = options;
    if (state.standingsController) state.standingsController.abort();
    state.standingsController = new AbortController();

    state.standingsLoading = true;
    state.standingsError = null;
    renderStandingsView();

    try {
      const apiOpts = {
        sportId: state.activeSport,
        forceRefresh,
        signal: state.standingsController.signal,
      };
      if (state.standingsMode === 'table') {
        const data = await App.api.fetchLeagueStandings(state.standingsLeague, apiOpts);
        state.standingsData = data;
      } else if (state.standingsMode === 'upcoming') {
        const data = await App.api.fetchLeagueUpcomingRounds(state.standingsLeague, apiOpts);
        state.upcomingRoundsData = data;
        // Registrar los próximos partidos en matchesById para poder abrir su modal al hacer clic
        for (const round of data.rounds || []) {
          for (const m of round.matches || []) {
            state.matchesById.set(m.id, m);
          }
        }
      } else {
        const data = await App.api.fetchLeagueLeaders(state.standingsLeague, apiOpts);
        state.leadersData = data;
      }
      state.standingsLoading = false;
      renderStandingsView();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      state.standingsLoading = false;
      state.standingsError = err;
      if (state.standingsMode === 'table') state.standingsData = null;
      else if (state.standingsMode === 'upcoming') state.upcomingRoundsData = null;
      else state.leadersData = null;
      renderStandingsView();
    }
  }

  // === Render: Barra lateral ===
  function renderSidebar() {
    const sportMeta = getActiveSportMeta();
    const followedInSport = state.followedTeams.filter((t) => (t.sport || 'soccer') === state.activeSport);
    const sidebarTeams =
      sportMeta.supportsFollowTeams && followedInSport.length > 0
        ? followedInSport
        : state.followedTeams;
    const followedSet = getFollowedIdSet();

    if (sidebarTeams.length === 0) {
      ui.sidebarFollowingList.replaceChildren(
        App.dom.el('p', {
          className: 'sidebar-hint',
          text: 'Aún no sigues equipos. Toca cualquier estrella para armar tu portada personal.',
        }),
      );
    } else {
      ui.sidebarFollowingList.replaceChildren(
        ...sidebarTeams.map((team) => App.dom.createSidebarTeamItem(team, true)),
      );
    }

    if (state.activeSport === 'soccer') {
      const favLeagueMetas = state.favoriteLeagues
        .map((slug) => App.config.LEAGUE_MAP.get(slug))
        .filter(Boolean);

      if (favLeagueMetas.length === 0) {
        ui.sidebarFavLeaguesList.replaceChildren(
          App.dom.el('p', {
            className: 'sidebar-hint',
            text: 'Marca la estrella en cualquier competición para fijarla arriba en tu portada.',
          }),
        );
      } else {
        ui.sidebarFavLeaguesList.replaceChildren(
          ...favLeagueMetas.map((league) => App.dom.createSidebarLeagueItem(league)),
        );
      }
    }

    if (!sportMeta.supportsFollowTeams) {
      const athletes = sportMeta.suggestedPlayers || [];
      if (athletes.length > 0) {
        ui.sidebarSuggestionsList.replaceChildren(
          ...athletes.slice(0, 5).map((p) => App.dom.createPlayerCard(p)),
        );
      } else {
        ui.sidebarSuggestionsList.replaceChildren(
          App.dom.el('p', { className: 'sidebar-hint', text: `Usa el buscador para encontrar fichas de ${sportMeta.name}.` }),
        );
      }
      return;
    }

    const suggestions = state.suggestedTeams
      .filter((t) => !followedSet.has(String(t.id)))
      .slice(0, 6);

    if (suggestions.length === 0) {
      ui.sidebarSuggestionsList.replaceChildren(
        App.dom.el('p', { className: 'sidebar-hint', text: 'Ya sigues todos los equipos sugeridos. Usa el buscador para encontrar más.' }),
      );
    } else {
      ui.sidebarSuggestionsList.replaceChildren(
        ...suggestions.map((team) => App.dom.createSidebarTeamItem(team, false)),
      );
    }
  }

  // === Render: Vista Mis equipos ===
  function renderFollowingView() {
    const sportMeta = getActiveSportMeta();
    const teamsInSport = state.followedTeams.filter((t) => (t.sport || 'soccer') === state.activeSport);
    const starterTeams = sportMeta.supportsFollowTeams && state.suggestedTeams.length > 0
      ? state.suggestedTeams
      : state.soccerSuggestedTeams;

    if (state.followedTeams.length === 0) {
      const starterGrid = App.dom.el(
        'div',
        { className: 'team-grid' },
        ...starterTeams.map((team) => App.dom.createTeamCard(team, false)),
      );

      ui.followingContainer.replaceChildren(
        App.dom.createEmptyState({
          title: 'Arma tu lista de equipos favoritos',
          description:
            'Sigue a tus equipos favoritos de Fútbol, NBA, MLB, NFL o NHL para ver aquí su racha, último resultado y próximo partido.',
          buttons: [{ label: 'Buscar cualquier equipo', primary: true, dataset: { action: 'go-search' } }],
        }),
        App.dom.el('h2', { className: 'detail-heading', text: `Equipos sugeridos (${sportMeta.supportsFollowTeams ? sportMeta.name : 'Fútbol'})` }),
        starterGrid,
      );
      return;
    }

    const effectiveScope = sportMeta.supportsFollowTeams ? state.followingScope : 'all';
    const listToShow = effectiveScope === 'sport' ? teamsInSport : state.followedTeams;
    const distinctSports = new Set(state.followedTeams.map((t) => t.sport || 'soccer'));

    const frag = document.createDocumentFragment();
    if (sportMeta.supportsFollowTeams && (distinctSports.size > 1 || teamsInSport.length !== state.followedTeams.length)) {
      frag.appendChild(
        App.dom.el(
          'div',
          { className: 'following-scope-bar', role: 'group', ariaLabel: 'Filtrar equipos seguidos por deporte' },
          App.dom.el('button', {
            type: 'button',
            className: `pill${effectiveScope === 'all' ? ' is-active' : ''}`,
            text: `Todos los deportes (${state.followedTeams.length})`,
            dataset: { action: 'set-following-scope', scope: 'all' },
          }),
          App.dom.el('button', {
            type: 'button',
            className: `pill${effectiveScope === 'sport' ? ' is-active' : ''}`,
            text: `Solo ${sportMeta.shortName} (${teamsInSport.length})`,
            dataset: { action: 'set-following-scope', scope: 'sport' },
          }),
        ),
      );
    }

    if (listToShow.length === 0) {
      const starterGrid = App.dom.el(
        'div',
        { className: 'team-grid' },
        ...starterTeams.map((team) => App.dom.createTeamCard(team, false)),
      );
      frag.appendChild(
        App.dom.createEmptyState({
          title: `Aún no sigues equipos de ${sportMeta.name}`,
          description: `Puedes elegir un equipo sugerido de ${sportMeta.name} abajo o ver todos tus equipos de otros deportes.`,
          buttons: [
            { label: `Ver todos (${state.followedTeams.length})`, primary: true, dataset: { action: 'set-following-scope', scope: 'all' } },
            { label: `Buscar en ${sportMeta.name}`, primary: false, dataset: { action: 'go-search' } },
          ],
        }),
      );
      frag.appendChild(App.dom.el('h2', { className: 'detail-heading', text: `Equipos sugeridos de ${sportMeta.name}` }));
      frag.appendChild(starterGrid);
      ui.followingContainer.replaceChildren(frag);
      return;
    }

    const showSportTag = effectiveScope === 'all' && distinctSports.size > 1;
    const cards = listToShow.map((team) => {
      const scheduleEntry = state.scheduleCache.get(getScheduleCacheKey(team));
      return App.dom.createFollowedTeamCard(team, scheduleEntry, { showSportTag });
    });

    frag.appendChild(App.dom.el('div', { className: 'following-cards' }, ...cards));
    ui.followingContainer.replaceChildren(frag);
  }

  async function ensureFollowedSchedulesLoaded() {
    const toLoad = state.followedTeams.filter((team) => {
      const entry = state.scheduleCache.get(getScheduleCacheKey(team));
      return !entry || (!entry.loading && !entry.data && entry.error);
    });

    if (toLoad.length === 0) return;

    toLoad.forEach((team) => {
      state.scheduleCache.set(getScheduleCacheKey(team), { loading: true, error: null, data: null });
    });
    renderFollowingView();

    await Promise.allSettled(
      toLoad.map(async (team) => {
        const key = getScheduleCacheKey(team);
        try {
          const data = await App.api.fetchTeamSchedule(team.id, team.leagueSlug, {
            sportId: team.sport || 'soccer',
          });
          state.scheduleCache.set(key, { loading: false, error: null, data });
        } catch (err) {
          state.scheduleCache.set(key, { loading: false, error: err, data: null });
        }
        if (state.activeView === 'following') {
          renderFollowingView();
        }
      }),
    );
  }

  // === Render: Vista Buscar equipos y jugadores ===
  function renderSearchModeToggle() {
    if (!ui.searchModeToggle) return;
    ui.searchModeToggle.querySelectorAll('[data-search-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.searchMode === state.searchMode ? 'true' : 'false');
    });
  }

  function renderSearchLeagueShortcuts() {
    const sportMeta = getActiveSportMeta();
    const showShortcuts = sportMeta.supportsFollowTeams && state.searchMode !== 'players';
    ui.searchLeagueShortcuts.hidden = !showShortcuts;
    if (!showShortcuts) return;
    const shortcuts =
      state.activeSport === 'soccer'
        ? App.config.DIRECTORY_LEAGUES.map((slug) => App.config.LEAGUE_MAP.get(slug)).filter(Boolean)
        : sportMeta.leagues || [];
    const nodes = shortcuts.map((league) =>
      App.dom.el('button', {
        type: 'button',
        className: `pill${state.searchLeagueShortcut === league.slug ? ' is-active' : ''}`,
        text: league.shortName,
        dataset: { action: 'browse-league-teams', leagueSlug: league.slug },
      }),
    );
    ui.searchLeagueShortcuts.replaceChildren(...nodes);
  }

  function buildSearchSection(headingText, cards) {
    return App.dom.el(
      'section',
      { className: 'search-group-section' },
      headingText ? App.dom.el('h2', { className: 'detail-heading', text: headingText }) : null,
      App.dom.el('div', { className: 'team-grid' }, ...cards),
    );
  }

  function renderSearchView() {
    renderSearchModeToggle();
    renderSearchLeagueShortcuts();
    const sportMeta = getActiveSportMeta();
    const followedSet = getFollowedIdSet();
    const suggestedPlayers = sportMeta.suggestedPlayers || [];
    const effectiveMode = sportMeta.supportsFollowTeams ? state.searchMode : 'players';

    if (state.searchLoading) {
      ui.searchStatus.textContent =
        effectiveMode === 'players'
          ? `Buscando deportistas de ${sportMeta.name}…`
          : effectiveMode === 'teams'
            ? `Buscando equipos de ${sportMeta.name}…`
            : `Buscando equipos y jugadores de ${sportMeta.name}…`;
      ui.searchResults.replaceChildren(App.dom.createSkeletonFeed(1, 3));
      return;
    }

    if (!state.searchQuery && !state.searchLeagueShortcut) {
      const blocks = [];
      if (effectiveMode === 'players') {
        ui.searchStatus.textContent = `Destacados de ${sportMeta.name} — escribe arriba cualquier nombre para ver su ficha.`;
        if (suggestedPlayers.length > 0) {
          blocks.push(
            buildSearchSection(
              '',
              suggestedPlayers.map((p) => App.dom.createPlayerCard(p)),
            ),
          );
        }
      } else if (effectiveMode === 'teams') {
        ui.searchStatus.textContent = `Equipos populares de ${sportMeta.name} — escribe arriba o elige una liga para explorar todos.`;
        blocks.push(
          buildSearchSection(
            '',
            state.suggestedTeams.map((t) => App.dom.createTeamCard(t, followedSet.has(String(t.id)))),
          ),
        );
      } else {
        ui.searchStatus.textContent = `Escribe arriba para buscar cualquier jugador o equipo de ${sportMeta.name}.`;
        if (suggestedPlayers.length > 0) {
          blocks.push(
            buildSearchSection(
              'Jugadores destacados',
              suggestedPlayers.map((p) => App.dom.createPlayerCard(p)),
            ),
          );
        }
        if (state.suggestedTeams.length > 0) {
          blocks.push(
            buildSearchSection(
              'Equipos populares',
              state.suggestedTeams.map((t) => App.dom.createTeamCard(t, followedSet.has(String(t.id)))),
            ),
          );
        }
      }
      ui.searchResults.replaceChildren(...blocks);
      return;
    }

    if (state.searchLeagueShortcut) {
      const league = App.config.getLeagueMeta(state.activeSport, state.searchLeagueShortcut);
      if (state.searchResults.length === 0) {
        ui.searchStatus.textContent = '';
        ui.searchResults.replaceChildren(
          App.dom.createEmptyState({
            title: 'Sin equipos encontrados',
            description: 'Intenta con otra competición o escribe el nombre directamente arriba.',
          }),
        );
        return;
      }
      ui.searchStatus.textContent = `${state.searchResults.length} equipos en ${league?.name || state.searchLeagueShortcut}`;
      ui.searchResults.replaceChildren(
        buildSearchSection(
          '',
          state.searchResults.map((t) => App.dom.createTeamCard(t, followedSet.has(String(t.id)))),
        ),
      );
      return;
    }

    const showPlayers = effectiveMode === 'all' || effectiveMode === 'players';
    const showTeams = effectiveMode === 'all' || effectiveMode === 'teams';
    const players = showPlayers ? state.playerSearchResults : [];
    const teams = showTeams ? state.searchResults : [];

    if (players.length === 0 && teams.length === 0) {
      ui.searchStatus.textContent = '';
      ui.searchResults.replaceChildren(
        App.dom.createEmptyState({
          title: `Sin resultados para "${state.searchQuery}"`,
          description: `Prueba con otro nombre o apellido dentro de ${sportMeta.name}.`,
        }),
      );
      return;
    }

    const summaryParts = [];
    if (players.length > 0) summaryParts.push(`${players.length} deportista${players.length === 1 ? '' : 's'}`);
    if (teams.length > 0) summaryParts.push(`${teams.length} equipo${teams.length === 1 ? '' : 's'}`);
    ui.searchStatus.textContent = `${summaryParts.join(' y ')} para "${state.searchQuery}"`;

    const sections = [];
    if (players.length > 0) {
      sections.push(
        buildSearchSection(
          effectiveMode === 'all' ? `Jugadores (${players.length})` : '',
          players.map((p) => App.dom.createPlayerCard(p)),
        ),
      );
    }
    if (teams.length > 0) {
      sections.push(
        buildSearchSection(
          effectiveMode === 'all' ? `Equipos (${teams.length})` : '',
          teams.map((t) => App.dom.createTeamCard(t, followedSet.has(String(t.id)))),
        ),
      );
    }
    ui.searchResults.replaceChildren(...sections);
  }

  async function executeTeamSearch(query) {
    const trimmed = query.trim();
    state.searchQuery = trimmed;
    state.searchLeagueShortcut = null;

    if (state.searchController) state.searchController.abort();

    if (!trimmed) {
      state.searchLoading = false;
      state.searchResults = [];
      state.playerSearchResults = [];
      renderSearchView();
      return;
    }

    const sportMeta = getActiveSportMeta();
    state.searchController = new AbortController();
    state.searchLoading = true;
    renderSearchView();

    try {
      const reqOpts = { sportId: state.activeSport, signal: state.searchController.signal };
      const [teamsRes, playersRes] = await Promise.allSettled([
        sportMeta.supportsFollowTeams ? App.api.searchTeamsGlobal(trimmed, reqOpts) : Promise.resolve([]),
        App.api.searchPlayersGlobal(trimmed, reqOpts),
      ]);
      if (state.searchController.signal.aborted) return;

      state.searchResults = teamsRes.status === 'fulfilled' ? teamsRes.value : [];
      state.playerSearchResults = playersRes.status === 'fulfilled' ? playersRes.value : [];
      state.searchLoading = false;
      renderSearchView();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      state.searchLoading = false;
      state.searchResults = [];
      state.playerSearchResults = [];
      ui.searchStatus.textContent = 'No se pudo completar la búsqueda. Verifica tu conexión.';
      ui.searchResults.replaceChildren();
    }
  }

  async function browseLeagueTeams(leagueSlug) {
    if (state.searchController) state.searchController.abort();
    state.searchController = new AbortController();
    state.searchQuery = '';
    state.playerSearchResults = [];
    if (state.searchMode === 'players') state.searchMode = 'teams';
    ui.pageSearchInput.value = '';
    state.searchLeagueShortcut = leagueSlug;
    state.searchLoading = true;
    renderSearchView();

    try {
      const teams = await App.api.fetchLeagueTeams(leagueSlug, {
        sportId: state.activeSport,
        signal: state.searchController.signal,
      });
      state.searchResults = teams;
      state.searchLoading = false;
      renderSearchView();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      state.searchLoading = false;
      state.searchResults = [];
      ui.searchStatus.textContent = 'No se pudieron cargar los equipos de esta liga.';
      ui.searchResults.replaceChildren();
    }
  }

  // === Carga de partidos ===
  async function loadMatches(options = {}) {
    const { forceRefresh = false, silent = false, checkAlerts = false } = options;

    if (state.fetchController) state.fetchController.abort();
    state.fetchController = new AbortController();

    state.demoMode = false;
    state.matchesError = null;
    if (!silent) {
      state.loadingMatches = true;
      renderMatchesFeed();
    }

    try {
      let result;
      const apiOpts = {
        sportId: state.activeSport,
        leagueSlug: state.selectedLeague,
        forceRefresh,
        signal: state.fetchController.signal,
      };
      if (state.activeView === 'results' && state.recentRangeMode) {
        result = await App.api.fetchRecentResults(7, apiOpts);
      } else {
        result = await App.api.fetchMatchesForDate(state.selectedDate, apiOpts);
      }

      if (checkAlerts && state.activeView === 'today' && state.selectedDate === App.config.getTodayKey()) {
        detectScoreAlerts(result.matches);
      }
      if (state.activeView === 'today' && state.selectedDate === App.config.getTodayKey()) {
        updateScoreSnapshot(result.matches);
      }

      state.matches = result.matches;
      state.matchesById = new Map(result.matches.map((m) => [m.id, m]));
      state.loadingMatches = false;
      renderMatchesFeed();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      state.loadingMatches = false;
      if (!silent) {
        state.matchesError = err;
        state.matches = [];
        renderMatchesFeed();
      }
    }
  }

  function enableDemoMode() {
    state.demoMode = true;
    state.matchesError = null;
    state.loadingMatches = false;
    const demoList = App.config.buildDemoMatches(state.selectedDate);
    state.matches = demoList;
    state.matchesById = new Map(demoList.map((m) => [m.id, m]));
    renderMatchesFeed();
  }

  // === Cambio de vista principal ===
  function switchView(viewName) {
    state.activeView = viewName;

    ui.navTabs.forEach((tab) => {
      if (tab.dataset.view === viewName) {
        tab.setAttribute('aria-current', 'page');
      } else {
        tab.removeAttribute('aria-current');
      }
    });

    const isMatchesView = viewName === 'today' || viewName === 'results';
    ui.viewMatches.hidden = !isMatchesView;
    ui.viewStandings.hidden = viewName !== 'standings';
    ui.viewFollowing.hidden = viewName !== 'following';
    ui.viewSearch.hidden = viewName !== 'search';

    if (viewName === 'today') {
      state.recentRangeMode = false;
      state.selectedDate = App.config.getTodayKey();
      state.statusFilter = 'all';
      loadMatches();
    } else if (viewName === 'results') {
      state.recentRangeMode = true;
      state.selectedDate = App.config.addDays(App.config.getTodayKey(), -1);
      state.statusFilter = 'finished';
      loadMatches();
    } else if (viewName === 'standings') {
      loadStandings();
    } else if (viewName === 'following') {
      renderFollowingView();
      ensureFollowedSchedulesLoaded();
    } else if (viewName === 'search') {
      renderSearchView();
      if (window.innerWidth >= 640) {
        ui.pageSearchInput.focus();
      }
    }
  }

  // === Modales: Detalle de partido, Ficha de equipo y Personalización ===
  function renderActiveMatchDialog() {
    if (!state.activeMatchDialog) return;
    const { match, summaryState, activeTab, selectedPlayerKey, commentaryFilter } = state.activeMatchDialog;
    ui.matchDialogBody.replaceChildren(
      App.dom.createMatchDialogBody(match, summaryState, getFollowedIdSet(match.sport || state.activeSport), {
        activeTab,
        lineupMode: state.lineupMode,
        selectedPlayerKey,
        commentaryFilter,
      }),
    );
  }

  function registerScheduleMatches(scheduleData) {
    if (!scheduleData) return;
    for (const list of [scheduleData.pastMatches, scheduleData.liveMatches, scheduleData.upcomingMatches]) {
      for (const m of list || []) {
        if (m?.id) state.matchesById.set(String(m.id), m);
      }
    }
  }

  async function openMatchModal(matchId, options = {}) {
    const { preserveTab = false, forceRefresh = false } = options;
    const idStr = String(matchId);
    const match =
      state.matchesById.get(idStr) ||
      (state.activeMatchDialog?.match?.id === idStr ? state.activeMatchDialog.match : null);
    if (!match) return;

    if (ui.teamDialog?.open) {
      ui.teamDialog.close();
    }

    const matchSport = match.sport || state.activeSport || 'soccer';
    const skipSummaryFetch = Boolean(match.isDemo || match.kind === 'racing-session' || match.isAthleteMatch);

    ui.matchDialogLeague.textContent = [match.leagueName, match.leagueRegion].filter(Boolean).join(' · ');
    ui.matchDialogTitle.textContent =
      match.kind === 'racing-session'
        ? match.sessionLabel || match.home.name
        : `${match.home.shortName} vs ${match.away.shortName}`;

    const isSameOpen = preserveTab && state.activeMatchDialog?.match?.id === idStr;
    state.activeMatchDialog = {
      match,
      summaryState: isSameOpen
        ? state.activeMatchDialog.summaryState
        : { loading: !skipSummaryFetch, error: null, data: null },
      activeTab: isSameOpen ? state.activeMatchDialog.activeTab : 'summary',
      selectedPlayerKey: isSameOpen ? state.activeMatchDialog.selectedPlayerKey : null,
      commentaryFilter: isSameOpen ? state.activeMatchDialog.commentaryFilter : 'all',
    };

    renderActiveMatchDialog();
    if (!ui.matchDialog.open) {
      ui.matchDialog.showModal();
    }

    if (skipSummaryFetch) return;

    try {
      const summary = await App.api.fetchMatchSummary(match.leagueSlug, match.id, {
        sportId: matchSport,
        forceRefresh,
      });
      if (state.activeMatchDialog?.match.id !== match.id) return;
      state.activeMatchDialog.summaryState = { loading: false, error: null, data: summary };
      renderActiveMatchDialog();
    } catch (err) {
      if (state.activeMatchDialog?.match.id !== match.id) return;
      if (!isSameOpen || !state.activeMatchDialog.summaryState?.data) {
        state.activeMatchDialog.summaryState = { loading: false, error: err, data: null };
        renderActiveMatchDialog();
      }
    }
  }

  async function openTeamModal(team, options = {}) {
    const { forceRefresh = false } = options;
    if (ui.matchDialog.open) {
      ui.matchDialog.close();
    }

    if (ui.playerDialog?.open) {
      ui.playerDialog.close();
    }
    const sportId = team.sport || state.activeSport || 'soccer';
    const normalizedTeam = { ...team, sport: sportId };
    const cacheKey = getScheduleCacheKey(normalizedTeam);

    ui.teamDialogLeague.textContent = normalizedTeam.leagueName || App.config.getSportMeta(sportId).name;
    ui.teamDialogTitle.textContent = normalizedTeam.name;

    const existing = forceRefresh ? null : state.scheduleCache.get(cacheKey);
    const initialScheduleState = existing?.data
      ? existing
      : { loading: true, error: null, data: null };

    state.activeTeamDialog = { team: normalizedTeam, scheduleState: initialScheduleState };

    ui.teamDialogBody.replaceChildren(
      App.dom.createTeamDialogBody(
        normalizedTeam,
        initialScheduleState,
        App.storage.isTeamFollowed(normalizedTeam.id, sportId),
      ),
    );
    if (!ui.teamDialog.open) {
      ui.teamDialog.showModal();
    }

    if (existing?.data) {
      registerScheduleMatches(existing.data);
      return;
    }

    try {
      const data = await App.api.fetchTeamSchedule(normalizedTeam.id, normalizedTeam.leagueSlug, {
        sportId,
        forceRefresh,
      });
      registerScheduleMatches(data);
      const loadedState = { loading: false, error: null, data };
      state.scheduleCache.set(cacheKey, loadedState);
      if (state.activeTeamDialog?.team.id !== normalizedTeam.id || state.activeTeamDialog?.team.sport !== sportId) return;
      state.activeTeamDialog.scheduleState = loadedState;
      ui.teamDialogLeague.textContent = data.team.leagueName || normalizedTeam.leagueName || App.config.getSportMeta(sportId).name;
      ui.teamDialogBody.replaceChildren(
        App.dom.createTeamDialogBody(
          normalizedTeam,
          loadedState,
          App.storage.isTeamFollowed(normalizedTeam.id, sportId),
        ),
      );
    } catch (err) {
      const errState = { loading: false, error: err, data: null };
      if (state.activeTeamDialog?.team.id !== normalizedTeam.id || state.activeTeamDialog?.team.sport !== sportId) return;
      state.activeTeamDialog.scheduleState = errState;
      ui.teamDialogBody.replaceChildren(
        App.dom.createTeamDialogBody(
          normalizedTeam,
          errState,
          App.storage.isTeamFollowed(normalizedTeam.id, sportId),
        ),
      );
    }
  }

  async function openPlayerModal(playerSeed, options = {}) {
    const { forceRefresh = false } = options;
    const idStr = String(playerSeed?.id || '').trim();
    if (!idStr) return;

    const sportId = playerSeed.sport || state.activeSport || 'soccer';
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueSlug = playerSeed.leagueSlug || sportMeta.defaultLeague;
    const normalizedSeed = {
      id: idStr,
      name: playerSeed.name || 'Deportista',
      teamName: playerSeed.teamName || '',
      sport: sportId,
      leagueSlug,
    };
    const cacheKey = getPlayerCacheKey(normalizedSeed);

    const existing = forceRefresh ? null : state.playerCache.get(cacheKey);
    const initialProfileState = existing?.data
      ? existing
      : { loading: true, error: null, data: null };

    ui.playerDialogKicker.textContent = normalizedSeed.teamName || sportMeta.name;
    ui.playerDialogTitle.textContent = normalizedSeed.name;
    state.activePlayerDialog = { playerSeed: normalizedSeed, profileState: initialProfileState };

    ui.playerDialogBody.replaceChildren(
      App.dom.createPlayerDialogBody(normalizedSeed, initialProfileState),
    );
    if (!ui.playerDialog.open) {
      ui.playerDialog.showModal();
    }

    if (existing?.data) {
      const p = existing.data;
      ui.playerDialogKicker.textContent = [p.team?.name, p.position].filter(Boolean).join(' · ') || sportMeta.name;
      ui.playerDialogTitle.textContent = p.name;
      return;
    }

    try {
      const data = await App.api.fetchPlayerProfile(idStr, {
        sportId,
        leagueSlug,
        forceRefresh,
      });
      const loadedState = { loading: false, error: null, data };
      state.playerCache.set(cacheKey, loadedState);
      if (state.activePlayerDialog?.playerSeed.id !== idStr || state.activePlayerDialog?.playerSeed.sport !== sportId) return;
      state.activePlayerDialog.profileState = loadedState;
      ui.playerDialogKicker.textContent = [data.team?.name, data.position].filter(Boolean).join(' · ') || sportMeta.name;
      ui.playerDialogTitle.textContent = data.name;
      ui.playerDialogBody.replaceChildren(
        App.dom.createPlayerDialogBody(normalizedSeed, loadedState),
      );
    } catch (err) {
      const errState = { loading: false, error: err, data: null };
      if (state.activePlayerDialog?.playerSeed.id !== idStr || state.activePlayerDialog?.playerSeed.sport !== sportId) return;
      state.activePlayerDialog.profileState = errState;
      ui.playerDialogBody.replaceChildren(
        App.dom.createPlayerDialogBody(normalizedSeed, errState),
      );
    }
  }

  function renderAuthButton() {
    if (!ui.authBtn) return;
    const user = state.cloudUser;
    ui.authBtn.disabled = state.cloudBusy;

    if (user) {
      ui.authBtn.classList.add('is-signed-in');
      const firstName = (user.displayName || user.email || 'Cuenta').trim().split(/\s+/)[0];
      const initial = firstName.slice(0, 1).toUpperCase();
      ui.authBtn.setAttribute('aria-label', `Mi cuenta (${user.email || firstName})`);

      const fallbackAvatar = () =>
        App.dom.el('span', { className: 'auth-avatar-fallback', text: initial, 'aria-hidden': 'true' });

      let avatarNode;
      if (user.photoURL && /^https?:\/\//i.test(user.photoURL)) {
        const img = App.dom.el('img', {
          className: 'auth-avatar',
          src: user.photoURL,
          alt: '',
          width: 22,
          height: 22,
          loading: 'lazy',
          decoding: 'async',
          referrerPolicy: 'no-referrer',
        });
        img.addEventListener('error', () => img.replaceWith(fallbackAvatar()));
        avatarNode = img;
      } else {
        avatarNode = fallbackAvatar();
      }

      ui.authBtn.replaceChildren(
        App.dom.el(
          'span',
          { className: 'auth-avatar-wrap' },
          avatarNode,
          App.dom.el('span', { className: `auth-status-dot is-${state.cloudStatus}`, 'aria-hidden': 'true' }),
        ),
        App.dom.el('span', { className: 'auth-name', text: firstName }),
      );
    } else {
      ui.authBtn.classList.remove('is-signed-in');
      ui.authBtn.setAttribute('aria-label', 'Iniciar sesión con Google para sincronizar tus favoritos');
      ui.authBtn.replaceChildren(
        App.dom.createGoogleIconSvg(),
        App.dom.el('span', { className: 'auth-btn-label', text: state.cloudBusy ? 'Entrando…' : 'Entrar' }),
      );
    }
  }

  function renderAccountDialog() {
    if (!ui.accountDialogBody) return;
    ui.accountDialogBody.replaceChildren(
      App.dom.createAccountDialogBody({
        user: state.cloudUser,
        status: state.cloudStatus,
        busy: state.cloudBusy,
        supported: App.cloud ? App.cloud.isSupportedEnvironment() : false,
        teamsCount: state.followedTeams.length,
        favLeaguesCount: state.favoriteLeagues.length,
        favSportsCount: state.favoriteSports.length,
      }),
    );
  }

  function openAccountModal() {
    renderAccountDialog();
    ui.accountDialog.showModal();
  }

  async function triggerGoogleSignIn() {
    if (state.cloudBusy) return;
    if (!App.cloud?.isSupportedEnvironment()) {
      openAccountModal();
      return;
    }

    state.cloudBusy = true;
    renderAuthButton();
    if (ui.accountDialog.open) renderAccountDialog();

    try {
      const res = await App.cloud.signInWithGoogle();
      state.cloudBusy = false;
      renderAuthButton();
      if (ui.accountDialog.open) renderAccountDialog();
      if (res?.signedIn) {
        showToast('Sesión iniciada con Google · Sincronización activa', { isGoalAlert: true, duration: 4200 });
      }
    } catch (err) {
      state.cloudBusy = false;
      renderAuthButton();
      if (ui.accountDialog.open) renderAccountDialog();
      showToast(err?.message || 'No se pudo iniciar sesión con Google.', { duration: 5200 });
    }
  }

  function renderSettingsDialog() {
    const platform = detectPlatformInfo();
    const isHttpApp =
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    ui.settingsDialogBody.replaceChildren(
      App.dom.createSettingsDialogBody(
        state.preferences,
        getNotificationSupportInfo(),
        getFavoriteLeagueSet(),
        {
          enabledSports: state.enabledSports,
          favoriteSports: state.favoriteSports,
          theme: getEffectiveTheme(),
          canInstall: isHttpApp && !platform.isStandalone,
        },
      ),
    );
  }

  function handleToggleFavoriteLeague(slug, label) {
    const res = App.storage.toggleFavoriteLeague(slug);
    state.favoriteLeagues = res.leagues;
    const leagueName = label || App.config.LEAGUE_MAP.get(slug)?.name || slug;

    if (state.selectedLeague === 'favorites' && state.favoriteLeagues.length === 0) {
      state.selectedLeague = 'featured';
      loadMatches();
    } else if (state.selectedLeague === 'favorites') {
      loadMatches();
    }

    renderLeagueFilters();
    renderSidebar();

    if (state.activeView === 'today' || state.activeView === 'results') {
      renderMatchesFeed();
    } else if (state.activeView === 'standings') {
      renderStandingsView();
    }

    if (ui.settingsDialog.open) {
      renderSettingsDialog();
    }
    if (ui.accountDialog.open) {
      renderAccountDialog();
    }

    App.cloud?.schedulePush();

    showToast(
      res.favorite
        ? `${leagueName} añadida a ligas favoritas`
        : `${leagueName} quitada de ligas favoritas`,
    );
  }

  function openSettingsModal() {
    renderSettingsDialog();
    ui.settingsDialog.showModal();
  }

  function applyUpdatedPreferences(nextPrefs, reloadFeed = false) {
    state.preferences = App.storage.savePreferences(nextPrefs);
    renderAlertIndicator();
    renderLeagueFilters();
    if (state.activeView === 'standings') {
      renderStandingsLeagueFilters();
    }
    if (ui.settingsDialog.open) {
      renderSettingsDialog();
    }
    if (ui.accountDialog.open) {
      renderAccountDialog();
    }
    if (reloadFeed && (state.activeView === 'today' || state.activeView === 'results')) {
      loadMatches();
    }
    App.cloud?.schedulePush();
  }

  function handleToggleFollow(team) {
    const result = App.storage.toggleFollowTeam(team);
    state.followedTeams = result.teams;
    renderFollowingBadge();
    renderSidebar();

    if (state.activeView === 'today' || state.activeView === 'results') {
      renderMatchesFeed();
    } else if (state.activeView === 'standings') {
      renderStandingsView();
    } else if (state.activeView === 'following') {
      renderFollowingView();
      if (result.followed) ensureFollowedSchedulesLoaded();
    } else if (state.activeView === 'search') {
      renderSearchView();
    }

    if (ui.matchDialog.open && state.activeMatchDialog) {
      renderActiveMatchDialog();
    }

    if (ui.teamDialog.open && state.activeTeamDialog) {
      const activeTeam = state.activeTeamDialog.team;
      ui.teamDialogBody.replaceChildren(
        App.dom.createTeamDialogBody(
          activeTeam,
          state.activeTeamDialog.scheduleState,
          App.storage.isTeamFollowed(activeTeam.id, activeTeam.sport || state.activeSport),
        ),
      );
    }

    App.cloud?.schedulePush();
    if (ui.accountDialog.open) renderAccountDialog();
    showToast(result.followed ? `Siguiendo a ${team.name}` : `Dejaste de seguir a ${team.name}`);
  }

  // === Precarga silenciosa del directorio de ligas ===
  async function warmDirectoryAndSuggestions() {
    try {
      const directory = await App.api.loadTeamDirectory();
      if (!directory || directory.length === 0) return;

      const resolvedSuggestions = [];
      for (const targetName of App.config.SUGGESTED_CLUB_NAMES) {
        const normTarget = App.config.normalizeText(targetName);
        const match =
          directory.find((t) => App.config.normalizeText(t.name) === normTarget) ||
          directory.find((t) => App.config.normalizeText(t.name).includes(normTarget));
        if (match && !resolvedSuggestions.some((s) => s.id === match.id)) {
          resolvedSuggestions.push(match);
        }
      }

      if (resolvedSuggestions.length >= 4) {
        state.soccerSuggestedTeams = resolvedSuggestions.map((t) => ({ ...t, sport: 'soccer' }));
        if (state.activeSport === 'soccer') {
          state.suggestedTeams = state.soccerSuggestedTeams;
          renderSidebar();
          if (state.activeView === 'following' && state.followedTeams.length === 0) {
            renderFollowingView();
          }
          if (state.activeView === 'search' && !state.searchQuery && !state.searchLeagueShortcut) {
            renderSearchView();
          }
        }
      }
    } catch {
      // Conserva las sugerencias iniciales verificadas
    }
  }

  // === Delegación global de eventos ===
  async function handleDelegatedAction(event) {
    const actionTarget = event.target.closest('[data-action]');
    if (!actionTarget) return;

    const action = actionTarget.dataset.action;

    switch (action) {
      case 'select-sport':
        switchSport(actionTarget.dataset.sportId);
        break;
      case 'open-settings-sports':
        openSettingsModal();
        break;
      case 'toggle-favorite-sport': {
        const sportId = actionTarget.dataset.sportId;
        const meta = App.config.SPORT_MAP.get(sportId);
        if (!meta) break;
        const res = App.storage.toggleFavoriteSport(sportId);
        state.favoriteSports = res.sports;
        state.enabledSports = App.storage.getEnabledSports();
        renderSportBar();
        if (ui.settingsDialog.open) renderSettingsDialog();
        if (ui.accountDialog.open) renderAccountDialog();
        App.cloud?.schedulePush();
        showToast(
          res.favorite
            ? `${meta.name} añadido a deportes favoritos`
            : `${meta.name} quitado de deportes favoritos`,
        );
        break;
      }
      case 'move-sport': {
        const sportId = actionTarget.dataset.sportId;
        const dir = Number(actionTarget.dataset.dir);
        const order = [...state.enabledSports];
        const idx = order.indexOf(sportId);
        const nextIdx = idx + dir;
        if (idx >= 0 && nextIdx >= 0 && nextIdx < order.length) {
          const [moved] = order.splice(idx, 1);
          order.splice(nextIdx, 0, moved);
          state.enabledSports = App.storage.saveEnabledSports(order);
          renderSportBar();
          if (ui.settingsDialog.open) renderSettingsDialog();
          App.cloud?.schedulePush();
        }
        break;
      }
      case 'set-theme': {
        const target = actionTarget.dataset.themeVal === 'dark' ? 'dark' : 'light';
        App.storage.setStoredTheme(target);
        applyTheme(target);
        if (ui.settingsDialog.open) renderSettingsDialog();
        showToast(target === 'dark' ? 'Modo oscuro activado' : 'Modo claro activado');
        break;
      }
      case 'open-install-modal': {
        if (ui.settingsDialog.open) ui.settingsDialog.close();
        if (state.deferredInstallPrompt) {
          state.deferredInstallPrompt.prompt();
          const choice = await state.deferredInstallPrompt.userChoice;
          if (choice?.outcome === 'accepted') ui.installAppBtn.hidden = true;
          state.deferredInstallPrompt = null;
        } else {
          openInstallModal();
        }
        break;
      }
      case 'only-favorite-sports': {
        if (state.favoriteSports.length === 0) break;
        state.enabledSports = App.storage.saveEnabledSports(state.favoriteSports);
        renderSportBar();
        if (ui.settingsDialog.open) renderSettingsDialog();
        App.cloud?.schedulePush();
        if (!state.enabledSports.includes(state.activeSport)) {
          switchSport(state.enabledSports[0]);
        }
        showToast('Mostrando solo tus deportes favoritos');
        break;
      }
      case 'reset-sports': {
        state.enabledSports = App.storage.saveEnabledSports(App.config.SPORTS.map((s) => s.id));
        renderSportBar();
        if (ui.settingsDialog.open) renderSettingsDialog();
        App.cloud?.schedulePush();
        showToast('Todos los deportes activados en la barra superior');
        break;
      }
      case 'set-following-scope':
        state.followingScope = actionTarget.dataset.scope === 'sport' ? 'sport' : 'all';
        renderFollowingView();
        break;
      case 'toggle-follow':
        handleToggleFollow(extractTeamFromElement(actionTarget));
        break;
      case 'toggle-favorite-league':
        handleToggleFavoriteLeague(actionTarget.dataset.leagueSlug, actionTarget.dataset.leagueName);
        break;
      case 'open-date-picker': {
        if (ui.dateInput) {
          try {
            if (typeof ui.dateInput.showPicker === 'function') {
              ui.dateInput.showPicker();
            } else {
              ui.dateInput.focus();
              ui.dateInput.click();
            }
          } catch {
            ui.dateInput.focus();
            ui.dateInput.click();
          }
        }
        break;
      }
      case 'jump-league-upcoming': {
        const slug = actionTarget.dataset.leagueSlug;
        const sportMeta = getActiveSportMeta();
        if (slug && App.config.getLeagueMeta(state.activeSport, slug)) {
          state.standingsLeague = slug;
        }
        state.standingsMode = sportMeta.kind === 'mma' ? 'table' : 'upcoming';
        switchView('standings');
        break;
      }
      case 'set-search-mode': {
        const mode = actionTarget.dataset.searchMode;
        if (mode === 'all' || mode === 'teams' || mode === 'players') {
          state.searchMode = mode;
          if (mode === 'players') state.searchLeagueShortcut = null;
          renderSearchView();
        }
        break;
      }
      case 'open-player': {
        openPlayerModal(
          {
            id: actionTarget.dataset.playerId,
            name: actionTarget.dataset.playerName || 'Deportista',
            teamName: actionTarget.dataset.teamName || '',
            sport: actionTarget.dataset.sport || state.activeSport,
            leagueSlug: actionTarget.dataset.leagueSlug || getActiveSportMeta().defaultLeague,
          },
          { forceRefresh: actionTarget.dataset.forceRefresh === '1' },
        );
        break;
      }
      case 'jump-favorite-league': {
        const slug = actionTarget.dataset.leagueSlug;
        if (state.activeView === 'standings') {
          state.standingsLeague = slug;
          loadStandings();
        } else {
          state.selectedLeague = slug;
          renderLeagueFilters();
          if (state.activeView !== 'today' && state.activeView !== 'results') {
            switchView('today');
          } else {
            loadMatches();
          }
        }
        break;
      }
      case 'set-lineup-mode':
        state.lineupMode = actionTarget.dataset.lineupMode === 'list' ? 'list' : 'pitch';
        renderActiveMatchDialog();
        break;
      case 'select-lineup-player':
        if (state.activeMatchDialog) {
          const nextKey = actionTarget.dataset.playerKey;
          state.activeMatchDialog.selectedPlayerKey =
            state.activeMatchDialog.selectedPlayerKey === nextKey ? null : nextKey;
          renderActiveMatchDialog();
          ui.matchDialogBody.querySelector('.player-spotlight')?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
          });
        }
        break;
      case 'close-player-spotlight':
        if (state.activeMatchDialog) {
          state.activeMatchDialog.selectedPlayerKey = null;
          renderActiveMatchDialog();
        }
        break;
      case 'set-commentary-filter':
        if (state.activeMatchDialog) {
          state.activeMatchDialog.commentaryFilter = actionTarget.dataset.filter === 'key' ? 'key' : 'all';
          renderActiveMatchDialog();
        }
        break;
      case 'select-standings-mode':
        state.standingsMode = actionTarget.dataset.standingsMode || 'table';
        loadStandings();
        break;
      case 'cloud-signin-google': {
        await triggerGoogleSignIn();
        break;
      }
      case 'cloud-sync-now': {
        state.cloudBusy = true;
        renderAuthButton();
        if (ui.accountDialog.open) renderAccountDialog();
        try {
          const ok = await App.cloud.pushNow({ force: true });
          showToast(ok ? 'Perfil sincronizado con tu cuenta Google' : 'No se pudo sincronizar ahora');
        } finally {
          state.cloudBusy = false;
          renderAuthButton();
          if (ui.accountDialog.open) renderAccountDialog();
        }
        break;
      }
      case 'cloud-signout-google': {
        state.cloudBusy = true;
        renderAuthButton();
        if (ui.accountDialog.open) renderAccountDialog();
        try {
          await App.cloud.signOutGoogle();
          if (ui.accountDialog.open) closeTopLayer(ui.accountDialog);
          showToast('Sesión cerrada (tus favoritos locales se conservan)');
        } finally {
          state.cloudBusy = false;
          renderAuthButton();
          if (ui.accountDialog.open) renderAccountDialog();
        }
        break;
      }
      case 'open-match':
        openMatchModal(actionTarget.dataset.matchId);
        break;
      case 'select-match-tab':
        if (state.activeMatchDialog) {
          state.activeMatchDialog.activeTab = actionTarget.dataset.matchTab;
          renderActiveMatchDialog();
          document.getElementById(`match-tab-${state.activeMatchDialog.activeTab}`)?.focus();
        }
        break;
      case 'open-team':
        openTeamModal(extractTeamFromElement(actionTarget));
        break;
      case 'select-date':
        state.recentRangeMode = false;
        state.selectedDate = actionTarget.dataset.dateKey;
        loadMatches();
        break;
      case 'select-recent-range':
        state.recentRangeMode = true;
        loadMatches();
        break;
      case 'open-league-picker':
        openLeaguePicker(actionTarget.dataset.pickerTarget || 'matches');
        break;
      case 'pick-league': {
        const slug = actionTarget.dataset.leagueSlug;
        const target = actionTarget.dataset.pickerTarget || 'matches';
        if (ui.leaguePickerDialog?.open) closeTopLayer(ui.leaguePickerDialog);
        if (target === 'standings') {
          state.standingsLeague = slug;
          renderStandingsLeagueFilters();
          loadStandings();
        } else {
          state.selectedLeague = slug;
          renderLeagueFilters();
          loadMatches();
        }
        break;
      }
      case 'select-league':
        state.selectedLeague = actionTarget.dataset.leagueSlug;
        renderLeagueFilters();
        loadMatches();
        break;
      case 'retry-standings':
        loadStandings({ forceRefresh: true });
        break;
      case 'browse-league-teams':
        browseLeagueTeams(actionTarget.dataset.leagueSlug);
        break;
      case 'retry-load':
        loadMatches({ forceRefresh: true });
        break;
      case 'enable-demo':
        enableDemoMode();
        break;
      case 'reset-status':
        state.statusFilter = state.activeView === 'results' ? 'finished' : 'all';
        renderMatchesFeed();
        break;
      case 'go-search':
        switchView('search');
        break;
      case 'go-following':
        switchView('following');
        break;
      case 'set-alert-scope':
        applyUpdatedPreferences({ ...state.preferences, alertScope: actionTarget.dataset.scope });
        break;
      case 'test-alert':
        dispatchGoalAlert('¡GOL de prueba!', 'Real Madrid 2 – 1 Barcelona (67\')');
        break;
      case 'request-notif-perm':
        if (typeof window.Notification !== 'undefined') {
          try {
            const perm = await window.Notification.requestPermission();
            renderSettingsDialog();
            showToast(perm === 'granted' ? 'Notificaciones activadas' : 'Permiso de notificaciones no concedido');
          } catch {
            showToast('No se pudo solicitar permiso de notificaciones');
          }
        }
        break;
      case 'move-league': {
        const slug = actionTarget.dataset.leagueSlug;
        const dir = Number(actionTarget.dataset.dir);
        const order = [...state.preferences.leagueOrder];
        const idx = order.indexOf(slug);
        const nextIdx = idx + dir;
        if (idx >= 0 && nextIdx >= 0 && nextIdx < order.length) {
          const [moved] = order.splice(idx, 1);
          order.splice(nextIdx, 0, moved);
          applyUpdatedPreferences({ ...state.preferences, leagueOrder: order }, true);
        }
        break;
      }
      case 'reset-prefs':
        state.preferences = App.storage.resetPreferences();
        renderAlertIndicator();
        renderLeagueFilters();
        renderSettingsDialog();
        if (state.activeView === 'today' || state.activeView === 'results') {
          loadMatches();
        }
        App.cloud?.schedulePush();
        showToast('Ligas y alertas restablecidas');
        break;
      default:
        break;
    }
  }

  function handleSettingsChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.dataset.sportToggle) {
      const sportId = target.dataset.sportToggle;
      let nextEnabled = [...state.enabledSports];
      if (target.checked) {
        if (!nextEnabled.includes(sportId)) nextEnabled.push(sportId);
      } else {
        if (nextEnabled.length <= 1) {
          target.checked = true;
          showToast('Debes dejar al menos un deporte visible en la barra');
          return;
        }
        nextEnabled = nextEnabled.filter((id) => id !== sportId);
        if (state.favoriteSports.includes(sportId)) {
          state.favoriteSports = App.storage.saveFavoriteSports(
            state.favoriteSports.filter((id) => id !== sportId),
          );
        }
      }
      state.enabledSports = App.storage.saveEnabledSports(nextEnabled);
      renderSportBar();
      if (ui.settingsDialog.open) renderSettingsDialog();
      if (ui.accountDialog.open) renderAccountDialog();
      App.cloud?.schedulePush();

      if (!state.enabledSports.includes(state.activeSport)) {
        const nextActive = App.storage.getOrderedVisibleSports()[0]?.id || state.enabledSports[0];
        if (nextActive) switchSport(nextActive);
      }
      return;
    }

    if (target.dataset.prefToggle) {
      const key = target.dataset.prefToggle;
      applyUpdatedPreferences({ ...state.preferences, [key]: target.checked });
      if (key === 'alertsEnabled') {
        showToast(target.checked ? 'Alertas en vivo activadas' : 'Alertas en vivo desactivadas');
      }
      return;
    }

    if (target.dataset.leagueToggle) {
      const slug = target.dataset.leagueToggle;
      const current = new Set(state.preferences.enabledLeagues);
      if (target.checked) {
        current.add(slug);
      } else {
        if (current.size <= 1) {
          target.checked = true;
          showToast('Debes dejar al menos una liga activa en portada');
          return;
        }
        current.delete(slug);
      }
      applyUpdatedPreferences(
        { ...state.preferences, enabledLeagues: Array.from(current) },
        true,
      );
    }
  }

  function refreshAfterProfileImport(summary, customTitle = null, options = {}) {
    const { silent = false } = options;
    state.followedTeams = App.storage.getFollowedTeams();
    state.favoriteLeagues = App.storage.getFavoriteLeagues();
    state.favoriteSports = App.storage.getFavoriteSports();
    state.enabledSports = App.storage.getEnabledSports();
    state.preferences = App.storage.getPreferences();
    state.scheduleCache.clear();

    if (!state.enabledSports.includes(state.activeSport)) {
      const fallbackSport = App.storage.getOrderedVisibleSports()[0]?.id || 'soccer';
      state.activeSport = fallbackSport;
      App.storage.setActiveSport(fallbackSport);
    }

    renderSportBar();
    syncSportChrome();
    renderFollowingBadge();
    renderAlertIndicator();
    renderLeagueFilters();
    renderSidebar();
    if (ui.settingsDialog.open) renderSettingsDialog();

    if (state.activeView === 'today' || state.activeView === 'results') {
      loadMatches();
    } else if (state.activeView === 'standings') {
      renderStandingsView();
    } else if (state.activeView === 'following') {
      renderFollowingView();
      ensureFollowedSchedulesLoaded();
    } else if (state.activeView === 'search') {
      renderSearchView();
    }

    if (!silent) {
      const prefix = customTitle || 'Perfil sincronizado';
      showToast(
        `${prefix}: ${summary.teamsCount} equipo(s) y ${summary.favLeaguesCount} liga(s) favorita(s)`,
        { isGoalAlert: true, duration: 4500 },
      );
    }
  }

  // Navegación por teclado en pestañas del modal de partido (flechas izquierda/derecha)
  function handleMatchTabKeydown(event) {
    const tab = event.target.closest('[role="tab"][data-match-tab]');
    if (!tab || !state.activeMatchDialog) return;

    const order = ['summary', 'lineups', 'commentary', 'form'];
    const currentIdx = order.indexOf(tab.dataset.matchTab);
    if (currentIdx < 0) return;

    let nextIdx = currentIdx;
    if (event.key === 'ArrowRight') nextIdx = (currentIdx + 1) % order.length;
    else if (event.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + order.length) % order.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = order.length - 1;
    else return;

    event.preventDefault();
    state.activeMatchDialog.activeTab = order[nextIdx];
    renderActiveMatchDialog();
    document.getElementById(`match-tab-${order[nextIdx]}`)?.focus();
  }

  function startLiveAutoRefresh() {
    if (state.liveIntervalId) clearInterval(state.liveIntervalId);
    state.liveIntervalId = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      if (state.demoMode) return;

      if (state.activeView === 'today' && state.selectedDate === App.config.getTodayKey()) {
        const hasLiveOrAlerts = state.matches.some((m) => m.state === 'in') || state.preferences.alertsEnabled;
        if (hasLiveOrAlerts) {
          await loadMatches({ forceRefresh: true, silent: true, checkAlerts: true });
        }
      }

      if (ui.matchDialog.open && state.activeMatchDialog?.match?.state === 'in') {
        openMatchModal(state.activeMatchDialog.match.id, { preserveTab: true, forceRefresh: true });
      }
    }, 60 * 1000);
  }

  // === Registro seguro de PWA + botón de instalación visible en móvil/HTTPS ===
  function detectPlatformInfo() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isInAppBrowser = /FBAN|FBAV|Instagram|WhatsApp|Line|Twitter|MicroMessenger/i.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    return { isIOS, isAndroid, isInAppBrowser, isStandalone };
  }

  function openInstallModal() {
    ui.installDialogBody.replaceChildren(
      App.dom.createInstallDialogBody(detectPlatformInfo()),
    );
    ui.installDialog.showModal();
  }

  let swRegistration = null;
  let lastHiddenAt = 0;

  function initPwaSupport() {
    const isHttpApp =
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    const platform = detectPlatformInfo();

    if (isHttpApp && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;
          reg.update().catch(() => {});
        })
        .catch(() => {
          // Silencioso si el navegador restringe el registro
        });
    }

    // Mostrar siempre el botón "Instalar app" cuando se visita en web (GitHub Pages / Netlify) y aún no está instalada
    if (isHttpApp && !platform.isStandalone) {
      ui.installAppBtn.hidden = false;
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      ui.installAppBtn.hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      ui.installAppBtn.hidden = true;
      if (ui.installDialog.open) ui.installDialog.close();
      showToast('El Marcador instalada como app');
    });

    ui.installAppBtn.addEventListener('click', async () => {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        const choice = await state.deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          ui.installAppBtn.hidden = true;
        }
        state.deferredInstallPrompt = null;
        return;
      }
      // Si el navegador no soporta beforeinstallprompt (ej. iOS Safari o in-app browser), mostrar guía directa para su dispositivo
      openInstallModal();
    });
  }

  async function refreshMatchesOnly({ silentToast = false, silentLoading = false } = {}) {
    if (ui.refreshBtn && !silentLoading) {
      ui.refreshBtn.classList.add('is-spinning');
      ui.refreshBtn.disabled = true;
    }

    // Recargar solo partidos, tablas y fichas deportivas — sin tocar ni reiniciar la cuenta Google
    App.storage.clearApiCache();
    state.scheduleCache.clear();
    state.playerCache.clear();

    renderMastheadDate();
    if (state.activeView === 'today' && !state.recentRangeMode) {
      state.selectedDate = App.config.getTodayKey();
    }

    if (swRegistration && navigator.onLine !== false) {
      swRegistration.update().catch(() => {});
    }

    try {
      if (state.activeView === 'today' || state.activeView === 'results') {
        await loadMatches({ forceRefresh: true, silent: silentLoading, checkAlerts: true });
      } else if (state.activeView === 'standings') {
        await loadStandings({ forceRefresh: true });
      } else if (state.activeView === 'following') {
        await ensureFollowedSchedulesLoaded();
      } else if (state.activeView === 'search' && state.searchQuery) {
        await executeTeamSearch(state.searchQuery);
      }

      if (ui.matchDialog.open && state.activeMatchDialog?.match?.id) {
        openMatchModal(state.activeMatchDialog.match.id, { preserveTab: true, forceRefresh: true });
      }
      if (ui.teamDialog.open && state.activeTeamDialog?.team?.id) {
        openTeamModal(state.activeTeamDialog.team, { forceRefresh: true });
      }
      if (ui.playerDialog.open && state.activePlayerDialog?.playerSeed?.id) {
        openPlayerModal(state.activePlayerDialog.playerSeed, { forceRefresh: true });
      }

      if (!silentToast) {
        showToast('Partidos y datos actualizados');
      }
    } finally {
      if (ui.refreshBtn) {
        ui.refreshBtn.classList.remove('is-spinning');
        ui.refreshBtn.disabled = false;
      }
    }
  }

  function bindEvents() {
    document.body.addEventListener('click', handleDelegatedAction);
    ui.settingsDialog.addEventListener('change', handleSettingsChange);
    ui.matchDialog.addEventListener('keydown', handleMatchTabKeydown);

    const goHome = (event) => {
      event.preventDefault();
      state.selectedLeague = state.activeSport === 'soccer' ? 'featured' : getActiveSportMeta().defaultLeague;
      renderLeagueFilters();
      switchView('today');
    };
    ui.brandHome.addEventListener('click', goHome);

    ui.themeToggle?.addEventListener('click', toggleTheme);
    ui.settingsBtn.addEventListener('click', openSettingsModal);
    ui.authBtn.addEventListener('click', () => {
      if (state.cloudUser) {
        openAccountModal();
      } else {
        triggerGoogleSignIn();
      }
    });

    ui.refreshBtn.addEventListener('click', () => refreshMatchesOnly());

    // Al volver a abrir la app desde segundo plano (móvil/PWA), recargar silenciosamente sin parpadear
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAt = Date.now();
        return;
      }
      if (document.visibilityState === 'visible' && lastHiddenAt > 0 && Date.now() - lastHiddenAt >= 30000) {
        lastHiddenAt = 0;
        refreshMatchesOnly({ silentToast: true, silentLoading: true });
      }
    });

    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        refreshMatchesOnly({ silentToast: true, silentLoading: true });
      }
    });

    ui.navTabs.forEach((tab) => {
      tab.addEventListener('click', () => switchView(tab.dataset.view));
    });

    ui.sidebarManageBtn.addEventListener('click', () => switchView('following'));
    ui.goToSearchBtn.addEventListener('click', () => switchView('search'));

    ui.datePrevBtn.addEventListener('click', () => {
      state.recentRangeMode = false;
      state.selectedDate = App.config.addDays(state.selectedDate, -1);
      loadMatches();
    });

    ui.dateNextBtn.addEventListener('click', () => {
      state.recentRangeMode = false;
      state.selectedDate = App.config.addDays(state.selectedDate, 1);
      loadMatches();
    });

    ui.dateInput.addEventListener('change', () => {
      if (!ui.dateInput.value) return;
      state.recentRangeMode = false;
      state.selectedDate = ui.dateInput.value;
      loadMatches();
    });

    ui.statusFilters.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-status]');
      if (!btn) return;
      const clicked = btn.dataset.status;
      const baseStatus = state.activeView === 'results' ? 'finished' : 'all';
      state.statusFilter = state.statusFilter === clicked ? baseStatus : clicked;
      renderMatchesFeed();
    });

    ui.headerSearchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const q = ui.headerSearchInput.value.trim();
      ui.pageSearchInput.value = q;
      switchView('search');
      executeTeamSearch(q);
    });

    let searchDebounce = null;
    ui.pageSearchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (searchDebounce) clearTimeout(searchDebounce);
      executeTeamSearch(ui.pageSearchInput.value);
    });

    ui.pageSearchInput.addEventListener('input', () => {
      if (searchDebounce) clearTimeout(searchDebounce);
      const val = ui.pageSearchInput.value;
      if (!val.trim()) {
        executeTeamSearch('');
        return;
      }
      searchDebounce = setTimeout(() => {
        executeTeamSearch(val);
      }, 300);
    });

    // Sincronización entre pestañas (tema, equipos seguidos y preferencias)
    window.addEventListener('storage', (event) => {
      if (event.key === App.storage.KEYS.THEME) {
        applyTheme(event.newValue || 'light');
      }
      if (event.key === App.storage.KEYS.FOLLOWED) {
        state.followedTeams = App.storage.getFollowedTeams();
        renderFollowingBadge();
        renderSidebar();
        if (state.activeView === 'today' || state.activeView === 'results') {
          renderMatchesFeed();
        } else if (state.activeView === 'standings') {
          renderStandingsView();
        } else if (state.activeView === 'following') {
          renderFollowingView();
        } else if (state.activeView === 'search') {
          renderSearchView();
        }
      }
      if (event.key === App.storage.KEYS.PREFS) {
        state.preferences = App.storage.getPreferences();
        renderAlertIndicator();
        renderLeagueFilters();
        if (ui.settingsDialog.open) renderSettingsDialog();
      }
      if (event.key === App.storage.KEYS.FAVORITE_LEAGUES) {
        state.favoriteLeagues = App.storage.getFavoriteLeagues();
        renderLeagueFilters();
        renderSidebar();
        if (state.activeView === 'today' || state.activeView === 'results') renderMatchesFeed();
        else if (state.activeView === 'standings') renderStandingsView();
        if (ui.settingsDialog.open) renderSettingsDialog();
      }
      if (event.key === App.storage.KEYS.FAVORITE_SPORTS || event.key === App.storage.KEYS.ENABLED_SPORTS) {
        state.favoriteSports = App.storage.getFavoriteSports();
        state.enabledSports = App.storage.getEnabledSports();
        renderSportBar();
        if (ui.settingsDialog.open) renderSettingsDialog();
        if (ui.accountDialog.open) renderAccountDialog();
      }
    });

    setupDialog(ui.matchDialog, () => {
      state.activeMatchDialog = null;
    });
    setupDialog(ui.teamDialog, () => {
      state.activeTeamDialog = null;
    });
    setupDialog(ui.playerDialog, () => {
      state.activePlayerDialog = null;
    });
    setupDialog(ui.settingsDialog);
    setupDialog(ui.accountDialog);
    setupDialog(ui.leaguePickerDialog);
    setupDialog(ui.installDialog);
  }

  function init() {
    ui.editionDate = document.getElementById('edition-date');
    ui.userTimezone = document.getElementById('user-timezone');
    ui.liveSummary = document.getElementById('live-summary');
    ui.installAppBtn = document.getElementById('install-app-btn');
    ui.authBtn = document.getElementById('auth-btn');
    ui.settingsBtn = document.getElementById('settings-btn');
    ui.alertsActiveDot = document.getElementById('alerts-active-dot');
    ui.refreshBtn = document.getElementById('refresh-btn');
    ui.themeToggle = document.getElementById('theme-toggle');
    ui.brandHome = document.getElementById('brand-home');
    ui.sportBarList = document.getElementById('sport-bar-list');
    ui.headerSearchForm = document.getElementById('header-search-form');
    ui.headerSearchInput = document.getElementById('header-search-input');
    ui.navTabs = Array.from(document.querySelectorAll('.nav-tab'));
    ui.followingBadge = document.getElementById('following-count-badge');

    ui.viewMatches = document.getElementById('view-matches');
    ui.viewStandings = document.getElementById('view-standings');
    ui.viewFollowing = document.getElementById('view-following');
    ui.viewSearch = document.getElementById('view-search');

    ui.matchesHeading = document.getElementById('matches-heading');
    ui.matchesSubtitle = document.getElementById('matches-subtitle');
    ui.datePrevBtn = document.getElementById('date-prev-btn');
    ui.dateNextBtn = document.getElementById('date-next-btn');
    ui.dateInput = document.getElementById('match-date-input');
    ui.quickDates = document.getElementById('quick-dates');
    ui.matchesToolbar = document.getElementById('matches-toolbar');
    ui.leagueSelectWrap = document.getElementById('league-select-wrap');
    ui.leaguePickerBtn = document.getElementById('league-picker-btn');
    ui.leaguePickerLabel = document.getElementById('league-picker-label');
    ui.statusFilters = document.getElementById('status-filters');
    ui.matchesNotice = document.getElementById('matches-notice');
    ui.matchesContainer = document.getElementById('matches-container');

    ui.standingsHeading = document.getElementById('standings-heading');
    ui.standingsSubtitle = document.getElementById('standings-subtitle');
    ui.standingsModeToggle = document.getElementById('standings-mode-toggle');
    ui.standingsLeagueSelectWrap = document.getElementById('standings-league-select-wrap');
    ui.standingsLeaguePickerBtn = document.getElementById('standings-league-picker-btn');
    ui.standingsLeaguePickerLabel = document.getElementById('standings-league-picker-label');
    ui.standingsContainer = document.getElementById('standings-container');

    ui.followingContainer = document.getElementById('following-container');
    ui.goToSearchBtn = document.getElementById('go-to-search-btn');

    ui.searchHeading = document.getElementById('search-heading');
    ui.searchSubtitle = document.getElementById('search-subtitle');
    ui.searchPanelLabel = document.getElementById('search-panel-label');
    ui.searchModeToggle = document.getElementById('search-mode-toggle');
    ui.pageSearchForm = document.getElementById('page-search-form');
    ui.pageSearchInput = document.getElementById('page-search-input');
    ui.searchLeagueShortcuts = document.getElementById('search-league-shortcuts');
    ui.searchStatus = document.getElementById('search-status');
    ui.searchResults = document.getElementById('search-results');

    ui.sidebarFollowingList = document.getElementById('sidebar-following-list');
    ui.sidebarFavLeaguesCard = document.getElementById('sidebar-fav-leagues-card');
    ui.sidebarFavLeaguesList = document.getElementById('sidebar-fav-leagues-list');
    ui.sidebarSuggestionsList = document.getElementById('sidebar-suggestions-list');
    ui.sidebarManageBtn = document.getElementById('sidebar-manage-btn');

    ui.matchDialog = document.getElementById('match-dialog');
    ui.matchDialogLeague = document.getElementById('match-dialog-league');
    ui.matchDialogTitle = document.getElementById('match-dialog-title');
    ui.matchDialogBody = document.getElementById('match-dialog-body');

    ui.teamDialog = document.getElementById('team-dialog');
    ui.teamDialogLeague = document.getElementById('team-dialog-league');
    ui.teamDialogTitle = document.getElementById('team-dialog-title');
    ui.teamDialogBody = document.getElementById('team-dialog-body');

    ui.playerDialog = document.getElementById('player-dialog');
    ui.playerDialogKicker = document.getElementById('player-dialog-kicker');
    ui.playerDialogTitle = document.getElementById('player-dialog-title');
    ui.playerDialogBody = document.getElementById('player-dialog-body');

    ui.settingsDialog = document.getElementById('settings-dialog');
    ui.settingsDialogBody = document.getElementById('settings-dialog-body');

    ui.accountDialog = document.getElementById('account-dialog');
    ui.accountDialogBody = document.getElementById('account-dialog-body');

    ui.leaguePickerDialog = document.getElementById('league-picker-dialog');
    ui.leaguePickerKicker = document.getElementById('league-picker-kicker');
    ui.leaguePickerTitle = document.getElementById('league-picker-title');
    ui.leaguePickerBody = document.getElementById('league-picker-body');

    ui.installDialog = document.getElementById('install-dialog');
    ui.installDialogBody = document.getElementById('install-dialog-body');

    ui.toastRegion = document.getElementById('toast-region');

    renderMastheadDate();
    syncSportChrome();
    renderSportBar();
    renderFollowingBadge();
    renderAlertIndicator();
    renderAuthButton();
    renderLeagueFilters();
    renderSidebar();
    bindEvents();
    initPwaSupport();
    App.cloud?.initCloudSync({
      onAuthChange: (nextUser) => {
        state.cloudUser = nextUser;
        renderAuthButton();
        if (ui.accountDialog.open) renderAccountDialog();
      },
      onRemoteChange: (summary) => {
        refreshAfterProfileImport(summary, 'Actualizado desde tu otro dispositivo', {
          silent: Boolean(summary.initial),
        });
        if (ui.accountDialog.open) renderAccountDialog();
      },
      onStatusChange: (nextStatus) => {
        state.cloudStatus = nextStatus;
        renderAuthButton();
        if (ui.accountDialog.open) renderAccountDialog();
      },
      onError: (message) => {
        showToast(message, { duration: 5200 });
        renderAuthButton();
        if (ui.accountDialog.open) renderAccountDialog();
      },
    });
    // Cada apertura limpia la caché local de partidos para arrancar siempre con datos frescos
    App.storage.clearApiCache();
    loadMatches({ forceRefresh: true });
    warmDirectoryAndSuggestions();
    startLiveAutoRefresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
