(function () {
  'use strict';

  // Compatibilidad garantizada para teléfonos con iOS 14/15 o navegadores Android anteriores a Chrome 110
  if (!Array.prototype.toSorted) {
    Object.defineProperty(Array.prototype, 'toSorted', {
      value: function toSorted(compareFn) {
        return Array.from(this).sort(compareFn);
      },
      configurable: true,
      writable: true,
    });
  }
  if (!Array.prototype.toReversed) {
    Object.defineProperty(Array.prototype, 'toReversed', {
      value: function toReversed() {
        return Array.from(this).reverse();
      },
      configurable: true,
      writable: true,
    });
  }
  if (!Array.prototype.toSpliced) {
    Object.defineProperty(Array.prototype, 'toSpliced', {
      value: function toSpliced(start, deleteCount, ...items) {
        const copy = Array.from(this);
        if (arguments.length === 0) return copy;
        if (arguments.length === 1) copy.splice(start);
        else copy.splice(start, deleteCount, ...items);
        return copy;
      },
      configurable: true,
      writable: true,
    });
  }
  if (!Array.prototype.at) {
    Object.defineProperty(Array.prototype, 'at', {
      value: function at(n) {
        const len = this.length;
        const k = Math.trunc(n) || 0;
        const idx = k < 0 ? len + k : k;
        return idx < 0 || idx >= len ? undefined : this[idx];
      },
      configurable: true,
      writable: true,
    });
  }
  if (!String.prototype.replaceAll) {
    Object.defineProperty(String.prototype, 'replaceAll', {
      value: function replaceAll(search, replacement) {
        if (search instanceof RegExp) return this.replace(search, replacement);
        return this.split(String(search)).join(String(replacement));
      },
      configurable: true,
      writable: true,
    });
  }

  const App = (window.ElMarcador = window.ElMarcador || {});

  const LEAGUES = [
    { slug: 'uefa.champions', name: 'UEFA Champions League', shortName: 'Champions', region: 'Europa', priority: 1 },
    { slug: 'conmebol.libertadores', name: 'Copa Libertadores', shortName: 'Libertadores', region: 'Latinoamérica', priority: 2 },
    { slug: 'esp.1', name: 'LaLiga', shortName: 'LaLiga', region: 'Europa', priority: 3 },
    { slug: 'eng.1', name: 'Premier League', shortName: 'Premier', region: 'Europa', priority: 4 },
    { slug: 'ita.1', name: 'Serie A', shortName: 'Serie A', region: 'Europa', priority: 5 },
    { slug: 'ger.1', name: 'Bundesliga', shortName: 'Bundesliga', region: 'Europa', priority: 6 },
    { slug: 'fra.1', name: 'Ligue 1', shortName: 'Ligue 1', region: 'Europa', priority: 7 },
    { slug: 'arg.1', name: 'Liga Profesional', shortName: 'Argentina', region: 'Latinoamérica', priority: 8 },
    { slug: 'bra.1', name: 'Brasileirão Série A', shortName: 'Brasileirão', region: 'Latinoamérica', priority: 9 },
    { slug: 'mex.1', name: 'Liga MX', shortName: 'Liga MX', region: 'Latinoamérica', priority: 10 },
    { slug: 'usa.1', name: 'MLS', shortName: 'MLS', region: 'América', priority: 11 },
    { slug: 'uefa.europa', name: 'UEFA Europa League', shortName: 'Europa League', region: 'Europa', priority: 12 },
    { slug: 'conmebol.sudamericana', name: 'Copa Sudamericana', shortName: 'Sudamericana', region: 'Latinoamérica', priority: 13 },
    { slug: 'chi.1', name: 'Primera División Chile', shortName: 'Chile', region: 'Latinoamérica', priority: 14 },
    { slug: 'col.1', name: 'Liga BetPlay Colombia', shortName: 'Colombia', region: 'Latinoamérica', priority: 15 },
  ];

  const LEAGUE_MAP = new Map(LEAGUES.map((league) => [league.slug, league]));

  const DIRECTORY_LEAGUES = [
    'esp.1',
    'eng.1',
    'ita.1',
    'ger.1',
    'fra.1',
    'arg.1',
    'bra.1',
    'mex.1',
    'usa.1',
    'chi.1',
    'col.1',
  ];

  const SUGGESTED_CLUB_NAMES = [
    'Real Madrid',
    'Barcelona',
    'Liverpool',
    'Manchester City',
    'Arsenal',
    'Boca Juniors',
    'River Plate',
    'Flamengo',
    'América',
    'Inter Miami',
  ];

  const SEASON_SLUG_TO_LEAGUE = [
    { match: 'uefa-champions-league', slug: 'uefa.champions' },
    { match: 'uefa-europa-league', slug: 'uefa.europa' },
    { match: 'conmebol-libertadores', slug: 'conmebol.libertadores' },
    { match: 'copa-libertadores', slug: 'conmebol.libertadores' },
    { match: 'conmebol-sudamericana', slug: 'conmebol.sudamericana' },
    { match: 'copa-sudamericana', slug: 'conmebol.sudamericana' },
    { match: 'spanish-laliga', slug: 'esp.1' },
    { match: '-laliga', slug: 'esp.1', exclude: 'laliga-2' },
    { match: 'english-premier-league', slug: 'eng.1' },
    { match: 'italian-serie-a', slug: 'ita.1' },
    { match: 'german-bundesliga', slug: 'ger.1', exclude: '2-bundesliga' },
    { match: 'french-ligue-1', slug: 'fra.1' },
    { match: 'argentine-liga-profesional', slug: 'arg.1' },
    { match: 'argentina-liga-profesional', slug: 'arg.1' },
    { match: 'brazilian-serie-a', slug: 'bra.1' },
    { match: 'mexican-liga-bbva-mx', slug: 'mex.1' },
    { match: 'liga-mx', slug: 'mex.1' },
    { match: 'major-league-soccer', slug: 'usa.1' },
    { match: 'chilean-primera', slug: 'chi.1' },
    { match: 'colombian-primera', slug: 'col.1' },
  ];

  const EXTRA_LEAGUE_LABELS = {
    'esp.2': 'LaLiga Hypermotion',
    'esp.w.1': 'Liga F (Femenino)',
    'eng.2': 'Championship',
    'eng.w.1': 'WSL (Femenino)',
    'ita.2': 'Serie B',
    'ger.2': '2. Bundesliga',
    'fra.2': 'Ligue 2',
    'por.1': 'Primeira Liga',
    'ned.1': 'Eredivisie',
    'tur.1': 'Süper Lig',
    'sco.1': 'Scottish Premiership',
    'bel.1': 'Pro League',
    'ksa.1': 'Saudi Pro League',
    'arg.2': 'Primera Nacional',
    'bra.2': 'Série B Brasil',
    'col.2': 'Torneo BetPlay',
    'uru.1': 'Primera División Uruguay',
    'ecu.1': 'LigaPro Ecuador',
    'per.1': 'Liga 1 Perú',
    'par.1': 'División Profesional Paraguay',
    'ven.1': 'Liga FUTVE',
    'conmebol.recopa': 'Recopa Sudamericana',
    'fifa.world': 'Copa del Mundo FIFA',
  };

  function formatLeagueSlugLabel(slug) {
    if (!slug || slug === 'all') return 'Fútbol';
    const curated = LEAGUE_MAP.get(slug);
    if (curated) return curated.name;
    if (EXTRA_LEAGUE_LABELS[slug]) return EXTRA_LEAGUE_LABELS[slug];
    return slug.replaceAll('.', ' ').toUpperCase();
  }

  function translateZoneNote(description) {
    const raw = String(description || '').trim();
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (lower.includes('champions league') && lower.includes('qual')) return 'Fase previa Champions';
    if (lower.includes('champions league')) return 'UEFA Champions League';
    if (lower.includes('europa league')) return 'UEFA Europa League';
    if (lower.includes('conference league')) return 'UEFA Conference League';
    if (lower.includes('libertadores') && lower.includes('qual')) return 'Fase previa Libertadores';
    if (lower.includes('libertadores')) return 'Copa Libertadores';
    if (lower.includes('sudamericana')) return 'Copa Sudamericana';
    if (lower.includes('round of 16')) return 'Clasifica a octavos de final';
    if (lower.includes('knockout phase play')) return 'Clasifica a playoffs';
    if (lower.includes('relegation play')) return 'Promoción / descenso';
    if (lower.includes('relegation')) return 'Zona de descenso';
    if (lower.includes('playoff')) return 'Clasifica a playoffs';
    if (lower.includes('promotion')) return 'Ascenso';
    if (lower.includes('eliminated')) return 'Eliminado';
    return raw;
  }

  function translatePosition(abbr, canonicalName = '') {
    const cname = String(canonicalName || '').toLowerCase();
    if (cname) {
      if (cname.includes('goalkeeper')) return 'POR';
      if (cname.includes('defender') || cname.includes('back') || cname.includes('sweeper')) return 'DEF';
      if (cname.includes('midfielder')) return 'MED';
      if (cname.includes('forward') || cname.includes('striker') || cname.includes('winger')) return 'DEL';
      if (cname.includes('substitute')) return 'SUP';
    }
    const code = String(abbr || '').toUpperCase();
    if (!code) return '';
    if (code === 'G' || code === 'GK' || code === 'POR') return 'POR';
    if (['D', 'CD', 'CB', 'LB', 'RB', 'WB', 'LWB', 'RWB', 'CD-L', 'CD-R', 'SW', 'LI', 'LD', 'DCI', 'DCD'].includes(code)) return 'DEF';
    if (['M', 'CM', 'DM', 'CDM', 'AM', 'CAM', 'LM', 'RM', 'CM-L', 'CM-R', 'LM-L', 'RM-R', 'MI', 'MD', 'MO', 'MC'].includes(code)) return 'MED';
    if (['F', 'FW', 'CF', 'ST', 'LW', 'RW', 'CF-L', 'CF-R', 'SS', 'DEL'].includes(code)) return 'DEL';
    if (code === 'SUB' || code === 'SUP') return 'SUP';
    return code.slice(0, 3);
  }

  function resolveLeagueFromSeasonSlug(seasonSlug) {
    const raw = String(seasonSlug || '').toLowerCase();
    if (!raw) return null;

    for (const rule of SEASON_SLUG_TO_LEAGUE) {
      if (raw.includes(rule.match) && (!rule.exclude || !raw.includes(rule.exclude))) {
        return LEAGUE_MAP.get(rule.slug) || null;
      }
    }

    // Formatear slug legible ("2026-27-english-league-championship" -> "English League Championship")
    const cleaned = raw.replace(/^\d{4}(-\d{2,4})?-/, '').replaceAll('-', ' ').trim();
    if (!cleaned) return null;
    const titled = cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
    return {
      slug: 'all',
      name: titled,
      shortName: titled,
      region: 'Global',
      priority: 45,
    };
  }

  const FALLBACK_SUGGESTED_TEAMS = [
    {
      id: '86',
      name: 'Real Madrid',
      shortName: 'Real Madrid',
      abbreviation: 'RMA',
      logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/86.png',
      leagueSlug: 'esp.1',
      leagueName: 'LaLiga',
    },
    {
      id: '83',
      name: 'Barcelona',
      shortName: 'Barcelona',
      abbreviation: 'BAR',
      logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
      leagueSlug: 'esp.1',
      leagueName: 'LaLiga',
    },
    {
      id: '5',
      name: 'Boca Juniors',
      shortName: 'Boca',
      abbreviation: 'CABJ',
      logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/5.png',
      leagueSlug: 'arg.1',
      leagueName: 'Liga Profesional',
    },
    {
      id: '364',
      name: 'Liverpool',
      shortName: 'Liverpool',
      abbreviation: 'LIV',
      logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/364.png',
      leagueSlug: 'eng.1',
      leagueName: 'Premier League',
    },
    {
      id: '359',
      name: 'Arsenal',
      shortName: 'Arsenal',
      abbreviation: 'ARS',
      logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/359.png',
      leagueSlug: 'eng.1',
      leagueName: 'Premier League',
    },
    {
      id: '20232',
      name: 'Inter Miami CF',
      shortName: 'Inter Miami',
      abbreviation: 'MIA',
      logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/20232.png',
      leagueSlug: 'usa.1',
      leagueName: 'MLS',
    },
  ];

  const SUGGESTED_PLAYERS = [
    {
      id: '231388',
      name: 'Kylian Mbappé',
      shortName: 'K. Mbappé',
      jersey: '10',
      position: 'Delantero',
      country: 'Francia',
      flagUrl: 'https://a.espncdn.com/i/teamlogos/countries/500/fra.png',
      team: {
        id: '86',
        name: 'Real Madrid',
        shortName: 'Real Madrid',
        logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/86.png',
        leagueSlug: 'esp.1',
        leagueName: 'LaLiga',
      },
    },
    {
      id: '362150',
      name: 'Lamine Yamal',
      shortName: 'L. Yamal',
      jersey: '10',
      position: 'Delantero',
      country: 'España',
      flagUrl: 'https://a.espncdn.com/i/teamlogos/countries/500/esp.png',
      team: {
        id: '83',
        name: 'Barcelona',
        shortName: 'Barcelona',
        logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
        leagueSlug: 'esp.1',
        leagueName: 'LaLiga',
      },
    },
    {
      id: '45843',
      name: 'Lionel Messi',
      shortName: 'L. Messi',
      jersey: '10',
      position: 'Delantero',
      country: 'Argentina',
      flagUrl: 'https://a.espncdn.com/i/teamlogos/countries/500/arg.png',
      team: {
        id: '20232',
        name: 'Inter Miami CF',
        shortName: 'Inter Miami',
        logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/20232.png',
        leagueSlug: 'usa.1',
        leagueName: 'MLS',
      },
    },
    {
      id: '231050',
      name: 'Raphinha',
      shortName: 'Raphinha',
      jersey: '11',
      position: 'Delantero',
      country: 'Brasil',
      flagUrl: 'https://a.espncdn.com/i/teamlogos/countries/500/bra.png',
      team: {
        id: '83',
        name: 'Barcelona',
        shortName: 'Barcelona',
        logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
        leagueSlug: 'esp.1',
        leagueName: 'LaLiga',
      },
    },
    {
      id: '337970',
      name: 'Nico Paz',
      shortName: 'N. Paz',
      jersey: '10',
      position: 'Mediocampista',
      country: 'Argentina',
      flagUrl: 'https://a.espncdn.com/i/teamlogos/countries/500/arg.png',
      team: {
        id: '2572',
        name: 'Como',
        shortName: 'Como',
        logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/2572.png',
        leagueSlug: 'ita.1',
        leagueName: 'Serie A',
      },
    },
  ];

  const STAT_LABELS_ES = {
    possessionPct: 'Posesión',
    totalShots: 'Remates totales',
    shotsOnTarget: 'Remates al arco',
    wonCorners: 'Tiros de esquina',
    foulsCommitted: 'Faltas cometidas',
    yellowCards: 'Tarjetas amarillas',
    redCards: 'Tarjetas rojas',
    offsides: 'Fueras de juego',
    saves: 'Atajadas',
    accuratePasses: 'Pases precisos',
    passPct: 'Precisión de pases',
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function getTodayKey() {
    return formatDateKey(new Date());
  }

  function parseDateKey(dateKey) {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0);
  }

  function addDays(dateKey, delta) {
    const dt = parseDateKey(dateKey);
    dt.setDate(dt.getDate() + delta);
    return formatDateKey(dt);
  }

  function dateKeyToEspn(dateKey) {
    return dateKey.replaceAll('-', '');
  }

  const longDateFmt = new Intl.DateTimeFormat('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const mediumDateFmt = new Intl.DateTimeFormat('es', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const shortDateFmt = new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
  });

  const weekdayShortFmt = new Intl.DateTimeFormat('es', {
    weekday: 'short',
  });

  const timeFmt = new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  function formatLongDate(dateKey) {
    return longDateFmt.format(parseDateKey(dateKey));
  }

  function formatMediumDate(dateKey) {
    return mediumDateFmt.format(parseDateKey(dateKey));
  }

  function formatShortDate(dateKey) {
    return shortDateFmt.format(parseDateKey(dateKey));
  }

  function formatWeekdayShort(dateKey) {
    const raw = weekdayShortFmt.format(parseDateKey(dateKey));
    return raw.charAt(0).toUpperCase() + raw.slice(1).replace('.', '');
  }

  function formatKickoffTime(isoString) {
    if (!isoString) return '--:--';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '--:--';
    return timeFmt.format(d);
  }

  function isoToLocalDateKey(isoString) {
    if (!isoString) return getTodayKey();
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return getTodayKey();
    return formatDateKey(d);
  }

  function normalizeText(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function getUserTimezone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'hora local';
    } catch {
      return 'hora local';
    }
  }

  function buildDemoMatches(dateKey) {
    const baseIso = (hour, min) => {
      const [y, m, d] = dateKey.split('-').map(Number);
      return new Date(y, m - 1, d, hour, min, 0).toISOString();
    };
    const isPast = dateKey < getTodayKey();
    const isFuture = dateKey > getTodayKey();

    return [
      {
        id: 'demo-1',
        isDemo: true,
        dateIso: baseIso(15, 0),
        dateKeyLocal: dateKey,
        leagueSlug: 'esp.1',
        leagueName: 'LaLiga',
        leagueShortName: 'LaLiga',
        leagueRegion: 'Europa',
        leaguePriority: 3,
        state: isFuture ? 'pre' : isPast ? 'post' : 'in',
        completed: isPast,
        statusText: isFuture ? formatKickoffTime(baseIso(15, 0)) : isPast ? 'Final' : "67'",
        displayClock: isPast ? 'FT' : "67'",
        venue: 'Estadio Santiago Bernabéu',
        city: 'Madrid',
        home: {
          id: '86',
          name: 'Real Madrid',
          shortName: 'Real Madrid',
          abbr: 'RMA',
          logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/86.png',
          score: isFuture ? '' : '2',
          winner: isPast,
        },
        away: {
          id: '83',
          name: 'Barcelona',
          shortName: 'Barcelona',
          abbr: 'BAR',
          logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
          score: isFuture ? '' : '1',
          winner: false,
        },
      },
      {
        id: 'demo-2',
        isDemo: true,
        dateIso: baseIso(12, 30),
        dateKeyLocal: dateKey,
        leagueSlug: 'eng.1',
        leagueName: 'Premier League',
        leagueShortName: 'Premier',
        leagueRegion: 'Europa',
        leaguePriority: 4,
        state: isFuture ? 'pre' : 'post',
        completed: !isFuture,
        statusText: isFuture ? formatKickoffTime(baseIso(12, 30)) : 'Final',
        displayClock: 'FT',
        venue: 'Anfield',
        city: 'Liverpool',
        home: {
          id: '364',
          name: 'Liverpool',
          shortName: 'Liverpool',
          abbr: 'LIV',
          logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/364.png',
          score: isFuture ? '' : '3',
          winner: !isFuture,
        },
        away: {
          id: '359',
          name: 'Arsenal',
          shortName: 'Arsenal',
          abbr: 'ARS',
          logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/359.png',
          score: isFuture ? '' : '1',
          winner: false,
        },
      },
      {
        id: 'demo-3',
        isDemo: true,
        dateIso: baseIso(19, 30),
        dateKeyLocal: dateKey,
        leagueSlug: 'arg.1',
        leagueName: 'Liga Profesional',
        leagueShortName: 'Argentina',
        leagueRegion: 'Latinoamérica',
        leaguePriority: 8,
        state: isPast ? 'post' : 'pre',
        completed: isPast,
        statusText: isPast ? 'Final' : formatKickoffTime(baseIso(19, 30)),
        displayClock: isPast ? 'FT' : '',
        venue: 'La Bombonera',
        city: 'Buenos Aires',
        home: {
          id: 'demo-boca',
          name: 'Boca Juniors',
          shortName: 'Boca',
          abbr: 'BOC',
          logo: '',
          score: isPast ? '1' : '',
          winner: false,
        },
        away: {
          id: 'demo-river',
          name: 'River Plate',
          shortName: 'River',
          abbr: 'RIV',
          logo: '',
          score: isPast ? '1' : '',
          winner: false,
        },
      },
    ];
  }

  App.config = {
    LEAGUES,
    LEAGUE_MAP,
    resolveLeagueFromSeasonSlug,
    formatLeagueSlugLabel,
    translateZoneNote,
    translatePosition,
    DIRECTORY_LEAGUES,
    SUGGESTED_CLUB_NAMES,
    FALLBACK_SUGGESTED_TEAMS,
    SUGGESTED_PLAYERS,
    STAT_LABELS_ES,
    getTodayKey,
    formatDateKey,
    parseDateKey,
    addDays,
    dateKeyToEspn,
    formatLongDate,
    formatMediumDate,
    formatShortDate,
    formatWeekdayShort,
    formatKickoffTime,
    isoToLocalDateKey,
    normalizeText,
    getUserTimezone,
    buildDemoMatches,
  };
})();
