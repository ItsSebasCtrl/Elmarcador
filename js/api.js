(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});

  const ESPN_SITE_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
  const ESPN_STANDINGS_BASE = 'https://site.api.espn.com/apis/v2/sports/soccer';
  const ESPN_SEARCH_BASE = 'https://site.web.api.espn.com/apis/common/v3/search';
  const ESPN_ATHLETE_BASE = 'https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes';

  const TTL_LIVE_MS = 60 * 1000;
  const TTL_STATIC_DAY_MS = 6 * 60 * 60 * 1000;
  const TTL_DIRECTORY_MS = 24 * 60 * 60 * 1000;
  const TTL_SCHEDULE_MS = 10 * 60 * 1000;
  const TTL_SUMMARY_MS = 45 * 1000;
  const TTL_STANDINGS_MS = 15 * 60 * 1000;
  const TTL_LEADERS_MS = 30 * 60 * 1000;
  const TTL_PLAYER_MS = 15 * 60 * 1000;

  let directoryPromise = null;

  function buildAbortSignal(userSignal, timeoutMs) {
    const hasTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';
    const hasAny = typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function';

    if (hasTimeout && userSignal && hasAny) {
      return AbortSignal.any([userSignal, AbortSignal.timeout(timeoutMs)]);
    }
    if (hasTimeout && !userSignal) {
      return AbortSignal.timeout(timeoutMs);
    }
    return userSignal;
  }

  async function fetchJson(url, options = {}) {
    const { timeoutMs = 10000, signal: userSignal } = options;
    const signal = buildAbortSignal(userSignal, timeoutMs);

    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al consultar ${url}`);
      }
      return await response.json();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new Error(`Tiempo de espera agotado (${timeoutMs} ms)`, { cause: err });
      }
      throw err;
    }
  }

  function extractLogo(team) {
    if (!team) return '';
    if (typeof team.logo === 'string' && team.logo) return team.logo;
    if (Array.isArray(team.logos) && team.logos.length > 0 && team.logos[0]?.href) {
      return team.logos[0].href;
    }
    if (typeof team.image === 'string' && team.image) return team.image;
    if (team.id && /^\d+$/.test(String(team.id))) {
      return `https://a.espncdn.com/i/teamlogos/soccer/500/${team.id}.png`;
    }
    return '';
  }

  function extractScore(competitor) {
    if (!competitor) return '';
    const raw = competitor.score;
    if (raw === undefined || raw === null || raw === '') return '';
    if (typeof raw === 'object') {
      if (raw.displayValue !== undefined) return String(raw.displayValue);
      if (raw.value !== undefined) return String(raw.value);
      return '';
    }
    return String(raw);
  }

  function translateStatus(statusObj, dateIso) {
    const type = statusObj?.type || {};
    const state = type.state || 'pre';
    const detail = String(type.shortDetail || type.detail || statusObj?.displayClock || '').trim();
    const name = String(type.name || '').toUpperCase();
    const upper = detail.toUpperCase();

    if (state === 'pre') {
      if (name.includes('POSTPONED') || upper === 'PST' || upper.includes('POSTP')) {
        return 'Aplazado';
      }
      if (name.includes('CANCELED') || upper.includes('CANC')) {
        return 'Cancelado';
      }
      return App.config.formatKickoffTime(dateIso);
    }

    if (state === 'in') {
      if (upper === 'HT' || upper.includes('HALFTIME')) return 'Descanso';
      const clock = statusObj?.displayClock || detail;
      return clock || 'En vivo';
    }

    if (upper.includes('PEN') || name.includes('PENALT')) return 'Final (Pen.)';
    if (upper === 'AET' || upper.includes('EXTRA')) return 'Final (Prór.)';
    if (name.includes('POSTPONED') || upper === 'PST') return 'Aplazado';
    if (name.includes('SUSPENDED') || upper.includes('SUSP')) return 'Suspendido';
    if (name.includes('CANCELED') || upper.includes('CANC')) return 'Cancelado';
    return 'Final';
  }

  function normalizeEvent(event, fallbackLeague) {
    const comp = event?.competitions?.[0];
    if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length < 2) {
      return null;
    }

    const homeComp =
      comp.competitors.find((c) => c.homeAway === 'home' || c.type === 'home') || comp.competitors[0];
    const awayComp =
      comp.competitors.find((c) => c.homeAway === 'away' || c.type === 'away') || comp.competitors[1];

    const leagueSlug = fallbackLeague?.slug || event?.league?.slug || 'all';
    const curated = App.config.LEAGUE_MAP.get(leagueSlug);
    const leagueName = curated?.name || fallbackLeague?.name || event?.league?.name || 'Fútbol Internacional';
    const leagueShortName = curated?.shortName || fallbackLeague?.shortName || leagueName;
    const leagueRegion = curated?.region || fallbackLeague?.region || 'Internacional';
    const leaguePriority = curated?.priority ?? fallbackLeague?.priority ?? 50;

    const statusObj = comp.status || event.status || {};
    const state = statusObj?.type?.state || 'pre';
    const completed = Boolean(statusObj?.type?.completed || state === 'post');
    const dateIso = comp.date || event.date || '';
    const venueObj = comp.venue || (Array.isArray(comp.venues) ? comp.venues[0] : null);

    const buildSide = (side) => ({
      id: String(side?.team?.id || side?.id || ''),
      name: side?.team?.displayName || side?.team?.name || side?.team?.shortDisplayName || 'Por definir',
      shortName: side?.team?.shortDisplayName || side?.team?.name || side?.team?.displayName || 'Por definir',
      abbr: side?.team?.abbreviation || '',
      logo: extractLogo(side?.team),
      score: state === 'pre' ? '' : extractScore(side),
      winner: Boolean(side?.winner ?? side?.score?.winner),
      shootoutScore: side?.shootoutScore !== undefined ? String(side.shootoutScore) : null,
    });

    return {
      id: String(event.id),
      dateIso,
      dateKeyLocal: App.config.isoToLocalDateKey(dateIso),
      leagueSlug,
      leagueName,
      leagueShortName,
      leagueRegion,
      leaguePriority,
      state,
      completed,
      statusText: translateStatus(statusObj, dateIso),
      displayClock: statusObj?.displayClock || '',
      venue: venueObj?.fullName || '',
      city: venueObj?.address?.city || '',
      home: buildSide(homeComp),
      away: buildSide(awayComp),
      details: Array.isArray(comp.details) ? comp.details : [],
    };
  }

  function dedupeAndSortMatches(matches, descending = false) {
    const byId = new Map();
    for (const m of matches) {
      if (!m) continue;
      if (!byId.has(m.id)) {
        byId.set(m.id, m);
      }
    }
    const list = Array.from(byId.values());
    const stateOrder = { in: 0, pre: 1, post: 2 };

    return list.toSorted((a, b) => {
      if (descending) {
        return new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime();
      }
      if (a.leaguePriority !== b.leaguePriority) {
        return a.leaguePriority - b.leaguePriority;
      }
      const orderDiff = (stateOrder[a.state] ?? 3) - (stateOrder[b.state] ?? 3);
      if (orderDiff !== 0) return orderDiff;
      return new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime();
    });
  }

  async function fetchSingleLeagueScoreboard(leagueSlug, datesParam, signal) {
    const url = new URL(`${ESPN_SITE_BASE}/${leagueSlug}/scoreboard`);
    if (datesParam) url.searchParams.set('dates', datesParam);
    url.searchParams.set('limit', '150');

    const data = await fetchJson(url.toString(), { timeoutMs: 9000, signal });
    const leagueInfo = data?.leagues?.[0];
    const fallbackMeta = App.config.LEAGUE_MAP.get(leagueSlug) || {
      slug: leagueSlug,
      name: leagueInfo?.name || 'Competición',
      shortName: leagueInfo?.abbreviation || leagueInfo?.name || 'Liga',
      region: 'Global',
      priority: 40,
    };

    const events = Array.isArray(data?.events) ? data.events : [];
    return events
      .map((ev) => {
        // Para 'all', ESPN incluye el nombre de la competición en ev.season.slug
        let eventLeague = fallbackMeta;
        if (leagueSlug === 'all') {
          const evLeagueSlug = ev?.league?.slug || ev?.competitions?.[0]?.league?.slug;
          const matched = evLeagueSlug ? App.config.LEAGUE_MAP.get(evLeagueSlug) : null;
          if (matched) {
            eventLeague = matched;
          } else {
            const fromSeason = App.config.resolveLeagueFromSeasonSlug(ev?.season?.slug);
            if (fromSeason) {
              eventLeague = fromSeason;
            } else {
              eventLeague = {
                slug: evLeagueSlug || 'all',
                name: ev?.league?.name || 'Fútbol Internacional',
                shortName: ev?.league?.abbreviation || 'Internacional',
                region: 'Global',
                priority: 48,
              };
            }
          }
        }
        return normalizeEvent(ev, eventLeague);
      })
      .filter(Boolean);
  }

  function getActiveFeaturedSlugs() {
    const ordered = App.storage.getOrderedEnabledLeagues();
    return ordered.length > 0 ? ordered.map((l) => l.slug) : App.config.LEAGUES.map((l) => l.slug);
  }

  function applyUserLeaguePriority(matches) {
    const order = App.storage.getPreferences().leagueOrder;
    const favSet = new Set(App.storage.getFavoriteLeagues());
    const rankMap = new Map(order.map((slug, idx) => [slug, idx + 1]));
    return matches.map((m) => {
      const baseRank = rankMap.get(m.leagueSlug) ?? m.leaguePriority ?? 50;
      const favBoost = favSet.has(m.leagueSlug) ? -100 : 0;
      return {
        ...m,
        leaguePriority: baseRank + favBoost,
      };
    });
  }

  async function fetchMatchesForDate(dateKey, options = {}) {
    const { leagueSlug = 'featured', forceRefresh = false, signal } = options;
    const activeSlugs = getActiveFeaturedSlugs();
    const favSlugs = App.storage.getFavoriteLeagues();
    const targetSlugs = leagueSlug === 'favorites' ? favSlugs : activeSlugs;
    const slugSig =
      leagueSlug === 'featured' || leagueSlug === 'favorites'
        ? `${leagueSlug}:${targetSlugs.join(',')}`
        : leagueSlug;
    const cacheKey = `scoreboard:${slugSig}:${dateKey}`;
    const isToday = dateKey === App.config.getTodayKey();
    const ttl = isToday ? TTL_LIVE_MS : TTL_STATIC_DAY_MS;

    if (leagueSlug === 'favorites' && targetSlugs.length === 0) {
      return { matches: [], fromCache: false };
    }

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return { matches: applyUserLeaguePriority(cached), fromCache: true };
    }

    const datesParam = App.config.dateKeyToEspn(dateKey);

    if (leagueSlug === 'global') {
      const matches = await fetchSingleLeagueScoreboard('all', datesParam, signal);
      const sorted = dedupeAndSortMatches(applyUserLeaguePriority(matches));
      App.storage.cacheSet(cacheKey, sorted, ttl);
      return { matches: sorted, fromCache: false };
    }

    if (leagueSlug !== 'featured' && leagueSlug !== 'favorites') {
      const matches = await fetchSingleLeagueScoreboard(leagueSlug, datesParam, signal);
      const sorted = dedupeAndSortMatches(applyUserLeaguePriority(matches));
      App.storage.cacheSet(cacheKey, sorted, ttl);
      return { matches: sorted, fromCache: false };
    }

    const settled = await Promise.allSettled(
      targetSlugs.map((slug) => fetchSingleLeagueScoreboard(slug, datesParam, signal)),
    );

    const fulfilled = settled.filter((r) => r.status === 'fulfilled');
    if (fulfilled.length === 0) {
      const firstErr = settled.find((r) => r.status === 'rejected')?.reason;
      throw firstErr || new Error('No se pudieron cargar los partidos.');
    }

    const allMatches = applyUserLeaguePriority(fulfilled.flatMap((r) => r.value));
    const sorted = dedupeAndSortMatches(allMatches);
    App.storage.cacheSet(cacheKey, sorted, ttl);
    return { matches: sorted, fromCache: false, partialFailure: fulfilled.length < targetSlugs.length };
  }

  async function fetchRecentResults(daysBack = 7, options = {}) {
    const { leagueSlug = 'featured', forceRefresh = false, signal } = options;
    const todayKey = App.config.getTodayKey();
    const activeSlugs = getActiveFeaturedSlugs();
    const favSlugs = App.storage.getFavoriteLeagues();
    const targetSlugs = leagueSlug === 'favorites' ? favSlugs : activeSlugs;
    const slugSig =
      leagueSlug === 'featured' || leagueSlug === 'favorites'
        ? `${leagueSlug}:${targetSlugs.join(',')}`
        : leagueSlug;
    const cacheKey = `recent:${slugSig}:${todayKey}:${daysBack}`;

    if (leagueSlug === 'favorites' && targetSlugs.length === 0) {
      return { matches: [], fromCache: false };
    }

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return { matches: applyUserLeaguePriority(cached), fromCache: true };
    }

    // ESPN soccer rechaza rangos con guion (HTTP 400); consultamos día por día en paralelo
    const dateKeys = [];
    for (let offset = 0; offset <= daysBack; offset += 1) {
      dateKeys.push(App.config.addDays(todayKey, -offset));
    }

    let tasks;
    if (leagueSlug === 'global' || leagueSlug === 'featured' || leagueSlug === 'favorites') {
      tasks = dateKeys.map((dk) =>
        fetchSingleLeagueScoreboard('all', App.config.dateKeyToEspn(dk), signal),
      );
      if (leagueSlug === 'featured' || leagueSlug === 'favorites') {
        const recentFeaturedDays = [App.config.addDays(todayKey, -1), App.config.addDays(todayKey, -2)];
        const latamSlugs = ['arg.1', 'bra.1', 'mex.1', 'chi.1', 'col.1', 'conmebol.libertadores', 'conmebol.sudamericana'].filter((s) =>
          targetSlugs.includes(s),
        );
        for (const dk of recentFeaturedDays) {
          for (const slug of latamSlugs) {
            tasks.push(fetchSingleLeagueScoreboard(slug, App.config.dateKeyToEspn(dk), signal));
          }
        }
      }
    } else {
      tasks = dateKeys.map((dk) =>
        fetchSingleLeagueScoreboard(leagueSlug, App.config.dateKeyToEspn(dk), signal),
      );
    }

    const settled = await Promise.allSettled(tasks);
    const fulfilled = settled.filter((r) => r.status === 'fulfilled');
    if (fulfilled.length === 0) {
      throw new Error('No se pudieron cargar los resultados recientes.');
    }

    const featuredSet = new Set(targetSlugs);
    const completedOnly = applyUserLeaguePriority(
      fulfilled
        .flatMap((r) => r.value)
        .filter((m) => {
          if (!(m.state === 'post' || m.completed)) return false;
          if (leagueSlug === 'featured' || leagueSlug === 'favorites') {
            return featuredSet.has(m.leagueSlug);
          }
          return true;
        }),
    );

    const sorted = dedupeAndSortMatches(completedOnly, true);
    App.storage.cacheSet(cacheKey, sorted, 5 * 60 * 1000);
    return { matches: sorted, fromCache: false };
  }

  async function fetchMatchSummary(leagueSlug, matchId, options = {}) {
    const { forceRefresh = false, signal } = options;
    const slug = leagueSlug && leagueSlug !== 'featured' && leagueSlug !== 'global' ? leagueSlug : 'all';
    const cacheKey = `summary:${slug}:${matchId}`;
    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = new URL(`${ESPN_SITE_BASE}/${slug}/summary`);
    url.searchParams.set('event', String(matchId));
    url.searchParams.set('lang', 'es');
    url.searchParams.set('region', 'es');

    let data;
    try {
      data = await fetchJson(url.toString(), { timeoutMs: 9000, signal });
    } catch (err) {
      if (slug !== 'all') {
        const fallbackUrl = new URL(`${ESPN_SITE_BASE}/all/summary`);
        fallbackUrl.searchParams.set('event', String(matchId));
        fallbackUrl.searchParams.set('lang', 'es');
        fallbackUrl.searchParams.set('region', 'es');
        data = await fetchJson(fallbackUrl.toString(), { timeoutMs: 9000, signal });
      } else {
        throw err;
      }
    }

    const headerComp = data?.header?.competitions?.[0];
    const competitors = headerComp?.competitors || [];
    const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[1];

    const homeId = String(homeComp?.team?.id || homeComp?.id || '');
    const awayId = String(awayComp?.team?.id || awayComp?.id || '');

    // Cronología de eventos (goles y tarjetas): priorizar keyEvents y respaldar con header.details
    const rawKeyEvents = Array.isArray(data?.keyEvents) ? data.keyEvents : [];
    const rawHeaderDetails = Array.isArray(headerComp?.details) ? headerComp.details : [];
    const rawEvents = rawKeyEvents.length > 0 ? rawKeyEvents : rawHeaderDetails;

    const mapEvent = (ev) => {
      const typeText = String(ev?.type?.text || ev?.type?.type || ev?.type?.name || '').toLowerCase();
      const isGoal =
        Boolean(ev?.scoringPlay) ||
        (ev?.scoringPlay === undefined && (typeText === 'goal' || typeText === 'own goal' || typeText === 'penalty - scored'));
      const isYellow = Boolean(ev?.yellowCard) || typeText.includes('yellow');
      const isRed = Boolean(ev?.redCard) || typeText.includes('red');
      if (!isGoal && !isYellow && !isRed) return null;

      const player =
        ev?.participants?.[0]?.athlete?.displayName ||
        ev?.athletesInvolved?.[0]?.displayName ||
        ev?.shortText ||
        ev?.text ||
        '';

      const assister = isGoal ? ev?.participants?.[1]?.athlete?.displayName || '' : '';

      const minute = ev?.clock?.displayValue || '';
      const teamId = String(ev?.team?.id || '');
      const teamSide = teamId === homeId ? 'home' : teamId === awayId ? 'away' : '';
      const teamAbbr =
        teamSide === 'home'
          ? homeComp?.team?.abbreviation || homeComp?.team?.shortDisplayName || ''
          : teamSide === 'away'
            ? awayComp?.team?.abbreviation || awayComp?.team?.shortDisplayName || ''
            : ev?.team?.abbreviation || '';

      let kind = 'goal';
      let label = 'Gol';
      if (ev?.ownGoal || typeText.includes('own goal') || typeText.includes('en propia')) {
        label = 'Autogol';
      } else if (ev?.penaltyKick || typeText.includes('penalty') || typeText.includes('penal')) {
        label = 'Gol (pen.)';
      }
      if (isYellow) {
        kind = 'yellow';
        label = 'Tarjeta amarilla';
      }
      if (isRed) {
        kind = 'red';
        label = 'Tarjeta roja';
      }

      return { minute, kind, label, player, assister, teamSide, teamAbbr };
    };

    let events = rawEvents.map(mapEvent).filter(Boolean);
    if (events.length === 0 && rawHeaderDetails.length > 0) {
      events = rawHeaderDetails.map(mapEvent).filter(Boolean);
    }

    // Estadísticas comparativas
    const boxTeams = Array.isArray(data?.boxscore?.teams) ? data.boxscore.teams : [];
    const homeBox = boxTeams.find((t) => String(t?.team?.id) === homeId) || boxTeams[0];
    const awayBox = boxTeams.find((t) => String(t?.team?.id) === awayId) || boxTeams[1];

    const preferredStats = [
      'possessionPct',
      'totalShots',
      'shotsOnTarget',
      'wonCorners',
      'foulsCommitted',
      'yellowCards',
      'redCards',
      'saves',
      'offsides',
    ];

    const stats = [];
    if (homeBox?.statistics && awayBox?.statistics) {
      const homeStatMap = new Map(homeBox.statistics.map((s) => [s.name, s]));
      const awayStatMap = new Map(awayBox.statistics.map((s) => [s.name, s]));

      for (const statKey of preferredStats) {
        const hs = homeStatMap.get(statKey);
        const as = awayStatMap.get(statKey);
        if (!hs || !as) continue;
        const hVal = String(hs.displayValue ?? '0');
        const aVal = String(as.displayValue ?? '0');
        const hNum = parseFloat(hVal) || 0;
        const aNum = parseFloat(aVal) || 0;
        const total = hNum + aNum;
        stats.push({
          key: statKey,
          label: App.config.STAT_LABELS_ES[statKey] || hs.label || statKey,
          homeDisplay: statKey === 'possessionPct' && !hVal.includes('%') ? `${hVal}%` : hVal,
          awayDisplay: statKey === 'possessionPct' && !aVal.includes('%') ? `${aVal}%` : aVal,
          homePct: total > 0 ? Math.round((hNum / total) * 100) : 50,
          awayPct: total > 0 ? Math.round((aNum / total) * 100) : 50,
        });
      }
    }

    // Alineaciones (rosters: titulares + suplentes con formación, goles exactos, asistencias y puntuación)
    const matchState = headerComp?.status?.type?.state || 'pre';
    const homeScoreNum = Number(extractScore(homeComp)) || 0;
    const awayScoreNum = Number(extractScore(awayComp)) || 0;

    function computePlayerRating(info) {
      if (matchState === 'pre' || (!info.starter && !info.subbedIn)) return null;

      let score = info.starter ? 6.3 : 6.1;
      score += Math.min(info.goals, 3) * 1.15 + Math.max(0, info.goals - 3) * 0.5;
      score += Math.min(info.assists, 3) * 0.75;
      score += Math.min(info.shotsOnTarget * 0.22, 0.88);
      score += Math.min(info.shots * 0.05, 0.3);

      if (info.isGk) {
        score += Math.min(info.saves * 0.32, 1.9);
        if (info.teamConceded === 0) score += 0.7;
        else score -= Math.min(info.goalsConceded * 0.35, 1.75);
      } else if (info.posGroup === 'DEF') {
        if (info.teamConceded === 0) score += 0.45;
        else score -= Math.min(info.teamConceded * 0.18, 0.9);
      } else if (info.posGroup === 'MED' && info.teamConceded === 0) {
        score += 0.15;
      }

      score += Math.min(info.foulsSuffered * 0.1, 0.4);
      score -= Math.min(info.foulsCommitted * 0.08, 0.4);
      score -= Math.min(info.offsides * 0.08, 0.24);
      if (info.yellowCard) score -= 0.3;
      if (info.redCard) score -= 1.35;
      score -= info.ownGoals * 0.9;

      if (info.teamWon) score += info.starter ? 0.35 : 0.2;
      else if (info.teamLost) score -= info.starter ? 0.25 : 0.15;

      const clamped = Math.max(3.5, Math.min(9.9, score));
      return Number(clamped.toFixed(1));
    }

    const rawRosters = Array.isArray(data?.rosters) ? data.rosters : [];
    const lineups = rawRosters
      .map((rosterBlock) => {
        const isAway = rosterBlock.homeAway === 'away';
        const teamConceded = isAway ? homeScoreNum : awayScoreNum;
        const teamScored = isAway ? awayScoreNum : homeScoreNum;
        const teamWon = matchState === 'post' && teamScored > teamConceded;
        const teamLost = matchState === 'post' && teamScored < teamConceded;
        const players = Array.isArray(rosterBlock?.roster) ? rosterBlock.roster : [];

        const normalizePlayer = (p) => {
          const plays = Array.isArray(p.plays) ? p.plays : [];
          const statsMap = new Map(
            (Array.isArray(p.stats) ? p.stats : []).map((s) => [s.name, s.displayValue ?? String(s.value ?? 0)]),
          );
          const statNum = (key) => Number(statsMap.get(key)) || 0;

          // Separar estrictamente goleador (didScore) de asistidor (didAssist) para no duplicar goles
          const goalMins = plays
            .filter((pl) => pl.didScore === true || (pl.scoringPlay && !pl.didAssist && !pl.ownGoal && pl.didScore !== false))
            .map((pl) => pl.clock?.displayValue)
            .filter(Boolean);

          const assistMins = plays
            .filter((pl) => pl.didAssist === true)
            .map((pl) => pl.clock?.displayValue)
            .filter(Boolean);

          const subPlay = plays.find((pl) => pl.substitution);
          const hasYellow = plays.some((pl) => pl.yellowCard) || statNum('yellowCards') > 0;
          const hasRed = plays.some((pl) => pl.redCard) || statNum('redCards') > 0;
          const rawPos = String(p.position?.abbreviation || '').toUpperCase();
          const posName = String(p.position?.name || '');
          const posDisplay = String(p.position?.displayName || '');
          const posGroup = App.config.translatePosition(rawPos, posName);
          const isGk =
            posName.toLowerCase().includes('goalkeeper') ||
            (Boolean(p.starter) && Number(p.formationPlace) === 1);

          const matchStats = [];
          const pushStat = (key, label, showIfZero = false) => {
            if (!statsMap.has(key)) return;
            const val = String(statsMap.get(key));
            if (!showIfZero && (val === '0' || val === '')) return;
            matchStats.push({ key, label, value: val });
          };

          pushStat('totalGoals', 'Goles', true);
          pushStat('goalAssists', 'Asistencias', true);
          if (isGk) {
            pushStat('saves', 'Atajadas', true);
            pushStat('goalsConceded', 'Goles recibidos', true);
            pushStat('shotsFaced', 'Remates recibidos', false);
          } else {
            pushStat('totalShots', 'Remates', true);
            pushStat('shotsOnTarget', 'Al arco', true);
          }
          pushStat('foulsCommitted', 'Faltas cometidas', false);
          pushStat('foulsSuffered', 'Faltas recibidas', false);
          pushStat('offsides', 'Fueras de juego', false);

          const goalsCount = Math.max(statNum('totalGoals'), goalMins.length);
          const assistsCount = Math.max(statNum('goalAssists'), assistMins.length);

          const rating = computePlayerRating({
            starter: Boolean(p.starter),
            subbedIn: Boolean(p.subbedIn),
            isGk,
            posGroup,
            goals: goalsCount,
            assists: assistsCount,
            shots: statNum('totalShots'),
            shotsOnTarget: statNum('shotsOnTarget'),
            saves: statNum('saves'),
            goalsConceded: statNum('goalsConceded') || teamConceded,
            teamConceded,
            foulsCommitted: statNum('foulsCommitted'),
            foulsSuffered: statNum('foulsSuffered'),
            offsides: statNum('offsides'),
            ownGoals: statNum('ownGoals'),
            yellowCard: hasYellow,
            redCard: hasRed,
            teamWon,
            teamLost,
          });

          return {
            id: String(p.athlete?.id || ''),
            jersey: p.jersey || '—',
            name: p.athlete?.displayName || p.athlete?.shortName || 'Jugador',
            shortName: p.athlete?.shortName || p.athlete?.displayName || 'Jugador',
            position: posGroup,
            positionName: posName,
            positionDisplay: posDisplay,
            rawPosition: rawPos,
            starter: Boolean(p.starter),
            formationPlace: Number(p.formationPlace) || 99,
            subbedIn: Boolean(p.subbedIn),
            subbedOut: Boolean(p.subbedOut),
            subMinute: subPlay?.clock?.displayValue || '',
            subbedOutFor: p.subbedOutFor?.athlete?.displayName || '',
            yellowCard: hasYellow,
            redCard: hasRed,
            goalMins,
            assistMins,
            rating,
            isMvp: false,
            matchStats,
          };
        };

        const mapped = players.map(normalizePlayer);
        const starters = mapped
          .filter((p) => p.starter)
          .toSorted((a, b) => a.formationPlace - b.formationPlace);
        const subs = mapped.filter((p) => !p.starter);

        const rawColor = rosterBlock.uniform?.color || rosterBlock.team?.color || '';
        const teamColor = /^[0-9a-fA-F]{6}$/.test(rawColor) ? `#${rawColor}` : '';

        return {
          side: isAway ? 'away' : 'home',
          teamId: String(rosterBlock.team?.id || ''),
          teamName: rosterBlock.team?.displayName || rosterBlock.team?.name || 'Equipo',
          teamLogo: extractLogo(rosterBlock.team),
          teamColor,
          formation: rosterBlock.formation || '',
          starters,
          subs,
        };
      })
      .toSorted((a, b) => (a.side === 'home' ? -1 : 1) - (b.side === 'home' ? -1 : 1));

    // Marcar MVP (mayor puntuación del partido al finalizar)
    if (matchState === 'post') {
      let bestPlayer = null;
      for (const teamL of lineups) {
        for (const p of [...teamL.starters, ...teamL.subs]) {
          if (p.rating !== null && (!bestPlayer || p.rating > bestPlayer.rating)) {
            bestPlayer = p;
          }
        }
      }
      if (bestPlayer) bestPlayer.isMvp = true;
    }

    // Últimos 5 partidos previos de ambos equipos (lastFiveGames)
    const rawLastFive = Array.isArray(data?.lastFiveGames) ? data.lastFiveGames : [];
    const resultMap = { W: 'V', D: 'E', L: 'D' };
    const lastFive = rawLastFive.map((block) => {
      const teamId = String(block.team?.id || '');
      const side = teamId === awayId ? 'away' : 'home';
      const recent = (Array.isArray(block.events) ? block.events : []).slice(0, 5).map((ev) => ({
        id: String(ev.id || ''),
        result: resultMap[String(ev.gameResult || '').toUpperCase()] || 'E',
        score: ev.score || `${ev.homeTeamScore ?? 0}-${ev.awayTeamScore ?? 0}`,
        atVs: ev.atVs === '@' ? 'en' : 'vs',
        dateKeyLocal: App.config.isoToLocalDateKey(ev.gameDate),
        leagueLabel: ev.leagueAbbreviation || ev.leagueName || '',
        opponentName: ev.opponent?.displayName || ev.opponent?.abbreviation || 'Rival',
        opponentLogo: ev.opponentLogo || extractLogo(ev.opponent),
      }));

      return {
        side,
        teamId,
        teamName: block.team?.displayName || block.team?.name || 'Equipo',
        teamLogo: extractLogo(block.team),
        events: recent,
      };
    });

    // Relato minuto a minuto en español (commentary)
    const rawCommentary = Array.isArray(data?.commentary) ? data.commentary : [];
    const commentary = rawCommentary
      .map((item) => {
        const text = String(item?.text || item?.play?.text || '').trim();
        if (!text) return null;
        const minute = item?.time?.displayValue || item?.play?.clock?.displayValue || '';
        const play = item?.play || {};
        const typeStr = String(play?.type?.type || play?.type?.text || '').toLowerCase();
        const lowerText = text.toLowerCase();

        let kind = 'info';
        let isKey = false;
        if (play.scoringPlay || typeStr.includes('goal') || lowerText.startsWith('¡gol') || lowerText.startsWith('gol!')) {
          kind = 'goal';
          isKey = true;
        } else if (play.redCard || typeStr.includes('red-card') || typeStr.includes('red card')) {
          kind = 'red';
          isKey = true;
        } else if (play.yellowCard || typeStr.includes('yellow-card') || typeStr.includes('yellow card')) {
          kind = 'yellow';
          isKey = true;
        } else if (typeStr.includes('substitution') || lowerText.startsWith('cambio')) {
          kind = 'sub';
          isKey = true;
        } else if (
          typeStr.includes('shot') ||
          typeStr.includes('save') ||
          typeStr.includes('penalty') ||
          typeStr.includes('var') ||
          lowerText.includes('remate') ||
          lowerText.includes('penalti') ||
          lowerText.includes('penal') ||
          lowerText.includes('var')
        ) {
          kind = 'chance';
          isKey = true;
        }

        return {
          sequence: Number(item?.sequence) || 0,
          minute,
          text,
          kind,
          isKey,
        };
      })
      .filter(Boolean)
      .toReversed();

    const venue = data?.gameInfo?.venue;
    const summary = {
      venueName: venue?.fullName || '',
      venueCity: venue?.address?.city || '',
      attendance: data?.gameInfo?.attendance || headerComp?.attendance || 0,
      events,
      stats,
      lineups,
      lastFive,
      commentary,
    };

    App.storage.cacheSet(cacheKey, summary, TTL_SUMMARY_MS);
    return summary;
  }

  async function fetchLeagueLeaders(leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const cacheKey = `leaders:${leagueSlug}`;
    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${ESPN_SITE_BASE}/${leagueSlug}/statistics`;
    const data = await fetchJson(url, { timeoutMs: 9500, signal });
    const leagueMeta = App.config.LEAGUE_MAP.get(leagueSlug);
    const categories = Array.isArray(data?.stats) ? data.stats : [];

    const parseCategory = (catName) => {
      const cat = categories.find((c) => c.name === catName);
      const leaders = Array.isArray(cat?.leaders) ? cat.leaders : [];
      return leaders.slice(0, 25).map((entry, idx) => {
        const ath = entry.athlete || {};
        const team = ath.team || {};
        const statMap = new Map(
          (Array.isArray(ath.statistics) ? ath.statistics : []).map((s) => [
            s.name,
            s.displayValue !== undefined && s.displayValue !== '' ? String(s.displayValue) : String(s.value ?? 0),
          ]),
        );

        // Respaldo robusto desde shortDisplayValue (ej. "M: 15, G: 21: A: 3") y value
        const shortStr = String(entry.shortDisplayValue || '');
        const matchM = shortStr.match(/M:\s*(\d+)/i)?.[1];
        const matchG = shortStr.match(/G:\s*(\d+)/i)?.[1];
        const matchA = shortStr.match(/A:\s*(\d+)/i)?.[1];
        const mainVal = entry.value !== undefined && entry.value !== null ? String(Math.round(Number(entry.value))) : '0';

        const matches = statMap.get('appearances') ?? matchM ?? '—';
        const goals = statMap.get('totalGoals') ?? matchG ?? (catName === 'goalsLeaders' ? mainVal : '0');
        const assists = statMap.get('goalAssists') ?? matchA ?? (catName === 'assistsLeaders' ? mainVal : '0');

        return {
          rank: idx + 1,
          id: String(ath.id || idx),
          name: ath.displayName || ath.shortName || 'Jugador',
          shortName: ath.shortName || ath.displayName || 'Jugador',
          jersey: ath.jersey || '',
          matches,
          goals,
          assists,
          value: catName === 'goalsLeaders' ? goals : assists,
          team: {
            id: String(team.id || ''),
            name: team.displayName || team.name || '',
            shortName: team.shortDisplayName || team.displayName || team.name || '',
            abbreviation: team.abbreviation || '',
            logo: extractLogo(team),
            leagueSlug,
            leagueName: leagueMeta?.name || data?.league?.name || leagueSlug,
          },
        };
      });
    };

    const result = {
      leagueSlug,
      leagueName: leagueMeta?.name || data?.league?.name || leagueSlug,
      seasonName: data?.season?.displayName || '',
      scorers: parseCategory('goalsLeaders'),
      assists: parseCategory('assistsLeaders'),
    };

    App.storage.cacheSet(cacheKey, result, TTL_LEADERS_MS);
    return result;
  }

  function diffDays(dateKeyA, dateKeyB) {
    const a = App.config.parseDateKey(dateKeyA).getTime();
    const b = App.config.parseDateKey(dateKeyB).getTime();
    return Math.round((b - a) / (24 * 60 * 60 * 1000));
  }

  function translateRoundPhase(slugStr) {
    const s = String(slugStr || '').toLowerCase();
    if (s.includes('semifinal')) return 'Semifinales';
    if (s.includes('quarterfinal')) return 'Cuartos de final';
    if (s.includes('round-of-16') || s.includes('rd-of-16')) return 'Octavos de final';
    if (s.includes('playoff')) return 'Playoffs';
    if (s.includes('final') && !s.includes('semi') && !s.includes('quarter')) return 'Final';
    if (s.includes('league-phase')) return 'Fase de Liga';
    if (s.includes('group')) return 'Fase de Grupos';
    return '';
  }

  async function fetchLeagueUpcomingRounds(leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const todayKey = App.config.getTodayKey();
    const cacheKey = `upcoming-rounds:${leagueSlug}:${todayKey}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const baseUrl = `${ESPN_SITE_BASE}/${leagueSlug}/scoreboard`;
    const baseData = await fetchJson(baseUrl, { timeoutMs: 9000, signal });
    const leagueMeta = App.config.LEAGUE_MAP.get(leagueSlug) || {
      slug: leagueSlug,
      name: baseData?.leagues?.[0]?.name || leagueSlug,
      shortName: leagueSlug,
      region: 'Fútbol',
      priority: 30,
    };

    const rawCalendar = baseData?.leagues?.[0]?.calendar || [];
    const baseEvents = (Array.isArray(baseData?.events) ? baseData.events : [])
      .map((ev) => normalizeEvent(ev, leagueMeta))
      .filter(Boolean);

    let extraMatches = [];

    if (rawCalendar.length > 0 && typeof rawCalendar[0] === 'string') {
      // Ligas domésticas: calendar trae las fechas exactas de cada fecha/jornada (próximas ~5 semanas)
      const upcomingDateKeys = rawCalendar
        .map((iso) => String(iso).slice(0, 10))
        .filter((dk) => dk >= todayKey)
        .slice(0, 20);

      if (upcomingDateKeys.length > 0) {
        const settled = await Promise.allSettled(
          upcomingDateKeys.map((dk) =>
            fetchSingleLeagueScoreboard(leagueSlug, App.config.dateKeyToEspn(dk), signal),
          ),
        );
        extraMatches = settled
          .filter((r) => r.status === 'fulfilled')
          .flatMap((r) => r.value);
      }
    } else {
      // Torneos internacionales (Champions, Europa, Libertadores, Sudamericana):
      // consultar los días típicos de jornada por competición para minimizar peticiones.
      const isUcl = leagueSlug === 'uefa.champions';
      const isUel = leagueSlug === 'uefa.europa';
      const targetDows = isUcl ? [2, 3] : isUel ? [4] : [2, 3, 4];

      const candidateSet = new Set();
      for (let offset = 0; offset <= 60; offset += 1) {
        const dk = App.config.addDays(todayKey, offset);
        const dow = App.config.parseDateKey(dk).getDay();
        if (offset <= 2 || targetDows.includes(dow)) {
          candidateSet.add(dk);
        }
      }
      // Incluir fechas de inicio de rondas futuras si vienen en calendar
      const calEntries = Array.isArray(rawCalendar?.[0]?.entries) ? rawCalendar[0].entries : [];
      for (const entry of calEntries) {
        const startDk = String(entry?.startDate || '').slice(0, 10);
        if (startDk && startDk >= todayKey && diffDays(todayKey, startDk) <= 65) {
          candidateSet.add(startDk);
          candidateSet.add(App.config.addDays(startDk, 1));
        }
      }

      const candidateDates = Array.from(candidateSet).toSorted();
      const firstWave = candidateDates.slice(0, 10);
      const secondWave = candidateDates.slice(10, 22);

      const wave1 = await Promise.allSettled(
        firstWave.map((dk) => fetchSingleLeagueScoreboard(leagueSlug, App.config.dateKeyToEspn(dk), signal)),
      );
      extraMatches = wave1.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value);

      // Contar cuántas jornadas distintas ya encontramos antes de consultar semanas 5-8
      const distinctDatesWave1 = new Set(
        [...baseEvents, ...extraMatches]
          .filter((m) => m && (m.state === 'pre' || m.state === 'in'))
          .map((m) => m.dateKeyLocal),
      );
      const sortedWave1Dates = Array.from(distinctDatesWave1).toSorted();
      let wave1Clusters = 0;
      let prevDate = null;
      for (const dk of sortedWave1Dates) {
        if (!prevDate || diffDays(prevDate, dk) > 3) wave1Clusters += 1;
        prevDate = dk;
      }

      if (secondWave.length > 0 && wave1Clusters < 2) {
        const wave2 = await Promise.allSettled(
          secondWave.map((dk) => fetchSingleLeagueScoreboard(leagueSlug, App.config.dateKeyToEspn(dk), signal)),
        );
        extraMatches = extraMatches.concat(
          wave2.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value),
        );
      }
    }

    // Combinar, deduplicar y quedarse con partidos próximos o en juego
    const mergedMap = new Map();
    for (const m of [...baseEvents, ...extraMatches]) {
      if (!m) continue;
      if (m.state === 'post' && m.dateKeyLocal < todayKey) continue;
      if (m.state === 'pre' || m.state === 'in') {
        if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
      }
    }

    const upcoming = Array.from(mergedMap.values()).toSorted(
      (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime(),
    );

    // Agrupar fechas contiguas (separadas por <= 2 días y ventana máxima de 4 días) en Jornadas
    const clusters = [];
    for (const match of upcoming) {
      const dk = match.dateKeyLocal;
      const lastCluster = clusters.at(-1);
      if (
        !lastCluster ||
        diffDays(lastCluster.endDate, dk) > 2 ||
        diffDays(lastCluster.startDate, dk) > 4
      ) {
        clusters.push({
          startDate: dk,
          endDate: dk,
          matches: [match],
        });
      } else {
        lastCluster.endDate = dk;
        lastCluster.matches.push(match);
      }
    }

    const phaseLabel = translateRoundPhase(baseData?.events?.[0]?.season?.slug);
    const rounds = clusters.map((cluster, idx) => {
      const rangeText =
        cluster.startDate === cluster.endDate
          ? App.config.formatMediumDate(cluster.startDate)
          : `${App.config.formatShortDate(cluster.startDate)} – ${App.config.formatShortDate(cluster.endDate)}`;

      let title;
      if (idx === 0 && cluster.startDate <= App.config.addDays(todayKey, 1)) {
        title = phaseLabel ? `${phaseLabel} · En curso` : 'Jornada actual';
      } else if (idx === 0 || (idx === 1 && clusters[0].startDate <= App.config.addDays(todayKey, 1))) {
        title = phaseLabel ? `${phaseLabel} · Próxima fecha` : 'Próxima jornada';
      } else {
        title = phaseLabel ? `${phaseLabel} · Fecha ${idx + 1}` : `Jornada ${idx + 1}`;
      }

      return {
        id: `${leagueSlug}-round-${idx}`,
        title,
        rangeText,
        matches: cluster.matches,
      };
    });

    const result = {
      leagueSlug,
      leagueName: leagueMeta.name,
      seasonName: baseData?.season?.displayName || '',
      rounds,
    };

    App.storage.cacheSet(cacheKey, result, TTL_STANDINGS_MS);
    return result;
  }

  async function fetchLeagueStandings(leagueSlug, options = {}) {
    const { forceRefresh = false, signal } = options;
    const cacheKey = `standings:${leagueSlug}`;
    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const url = `${ESPN_STANDINGS_BASE}/${leagueSlug}/standings`;
    const data = await fetchJson(url, { timeoutMs: 9500, signal });
    const leagueMeta = App.config.LEAGUE_MAP.get(leagueSlug);

    const rawGroups =
      Array.isArray(data?.children) && data.children.length > 0
        ? data.children
        : data?.standings?.entries
          ? [{ name: data.name || leagueMeta?.name || 'Clasificación', standings: data.standings }]
          : [];

    const groups = rawGroups
      .map((grp) => {
        const entries = Array.isArray(grp?.standings?.entries) ? grp.standings.entries : [];
        if (entries.length === 0) return null;

        const zonesByDesc = new Map();
        const rows = entries
          .map((entry, idx) => {
            const statMap = new Map((entry.stats || []).map((s) => [s.name, s]));
            const getNum = (name, fallback = 0) => {
              const s = statMap.get(name);
              if (!s) return fallback;
              const n = Number(s.value);
              return Number.isNaN(n) ? fallback : n;
            };
            const getDisp = (name, fallback = '0') => {
              const s = statMap.get(name);
              return s?.displayValue !== undefined && s.displayValue !== '' ? String(s.displayValue) : fallback;
            };

            const noteColor = entry.note?.color || '';
            const noteDesc = App.config.translateZoneNote(entry.note?.description || '');
            if (noteColor && noteDesc && !zonesByDesc.has(noteDesc)) {
              zonesByDesc.set(noteDesc, { color: noteColor, description: noteDesc });
            }

            return {
              rank: getNum('rank', idx + 1),
              team: {
                id: String(entry.team?.id || ''),
                name: entry.team?.displayName || entry.team?.name || 'Equipo',
                shortName: entry.team?.shortDisplayName || entry.team?.displayName || 'Equipo',
                abbreviation: entry.team?.abbreviation || '',
                logo: extractLogo(entry.team),
                leagueSlug,
                leagueName: leagueMeta?.name || data?.name || 'Fútbol',
              },
              played: getDisp('gamesPlayed'),
              wins: getDisp('wins'),
              draws: getDisp('ties'),
              losses: getDisp('losses'),
              gf: getDisp('pointsFor'),
              ga: getDisp('pointsAgainst'),
              gd: getDisp('pointDifferential'),
              points: getDisp('points'),
              zoneColor: noteColor,
              zoneLabel: noteDesc,
            };
          })
          .toSorted((a, b) => a.rank - b.rank);

        const groupTitle = String(grp.name || '')
          .replace(/^Group\s+/i, 'Grupo ')
          .replace(/^League Phase$/i, 'Fase de Liga')
          .replace(/^Eastern Conference$/i, 'Conferencia Este')
          .replace(/^Western Conference$/i, 'Conferencia Oeste');

        return {
          name: groupTitle || leagueMeta?.name || 'Clasificación',
          rows,
          zones: Array.from(zonesByDesc.values()),
        };
      })
      .filter(Boolean);

    const standingsData = {
      leagueSlug,
      leagueName: leagueMeta?.name || data?.name || leagueSlug,
      seasonName: data?.season?.displayName || '',
      groups,
    };

    App.storage.cacheSet(cacheKey, standingsData, TTL_STANDINGS_MS);
    return standingsData;
  }

  async function fetchLeagueTeams(leagueSlug, options = {}) {
    const { signal } = options;
    const cacheKey = `teams:${leagueSlug}`;
    const cached = App.storage.cacheGet(cacheKey);
    if (cached) return cached;

    const url = new URL(`${ESPN_SITE_BASE}/${leagueSlug}/teams`);
    url.searchParams.set('limit', '100');
    const data = await fetchJson(url.toString(), { timeoutMs: 9000, signal });

    const leagueMeta = App.config.LEAGUE_MAP.get(leagueSlug);
    const leagueName = leagueMeta?.name || data?.sports?.[0]?.leagues?.[0]?.name || leagueSlug;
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
          logo: extractLogo(t),
          leagueSlug,
          leagueName,
        };
      })
      .filter(Boolean)
      .toSorted((a, b) => a.name.localeCompare(b.name, 'es'));

    App.storage.cacheSet(cacheKey, teams, TTL_DIRECTORY_MS);
    return teams;
  }

  async function loadTeamDirectory() {
    const cacheKey = 'teams:directory:featured';
    const cached = App.storage.cacheGet(cacheKey);
    if (cached) return cached;

    if (!directoryPromise) {
      directoryPromise = (async () => {
        const settled = await Promise.allSettled(
          App.config.DIRECTORY_LEAGUES.map((slug) => fetchLeagueTeams(slug)),
        );
        const byId = new Map();
        for (const res of settled) {
          if (res.status !== 'fulfilled') continue;
          for (const team of res.value) {
            if (!byId.has(team.id)) {
              byId.set(team.id, team);
            }
          }
        }
        const all = Array.from(byId.values());
        if (all.length > 0) {
          App.storage.cacheSet(cacheKey, all, TTL_DIRECTORY_MS);
        }
        directoryPromise = null;
        return all;
      })();
    }
    return directoryPromise;
  }

  async function searchTeamsGlobal(query, options = {}) {
    const { signal } = options;
    const clean = query.trim();
    const normQuery = App.config.normalizeText(clean);
    if (!normQuery) return [];

    // 1. Búsqueda instantánea en el directorio ya cargado + búsqueda remota ESPN en paralelo
    const directory = App.storage.cacheGet('teams:directory:featured') || [];
    const localMatches = directory.filter((team) => {
      const hay = App.config.normalizeText(`${team.name} ${team.shortName} ${team.abbreviation} ${team.leagueName}`);
      return hay.includes(normQuery);
    });

    const remoteUrl = new URL(ESPN_SEARCH_BASE);
    remoteUrl.searchParams.set('query', clean);
    remoteUrl.searchParams.set('limit', '25');
    remoteUrl.searchParams.set('type', 'team');

    let remoteMatches = [];
    try {
      const data = await fetchJson(remoteUrl.toString(), { timeoutMs: 7000, signal });
      const items = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.results)
          ? data.results.flatMap((group) => group?.contents || [])
          : [];

      remoteMatches = items
        .filter((item) => {
          const sport = String(item?.sport || '').toLowerCase();
          const uid = String(item?.uid || '');
          return sport === 'soccer' || uid.startsWith('s:600~');
        })
        .map((item) => {
          const leagueObj = Array.isArray(item.leagues) ? item.leagues[0] : null;
          const rawSlug =
            item.defaultLeagueSlug ||
            (typeof item.league === 'string' ? item.league : '') ||
            leagueObj?.slug ||
            leagueObj?.abbreviation?.toLowerCase() ||
            'all';
          const curated = App.config.LEAGUE_MAP.get(rawSlug);
          const dirMatch = directory.find((d) => String(d.id) === String(item.id));
          return {
            id: String(item.id),
            name: item.displayName || item.name || 'Equipo',
            shortName: item.shortName || item.displayName || item.name || 'Equipo',
            abbreviation: item.abbreviation || '',
            logo: extractLogo(item),
            leagueSlug: dirMatch?.leagueSlug || rawSlug,
            leagueName:
              dirMatch?.leagueName ||
              curated?.name ||
              leagueObj?.name ||
              App.config.formatLeagueSlugLabel(rawSlug),
          };
        })
        .filter((item) => item.id && item.id !== 'undefined');
    } catch {
      // Si el buscador global falla, conservamos los resultados locales del directorio
    }

    const merged = new Map();
    for (const t of [...localMatches, ...remoteMatches]) {
      if (!merged.has(t.id)) {
        merged.set(t.id, t);
      } else if (!merged.get(t.id).logo && t.logo) {
        merged.set(t.id, { ...merged.get(t.id), logo: t.logo });
      }
    }

    return Array.from(merged.values()).toSorted((a, b) => {
      const aNorm = App.config.normalizeText(a.name);
      const bNorm = App.config.normalizeText(b.name);
      const aStarts = aNorm.startsWith(normQuery) ? 0 : 1;
      const bStarts = bNorm.startsWith(normQuery) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.localeCompare(b.name, 'es');
    });
  }

  async function fetchTeamSchedule(teamId, leagueSlug = 'all', options = {}) {
    const { forceRefresh = false, signal } = options;
    const idStr = String(teamId);
    const directory = App.storage.cacheGet('teams:directory:featured') || [];
    const dirTeam = directory.find((t) => String(t.id) === idStr);
    const slug =
      leagueSlug && leagueSlug !== 'all' && App.config.LEAGUE_MAP.has(leagueSlug)
        ? leagueSlug
        : dirTeam?.leagueSlug || leagueSlug || 'all';
    const cacheKey = `schedule:${slug}:${idStr}`;

    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const fetchPair = async (targetSlug) => {
      const pastUrl = `${ESPN_SITE_BASE}/${targetSlug}/teams/${idStr}/schedule`;
      const nextUrl = `${ESPN_SITE_BASE}/${targetSlug}/teams/${idStr}/schedule?fixture=true`;
      const [pastRes, nextRes] = await Promise.allSettled([
        fetchJson(pastUrl, { timeoutMs: 8500, signal }),
        fetchJson(nextUrl, { timeoutMs: 8500, signal }),
      ]);
      const pastData = pastRes.status === 'fulfilled' ? pastRes.value : null;
      const nextData = nextRes.status === 'fulfilled' ? nextRes.value : null;
      return { pastData, nextData };
    };

    let activeSlug = slug;
    let { pastData, nextData } = await fetchPair(activeSlug);

    // Si el slug original (ej. una copa como conmebol.recopa) no trae partidos recientes, resolver liga doméstica desde el directorio
    let hasPast = Array.isArray(pastData?.events) && pastData.events.length > 0;
    let hasNext = Array.isArray(nextData?.events) && nextData.events.length > 0;
    if (!hasPast && !dirTeam) {
      const fullDir = await loadTeamDirectory().catch(() => []);
      const resolvedDir = fullDir.find((t) => String(t.id) === idStr);
      if (resolvedDir && resolvedDir.leagueSlug && resolvedDir.leagueSlug !== activeSlug) {
        activeSlug = resolvedDir.leagueSlug;
        const domesticPair = await fetchPair(activeSlug);
        if (domesticPair.pastData?.events?.length) {
          pastData = domesticPair.pastData;
          hasPast = true;
        }
        if (!hasNext && domesticPair.nextData?.events?.length) {
          nextData = domesticPair.nextData;
          hasNext = true;
        }
      }
    }

    if ((!hasPast || !hasNext) && activeSlug !== 'all') {
      const allPair = await fetchPair('all');
      if (!hasPast && allPair.pastData?.events?.length) pastData = allPair.pastData;
      if (!hasNext && allPair.nextData?.events?.length) nextData = allPair.nextData;
    }

    if (!pastData && !nextData) {
      throw new Error('No se pudo cargar el calendario de este equipo.');
    }

    const teamMeta = pastData?.team || nextData?.team || {};
    const leagueMeta = App.config.LEAGUE_MAP.get(activeSlug) || {
      slug: activeSlug,
      name: dirTeam?.leagueName || teamMeta?.standingSummary || 'Fútbol',
      shortName: activeSlug,
      region: 'Internacional',
      priority: 30,
    };

    const combinedRaw = [
      ...(Array.isArray(pastData?.events) ? pastData.events : []),
      ...(Array.isArray(nextData?.events) ? nextData.events : []),
    ];

    const normalized = combinedRaw
      .map((ev) => {
        const evLeagueSlug = ev?.league?.slug || activeSlug;
        const curated =
          App.config.LEAGUE_MAP.get(evLeagueSlug) ||
          App.config.resolveLeagueFromSeasonSlug(ev?.season?.slug);
        const evMeta = curated || {
          slug: evLeagueSlug,
          name: ev?.league?.name || ev?.seasonType?.name || leagueMeta.name,
          shortName: ev?.league?.abbreviation || leagueMeta.shortName,
          region: leagueMeta.region,
          priority: leagueMeta.priority,
        };
        return normalizeEvent(ev, evMeta);
      })
      .filter(Boolean);

    const unique = new Map();
    for (const m of normalized) {
      if (!unique.has(m.id)) unique.set(m.id, m);
    }

    const allEvents = Array.from(unique.values());

    const pastMatches = allEvents
      .filter((m) => m.state === 'post' || m.completed)
      .toSorted((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());

    const liveMatches = allEvents.filter((m) => m.state === 'in');

    const upcomingMatches = allEvents
      .filter((m) => m.state === 'pre' && !m.completed)
      .toSorted((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime());

    const recentForm = pastMatches.slice(0, 5).map((m) => {
      const isHome = m.home.id === idStr;
      const myScore = Number(isHome ? m.home.score : m.away.score);
      const oppScore = Number(isHome ? m.away.score : m.home.score);
      if (Number.isNaN(myScore) || Number.isNaN(oppScore)) return 'E';
      if (myScore > oppScore) return 'V';
      if (myScore < oppScore) return 'D';
      return 'E';
    });

    const result = {
      team: {
        id: idStr,
        name: teamMeta.displayName || teamMeta.name || 'Equipo',
        shortName: teamMeta.shortDisplayName || teamMeta.displayName || teamMeta.name || 'Equipo',
        abbreviation: teamMeta.abbreviation || '',
        logo: extractLogo(teamMeta),
        recordSummary: teamMeta.recordSummary || '',
        standingSummary: teamMeta.standingSummary || '',
        leagueSlug: slug,
        leagueName: leagueMeta.name,
      },
      pastMatches,
      liveMatches,
      upcomingMatches,
      recentForm,
    };

    App.storage.cacheSet(cacheKey, result, TTL_SCHEDULE_MS);
    return result;
  }

  function translatePlayerPositionFull(rawPos, posName = '') {
    const combined = `${posName} ${rawPos}`.toLowerCase();
    if (combined.includes('goalkeeper') || combined.includes('arquero') || combined.includes('portero') || rawPos === 'G' || rawPos === 'GK') {
      return 'Portero';
    }
    if (combined.includes('defender') || combined.includes('defensa') || combined.includes('defensor') || combined.includes('back') || rawPos === 'D') {
      return 'Defensa';
    }
    if (combined.includes('midfield') || combined.includes('mediocamp') || combined.includes('centrocamp') || rawPos === 'M') {
      return 'Mediocampista';
    }
    if (combined.includes('forward') || combined.includes('striker') || combined.includes('atacante') || combined.includes('delantero') || combined.includes('winger') || rawPos === 'F') {
      return 'Delantero';
    }
    return posName || rawPos || 'Jugador';
  }

  async function searchPlayersGlobal(query, options = {}) {
    const { signal } = options;
    const clean = query.trim();
    const normQuery = App.config.normalizeText(clean);
    if (!normQuery) return [];

    const remoteUrl = new URL(ESPN_SEARCH_BASE);
    remoteUrl.searchParams.set('query', clean);
    remoteUrl.searchParams.set('limit', '18');
    remoteUrl.searchParams.set('type', 'player');
    remoteUrl.searchParams.set('sport', 'soccer');

    const data = await fetchJson(remoteUrl.toString(), { timeoutMs: 7500, signal });
    const items = Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.results)
        ? data.results.flatMap((g) => g?.contents || [])
        : [];

    const byId = new Map();
    for (const item of items) {
      const sport = String(item?.sport || '').toLowerCase();
      const uid = String(item?.uid || '');
      if (sport !== 'soccer' && !uid.startsWith('s:600~')) continue;
      const id = String(item?.id || '');
      if (!id || id === 'undefined' || byId.has(id)) continue;

      const teamRel = Array.isArray(item.teamRelationships) ? item.teamRelationships[0]?.core : null;
      const leagueRel = Array.isArray(item.leagueRelationships) ? item.leagueRelationships[0] : null;
      const rawSlug =
        item.defaultLeagueSlug ||
        (typeof item.league === 'string' ? item.league : '') ||
        leagueRel?.core?.slug ||
        'all';
      const curated = App.config.LEAGUE_MAP.get(rawSlug);
      const leagueName = curated?.name || leagueRel?.displayName || App.config.formatLeagueSlugLabel(rawSlug);

      const posRaw = typeof item.position === 'string' ? item.position : item.position?.abbreviation || '';
      const posName = typeof item.position === 'object' ? item.position?.displayName || item.position?.name || '' : '';

      byId.set(id, {
        id,
        name: item.displayName || item.shortName || 'Jugador',
        shortName: item.shortName || item.displayName || 'Jugador',
        jersey: item.jersey || '',
        position: translatePlayerPositionFull(posRaw, posName),
        country: item.flag?.alt || item.citizenshipCountry?.abbreviation || '',
        flagUrl: item.flag?.href || '',
        headshot: item.images?.[0]?.url || item.headshot?.href || '',
        isActive: item.isActive !== false && !item.isRetired,
        leagueSlug: rawSlug,
        leagueName,
        team: teamRel?.id
          ? {
              id: String(teamRel.id),
              name: teamRel.displayName || teamRel.name || '',
              shortName: teamRel.shortDisplayName || teamRel.displayName || teamRel.name || '',
              abbreviation: teamRel.abbreviation || '',
              logo: extractLogo(teamRel),
              leagueSlug: rawSlug,
              leagueName,
            }
          : null,
      });
    }

    // Conservar el orden de relevancia de ESPN (estrellas más buscadas primero), priorizando activos
    return Array.from(byId.values()).toSorted((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return 0;
    });
  }

  async function fetchPlayerProfile(playerId, options = {}) {
    const { forceRefresh = false, signal } = options;
    const idStr = String(playerId || '').trim();
    if (!idStr) throw new Error('Jugador no válido.');

    const cacheKey = `player:${idStr}`;
    if (!forceRefresh) {
      const cached = App.storage.cacheGet(cacheKey);
      if (cached) return cached;
    }

    const qs = '?lang=es&region=es';
    const [baseRes, ovRes, bioRes] = await Promise.allSettled([
      fetchJson(`${ESPN_ATHLETE_BASE}/${idStr}${qs}`, { timeoutMs: 8500, signal }),
      fetchJson(`${ESPN_ATHLETE_BASE}/${idStr}/overview${qs}`, { timeoutMs: 8500, signal }),
      fetchJson(`${ESPN_ATHLETE_BASE}/${idStr}/bio${qs}`, { timeoutMs: 8500, signal }),
    ]);

    const baseData = baseRes.status === 'fulfilled' ? baseRes.value : null;
    const ovData = ovRes.status === 'fulfilled' ? ovRes.value : null;
    const bioData = bioRes.status === 'fulfilled' ? bioRes.value : null;

    if (!baseData?.athlete) {
      throw new Error('No se encontró información detallada para este jugador.');
    }

    const ath = baseData.athlete;
    const rawTeam = ath.team || {};
    const leagueSlug = baseData?.league?.slug || ath.league?.slug || 'all';
    const curatedLeague = App.config.LEAGUE_MAP.get(leagueSlug);
    const leagueName = curatedLeague?.name || baseData?.league?.name || App.config.formatLeagueSlugLabel(leagueSlug);

    const posObj = ath.position || {};
    const position = translatePlayerPositionFull(posObj.abbreviation || '', posObj.displayName || posObj.name || '');

    // Resumen principal de temporada (statsSummary)
    const summaryLabelMap = {
      'starts-subIns': 'Partidos (Sup.)',
      appearances: 'Partidos',
      starts: 'Titularidades',
      totalGoals: 'Goles',
      goalAssists: 'Asistencias',
      totalShots: 'Remates',
      shotsOnTarget: 'Al arco',
      yellowCards: 'Amarillas',
      redCards: 'Rojas',
      saves: 'Atajadas',
      goalsConceded: 'Goles rec.',
      cleanSheet: 'Arco en 0',
      foulsCommitted: 'Faltas',
    };

    const seasonSummary = {
      title: ath.statsSummary?.displayName || 'Resumen de temporada',
      stats: (Array.isArray(ath.statsSummary?.statistics) ? ath.statsSummary.statistics : [])
        .slice(0, 6)
        .map((s) => ({
          key: s.name || '',
          label: summaryLabelMap[s.name] || s.displayName || s.shortDisplayName || s.abbreviation || '',
          value: s.displayValue !== undefined && s.displayValue !== '' ? String(s.displayValue) : String(s.value ?? '0'),
        }))
        .filter((s) => s.label),
    };

    // Desglose por competición (overview.statistics.splits)
    const statNames = Array.isArray(ovData?.statistics?.names) ? ovData.statistics.names : [];
    const idxOf = (n) => statNames.indexOf(n);
    const idxStarts = idxOf('starts');
    const idxGoals = idxOf('totalGoals');
    const idxAssists = idxOf('goalAssists');
    const idxShots = idxOf('totalShots');
    const idxTarget = idxOf('shotsOnTarget');
    const idxYellow = idxOf('yellowCards');
    const idxRed = idxOf('redCards');
    const idxSaves = idxOf('saves');
    const idxConceded = idxOf('goalsConceded');

    const rawSplits = Array.isArray(ovData?.statistics?.splits) ? ovData.statistics.splits : [];
    const competitions = rawSplits
      .map((sp) => {
        const vals = Array.isArray(sp.stats) ? sp.stats : [];
        const pick = (i) => (i >= 0 && vals[i] !== undefined ? String(vals[i]) : '0');
        return {
          name: sp.displayName || 'Competición',
          leagueSlug: sp.leagueSlug || '',
          starts: pick(idxStarts),
          goals: pick(idxGoals),
          assists: pick(idxAssists),
          shots: pick(idxShots),
          shotsOnTarget: pick(idxTarget),
          yellowCards: pick(idxYellow),
          redCards: pick(idxRed),
          saves: idxSaves >= 0 ? pick(idxSaves) : null,
          goalsConceded: idxConceded >= 0 ? pick(idxConceded) : null,
        };
      })
      .filter((c) => Number(c.starts) > 0 || Number(c.goals) > 0 || Number(c.assists) > 0 || Number(c.saves || 0) > 0);

    // Próximo partido del equipo del jugador
    const rawNextEvent = ovData?.nextGame?.league?.events?.[0] || null;
    const nextGame = rawNextEvent
      ? {
          id: String(rawNextEvent.id || ''),
          name: rawNextEvent.name || rawNextEvent.shortName || '',
          dateIso: rawNextEvent.date || '',
          dateKeyLocal: App.config.isoToLocalDateKey(rawNextEvent.date),
          timeText: rawNextEvent.date ? App.config.formatKickoffTime(rawNextEvent.date) : '',
          leagueName: ovData?.nextGame?.league?.name || rawNextEvent.seasonName || '',
          location: rawNextEvent.location || '',
        }
      : null;

    // Trayectoria de clubes y selecciones
    const teamHistory = (Array.isArray(bioData?.teamHistory) ? bioData.teamHistory : []).map((th) => ({
      id: String(th.id || ''),
      name: th.displayName || th.name || 'Club',
      seasons: String(th.seasons || '').replace(/CURRENT/gi, 'ACTUAL'),
      logo: th.logo || '',
    }));

    const profile = {
      id: String(ath.id || idStr),
      name: ath.displayName || ath.fullName || 'Jugador',
      fullName: ath.fullName || ath.displayName || 'Jugador',
      jersey: ath.jersey || ath.displayJersey || '',
      age: ath.age ? Number(ath.age) : null,
      dob: ath.displayDOB || '',
      height: ath.displayHeight || '',
      weight: ath.displayWeight || '',
      citizenship: ath.citizenship || ath.flag?.alt || '',
      flagUrl: ath.flag?.href || '',
      position,
      isGoalkeeper: position === 'Portero',
      headshot: ath.headshot?.href || '',
      active: ath.active !== false,
      team: rawTeam?.id
        ? {
            id: String(rawTeam.id),
            name: rawTeam.displayName || rawTeam.name || '',
            shortName: rawTeam.shortDisplayName || rawTeam.displayName || rawTeam.name || '',
            abbreviation: rawTeam.abbreviation || '',
            logo: extractLogo(rawTeam),
            leagueSlug,
            leagueName,
          }
        : null,
      seasonSummary,
      competitions,
      nextGame,
      teamHistory,
    };

    App.storage.cacheSet(cacheKey, profile, TTL_PLAYER_MS);
    return profile;
  }

  App.api = {
    fetchMatchesForDate,
    fetchRecentResults,
    fetchMatchSummary,
    fetchLeagueStandings,
    fetchLeagueLeaders,
    fetchLeagueUpcomingRounds,
    fetchLeagueTeams,
    loadTeamDirectory,
    searchTeamsGlobal,
    searchPlayersGlobal,
    fetchPlayerProfile,
    fetchTeamSchedule,
  };
})();
