(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});
  const soccerApi = { ...App.api };

  const SITE_V2 = 'https://site.api.espn.com/apis/site/v2/sports';
  const STANDINGS_V2 = 'https://site.api.espn.com/apis/v2/sports';
  const LEADERS_V3 = 'https://site.web.api.espn.com/apis/site/v3/sports';
  const SEARCH_V3 = 'https://site.web.api.espn.com/apis/common/v3/search';
  const COMMON_V3 = 'https://site.web.api.espn.com/apis/common/v3/sports';

  const TTL_LIVE = 60 * 1000;
  const TTL_STATIC = 3 * 60 * 60 * 1000;
  const TTL_STANDINGS = 15 * 60 * 1000;
  const TTL_LEADERS = 30 * 60 * 1000;
  const TTL_PLAYER = 15 * 60 * 1000;

  function buildAbortSignal(userSignal, timeoutMs) {
    const hasTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';
    const hasAny = typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function';
    if (hasTimeout && userSignal && hasAny) return AbortSignal.any([userSignal, AbortSignal.timeout(timeoutMs)]);
    if (hasTimeout && !userSignal) return AbortSignal.timeout(timeoutMs);
    return userSignal;
  }

  async function fetchJson(url, options = {}) {
    const { timeoutMs = 9500, signal: userSignal } = options;
    const signal = buildAbortSignal(userSignal, timeoutMs);
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function extractLogo(obj, sportId = '') {
    if (!obj) return '';
    if (typeof obj.logo === 'string' && obj.logo) return obj.logo;
    if (Array.isArray(obj.logos) && obj.logos[0]?.href) return obj.logos[0].href;
    if (obj.headshot?.href) return obj.headshot.href;
    if (typeof obj.headshot === 'string' && obj.headshot) return obj.headshot;
    if (obj.flag?.href) return obj.flag.href;
    if (typeof obj.flag === 'string' && /^https?:\/\//i.test(obj.flag)) return obj.flag;
    if (sportId === 'soccer' && obj.id && /^\d+$/.test(String(obj.id))) {
      return `https://a.espncdn.com/i/teamlogos/soccer/500/${obj.id}.png`;
    }
    return '';
  }

  function extractScore(comp) {
    if (!comp) return '';
    const raw = comp.score;
    if (raw === undefined || raw === null || raw === '') return '';
    if (typeof raw === 'object') {
      return String(raw.displayValue ?? raw.value ?? '');
    }
    return String(raw);
  }

  function translateSportStatus(statusObj, dateIso, sportId) {
    const type = statusObj?.type || {};
    const state = type.state || 'pre';
    const detail = String(type.shortDetail || type.detail || statusObj?.displayClock || '').trim();
    const upper = detail.toUpperCase();
    const name = String(type.name || '').toUpperCase();

    if (state === 'pre') {
      if (name.includes('POSTPONED') || upper.includes('POSTP')) return 'Aplazado';
      if (name.includes('CANCELED') || upper.includes('CANC')) return 'Cancelado';
      if (upper === 'TBD') return 'Por confirmar';
      return dateIso ? App.config.formatKickoffTime(dateIso) : 'Por jugar';
    }

    if (state === 'in') {
      if (upper.includes('HALF')) return 'Descanso';
      if (upper.includes('END OF')) return 'Entretiempo';
      if (sportId === 'baseball') {
        return detail
          .replace(/^Top\s+/i, 'Alta ')
          .replace(/^Bot\s+/i, 'Baja ')
          .replace(/^Mid\s+/i, 'Mitad ')
          .replace(/^End\s+/i, 'Fin ')
          .replace(/(st|nd|rd|th)\b/gi, 'ª');
      }
      if (sportId === 'hockey') {
        return detail.replace(/(\d)(st|nd|rd|th)\b/gi, '$1º P');
      }
      return detail
        .replace(/(\d)(st|nd|rd|th)\b/gi, '$1º C')
        .replace(/\bOT\b/g, 'PR')
        .replace(/\bQ(\d)/g, '$1º C') || 'En vivo';
    }

    if (upper.includes('OT') || upper.includes('SO')) return 'Final (PR)';
    if (name.includes('POSTPONED')) return 'Aplazado';
    if (name.includes('CANCELED')) return 'Cancelado';
    return 'Final';
  }

  function translateConferenceName(raw) {
    return String(raw || '')
      .replace(/^Eastern Conference$/i, 'Conferencia Este')
      .replace(/^Western Conference$/i, 'Conferencia Oeste')
      .replace(/^American League$/i, 'Liga Americana')
      .replace(/^National League$/i, 'Liga Nacional')
      .replace(/^American Football Conference$/i, 'Conferencia Americana (AFC)')
      .replace(/^National Football Conference$/i, 'Conferencia Nacional (NFC)')
      .replace(/^Driver Standings$/i, 'Campeonato de Pilotos')
      .replace(/^Constructor Standings$/i, 'Campeonato de Constructores')
      .replace(/^Atlantic Division$/i, 'División Atlántico')
      .replace(/^Central Division$/i, 'División Central')
      .replace(/^Southeast Division$/i, 'División Sureste')
      .replace(/^Northwest Division$/i, 'División Noroeste')
      .replace(/^Pacific Division$/i, 'División Pacífico')
      .replace(/^Southwest Division$/i, 'División Suroeste');
  }

  function translateSessionName(raw) {
    const s = String(raw || '').trim();
    if (/^race$/i.test(s)) return 'Carrera';
    if (/^qual/i.test(s)) return 'Clasificación';
    if (/^sprint\s*qual/i.test(s) || /^sprint\s*shootout/i.test(s)) return 'Clasif. Sprint';
    if (/^sprint$/i.test(s)) return 'Sprint';
    if (/^fp1|practice 1$/i.test(s)) return 'Práctica Libre 1 (FP1)';
    if (/^fp2|practice 2$/i.test(s)) return 'Práctica Libre 2 (FP2)';
    if (/^fp3|practice 3$/i.test(s)) return 'Práctica Libre 3 (FP3)';
    return s || 'Sesión';
  }

  function translateWeightClass(raw) {
    const map = {
      Heavyweight: 'Peso Pesado',
      'Light Heavyweight': 'Peso Semipesado',
      Middleweight: 'Peso Mediano',
      Welterweight: 'Peso Wélter',
      Lightweight: 'Peso Ligero',
      Featherweight: 'Peso Pluma',
      Bantamweight: 'Peso Gallo',
      Flyweight: 'Peso Mosca',
      Strawweight: 'Peso Paja',
      "Women's Strawweight": 'Peso Paja (F)',
      "Women's Flyweight": 'Peso Mosca (F)',
      "Women's Bantamweight": 'Peso Gallo (F)',
      "Women's Featherweight": 'Peso Pluma (F)',
      Catchweight: 'Peso Pactado',
    };
    return map[raw] || raw || 'Combate UFC';
  }

  // === Normalizador para deportes de equipo (NBA, WNBA, MLB, NFL, NHL) ===
  function normalizeTeamSportEvent(event, sportMeta, leagueMeta) {
    const comp = event?.competitions?.[0];
    if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length < 2) return null;

    const homeComp = comp.competitors.find((c) => c.homeAway === 'home') || comp.competitors[0];
    const awayComp = comp.competitors.find((c) => c.homeAway === 'away') || comp.competitors[1];
    const statusObj = comp.status || event.status || {};
    const state = statusObj?.type?.state || 'pre';
    const completed = Boolean(statusObj?.type?.completed || state === 'post');
    const dateIso = comp.date || event.date || '';
    const venueObj = comp.venue || null;

    const buildSide = (side) => ({
      id: String(side?.team?.id || side?.id || ''),
      name: side?.team?.displayName || side?.team?.name || 'Por definir',
      shortName: side?.team?.shortDisplayName || side?.team?.name || side?.team?.displayName || 'Por definir',
      abbr: side?.team?.abbreviation || '',
      logo: extractLogo(side?.team, sportMeta.id),
      score: state === 'pre' ? '' : extractScore(side),
      winner: Boolean(side?.winner),
      record: side?.records?.[0]?.summary || '',
      linescores: (Array.isArray(side?.linescores) ? side.linescores : []).map((l) => String(l.displayValue ?? l.value ?? '')),
    });

    return {
      id: String(event.id),
      sport: sportMeta.id,
      kind: 'team',
      dateIso,
      dateKeyLocal: App.config.isoToLocalDateKey(dateIso),
      leagueSlug: leagueMeta.slug,
      leagueName: leagueMeta.name,
      leagueShortName: leagueMeta.shortName,
      leagueRegion: leagueMeta.region,
      leaguePriority: leagueMeta.priority || 1,
      state,
      completed,
      statusText: translateSportStatus(statusObj, dateIso, sportMeta.id),
      displayClock: statusObj?.displayClock || '',
      venue: venueObj?.fullName || '',
      city: venueObj?.address?.city || '',
      home: buildSide(homeComp),
      away: buildSide(awayComp),
      details: [],
    };
  }

  // === Normalizador Tenis (ATP & WTA) ===
  function normalizeTennisScoreboard(data, sportMeta, leagueMeta) {
    const matches = [];
    const events = Array.isArray(data?.events) ? data.events : [];

    for (const ev of events) {
      const tournamentName = ev.name || leagueMeta.name;
      const groupings = Array.isArray(ev.groupings) && ev.groupings.length > 0
        ? ev.groupings
        : [{ grouping: { displayName: '' }, competitions: ev.competitions || [] }];

      for (const grp of groupings) {
        const groupLabel = grp.grouping?.displayName || '';
        const comps = Array.isArray(grp.competitions) ? grp.competitions : [];

        for (const comp of comps) {
          const players = Array.isArray(comp.competitors) ? comp.competitors : [];
          if (players.length < 2) continue;

          const p1 = players[0];
          const p2 = players[1];
          const statusObj = comp.status || ev.status || {};
          const state = statusObj?.type?.state || 'pre';
          const completed = Boolean(statusObj?.type?.completed || state === 'post');
          const dateIso = comp.date || ev.date || '';

          const formatSets = (side) => {
            const ls = Array.isArray(side?.linescores) ? side.linescores : [];
            if (ls.length === 0) return state === 'pre' ? '' : '0';
            return ls.map((s) => String(Math.round(Number(s.value ?? 0)))).join(' ');
          };

          const buildPlayerSide = (side) => {
            const ath = side?.athlete || side?.roster?.athletes?.[0] || {};
            const displayName = ath.displayName || side?.roster?.shortDisplayName || ath.shortName || 'Por definir';
            const seed = side?.curatedRank?.current && side.curatedRank.current < 999 ? `#${side.curatedRank.current}` : '';
            return {
              id: String(ath.id || side?.id || ''),
              name: seed ? `${displayName} (${seed})` : displayName,
              shortName: ath.shortName || displayName,
              abbr: ath.flag?.alt || '',
              logo: extractLogo(ath, 'tennis'),
              score: state === 'pre' ? '' : formatSets(side),
              winner: Boolean(side?.winner),
              isAthlete: true,
            };
          };

          matches.push({
            id: String(comp.id || `${ev.id}-${matches.length}`),
            sport: 'tennis',
            kind: 'tennis',
            isAthleteMatch: true,
            dateIso,
            dateKeyLocal: App.config.isoToLocalDateKey(dateIso),
            leagueSlug: leagueMeta.slug,
            leagueName: tournamentName,
            leagueShortName: leagueMeta.shortName,
            leagueRegion: [leagueMeta.shortName, groupLabel, comp.round?.displayName].filter(Boolean).join(' · '),
            leaguePriority: leagueMeta.priority || 1,
            state,
            completed,
            statusText: translateSportStatus(statusObj, dateIso, 'tennis'),
            venue: comp.venue?.fullName || '',
            city: '',
            home: buildPlayerSide(p1),
            away: buildPlayerSide(p2),
            roundName: comp.round?.displayName || '',
            details: [],
          });
        }
      }
    }
    return matches;
  }

  // === Normalizador Fórmula 1 (sesiones del Gran Premio) ===
  function normalizeF1Scoreboard(data, leagueMeta) {
    const sessions = [];
    const events = Array.isArray(data?.events) ? data.events : [];

    for (const ev of events) {
      const gpName = ev.name || 'Gran Premio de F1';
      const circuit = ev.circuit?.fullName || ev.venue?.fullName || '';
      const comps = Array.isArray(ev.competitions) ? ev.competitions : [];

      for (const comp of comps) {
        const statusObj = comp.status || ev.status || {};
        const state = statusObj?.type?.state || 'pre';
        const completed = Boolean(statusObj?.type?.completed || state === 'post');
        const dateIso = comp.date || ev.date || '';
        const sessionLabel = translateSessionName(comp.type?.text || comp.type?.abbreviation || '');

        const grid = (Array.isArray(comp.competitors) ? comp.competitors : [])
          .toSorted((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99))
          .map((c, idx) => ({
            pos: Number(c.order) || idx + 1,
            id: String(c.athlete?.id || c.id || ''),
            name: c.athlete?.displayName || c.athlete?.shortName || 'Piloto',
            shortName: c.athlete?.shortName || c.athlete?.displayName || 'Piloto',
            abbr: c.athlete?.abbreviation || '',
            flagUrl: c.athlete?.flag?.href || '',
            country: c.athlete?.flag?.alt || '',
            winner: Boolean(c.winner) || idx === 0,
          }));

        const p1 = grid[0];
        const p2 = grid[1];
        const p3 = grid[2];

        sessions.push({
          id: String(comp.id || `${ev.id}-${sessionLabel}`),
          sport: 'racing',
          kind: 'racing-session',
          dateIso,
          dateKeyLocal: App.config.isoToLocalDateKey(dateIso),
          leagueSlug: 'f1',
          leagueName: gpName,
          leagueShortName: 'F1',
          leagueRegion: circuit || leagueMeta.region,
          leaguePriority: 1,
          state,
          completed,
          statusText: translateSportStatus(statusObj, dateIso, 'racing'),
          sessionLabel,
          venue: circuit,
          city: ev.circuit?.address?.city || '',
          podium: [p1, p2, p3].filter(Boolean),
          grid,
          home: {
            id: p1?.id || 'f1-1',
            name: sessionLabel,
            shortName: sessionLabel,
            logo: p1?.flagUrl || '',
            score: p1 && state !== 'pre' ? `1º ${p1.shortName}` : '',
            winner: completed,
          },
          away: {
            id: p2?.id || 'f1-2',
            name: p1 && state !== 'pre' ? `Podio: ${[p1, p2, p3].filter(Boolean).map((d) => d.abbr || d.shortName).join(' · ')}` : `${grid.length || 20} pilotos en parrilla`,
            shortName: gpName,
            logo: '',
            score: '',
            winner: false,
          },
          details: [],
        });
      }
    }

    // Mostrar Carrera / Clasificación primero cuando estén finalizadas o activas
    const orderWeight = (s) => {
      if (s.sessionLabel === 'Carrera') return 0;
      if (s.sessionLabel === 'Sprint') return 1;
      if (s.sessionLabel === 'Clasificación') return 2;
      if (s.sessionLabel.includes('Sprint')) return 3;
      return 4;
    };
    return sessions.toSorted((a, b) => orderWeight(a) - orderWeight(b));
  }

  // === Normalizador MMA (UFC Fight Card) ===
  function normalizeMmaScoreboard(data, leagueMeta) {
    const fights = [];
    const events = Array.isArray(data?.events) ? data.events : [];

    for (const ev of events) {
      const cardName = ev.name || 'UFC Event';
      const venueName = ev.venues?.[0]?.fullName || ev.venue?.fullName || '';
      const comps = Array.isArray(ev.competitions) ? ev.competitions : [];

      for (const comp of comps) {
        const fighters = Array.isArray(comp.competitors) ? comp.competitors : [];
        if (fighters.length < 2) continue;
        const f1 = fighters[0];
        const f2 = fighters[1];
        const statusObj = comp.status || ev.status || {};
        const state = statusObj?.type?.state || 'pre';
        const completed = Boolean(statusObj?.type?.completed || state === 'post');
        const dateIso = comp.date || ev.date || '';
        const weight = translateWeightClass(comp.type?.abbreviation || comp.type?.text || '');
        const roundInfo = statusObj?.period && state !== 'pre' ? `R${statusObj.period}` : '';

        const buildFighter = (side) => {
          const ath = side?.athlete || {};
          const rec = side?.records?.[0]?.summary || '';
          return {
            id: String(ath.id || side?.id || ''),
            name: ath.displayName || ath.shortName || 'Peleador',
            shortName: ath.shortName || ath.displayName || 'Peleador',
            abbr: rec,
            logo: extractLogo(ath, 'mma'),
            score: completed ? (side?.winner ? 'GAN' : '—') : rec,
            winner: Boolean(side?.winner),
            isAthlete: true,
          };
        };

        fights.push({
          id: String(comp.id || `${ev.id}-${fights.length}`),
          sport: 'mma',
          kind: 'mma',
          isAthleteMatch: true,
          dateIso,
          dateKeyLocal: App.config.isoToLocalDateKey(dateIso),
          leagueSlug: 'ufc',
          leagueName: cardName,
          leagueShortName: 'UFC',
          leagueRegion: weight,
          leaguePriority: 1,
          state,
          completed,
          statusText: roundInfo && state === 'post' ? `Final (${roundInfo})` : translateSportStatus(statusObj, dateIso, 'mma'),
          venue: venueName,
          city: '',
          weightClass: weight,
          home: buildFighter(f1),
          away: buildFighter(f2),
          details: [],
        });
      }
    }
    return fights;
  }

  // === Scoreboard por fecha para cualquier deporte ===
  async function fetchMultiMatchesForDate(sportId, dateKey, options = {}) {
    const { leagueSlug, forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const activeSlug = leagueSlug && sportMeta.leagues.some((l) => l.slug === leagueSlug)
      ? leagueSlug
      : sportMeta.defaultLeague;
    const leagueMeta = App.config.getLeagueMeta(sportId, activeSlug) || sportMeta.leagues[0];

    const cacheKey = `ms:sb:${sportId}:${leagueMeta.slug}:${dateKey}`;
    const isToday = dateKey === App.config.getTodayKey();
    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return { matches: cached, fromCache: true };
    }

    const espnDate = App.config.dateKeyToEspn(dateKey);
    const baseUrl = `${SITE_V2}/${sportMeta.espnSport}/${leagueMeta.slug}/scoreboard`;

    let data;
    if (sportMeta.kind === 'racing' || sportMeta.kind === 'mma') {
      // F1 y UFC publican el evento principal vigente en el endpoint base (o por fecha si el usuario busca otra)
      data = await fetchJson(isToday ? baseUrl : `${baseUrl}?dates=${espnDate}`, { signal }).catch(() => fetchJson(baseUrl, { signal }));
      if ((!data?.events || data.events.length === 0) && isToday) {
        data = await fetchJson(baseUrl, { signal });
      }
    } else if (sportMeta.kind === 'tennis') {
      data = await fetchJson(`${baseUrl}?dates=${espnDate}`, { signal });
      if ((!data?.events || data.events.length === 0) && isToday) {
        data = await fetchJson(baseUrl, { signal });
      }
    } else {
      data = await fetchJson(`${baseUrl}?dates=${espnDate}&limit=100`, { signal });
    }

    let matches = [];
    if (sportMeta.kind === 'team') {
      matches = (Array.isArray(data?.events) ? data.events : [])
        .map((ev) => normalizeTeamSportEvent(ev, sportMeta, leagueMeta))
        .filter(Boolean);
    } else if (sportMeta.kind === 'tennis') {
      matches = normalizeTennisScoreboard(data, sportMeta, leagueMeta);
    } else if (sportMeta.kind === 'racing') {
      matches = normalizeF1Scoreboard(data, leagueMeta);
    } else if (sportMeta.kind === 'mma') {
      matches = normalizeMmaScoreboard(data, leagueMeta);
    }

    const stateOrder = { in: 0, pre: 1, post: 2 };
    if (sportMeta.kind !== 'racing') {
      matches = matches.toSorted((a, b) => {
        const diff = (stateOrder[a.state] ?? 3) - (stateOrder[b.state] ?? 3);
        if (diff !== 0) return diff;
        return new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime();
      });
    }

    App.storage.cacheSet(cacheKey, matches, isToday ? TTL_LIVE : TTL_STATIC);
    return { matches, fromCache: false };
  }

  // === Resultados recientes (7 días) para cualquier deporte ===
  async function fetchMultiRecentResults(sportId, daysBack = 6, options = {}) {
    const { leagueSlug, forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const activeSlug = leagueSlug && sportMeta.leagues.some((l) => l.slug === leagueSlug)
      ? leagueSlug
      : sportMeta.defaultLeague;
    const todayKey = App.config.getTodayKey();
    const cacheKey = `ms:recent:${sportId}:${activeSlug}:${todayKey}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return { matches: cached, fromCache: true };
    }

    if (sportMeta.kind === 'racing' || sportMeta.kind === 'mma') {
      const res = await fetchMultiMatchesForDate(sportId, todayKey, { leagueSlug: activeSlug, forceRefresh: true, signal });
      const done = res.matches.filter((m) => m.completed || m.state === 'post');
      App.storage.cacheSet(cacheKey, done, 5 * 60 * 1000);
      return { matches: done, fromCache: false };
    }

    const dates = [];
    for (let i = 0; i < daysBack; i += 1) {
      dates.push(App.config.addDays(todayKey, -i));
    }

    const settled = await Promise.allSettled(
      dates.map((dk) => fetchMultiMatchesForDate(sportId, dk, { leagueSlug: activeSlug, forceRefresh, signal })),
    );

    const byId = new Map();
    for (const r of settled) {
      if (r.status !== 'fulfilled') continue;
      for (const m of r.value.matches) {
        if ((m.completed || m.state === 'post') && !byId.has(m.id)) {
          byId.set(m.id, m);
        }
      }
    }

    const sorted = Array.from(byId.values()).toSorted(
      (a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime(),
    );
    App.storage.cacheSet(cacheKey, sorted, 5 * 60 * 1000);
    return { matches: sorted, fromCache: false };
  }

  // === Detalle del partido (boxscore, cuartos/innings, estadísticas y jugadas) ===
  async function fetchMultiMatchSummary(sportId, leagueSlug, matchId, options = {}) {
    const { forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const cacheKey = `ms:sum:${sportId}:${leagueMeta.slug}:${matchId}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    if (sportMeta.kind !== 'team') {
      return { sportKind: sportMeta.kind, venueName: '', venueCity: '', stats: [], events: [], lineups: [], commentary: [], lastFive: [] };
    }

    const url = `${SITE_V2}/${sportMeta.espnSport}/${leagueMeta.slug}/summary?event=${encodeURIComponent(matchId)}&lang=es&region=es`;
    const data = await fetchJson(url, { timeoutMs: 9500, signal });

    const headerComp = data?.header?.competitions?.[0];
    const competitors = Array.isArray(headerComp?.competitors) ? headerComp.competitors : [];
    const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[1];
    const homeId = String(homeComp?.team?.id || homeComp?.id || '');
    const awayId = String(awayComp?.team?.id || awayComp?.id || '');

    // Marcador por cuartos / innings / periodos
    const homePeriods = (Array.isArray(homeComp?.linescores) ? homeComp.linescores : []).map((l) => String(l.displayValue ?? l.value ?? '0'));
    const awayPeriods = (Array.isArray(awayComp?.linescores) ? awayComp.linescores : []).map((l) => String(l.displayValue ?? l.value ?? '0'));
    const periodPrefix = sportId === 'baseball' ? '' : sportId === 'hockey' ? 'P' : 'C';
    const maxPeriods = Math.max(homePeriods.length, awayPeriods.length);
    const linescores = maxPeriods > 0
      ? {
          headers: Array.from({ length: maxPeriods }, (_, idx) => `${periodPrefix}${idx + 1}`),
          homeName: homeComp?.team?.abbreviation || homeComp?.team?.shortDisplayName || 'Local',
          awayName: awayComp?.team?.abbreviation || awayComp?.team?.shortDisplayName || 'Visita',
          homeValues: homePeriods,
          awayValues: awayPeriods,
          homeTotal: extractScore(homeComp) || '0',
          awayTotal: extractScore(awayComp) || '0',
        }
      : null;

    // Estadísticas comparativas de equipo
    const boxTeams = Array.isArray(data?.boxscore?.teams) ? data.boxscore.teams : [];
    const homeBox = boxTeams.find((t) => String(t?.team?.id) === homeId) || boxTeams[0];
    const awayBox = boxTeams.find((t) => String(t?.team?.id) === awayId) || boxTeams[1];

    const stats = [];
    if (Array.isArray(homeBox?.statistics) && Array.isArray(awayBox?.statistics)) {
      const awayMap = new Map(awayBox.statistics.map((s) => [s.name || s.label, s]));
      for (const hs of homeBox.statistics.slice(0, 12)) {
        const key = hs.name || hs.label;
        const as = awayMap.get(key);
        if (!as || !hs.label || hs.displayValue === undefined || as.displayValue === undefined) continue;
        const hVal = String(hs.displayValue);
        const aVal = String(as.displayValue);
        const hNum = parseFloat(hVal) || 0;
        const aNum = parseFloat(aVal) || 0;
        const total = Math.abs(hNum) + Math.abs(aNum);
        stats.push({
          key,
          label: hs.label,
          homeDisplay: hVal,
          awayDisplay: aVal,
          homePct: total > 0 ? Math.round((Math.abs(hNum) / total) * 100) : 50,
          awayPct: total > 0 ? Math.round((Math.abs(aNum) / total) * 100) : 50,
        });
      }
    }

    // Boxscore de jugadores (NBA / MLB / NFL / NHL)
    const rawPlayers = Array.isArray(data?.boxscore?.players) ? data.boxscore.players : [];
    const boxscorePlayers = rawPlayers
      .map((teamBlock) => {
        const statGroup = Array.isArray(teamBlock.statistics) ? teamBlock.statistics[0] : null;
        if (!statGroup || !Array.isArray(statGroup.athletes) || statGroup.athletes.length === 0) return null;
        const labels = (statGroup.labels || []).slice(0, 6);
        const athletes = statGroup.athletes
          .filter((entry) => entry?.athlete && !entry.didNotPlay)
          .slice(0, 16)
          .map((entry) => ({
            id: String(entry.athlete.id || ''),
            name: entry.athlete.displayName || entry.athlete.shortName || 'Jugador',
            shortName: entry.athlete.shortName || entry.athlete.displayName || 'Jugador',
            jersey: entry.athlete.jersey || '',
            position: entry.athlete.position?.abbreviation || '',
            starter: Boolean(entry.starter),
            stats: (Array.isArray(entry.stats) ? entry.stats : []).slice(0, labels.length),
          }));

        return {
          teamId: String(teamBlock.team?.id || ''),
          teamName: teamBlock.team?.displayName || teamBlock.team?.name || 'Equipo',
          teamLogo: extractLogo(teamBlock.team, sportId),
          sport: sportId,
          leagueSlug: leagueMeta.slug,
          labels,
          athletes,
        };
      })
      .filter(Boolean);

    // Jugadas recientes (plays)
    const rawPlays = Array.isArray(data?.plays) ? data.plays : [];
    const commentary = rawPlays
      .slice(-60)
      .toReversed()
      .map((pl, idx) => {
        const text = String(pl?.text || '').trim();
        if (!text) return null;
        const clock = pl?.clock?.displayValue || '';
        const per = pl?.period?.displayValue || (pl?.period?.number ? `P${pl.period.number}` : '');
        const minute = [per, clock].filter(Boolean).join(' ');
        const isScore = Boolean(pl?.scoringPlay);
        return {
          sequence: idx,
          minute: minute || '—',
          text,
          kind: isScore ? 'goal' : 'info',
          isKey: isScore,
        };
      })
      .filter(Boolean);

    // Últimos 5 partidos previos si existen
    const rawLastFive = Array.isArray(data?.lastFiveGames) ? data.lastFiveGames : [];
    const resultMap = { W: 'V', D: 'E', L: 'D' };
    const lastFive = rawLastFive.map((block) => ({
      side: String(block.team?.id || '') === awayId ? 'away' : 'home',
      teamId: String(block.team?.id || ''),
      teamName: block.team?.displayName || block.team?.name || 'Equipo',
      teamLogo: extractLogo(block.team, sportId),
      events: (Array.isArray(block.events) ? block.events : []).slice(0, 5).map((ev) => ({
        id: String(ev.id || ''),
        result: resultMap[String(ev.gameResult || '').toUpperCase()] || 'E',
        score: ev.score || `${ev.homeTeamScore ?? 0}-${ev.awayTeamScore ?? 0}`,
        atVs: ev.atVs === '@' ? 'en' : 'vs',
        opponentName: ev.opponent?.displayName || ev.opponent?.abbreviation || 'Rival',
        opponentLogo: ev.opponentLogo || extractLogo(ev.opponent, sportId),
      })),
    }));

    const venue = data?.gameInfo?.venue;
    const summary = {
      sportKind: 'team-boxscore',
      venueName: venue?.fullName || '',
      venueCity: venue?.address?.city || '',
      attendance: data?.gameInfo?.attendance || 0,
      linescores,
      events: [],
      stats,
      lineups: [],
      boxscorePlayers,
      commentary,
      lastFive,
    };

    App.storage.cacheSet(cacheKey, summary, TTL_LIVE);
    return summary;
  }

  // === Tablas de Posiciones / Rankings / Pilotos y Constructores ===
  async function fetchMultiStandings(sportId, leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const cacheKey = `ms:standings:${sportId}:${leagueMeta.slug}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    // TENIS: Ranking oficial ATP / WTA
    if (sportMeta.kind === 'tennis') {
      const data = await fetchJson(`${SITE_V2}/tennis/${leagueMeta.slug}/rankings`, { signal });
      const rawGroup = data?.rankings?.[0];
      const ranks = (Array.isArray(rawGroup?.ranks) ? rawGroup.ranks : []).slice(0, 50).map((r) => ({
        rank: Number(r.current) || 0,
        prevRank: Number(r.previous) || 0,
        id: String(r.athlete?.id || ''),
        name: r.athlete?.displayName || r.athlete?.shortName || 'Tenista',
        country: r.athlete?.citizenshipCountry || '',
        flagUrl: typeof r.athlete?.flag === 'string' ? r.athlete.flag : r.athlete?.flag?.href || '',
        points: r.points !== undefined ? Math.round(Number(r.points)).toLocaleString('es-ES') : '—',
        sport: 'tennis',
        leagueSlug: leagueMeta.slug,
      }));
      const result = {
        kind: 'rankings',
        sport: 'tennis',
        leagueSlug: leagueMeta.slug,
        leagueName: leagueMeta.name,
        seasonName: rawGroup?.name || `Ranking ${leagueMeta.shortName}`,
        ranks,
        groups: [],
      };
      App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
      return result;
    }

    // FÓRMULA 1: Campeonato de Pilotos + Constructores
    if (sportMeta.kind === 'racing') {
      const data = await fetchJson(`${STANDINGS_V2}/racing/f1/standings`, { signal });
      const children = Array.isArray(data?.children) ? data.children : [];
      const driverGroup = children[0];
      const constructorGroup = children[1];

      const mapStat = (entry, names) => {
        const list = Array.isArray(entry?.stats) ? entry.stats : [];
        for (const n of names) {
          const found = list.find((s) => s.name === n);
          if (found && found.displayValue !== undefined) return String(found.displayValue);
        }
        return '0';
      };

      const drivers = (driverGroup?.standings?.entries || []).map((e, idx) => ({
        rank: Number(mapStat(e, ['rank'])) || idx + 1,
        id: String(e.athlete?.id || ''),
        name: e.athlete?.displayName || e.athlete?.name || 'Piloto',
        abbr: e.athlete?.abbreviation || '',
        flagUrl: e.athlete?.flag?.href || '',
        country: e.athlete?.flag?.alt || '',
        points: mapStat(e, ['championshipPts', 'points']),
        wins: mapStat(e, ['wins']),
        poles: mapStat(e, ['poles']),
        sport: 'racing',
        leagueSlug: 'f1',
      }));

      const constructors = (constructorGroup?.standings?.entries || []).map((e, idx) => ({
        rank: Number(mapStat(e, ['rank'])) || idx + 1,
        id: String(e.team?.id || ''),
        name: e.team?.displayName || e.team?.name || 'Escudería',
        color: e.team?.color ? `#${e.team.color}` : '',
        points: mapStat(e, ['points', 'championshipPts']),
        wins: mapStat(e, ['wins']),
      }));

      const result = {
        kind: 'racing-standings',
        sport: 'racing',
        leagueSlug: 'f1',
        leagueName: 'Fórmula 1',
        seasonName: data?.season?.displayName || 'Mundial FIA',
        drivers,
        constructors,
        groups: [],
      };
      App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
      return result;
    }

    // MMA (UFC): Próxima cartelera / calendario de eventos
    if (sportMeta.kind === 'mma') {
      const rounds = await fetchMultiUpcomingRounds('mma', 'ufc', { forceRefresh, signal });
      return {
        kind: 'calendar',
        sport: 'mma',
        leagueSlug: 'ufc',
        leagueName: 'UFC',
        seasonName: 'Calendario oficial',
        calendarEvents: rounds.calendarEvents || [],
        groups: [],
      };
    }

    // DEPORTES DE EQUIPO (NBA, WNBA, MLB, NFL, NHL)
    const data = await fetchJson(`${STANDINGS_V2}/${sportMeta.espnSport}/${leagueMeta.slug}/standings`, { signal });
    const rawGroups = Array.isArray(data?.children) && data.children.length > 0
      ? data.children
      : data?.standings?.entries
        ? [{ name: leagueMeta.name, standings: data.standings }]
        : [];

    const colConfig =
      sportId === 'hockey'
        ? [
            { key: 'played', label: 'PJ', names: ['gamesPlayed'] },
            { key: 'wins', label: 'G', names: ['wins'] },
            { key: 'losses', label: 'P', names: ['losses'] },
            { key: 'ot', label: 'TE', names: ['otLosses'] },
            { key: 'gd', label: 'DIF', names: ['pointDifferential', 'differential'] },
            { key: 'points', label: 'PTS', names: ['points'], highlight: true },
          ]
        : sportId === 'football'
          ? [
              { key: 'wins', label: 'G', names: ['wins'] },
              { key: 'losses', label: 'P', names: ['losses'] },
              { key: 'ties', label: 'E', names: ['ties'] },
              { key: 'pct', label: '%V', names: ['winPercent'], highlight: true },
              { key: 'pf', label: 'PF', names: ['pointsFor'] },
              { key: 'pa', label: 'PC', names: ['pointsAgainst'] },
              { key: 'gd', label: 'DIF', names: ['pointDifferential', 'differential'] },
            ]
          : [
              { key: 'wins', label: 'G', names: ['wins'] },
              { key: 'losses', label: 'P', names: ['losses'] },
              { key: 'pct', label: '%V', names: ['winPercent', 'leagueWinPercent'], highlight: true },
              { key: 'gb', label: 'JD', names: ['gamesBehind'] },
              { key: 'pf', label: sportId === 'baseball' ? 'CA' : 'PPJ', names: ['avgPointsFor', 'pointsFor'] },
              { key: 'pa', label: sportId === 'baseball' ? 'CE' : 'PCJ', names: ['avgPointsAgainst', 'pointsAgainst'] },
              { key: 'gd', label: 'DIF', names: ['differential', 'pointDifferential'] },
            ];

    const groups = rawGroups
      .map((grp) => {
        const entries = Array.isArray(grp?.standings?.entries) ? grp.standings.entries : [];
        if (entries.length === 0) return null;

        const rows = entries
          .map((entry, idx) => {
            const statMap = new Map((entry.stats || []).map((s) => [s.name, s]));
            const pick = (names, fallback = '0') => {
              for (const n of names) {
                const st = statMap.get(n);
                if (st && st.displayValue !== undefined && st.displayValue !== '') return String(st.displayValue);
              }
              return fallback;
            };
            const seedNum = Number(statMap.get('playoffSeed')?.value ?? statMap.get('rank')?.value ?? idx + 1);
            const values = {};
            for (const c of colConfig) {
              values[c.key] = pick(c.names, '—');
            }
            return {
              rank: Number.isNaN(seedNum) ? idx + 1 : seedNum,
              team: {
                id: String(entry.team?.id || ''),
                name: entry.team?.displayName || entry.team?.name || 'Equipo',
                shortName: entry.team?.shortDisplayName || entry.team?.displayName || 'Equipo',
                abbreviation: entry.team?.abbreviation || '',
                logo: extractLogo(entry.team, sportId),
                sport: sportId,
                leagueSlug: leagueMeta.slug,
                leagueName: leagueMeta.name,
              },
              values,
              zoneColor: entry.note?.color || '',
            };
          })
          .toSorted((a, b) => a.rank - b.rank);

        return {
          name: translateConferenceName(grp.name || leagueMeta.name),
          columns: colConfig,
          rows,
          zones: [],
        };
      })
      .filter(Boolean);

    const result = {
      kind: 'generic-table',
      sport: sportId,
      leagueSlug: leagueMeta.slug,
      leagueName: leagueMeta.name,
      seasonName: data?.season?.displayName || '',
      groups,
    };

    App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
    return result;
  }

  // === Líderes estadísticos (NBA, WNBA, MLB, NFL, NHL) ===
  async function fetchMultiLeaders(sportId, leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const cacheKey = `ms:leaders:${sportId}:${leagueMeta.slug}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const data = await fetchJson(`${LEADERS_V3}/${sportMeta.espnSport}/${leagueMeta.slug}/leaders`, { signal });
    const categories = Array.isArray(data?.leaders?.categories) ? data.leaders.categories : [];

    const parseCat = (modeCfg) => {
      if (!modeCfg) return [];
      const cat = categories.find((c) => c.name === modeCfg.catName) || categories[0];
      const leaders = Array.isArray(cat?.leaders) ? cat.leaders : [];
      return leaders.slice(0, 25).map((entry, idx) => {
        const ath = entry.athlete || {};
        const team = entry.team || ath.team || {};
        const rawVal = entry.value;
        const displayVal =
          rawVal !== undefined && rawVal !== null && !Number.isNaN(Number(rawVal))
            ? Number.isInteger(Number(rawVal))
              ? String(rawVal)
              : Number(rawVal).toFixed(1)
            : String(entry.displayValue || '0').split(',')[0];

        return {
          rank: idx + 1,
          id: String(ath.id || idx),
          name: ath.displayName || ath.shortName || 'Jugador',
          shortName: ath.shortName || ath.displayName || 'Jugador',
          jersey: ath.jersey || '',
          sport: sportId,
          leagueSlug: leagueMeta.slug,
          value: displayVal,
          unitLabel: modeCfg.unitPlural,
          subLabel: ath.position?.abbreviation || '',
          team: {
            id: String(team.id || ''),
            name: team.displayName || team.name || '',
            shortName: team.shortDisplayName || team.displayName || team.name || '',
            abbreviation: team.abbreviation || '',
            logo: extractLogo(team, sportId),
            sport: sportId,
            leagueSlug: leagueMeta.slug,
            leagueName: leagueMeta.name,
          },
        };
      });
    };

    const m0 = sportMeta.leaderModes?.[0];
    const m1 = sportMeta.leaderModes?.[1];
    const result = {
      sport: sportId,
      leagueSlug: leagueMeta.slug,
      leagueName: leagueMeta.name,
      seasonName: data?.season?.displayName || '',
      primaryLabel: m0?.label || 'Líderes',
      secondaryLabel: m1?.label || 'Líderes',
      scorers: parseCat(m0),
      assists: parseCat(m1),
    };

    App.storage.cacheSet(cacheKey, result, TTL_LEADERS);
    return result;
  }

  // === Próximas jornadas / Calendario (NBA, MLB, NFL, NHL, Tenis, F1, UFC) ===
  async function fetchMultiUpcomingRounds(sportId, leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const todayKey = App.config.getTodayKey();
    const cacheKey = `ms:upcoming:${sportId}:${leagueMeta.slug}:${todayKey}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const baseData = await fetchJson(`${SITE_V2}/${sportMeta.espnSport}/${leagueMeta.slug}/scoreboard`, { signal });

    // Tenis: consultar torneos en ventana -21d a +60d (ESPN calendar de tenis son solo fechas ISO)
    if (sportMeta.kind === 'tennis') {
      const fromKey = App.config.addDays(todayKey, -21);
      const toKey = App.config.addDays(todayKey, 60);
      const rangeUrl = `${SITE_V2}/tennis/${leagueMeta.slug}/scoreboard?dates=${App.config.dateKeyToEspn(fromKey)}-${App.config.dateKeyToEspn(toKey)}`;
      const rangeData = await fetchJson(rangeUrl, { signal }).catch(() => baseData);
      const rawEvents = Array.isArray(rangeData?.events) ? rangeData.events : [];
      const mapped = rawEvents.map((ev, idx) => {
        const startKey = String(ev.date || '').slice(0, 10);
        const endKey = String(ev.endDate || ev.date || '').slice(0, 10);
        return {
          id: String(ev.id || `${leagueMeta.slug}-ev-${idx}`),
          label: ev.name || 'Torneo',
          startKey,
          endKey,
          isUpcoming: endKey >= todayKey,
          rangeText:
            startKey && endKey && startKey !== endKey
              ? `${App.config.formatShortDate(startKey)} – ${App.config.formatShortDate(endKey)}`
              : startKey
                ? App.config.formatMediumDate(startKey)
                : '',
        };
      });
      const upcoming = mapped.filter((e) => e.isUpcoming);
      const ordered = upcoming.length >= 3 ? upcoming : [...upcoming, ...mapped.filter((e) => !e.isUpcoming).toReversed().slice(0, 8)];
      const result = {
        kind: 'calendar',
        sport: sportId,
        leagueSlug: leagueMeta.slug,
        leagueName: leagueMeta.name,
        seasonName: rangeData?.season?.displayName || baseData?.season?.displayName || '',
        calendarEvents: ordered,
        rounds: [],
      };
      App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
      return result;
    }

    // F1 y UFC: leer calendario oficial de eventos / Grandes Premios
    if (sportMeta.kind === 'racing' || sportMeta.kind === 'mma') {
      const cal = Array.isArray(baseData?.leagues?.[0]?.calendar) ? baseData.leagues[0].calendar : [];
      const allCalEvents = cal
        .filter((item) => item && typeof item === 'object' && item.label)
        .map((item, idx) => {
          const startKey = String(item.startDate || '').slice(0, 10);
          const endKey = String(item.endDate || '').slice(0, 10);
          return {
            id: `${leagueMeta.slug}-cal-${idx}`,
            label: item.label,
            startKey,
            endKey,
            isUpcoming: !endKey ? startKey >= todayKey : endKey >= todayKey,
            rangeText:
              startKey && endKey && startKey !== endKey
                ? `${App.config.formatShortDate(startKey)} – ${App.config.formatShortDate(endKey)}`
                : startKey
                  ? App.config.formatMediumDate(startKey)
                  : '',
          };
        });

      const upcomingOnly = allCalEvents.filter((e) => e.isUpcoming);
      const calendarEvents =
        upcomingOnly.length >= 4
          ? upcomingOnly
          : [...upcomingOnly, ...allCalEvents.filter((e) => !e.isUpcoming).toReversed().slice(0, 10)];
      const result = {
        kind: 'calendar',
        sport: sportId,
        leagueSlug: leagueMeta.slug,
        leagueName: leagueMeta.name,
        seasonName: baseData?.season?.displayName || '',
        calendarEvents,
        rounds: [],
      };
      App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
      return result;
    }

    // Deportes de equipo: consultar próximos días en paralelo
    const daysCount = sportId === 'football' ? 14 : 7;
    const dates = Array.from({ length: daysCount }, (_, i) => App.config.addDays(todayKey, i));
    const settled = await Promise.allSettled(
      dates.map((dk) => fetchMultiMatchesForDate(sportId, dk, { leagueSlug: leagueMeta.slug, forceRefresh, signal })),
    );

    const rounds = [];
    for (let i = 0; i < dates.length; i += 1) {
      const res = settled[i];
      if (res.status !== 'fulfilled') continue;
      const upcoming = res.value.matches.filter((m) => m.state === 'pre' || m.state === 'in');
      if (upcoming.length === 0) continue;
      const dk = dates[i];
      rounds.push({
        id: `${leagueMeta.slug}-${dk}`,
        title: dk === todayKey ? 'Hoy' : App.config.formatMediumDate(dk),
        rangeText: App.config.formatShortDate(dk),
        matches: upcoming,
      });
    }

    const result = {
      kind: 'rounds',
      sport: sportId,
      leagueSlug: leagueMeta.slug,
      leagueName: leagueMeta.name,
      seasonName: baseData?.season?.displayName || '',
      rounds,
    };
    App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
    return result;
  }

  // === Equipos por liga (NBA, WNBA, MLB, NFL, NHL) ===
  async function fetchMultiLeagueTeams(sportId, leagueSlug, options = {}) {
    const { signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const cacheKey = `ms:teams:${sportId}:${leagueMeta.slug}`;
    const cached = App.storage.cacheGet(cacheKey);
    if (cached) return cached;

    const data = await fetchJson(`${SITE_V2}/${sportMeta.espnSport}/${leagueMeta.slug}/teams?limit=100`, { signal });
    const rawTeams = data?.sports?.[0]?.leagues?.[0]?.teams || [];
    const teams = rawTeams
      .map((entry) => {
        const t = entry?.team || entry;
        if (!t?.id) return null;
        return {
          id: String(t.id),
          name: t.displayName || t.name || t.shortDisplayName,
          shortName: t.shortDisplayName || t.name || t.displayName,
          abbreviation: t.abbreviation || '',
          logo: extractLogo(t, sportId),
          sport: sportId,
          leagueSlug: leagueMeta.slug,
          leagueName: leagueMeta.name,
        };
      })
      .filter(Boolean)
      .toSorted((a, b) => a.name.localeCompare(b.name, 'es'));

    App.storage.cacheSet(cacheKey, teams, 24 * 60 * 60 * 1000);
    return teams;
  }

  // === Búsqueda de equipos por deporte ===
  async function searchMultiTeams(sportId, query, options = {}) {
    const { signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    if (!sportMeta.supportsFollowTeams) return [];
    const clean = query.trim();
    if (!clean) return [];

    const url = new URL(SEARCH_V3);
    url.searchParams.set('query', clean);
    url.searchParams.set('limit', '20');
    url.searchParams.set('type', 'team');
    url.searchParams.set('sport', sportMeta.espnSport);

    const data = await fetchJson(url.toString(), { timeoutMs: 7500, signal });
    const items = Array.isArray(data?.items) ? data.items : [];
    const defaultLeague = sportMeta.leagues[0];

    const byId = new Map();
    for (const item of items) {
      if (!item?.id || byId.has(String(item.id))) continue;
      const slug = item.defaultLeagueSlug || item.league || defaultLeague.slug;
      const lMeta = App.config.getLeagueMeta(sportId, slug) || defaultLeague;
      byId.set(String(item.id), {
        id: String(item.id),
        name: item.displayName || item.name || 'Equipo',
        shortName: item.shortName || item.displayName || item.name || 'Equipo',
        abbreviation: item.abbreviation || '',
        logo: extractLogo(item, sportId),
        sport: sportId,
        leagueSlug: lMeta.slug,
        leagueName: lMeta.name,
      });
    }
    return Array.from(byId.values());
  }

  // === Búsqueda de jugadores / atletas por deporte ===
  async function searchMultiPlayers(sportId, query, options = {}) {
    const { signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const clean = query.trim();
    if (!clean) return [];

    const url = new URL(SEARCH_V3);
    url.searchParams.set('query', clean);
    url.searchParams.set('limit', '18');
    url.searchParams.set('type', 'player');
    url.searchParams.set('sport', sportMeta.espnSport);

    const data = await fetchJson(url.toString(), { timeoutMs: 7500, signal });
    const items = Array.isArray(data?.items) ? data.items : [];
    const defaultLeague = sportMeta.leagues[0];

    const byId = new Map();
    for (const item of items) {
      const id = String(item?.id || '');
      if (!id || id === 'undefined' || byId.has(id)) continue;
      const teamRel = Array.isArray(item.teamRelationships) ? item.teamRelationships[0]?.core : null;
      const rawSlug = item.defaultLeagueSlug || (typeof item.league === 'string' ? item.league : '') || defaultLeague.slug;
      const lMeta = App.config.getLeagueMeta(sportId, rawSlug) || defaultLeague;
      const pos = typeof item.position === 'string' ? item.position : item.position?.displayName || item.position?.abbreviation || sportMeta.name;

      byId.set(id, {
        id,
        name: item.displayName || item.shortName || 'Atleta',
        shortName: item.shortName || item.displayName || 'Atleta',
        jersey: item.jersey || '',
        position: pos,
        country: item.flag?.alt || item.citizenshipCountry?.abbreviation || '',
        flagUrl: item.flag?.href || '',
        headshot: item.images?.[0]?.url || item.headshot?.href || '',
        isActive: item.isActive !== false && !item.isRetired,
        sport: sportId,
        leagueSlug: lMeta.slug,
        leagueName: lMeta.name,
        team: teamRel?.id
          ? {
              id: String(teamRel.id),
              name: teamRel.displayName || teamRel.name || '',
              shortName: teamRel.shortDisplayName || teamRel.displayName || '',
              abbreviation: teamRel.abbreviation || '',
              logo: extractLogo(teamRel, sportId),
              sport: sportId,
              leagueSlug: lMeta.slug,
              leagueName: lMeta.name,
            }
          : null,
      });
    }

    return Array.from(byId.values()).toSorted((a, b) => (a.isActive !== b.isActive ? (a.isActive ? -1 : 1) : 0));
  }

  // === Ficha de atleta para NBA / MLB / NFL / NHL / Tenis / F1 / UFC ===
  async function fetchMultiPlayerProfile(sportId, playerId, options = {}) {
    const { leagueSlug, forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const idStr = String(playerId || '').trim();
    const cacheKey = `ms:player:${sportId}:${leagueMeta.slug}:${idStr}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const base = `${COMMON_V3}/${sportMeta.espnSport}/${leagueMeta.slug}/athletes/${idStr}`;
    const qs = '?lang=es&region=es';
    const [baseRes, ovRes, bioRes] = await Promise.allSettled([
      fetchJson(`${base}${qs}`, { signal }),
      fetchJson(`${base}/overview${qs}`, { signal }),
      fetchJson(`${base}/bio${qs}`, { signal }),
    ]);

    const baseData = baseRes.status === 'fulfilled' ? baseRes.value : null;
    const ovData = ovRes.status === 'fulfilled' ? ovRes.value : null;
    const bioData = bioRes.status === 'fulfilled' ? bioRes.value : null;

    if (!baseData?.athlete) {
      throw new Error('No se encontró información detallada para este atleta.');
    }

    const ath = baseData.athlete;
    const rawTeam = ath.team || {};
    const seasonSummary = {
      title: ath.statsSummary?.displayName || 'Resumen de temporada',
      stats: (Array.isArray(ath.statsSummary?.statistics) ? ath.statsSummary.statistics : [])
        .slice(0, 6)
        .map((s) => ({
          key: s.name || '',
          label: s.displayName || s.shortDisplayName || s.abbreviation || '',
          value: String(s.displayValue ?? s.value ?? '0'),
        }))
        .filter((s) => s.label),
    };

    // Estadísticas por split/temporada (overview.statistics.splits)
    const ovLabels = Array.isArray(ovData?.statistics?.labels) ? ovData.statistics.labels : [];
    const ovSplits = (Array.isArray(ovData?.statistics?.splits) ? ovData.statistics.splits : [])
      .slice(0, 5)
      .map((sp) => ({
        name: sp.displayName || 'Temporada',
        pairs: ovLabels.slice(0, 6).map((lbl, i) => ({
          lbl,
          val: sp.stats?.[i] !== undefined ? String(sp.stats[i]) : '—',
        })),
      }));

    const rawNext = ovData?.nextGame?.league?.events?.[0] || null;
    const nextGame = rawNext
      ? {
          id: String(rawNext.id || ''),
          name: rawNext.name || rawNext.shortName || '',
          dateIso: rawNext.date || '',
          dateKeyLocal: App.config.isoToLocalDateKey(rawNext.date),
          timeText: rawNext.date ? App.config.formatKickoffTime(rawNext.date) : '',
          leagueName: leagueMeta.name,
          location: rawNext.location || '',
        }
      : null;

    const teamHistory = (Array.isArray(bioData?.teamHistory) ? bioData.teamHistory : []).map((th) => ({
      id: String(th.id || ''),
      name: th.displayName || th.name || 'Equipo',
      seasons: String(th.seasons || '').replace(/CURRENT/gi, 'ACTUAL'),
      logo: th.logo || '',
    }));

    const profile = {
      id: String(ath.id || idStr),
      sport: sportId,
      leagueSlug: leagueMeta.slug,
      name: ath.displayName || ath.fullName || 'Atleta',
      fullName: ath.fullName || ath.displayName || 'Atleta',
      jersey: ath.jersey || ath.displayJersey || '',
      age: ath.age ? Number(ath.age) : null,
      dob: ath.displayDOB || '',
      height: ath.displayHeight || '',
      weight: ath.displayWeight || '',
      citizenship: ath.citizenship || ath.birthPlace?.country || ath.flag?.alt || '',
      flagUrl: ath.flag?.href || '',
      position: ath.position?.displayName || ath.position?.name || sportMeta.name,
      isGoalkeeper: false,
      headshot: ath.headshot?.href || '',
      active: ath.active !== false,
      team: rawTeam?.id
        ? {
            id: String(rawTeam.id),
            name: rawTeam.displayName || rawTeam.name || '',
            shortName: rawTeam.shortDisplayName || rawTeam.displayName || '',
            abbreviation: rawTeam.abbreviation || '',
            logo: extractLogo(rawTeam, sportId),
            sport: sportId,
            leagueSlug: leagueMeta.slug,
            leagueName: leagueMeta.name,
          }
        : null,
      seasonSummary,
      competitions: [],
      genericSplits: ovSplits,
      nextGame,
      teamHistory,
    };

    App.storage.cacheSet(cacheKey, profile, TTL_PLAYER);
    return profile;
  }

  // === Calendario de equipo (NBA, WNBA, MLB, NFL, NHL) ===
  async function fetchMultiTeamSchedule(sportId, teamId, leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const sportMeta = App.config.getSportMeta(sportId);
    const leagueMeta = App.config.getLeagueMeta(sportId, leagueSlug) || sportMeta.leagues[0];
    const idStr = String(teamId);
    const cacheKey = `ms:sched:${sportId}:${leagueMeta.slug}:${idStr}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const data = await fetchJson(`${SITE_V2}/${sportMeta.espnSport}/${leagueMeta.slug}/teams/${idStr}/schedule`, { signal });
    const teamMeta = data?.team || {};
    const events = (Array.isArray(data?.events) ? data.events : [])
      .map((ev) => normalizeTeamSportEvent(ev, sportMeta, leagueMeta))
      .filter(Boolean);

    const pastMatches = events
      .filter((m) => m.completed || m.state === 'post')
      .toSorted((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());
    const liveMatches = events.filter((m) => m.state === 'in');
    const upcomingMatches = events
      .filter((m) => m.state === 'pre' && !m.completed)
      .toSorted((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime());

    const recentForm = pastMatches.slice(0, 5).map((m) => {
      const isHome = m.home.id === idStr;
      const myScore = Number(isHome ? m.home.score : m.away.score);
      const oppScore = Number(isHome ? m.away.score : m.home.score);
      if (Number.isNaN(myScore) || Number.isNaN(oppScore)) return 'E';
      return myScore > oppScore ? 'V' : myScore < oppScore ? 'D' : 'E';
    });

    const result = {
      team: {
        id: idStr,
        name: teamMeta.displayName || teamMeta.name || 'Equipo',
        shortName: teamMeta.shortDisplayName || teamMeta.displayName || 'Equipo',
        abbreviation: teamMeta.abbreviation || '',
        logo: extractLogo(teamMeta, sportId),
        recordSummary: teamMeta.recordSummary || '',
        standingSummary: teamMeta.standingSummary || '',
        sport: sportId,
        leagueSlug: leagueMeta.slug,
        leagueName: leagueMeta.name,
      },
      pastMatches,
      liveMatches,
      upcomingMatches,
      recentForm,
    };

    App.storage.cacheSet(cacheKey, result, 10 * 60 * 1000);
    return result;
  }

  // =========================================================================
  // === PROVEEDOR LVBP (Liga Venezolana de Béisbol Profesional — MLB Stats API)
  // =========================================================================
  const MLB_STATS_V1 = 'https://statsapi.mlb.com/api/v1';
  const LVBP_LEAGUE_ID = 135;
  const LVBP_SPORT_ID = 17;

  const LVBP_TEAMS_META = {
    '692': { id: '692', name: 'Águilas del Zulia', shortName: 'Águilas', abbr: 'ZUL' },
    '693': { id: '693', name: 'Cardenales de Lara', shortName: 'Cardenales', abbr: 'LAR' },
    '694': { id: '694', name: 'Caribes de Anzoátegui', shortName: 'Caribes', abbr: 'CARB' },
    '695': { id: '695', name: 'Leones del Caracas', shortName: 'Leones', abbr: 'CAR' },
    '696': { id: '696', name: 'Navegantes del Magallanes', shortName: 'Magallanes', abbr: 'MAG' },
    '697': { id: '697', name: 'Bravos de Margarita', shortName: 'Bravos', abbr: 'MAR' },
    '698': { id: '698', name: 'Tiburones de La Guaira', shortName: 'Tiburones', abbr: 'LAG' },
    '699': { id: '699', name: 'Tigres de Aragua', shortName: 'Tigres', abbr: 'ARA' },
  };

  function lvbpLogo(teamId) {
    return `https://www.mlbstatic.com/team-logos/${teamId}.svg`;
  }

  function lvbpHeadshot(personId) {
    return `https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_213,q_auto:best/v1/people/${personId}/headshot/67/current`;
  }

  function getLvbpSeasonYear(dateKey) {
    const key = dateKey || App.config.getTodayKey();
    const parts = String(key).split('-').map(Number);
    const year = parts[0] || new Date().getFullYear();
    const month = parts[1] || new Date().getMonth() + 1;
    // La temporada LVBP arranca en octubre y termina en enero/febrero del año siguiente
    return month <= 6 ? year - 1 : year;
  }

  function resolveLvbpTeam(rawTeam) {
    const id = String(rawTeam?.id || '');
    const known = LVBP_TEAMS_META[id];
    const name = known?.name || rawTeam?.name || 'Equipo LVBP';
    const shortName = known?.shortName || rawTeam?.teamName || name;
    const abbr = known?.abbr || rawTeam?.abbreviation || '';
    return {
      id,
      name,
      shortName,
      abbreviation: abbr,
      abbr,
      logo: id ? lvbpLogo(id) : '',
      sport: 'baseball',
      leagueSlug: 'lvbp',
      leagueName: 'LVBP (Venezuela)',
    };
  }

  function translateBaseballPosition(raw) {
    const map = {
      Pitcher: 'Lanzador',
      Catcher: 'Receptor',
      'First Base': 'Primera base',
      'Second Base': 'Segunda base',
      'Third Base': 'Tercera base',
      Shortstop: 'Campocorto',
      Outfielder: 'Jardinero',
      'Left Field': 'Jardinero izquierdo',
      'Center Field': 'Jardinero central',
      'Right Field': 'Jardinero derecho',
      'Designated Hitter': 'Bateador designado',
      'Two-Way Player': 'Jugador bidireccional',
    };
    return map[raw] || raw || 'Pelotero LVBP';
  }

  function translateLvbpStatus(game) {
    const st = game?.status || {};
    const abs = st.abstractGameState || '';
    const code = st.statusCode || '';
    const detail = String(st.detailedState || '');
    const lower = detail.toLowerCase();

    if (lower.includes('postponed')) return { state: 'pre', completed: false, text: 'Aplazado' };
    if (lower.includes('suspended')) return { state: 'pre', completed: false, text: 'Suspendido' };
    if (lower.includes('cancelled') || lower.includes('canceled')) return { state: 'pre', completed: false, text: 'Cancelado' };

    if (abs === 'Final' || code === 'F' || code === 'O') {
      const inn = game?.linescore?.currentInning;
      return {
        state: 'post',
        completed: true,
        text: inn && inn > 9 ? `Final (${inn})` : 'Final',
      };
    }

    // Calentamiento / Pre-juego (codedGameState === 'P' o statusCode === 'PW')
    if (abs === 'Live' && st.codedGameState !== 'P' && code !== 'PW') {
      const inn = game?.linescore?.currentInning;
      const half = String(game?.linescore?.inningHalf || '').toLowerCase();
      if (inn) {
        const prefix = half === 'top' ? 'Alta' : half === 'bottom' ? 'Baja' : half === 'middle' ? 'Mitad' : 'Fin';
        return { state: 'in', completed: false, text: `${prefix} ${inn}ª` };
      }
      return { state: 'in', completed: false, text: 'En vivo' };
    }

    if (st.startTimeTBD) return { state: 'pre', completed: false, text: 'Por confirmar' };
    return {
      state: 'pre',
      completed: false,
      text: game?.gameDate ? App.config.formatKickoffTime(game.gameDate) : 'Por jugar',
    };
  }

  function normalizeLvbpGame(game) {
    if (!game?.gamePk || !game?.teams?.home?.team || !game?.teams?.away?.team) return null;
    const { state, completed, text } = translateLvbpStatus(game);
    const homeTeam = resolveLvbpTeam(game.teams.home.team);
    const awayTeam = resolveLvbpTeam(game.teams.away.team);
    const homeScoreNum = game.teams.home.score;
    const awayScoreNum = game.teams.away.score;
    const homeScore = state === 'pre' ? '' : String(homeScoreNum ?? 0);
    const awayScore = state === 'pre' ? '' : String(awayScoreNum ?? 0);

    const buildSide = (t, sideObj, scoreStr, isWin) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      abbr: t.abbr,
      logo: t.logo,
      score: scoreStr,
      winner: Boolean(isWin),
      record:
        sideObj?.leagueRecord && sideObj.leagueRecord.wins !== undefined
          ? `${sideObj.leagueRecord.wins}-${sideObj.leagueRecord.losses}`
          : '',
    });

    const dateIso = game.gameDate || '';
    return {
      id: String(game.gamePk),
      sport: 'baseball',
      kind: 'team',
      dateIso,
      dateKeyLocal: game.officialDate || App.config.isoToLocalDateKey(dateIso),
      leagueSlug: 'lvbp',
      leagueName: 'LVBP (Venezuela)',
      leagueShortName: 'LVBP',
      leagueRegion: 'Venezuela',
      leaguePriority: 1,
      state,
      completed,
      statusText: text,
      displayClock: '',
      venue: game.venue?.name || '',
      city: '',
      home: buildSide(homeTeam, game.teams.home, homeScore, completed && Number(homeScoreNum) > Number(awayScoreNum)),
      away: buildSide(awayTeam, game.teams.away, awayScore, completed && Number(awayScoreNum) > Number(homeScoreNum)),
      details: [],
    };
  }

  async function fetchLvbpMatchesForDate(dateKey, options = {}) {
    const { forceRefresh = false, signal } = options;
    const cacheKey = `ms:lvbp:sb:${dateKey}`;
    const isToday = dateKey === App.config.getTodayKey();

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return { matches: cached, fromCache: true };
    }

    const url = `${MLB_STATS_V1}/schedule?sportId=${LVBP_SPORT_ID}&leagueId=${LVBP_LEAGUE_ID}&date=${dateKey}&hydrate=linescore,team,venue`;
    const data = await fetchJson(url, { signal });
    const rawGames = (data?.dates || []).flatMap((d) => d.games || []);
    const stateOrder = { in: 0, pre: 1, post: 2 };
    const matches = rawGames
      .map(normalizeLvbpGame)
      .filter(Boolean)
      .toSorted((a, b) => {
        const diff = (stateOrder[a.state] ?? 3) - (stateOrder[b.state] ?? 3);
        if (diff !== 0) return diff;
        return new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime();
      });

    App.storage.cacheSet(cacheKey, matches, isToday ? TTL_LIVE : TTL_STATIC);
    return { matches, fromCache: false };
  }

  async function fetchLvbpRecentResults(daysBack = 6, options = {}) {
    const { forceRefresh = false, signal } = options;
    const todayKey = App.config.getTodayKey();
    const startKey = App.config.addDays(todayKey, -daysBack);
    const cacheKey = `ms:lvbp:recent:${todayKey}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return { matches: cached, fromCache: true };
    }

    const url = `${MLB_STATS_V1}/schedule?sportId=${LVBP_SPORT_ID}&leagueId=${LVBP_LEAGUE_ID}&startDate=${startKey}&endDate=${todayKey}&hydrate=linescore,team,venue`;
    const data = await fetchJson(url, { signal });
    const rawGames = (data?.dates || []).flatMap((d) => d.games || []);
    const matches = rawGames
      .map(normalizeLvbpGame)
      .filter((m) => m && (m.completed || m.state === 'post'))
      .toSorted((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());

    App.storage.cacheSet(cacheKey, matches, 5 * 60 * 1000);
    return { matches, fromCache: false };
  }

  async function fetchLvbpMatchSummary(gamePk, options = {}) {
    const { forceRefresh = false, signal } = options;
    const cacheKey = `ms:lvbp:sum:${gamePk}`;
    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const [boxRes, lsRes, pbpRes] = await Promise.allSettled([
      fetchJson(`${MLB_STATS_V1}/game/${encodeURIComponent(gamePk)}/boxscore`, { signal }),
      fetchJson(`${MLB_STATS_V1}/game/${encodeURIComponent(gamePk)}/linescore`, { signal }),
      fetchJson(`${MLB_STATS_V1}/game/${encodeURIComponent(gamePk)}/playByPlay`, { signal }),
    ]);

    const box = boxRes.status === 'fulfilled' ? boxRes.value : null;
    const ls = lsRes.status === 'fulfilled' ? lsRes.value : null;
    const pbp = pbpRes.status === 'fulfilled' ? pbpRes.value : null;

    const homeTeam = resolveLvbpTeam(box?.teams?.home?.team);
    const awayTeam = resolveLvbpTeam(box?.teams?.away?.team);

    // Marcador por innings + H / E
    const innings = Array.isArray(ls?.innings) ? ls.innings : [];
    const linescores =
      innings.length > 0
        ? {
            headers: [...innings.map((inn) => String(inn.num)), 'H', 'E'],
            homeName: homeTeam.abbr || homeTeam.shortName,
            awayName: awayTeam.abbr || awayTeam.shortName,
            homeValues: [
              ...innings.map((inn) => (inn.home?.runs !== undefined ? String(inn.home.runs) : '–')),
              String(ls?.teams?.home?.hits ?? 0),
              String(ls?.teams?.home?.errors ?? 0),
            ],
            awayValues: [
              ...innings.map((inn) => (inn.away?.runs !== undefined ? String(inn.away.runs) : '–')),
              String(ls?.teams?.away?.hits ?? 0),
              String(ls?.teams?.away?.errors ?? 0),
            ],
            homeTotal: String(ls?.teams?.home?.runs ?? 0),
            awayTotal: String(ls?.teams?.away?.runs ?? 0),
          }
        : null;

    // Estadísticas comparativas de bateo/pitcheo por equipo
    const hb = box?.teams?.home?.teamStats?.batting || {};
    const ab = box?.teams?.away?.teamStats?.batting || {};
    const statDefs = [
      { key: 'runs', label: 'Carreras', h: ls?.teams?.home?.runs ?? hb.runs, a: ls?.teams?.away?.runs ?? ab.runs },
      { key: 'hits', label: 'Hits', h: ls?.teams?.home?.hits ?? hb.hits, a: ls?.teams?.away?.hits ?? ab.hits },
      { key: 'errors', label: 'Errores', h: ls?.teams?.home?.errors ?? 0, a: ls?.teams?.away?.errors ?? 0 },
      { key: 'homeRuns', label: 'Jonrones', h: hb.homeRuns, a: ab.homeRuns },
      { key: 'doubles', label: 'Dobles', h: hb.doubles, a: ab.doubles },
      { key: 'baseOnBalls', label: 'Boletos (BB)', h: hb.baseOnBalls, a: ab.baseOnBalls },
      { key: 'strikeOuts', label: 'Ponches (K)', h: hb.strikeOuts, a: ab.strikeOuts },
      { key: 'leftOnBase', label: 'Dejados en base', h: ls?.teams?.home?.leftOnBase ?? hb.leftOnBase, a: ls?.teams?.away?.leftOnBase ?? ab.leftOnBase },
    ];

    const stats = statDefs
      .filter((s) => s.h !== undefined && s.a !== undefined)
      .map((s) => {
        const hNum = Number(s.h) || 0;
        const aNum = Number(s.a) || 0;
        const tot = Math.abs(hNum) + Math.abs(aNum);
        return {
          key: s.key,
          label: s.label,
          homeDisplay: String(hNum),
          awayDisplay: String(aNum),
          homePct: tot > 0 ? Math.round((Math.abs(hNum) / tot) * 100) : 50,
          awayPct: tot > 0 ? Math.round((Math.abs(aNum) / tot) * 100) : 50,
        };
      });

    // Boxscore de bateadores
    const buildBattersBlock = (sideKey, resolved) => {
      const side = box?.teams?.[sideKey];
      const batterIds = Array.isArray(side?.batters) ? side.batters : [];
      const playersMap = side?.players || {};
      const athletes = batterIds
        .map((pid) => {
          const p = playersMap[`ID${pid}`];
          const bt = p?.stats?.batting;
          if (!p?.person || !bt || (bt.atBats === undefined && bt.plateAppearances === undefined)) return null;
          return {
            id: String(p.person.id),
            name: p.person.fullName || 'Pelotero',
            shortName: p.person.fullName || 'Pelotero',
            jersey: p.jerseyNumber || '',
            position: p.position?.abbreviation || '',
            starter: Boolean(p.battingOrder && Number(p.battingOrder) % 100 === 0),
            stats: [
              String(bt.atBats ?? 0),
              String(bt.runs ?? 0),
              String(bt.hits ?? 0),
              String(bt.rbi ?? 0),
              String(bt.baseOnBalls ?? 0),
              String(bt.strikeOuts ?? 0),
            ],
          };
        })
        .filter(Boolean);

      if (athletes.length === 0) return null;
      return {
        teamId: resolved.id,
        teamName: resolved.name,
        teamLogo: resolved.logo,
        sport: 'baseball',
        leagueSlug: 'lvbp',
        labels: ['VB', 'C', 'H', 'CI', 'BB', 'K'],
        athletes,
      };
    };

    const boxscorePlayers = [
      buildBattersBlock('home', homeTeam),
      buildBattersBlock('away', awayTeam),
    ].filter(Boolean);

    // Jugadas (play-by-play)
    const rawPlays = Array.isArray(pbp?.allPlays) ? pbp.allPlays : [];
    const commentary = rawPlays
      .slice(-60)
      .toReversed()
      .map((pl, idx) => {
        const text = String(pl?.result?.description || '').trim();
        if (!text) return null;
        const inn = pl?.about?.inning;
        const half = String(pl?.about?.halfInning || '').toLowerCase();
        const minute = inn ? `${half === 'top' ? 'Alta' : 'Baja'} ${inn}ª` : '—';
        const isScore = Boolean(pl?.about?.isScoringPlay);
        return {
          sequence: idx,
          minute,
          text,
          kind: isScore ? 'goal' : 'info',
          isKey: isScore,
        };
      })
      .filter(Boolean);

    const summary = {
      sportKind: 'team-boxscore',
      venueName: '',
      venueCity: '',
      attendance: 0,
      linescores,
      events: [],
      stats,
      lineups: [],
      boxscorePlayers,
      commentary,
      lastFive: [],
    };

    App.storage.cacheSet(cacheKey, summary, TTL_LIVE);
    return summary;
  }

  async function fetchLvbpStandings(options = {}) {
    const { forceRefresh = false, signal } = options;
    const season = getLvbpSeasonYear();
    const cacheKey = `ms:lvbp:standings:${season}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${MLB_STATS_V1}/standings?leagueId=${LVBP_LEAGUE_ID}&season=${season}&standingsTypes=regularSeason`;
    const data = await fetchJson(url, { signal });
    const records = data?.records?.[0]?.teamRecords || [];

    const sortedRecords = [...records].toSorted(
      (a, b) => (Number(a.leagueRank) || 99) - (Number(b.leagueRank) || 99),
    );
    const leaderW = Number(sortedRecords[0]?.wins || 0);
    const leaderL = Number(sortedRecords[0]?.losses || 0);

    const columns = [
      { key: 'wins', label: 'G' },
      { key: 'losses', label: 'P' },
      { key: 'pct', label: '%V', highlight: true },
      { key: 'gb', label: 'JD' },
      { key: 'rs', label: 'CA' },
      { key: 'ra', label: 'CE' },
      { key: 'diff', label: 'DIF' },
      { key: 'streak', label: 'RACHA' },
    ];

    const rows = sortedRecords.map((rec, idx) => {
      const t = resolveLvbpTeam(rec.team);
      const w = Number(rec.wins || 0);
      const l = Number(rec.losses || 0);
      const gbCalc = ((leaderW - w) + (l - leaderL)) / 2;
      const gbText =
        rec.gamesBack && rec.gamesBack !== '-'
          ? String(rec.gamesBack)
          : gbCalc <= 0
            ? '—'
            : gbCalc.toFixed(1).replace(/\.0$/, '');
      const diffNum = Number(rec.runDifferential ?? (rec.runsScored || 0) - (rec.runsAllowed || 0));
      const rawStreak = String(rec.streak?.streakCode || '—');
      const streakEs = rawStreak.replace(/^W/, 'G').replace(/^L/, 'P');

      return {
        rank: Number(rec.leagueRank) || idx + 1,
        team: t,
        values: {
          wins: String(w),
          losses: String(l),
          pct: String(rec.winningPercentage || '.000'),
          gb: gbText,
          rs: String(rec.runsScored ?? 0),
          ra: String(rec.runsAllowed ?? 0),
          diff: diffNum > 0 ? `+${diffNum}` : String(diffNum),
          streak: streakEs,
        },
        zoneColor: idx < 4 ? '#15803d' : idx === 4 || idx === 5 ? '#b45309' : '',
      };
    });

    const result = {
      kind: 'generic-table',
      sport: 'baseball',
      leagueSlug: 'lvbp',
      leagueName: 'LVBP (Venezuela)',
      seasonName: `Temporada ${season}-${String(season + 1).slice(-2)}`,
      groups: rows.length > 0 ? [{ name: 'Tabla General LVBP', columns, rows, zones: [] }] : [],
    };

    App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
    return result;
  }

  async function fetchLvbpLeaders(options = {}) {
    const { forceRefresh = false, signal } = options;
    const season = getLvbpSeasonYear();
    const cacheKey = `ms:lvbp:leaders:${season}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${MLB_STATS_V1}/stats/leaders?leaderCategories=homeRuns,runsBattedIn&statGroup=hitting&leagueId=${LVBP_LEAGUE_ID}&sportId=${LVBP_SPORT_ID}&season=${season}&limit=15`;
    const data = await fetchJson(url, { signal });
    const cats = Array.isArray(data?.leagueLeaders) ? data.leagueLeaders : [];

    const parseCat = (catName, unitLabel) => {
      const found = cats.find((c) => c.leaderCategory === catName && c.statGroup === 'hitting') || cats.find((c) => c.leaderCategory === catName);
      const list = Array.isArray(found?.leaders) ? found.leaders : [];
      return list.slice(0, 20).map((entry, idx) => {
        const team = resolveLvbpTeam(entry.team);
        return {
          rank: Number(entry.rank) || idx + 1,
          id: String(entry.person?.id || idx),
          name: entry.person?.fullName || 'Pelotero',
          shortName: entry.person?.fullName || 'Pelotero',
          jersey: '',
          sport: 'baseball',
          leagueSlug: 'lvbp',
          value: String(entry.value ?? '0'),
          unitLabel,
          subLabel: '',
          team,
        };
      });
    };

    const result = {
      sport: 'baseball',
      leagueSlug: 'lvbp',
      leagueName: 'LVBP (Venezuela)',
      seasonName: `Temporada ${season}-${String(season + 1).slice(-2)}`,
      primaryLabel: 'Jonrones',
      secondaryLabel: 'Impulsadas',
      scorers: parseCat('homeRuns', 'HR'),
      assists: parseCat('runsBattedIn', 'RBI'),
    };

    App.storage.cacheSet(cacheKey, result, TTL_LEADERS);
    return result;
  }

  async function fetchLvbpUpcomingRounds(options = {}) {
    const { forceRefresh = false, signal } = options;
    const todayKey = App.config.getTodayKey();
    const endKey = App.config.addDays(todayKey, 6);
    const cacheKey = `ms:lvbp:upcoming:${todayKey}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${MLB_STATS_V1}/schedule?sportId=${LVBP_SPORT_ID}&leagueId=${LVBP_LEAGUE_ID}&startDate=${todayKey}&endDate=${endKey}&hydrate=linescore,team,venue`;
    const data = await fetchJson(url, { signal });
    const rounds = (data?.dates || [])
      .map((d) => {
        const matches = (d.games || [])
          .map(normalizeLvbpGame)
          .filter((m) => m && (m.state === 'pre' || m.state === 'in'));
        if (matches.length === 0) return null;
        const dk = d.date;
        return {
          id: `lvbp-${dk}`,
          title: dk === todayKey ? 'Hoy' : App.config.formatMediumDate(dk),
          rangeText: App.config.formatShortDate(dk),
          matches,
        };
      })
      .filter(Boolean);

    const season = getLvbpSeasonYear();
    const result = {
      kind: 'rounds',
      sport: 'baseball',
      leagueSlug: 'lvbp',
      leagueName: 'LVBP (Venezuela)',
      seasonName: `Temporada ${season}-${String(season + 1).slice(-2)}`,
      rounds,
    };

    App.storage.cacheSet(cacheKey, result, TTL_STANDINGS);
    return result;
  }

  function fetchLvbpTeams() {
    return Promise.resolve(
      Object.values(LVBP_TEAMS_META)
        .map((t) => resolveLvbpTeam(t))
        .toSorted((a, b) => a.name.localeCompare(b.name, 'es')),
    );
  }

  function searchLvbpTeams(query) {
    const norm = App.config.normalizeText(query);
    if (!norm) return [];
    return Object.values(LVBP_TEAMS_META)
      .map((t) => resolveLvbpTeam(t))
      .filter((t) => {
        const hay = App.config.normalizeText(`${t.name} ${t.shortName} ${t.abbr} venezuela lvbp`);
        return hay.includes(norm);
      });
  }

  async function searchLvbpPlayers(query, options = {}) {
    const { signal } = options;
    const norm = App.config.normalizeText(query);
    if (!norm) return [];

    const season = getLvbpSeasonYear();
    const cacheKey = `ms:lvbp:roster:${season}`;
    let roster = App.storage.cacheGet(cacheKey);

    if (!roster) {
      const data = await fetchJson(`${MLB_STATS_V1}/sports/${LVBP_SPORT_ID}/players?season=${season}`, { signal });
      roster = (data?.people || [])
        .filter((p) => LVBP_TEAMS_META[String(p.currentTeam?.id || '')])
        .map((p) => {
          const team = resolveLvbpTeam(p.currentTeam);
          return {
            id: String(p.id),
            name: p.fullName || 'Pelotero',
            shortName: p.boxscoreName || p.fullName || 'Pelotero',
            jersey: p.primaryNumber || '',
            position: translateBaseballPosition(p.primaryPosition?.name),
            country: p.birthCountry || '',
            flagUrl: '',
            headshot: lvbpHeadshot(p.id),
            isActive: p.active !== false,
            sport: 'baseball',
            leagueSlug: 'lvbp',
            leagueName: 'LVBP (Venezuela)',
            team,
          };
        });
      App.storage.cacheSet(cacheKey, roster, 12 * 60 * 60 * 1000);
    }

    return roster
      .filter((p) => App.config.normalizeText(`${p.name} ${p.team?.name || ''}`).includes(norm))
      .slice(0, 15);
  }

  async function fetchLvbpPlayerProfile(personId, options = {}) {
    const { forceRefresh = false, signal } = options;
    const idStr = String(personId || '').trim();
    const season = getLvbpSeasonYear();
    const cacheKey = `ms:lvbp:player:${season}:${idStr}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${MLB_STATS_V1}/people/${encodeURIComponent(idStr)}?hydrate=stats(group=[hitting,pitching],type=[season],season=${season},sportId=${LVBP_SPORT_ID}),currentTeam`;
    const data = await fetchJson(url, { signal });
    const p = data?.people?.[0];
    if (!p) throw new Error('No se encontró información de este pelotero.');

    const isPitcher = p.primaryPosition?.abbreviation === 'P' || p.primaryPosition?.name === 'Pitcher';

    const hitGroup = (p.stats || []).find((s) => s.group?.displayName === 'hitting');
    const pitGroup = (p.stats || []).find((s) => s.group?.displayName === 'pitching');
    const activeGroup = isPitcher && pitGroup?.splits?.length ? pitGroup : hitGroup?.splits?.length ? hitGroup : pitGroup;
    const lvbpSplit =
      (activeGroup?.splits || []).find((sp) => sp.league?.id === LVBP_LEAGUE_ID) ||
      activeGroup?.splits?.[0];
    const st = lvbpSplit?.stat || null;
    const lvbpTeamRaw = LVBP_TEAMS_META[String(lvbpSplit?.team?.id || '')]
      ? lvbpSplit.team
      : LVBP_TEAMS_META[String(p.currentTeam?.id || '')]
        ? p.currentTeam
        : null;
    const team = lvbpTeamRaw ? resolveLvbpTeam(lvbpTeamRaw) : null;

    const seasonStats = [];
    if (st) {
      if (activeGroup?.group?.displayName === 'pitching') {
        if (st.era !== undefined) seasonStats.push({ key: 'era', label: 'ERA', value: String(st.era) });
        if (st.wins !== undefined) seasonStats.push({ key: 'wl', label: 'G-P', value: `${st.wins}-${st.losses ?? 0}` });
        if (st.inningsPitched !== undefined) seasonStats.push({ key: 'ip', label: 'IP', value: String(st.inningsPitched) });
        if (st.strikeOuts !== undefined) seasonStats.push({ key: 'so', label: 'Ponches', value: String(st.strikeOuts) });
        if (st.whip !== undefined) seasonStats.push({ key: 'whip', label: 'WHIP', value: String(st.whip) });
      } else {
        if (st.avg !== undefined) seasonStats.push({ key: 'avg', label: 'AVG', value: String(st.avg) });
        if (st.homeRuns !== undefined) seasonStats.push({ key: 'hr', label: 'Jonrones', value: String(st.homeRuns) });
        if (st.rbi !== undefined) seasonStats.push({ key: 'rbi', label: 'Impulsadas', value: String(st.rbi) });
        if (st.hits !== undefined) seasonStats.push({ key: 'hits', label: 'Hits', value: String(st.hits) });
        if (st.ops !== undefined) seasonStats.push({ key: 'ops', label: 'OPS', value: String(st.ops) });
      }
    }

    const profile = {
      id: String(p.id),
      sport: 'baseball',
      leagueSlug: 'lvbp',
      name: p.fullName || 'Pelotero',
      fullName: p.fullName || 'Pelotero',
      jersey: p.primaryNumber || '',
      age: p.currentAge ? Number(p.currentAge) : null,
      dob: p.birthDate || '',
      height: p.height || '',
      weight: p.weight ? `${p.weight} lb` : '',
      citizenship: p.birthCountry || '',
      flagUrl: '',
      position: translateBaseballPosition(p.primaryPosition?.name),
      isGoalkeeper: false,
      headshot: lvbpHeadshot(p.id),
      active: p.active !== false,
      team,
      seasonSummary: {
        title: `Temporada LVBP ${season}-${String(season + 1).slice(-2)}`,
        stats: seasonStats,
      },
      competitions: [],
      genericSplits: [],
      nextGame: null,
      teamHistory: [],
    };

    App.storage.cacheSet(cacheKey, profile, TTL_PLAYER);
    return profile;
  }

  async function fetchLvbpTeamSchedule(teamId, options = {}) {
    const { forceRefresh = false, signal } = options;
    const idStr = String(teamId);
    const season = getLvbpSeasonYear();
    const cacheKey = `ms:lvbp:sched:${season}:${idStr}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${MLB_STATS_V1}/schedule?sportId=${LVBP_SPORT_ID}&leagueId=${LVBP_LEAGUE_ID}&teamId=${encodeURIComponent(idStr)}&season=${season}&hydrate=linescore,team,venue`;
    const data = await fetchJson(url, { signal });
    const events = (data?.dates || [])
      .flatMap((d) => d.games || [])
      .map(normalizeLvbpGame)
      .filter(Boolean);

    const pastMatches = events
      .filter((m) => m.completed || m.state === 'post')
      .toSorted((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());
    const liveMatches = events.filter((m) => m.state === 'in');
    const upcomingMatches = events
      .filter((m) => m.state === 'pre' && !m.completed)
      .toSorted((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime());

    const recentForm = pastMatches.slice(0, 5).map((m) => {
      const isHome = m.home.id === idStr;
      const myScore = Number(isHome ? m.home.score : m.away.score);
      const oppScore = Number(isHome ? m.away.score : m.home.score);
      if (Number.isNaN(myScore) || Number.isNaN(oppScore)) return 'E';
      return myScore > oppScore ? 'V' : myScore < oppScore ? 'D' : 'E';
    });

    const latestRec = pastMatches[0]
      ? pastMatches[0].home.id === idStr
        ? pastMatches[0].home.record
        : pastMatches[0].away.record
      : '';

    const team = {
      ...resolveLvbpTeam({ id: idStr }),
      recordSummary: latestRec,
      standingSummary: `LVBP ${season}-${String(season + 1).slice(-2)}`,
    };

    const result = { team, pastMatches, liveMatches, upcomingMatches, recentForm };
    App.storage.cacheSet(cacheKey, result, 10 * 60 * 1000);
    return result;
  }

  function isLvbpLeague(sportId, leagueSlug) {
    if (sportId !== 'baseball') return false;
    const resolved = leagueSlug || App.config.getSportMeta('baseball').defaultLeague;
    return resolved === 'lvbp';
  }

  // === Envolver App.api unificadamente despachando por sportId (default 'soccer') ===
  App.api = {
    ...soccerApi,
    fetchMatchesForDate(dateKey, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchMatchesForDate(dateKey, options);
      if (isLvbpLeague(sportId, options.leagueSlug)) return fetchLvbpMatchesForDate(dateKey, options);
      return fetchMultiMatchesForDate(sportId, dateKey, options);
    },
    fetchRecentResults(daysBack, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchRecentResults(daysBack, options);
      if (isLvbpLeague(sportId, options.leagueSlug)) return fetchLvbpRecentResults(daysBack, options);
      return fetchMultiRecentResults(sportId, daysBack, options);
    },
    fetchMatchSummary(leagueSlug, matchId, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchMatchSummary(leagueSlug, matchId, options);
      if (isLvbpLeague(sportId, leagueSlug)) return fetchLvbpMatchSummary(matchId, options);
      return fetchMultiMatchSummary(sportId, leagueSlug, matchId, options);
    },
    fetchLeagueStandings(leagueSlug, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchLeagueStandings(leagueSlug, options);
      if (isLvbpLeague(sportId, leagueSlug)) return fetchLvbpStandings(options);
      return fetchMultiStandings(sportId, leagueSlug, options);
    },
    fetchLeagueLeaders(leagueSlug, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchLeagueLeaders(leagueSlug, options);
      if (isLvbpLeague(sportId, leagueSlug)) return fetchLvbpLeaders(options);
      return fetchMultiLeaders(sportId, leagueSlug, options);
    },
    fetchLeagueUpcomingRounds(leagueSlug, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchLeagueUpcomingRounds(leagueSlug, options);
      if (isLvbpLeague(sportId, leagueSlug)) return fetchLvbpUpcomingRounds(options);
      return fetchMultiUpcomingRounds(sportId, leagueSlug, options);
    },
    fetchLeagueTeams(leagueSlug, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchLeagueTeams(leagueSlug, options);
      if (isLvbpLeague(sportId, leagueSlug)) return fetchLvbpTeams();
      return fetchMultiLeagueTeams(sportId, leagueSlug, options);
    },
    async searchTeamsGlobal(query, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.searchTeamsGlobal(query, options);
      if (sportId === 'baseball') {
        const lvbp = searchLvbpTeams(query);
        const mlb = await searchMultiTeams(sportId, query, options).catch(() => []);
        return [...lvbp, ...mlb];
      }
      return searchMultiTeams(sportId, query, options);
    },
    async searchPlayersGlobal(query, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.searchPlayersGlobal(query, options);
      if (sportId === 'baseball') {
        const [lvbpRes, mlbRes] = await Promise.allSettled([
          searchLvbpPlayers(query, options),
          searchMultiPlayers(sportId, query, options),
        ]);
        const lvbp = lvbpRes.status === 'fulfilled' ? lvbpRes.value : [];
        const mlb = mlbRes.status === 'fulfilled' ? mlbRes.value : [];
        return [...lvbp, ...mlb];
      }
      return searchMultiPlayers(sportId, query, options);
    },
    fetchPlayerProfile(playerId, options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchPlayerProfile(playerId, options);
      if (sportId === 'baseball' && options.leagueSlug === 'lvbp') {
        return fetchLvbpPlayerProfile(playerId, options);
      }
      return fetchMultiPlayerProfile(sportId, playerId, options);
    },
    fetchTeamSchedule(teamId, leagueSlug = 'all', options = {}) {
      const sportId = options.sportId || 'soccer';
      if (sportId === 'soccer') return soccerApi.fetchTeamSchedule(teamId, leagueSlug, options);
      if (sportId === 'baseball' && (leagueSlug === 'lvbp' || Boolean(LVBP_TEAMS_META[String(teamId)]))) {
        return fetchLvbpTeamSchedule(teamId, options);
      }
      return fetchMultiTeamSchedule(sportId, teamId, leagueSlug, options);
    },
  };
})();
