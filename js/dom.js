(function () {
  'use strict';

  const App = (window.ElMarcador = window.ElMarcador || {});

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'className') {
        node.className = value;
      } else if (key === 'text') {
        node.textContent = String(value);
      } else if (key === 'dataset') {
        for (const [dKey, dVal] of Object.entries(value)) {
          if (dVal !== undefined && dVal !== null) {
            node.dataset[dKey] = String(dVal);
          }
        }
      } else if (key === 'style' && typeof value === 'object') {
        for (const [sKey, sVal] of Object.entries(value)) {
          node.style.setProperty(sKey, String(sVal));
        }
      } else if (key.startsWith('aria') || key.includes('-') || key === 'role' || key === 'type' || key === 'src' || key === 'alt' || key === 'width' || key === 'height' || key === 'loading' || key === 'decoding' || key === 'datetime') {
        const attrName = key.startsWith('aria') && !key.includes('-')
          ? key.replace(/([A-Z])/g, '-$1').toLowerCase()
          : key;
        node.setAttribute(attrName, String(value));
      } else {
        node[key] = value;
      }
    }

    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      if (child instanceof Node) {
        node.appendChild(child);
      } else {
        node.appendChild(document.createTextNode(String(child)));
      }
    }
    return node;
  }

  function createStarSvg(filled) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', filled ? 'currentColor' : 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2');
    svg.appendChild(poly);
    return svg;
  }

  function createSportIconSvg(sportId) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('class', 'sport-pill-icon');
    svg.setAttribute('aria-hidden', 'true');

    const add = (tag, attrs) => {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      svg.appendChild(node);
    };

    if (sportId === 'basketball') {
      add('circle', { cx: 12, cy: 12, r: 9 });
      add('line', { x1: 3, y1: 12, x2: 21, y2: 12 });
      add('line', { x1: 12, y1: 3, x2: 12, y2: 21 });
      add('path', { d: 'M5.6 5.6a10 10 0 0 1 0 12.8' });
      add('path', { d: 'M18.4 5.6a10 10 0 0 0 0 12.8' });
    } else if (sportId === 'baseball') {
      add('circle', { cx: 12, cy: 12, r: 9 });
      add('path', { d: 'M7 5.2a9 9 0 0 1 0 13.6' });
      add('path', { d: 'M17 5.2a9 9 0 0 0 0 13.6' });
    } else if (sportId === 'football') {
      add('ellipse', { cx: 12, cy: 12, rx: 9.5, ry: 6, transform: 'rotate(-30 12 12)' });
      add('line', { x1: 9, y1: 13.7, x2: 15, y2: 10.3 });
      add('line', { x1: 10.5, y1: 11.4, x2: 11.7, y2: 13.5 });
      add('line', { x1: 12.3, y1: 10.4, x2: 13.5, y2: 12.5 });
    } else if (sportId === 'hockey') {
      add('path', { d: 'M17 4l-7 13a2 2 0 0 1-1.8 1H5v-2.5h3.2' });
      add('ellipse', { cx: 16.5, cy: 18, rx: 3.5, ry: 1.8 });
    } else if (sportId === 'tennis') {
      add('circle', { cx: 12, cy: 12, r: 9 });
      add('path', { d: 'M4.5 8.5a7.5 7.5 0 0 0 7.5 7.5' });
      add('path', { d: 'M19.5 15.5a7.5 7.5 0 0 0-7.5-7.5' });
    } else if (sportId === 'racing') {
      add('path', { d: 'M5 21V4' });
      add('path', { d: 'M5 5h13l-2.5 4L18 13H5' });
      add('line', { x1: 9.5, y1: 5, x2: 9.5, y2: 13 });
      add('line', { x1: 13.5, y1: 5, x2: 13.5, y2: 13 });
      add('line', { x1: 5, y1: 9, x2: 15.5, y2: 9 });
    } else if (sportId === 'mma') {
      add('polygon', { points: '8.2,3 15.8,3 21,8.2 21,15.8 15.8,21 8.2,21 3,15.8 3,8.2' });
      add('circle', { cx: 12, cy: 12, r: 3.2 });
    } else {
      // Fútbol (default)
      add('circle', { cx: 12, cy: 12, r: 9 });
      add('polygon', { points: '12,7.2 16.4,10.4 14.7,15.6 9.3,15.6 7.6,10.4' });
    }
    return svg;
  }

  function createSportBarItems(visibleSports, activeSportId, favoriteSportSet = new Set()) {
    const pills = visibleSports.map((sport) => {
      const isActive = sport.id === activeSportId;
      const isFav = favoriteSportSet.has(sport.id);
      return el(
        'button',
        {
          type: 'button',
          className: [
            'sport-pill',
            isActive ? 'is-active' : '',
            isFav ? 'is-fav-sport' : '',
          ].filter(Boolean).join(' '),
          ariaCurrent: isActive ? 'true' : undefined,
          ariaLabel: `${sport.name}${isFav ? ' (favorito)' : ''}`,
          dataset: { action: 'select-sport', sportId: sport.id },
        },
        createSportIconSvg(sport.id),
        el('span', { text: sport.shortName }),
      );
    });

    const manageBtn = el(
      'button',
      {
        type: 'button',
        className: 'sport-manage-btn',
        ariaLabel: 'Elegir mis deportes favoritos y visibles',
        dataset: { action: 'open-settings-sports' },
      },
      el('span', { className: 'sport-manage-plus', text: '+', 'aria-hidden': 'true' }),
    );

    return [...pills, manageBtn];
  }

  function getInitials(team) {
    const abbr = String(team?.abbr || team?.abbreviation || '').trim();
    if (abbr && abbr.length <= 3) return abbr.toUpperCase();
    const words = String(team?.name || team?.shortName || 'FC')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return words[0].slice(0, 3).toUpperCase();
  }

  function createCrestFallback(team) {
    return el('span', {
      className: 'team-crest-fallback',
      text: getInitials(team),
      'aria-hidden': 'true',
    });
  }

  function createCrest(team, size = 24) {
    if (!team?.logo) {
      return createCrestFallback(team);
    }
    const img = el('img', {
      className: 'team-crest',
      src: team.logo,
      alt: '',
      width: size,
      height: size,
      loading: 'lazy',
      decoding: 'async',
    });
    img.addEventListener('error', () => {
      img.replaceWith(createCrestFallback(team));
    }, { once: true });
    return img;
  }

  function createSkeletonFeed(groups = 2, rows = 4) {
    const frag = document.createDocumentFragment();
    for (let g = 0; g < groups; g += 1) {
      const card = el('div', { className: 'skeleton-card', 'aria-hidden': 'true' },
        el('div', { className: 'skeleton-head' }),
      );
      for (let r = 0; r < rows; r += 1) {
        card.appendChild(
          el('div', { className: 'skeleton-row' },
            el('div', { className: 'skeleton-bar' }),
            el('div', { className: 'skeleton-bar' }),
            el('div', { className: 'skeleton-bar' }),
          ),
        );
      }
      frag.appendChild(card);
    }
    return frag;
  }

  function createStatusChip(match) {
    const stateClass = match.state === 'in' ? 'is-live' : match.state === 'post' ? 'is-post' : 'is-pre';
    const children = [];
    if (match.state === 'in') {
      children.push(el('span', { className: 'live-dot', 'aria-hidden': 'true' }));
    }
    children.push(match.statusText);
    return el('span', { className: `status-chip ${stateClass}` }, ...children);
  }

  function buildMatchAriaLabel(match) {
    if (match.state === 'pre') {
      return `${match.home.name} contra ${match.away.name}, ${match.statusText}, ${match.leagueName}. Ver detalle del partido.`;
    }
    return `${match.home.name} ${match.home.score} - ${match.away.score} ${match.away.name}, ${match.statusText}, ${match.leagueName}. Ver detalle del partido.`;
  }

  function createTeamStarButton(team, leagueSlug, leagueName, isFollowed, sportId = 'soccer') {
    const label = isFollowed ? `Dejar de seguir a ${team.name}` : `Seguir a ${team.name}`;
    const sport = team.sport || sportId || 'soccer';
    return el(
      'button',
      {
        type: 'button',
        className: 'star-btn',
        ariaLabel: label,
        ariaPressed: isFollowed ? 'true' : 'false',
        dataset: {
          action: 'toggle-follow',
          sport,
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbr || team.abbreviation || '',
          teamLogo: team.logo || '',
          leagueSlug: leagueSlug || 'all',
          leagueName: leagueName || App.config.getSportMeta(sport).name,
        },
      },
      createStarSvg(isFollowed),
    );
  }

  function createMatchRow(match, followedSet, options = {}) {
    const { showDateLabel = false } = options;
    const sport = match.sport || 'soccer';
    const isRacing = match.kind === 'racing-session';
    const isAthleteMatch = Boolean(match.isAthleteMatch);
    const canFollowTeams = !isRacing && !isAthleteMatch && App.config.getSportMeta(sport).supportsFollowTeams;

    const homeFollowed = canFollowTeams && followedSet.has(String(match.home.id));
    const awayFollowed = canFollowTeams && followedSet.has(String(match.away.id));
    const anyFollowed = homeFollowed || awayFollowed;

    const statusColChildren = [createStatusChip(match)];
    if (showDateLabel && match.dateKeyLocal) {
      statusColChildren.push(
        el('span', {
          className: 'match-subdate',
          text: App.config.formatShortDate(match.dateKeyLocal),
        }),
      );
    }

    const homeLine = el(
      'span',
      {
        className: [
          'team-line',
          match.home.winner ? 'is-winner' : '',
          homeFollowed ? 'is-followed' : '',
        ].filter(Boolean).join(' '),
      },
      isRacing ? (match.home.logo ? createCrest(match.home, 20) : null) : createCrest(match.home, 24),
      el('span', { className: 'team-name', text: match.home.name }),
    );

    const awayLine = el(
      'span',
      {
        className: [
          'team-line',
          match.away.winner ? 'is-winner' : '',
          awayFollowed ? 'is-followed' : '',
          isRacing ? 'is-subline' : '',
        ].filter(Boolean).join(' '),
      },
      isRacing ? null : createCrest(match.away, 24),
      el('span', { className: 'team-name', text: match.away.name }),
    );

    const formatScoreCell = (side) => {
      if (isRacing) return side.score || '';
      if (match.state === 'pre') return side.score && isAthleteMatch ? side.score : '–';
      const base = side.score === '' ? '0' : side.score;
      return side.shootoutScore ? `${base} (${side.shootoutScore})` : base;
    };

    const scoreBox = isRacing
      ? el(
          'span',
          { className: 'match-scores is-racing-scores', 'aria-hidden': 'true' },
          el('span', {
            className: `score-val is-racing-leader${match.state === 'in' ? ' is-live' : ''}`,
            text: match.home.score || 'Ver parrilla',
          }),
        )
      : el(
          'span',
          { className: `match-scores${isAthleteMatch ? ' is-wide-scores' : ''}`, 'aria-hidden': 'true' },
          el('span', {
            className: [
              'score-val',
              match.state === 'in' ? 'is-live' : '',
              match.home.winner ? 'is-winner' : '',
            ].filter(Boolean).join(' '),
            text: formatScoreCell(match.home),
          }),
          el('span', {
            className: [
              'score-val',
              match.state === 'in' ? 'is-live' : '',
              match.away.winner ? 'is-winner' : '',
            ].filter(Boolean).join(' '),
            text: formatScoreCell(match.away),
          }),
        );

    const mainBtn = el(
      'button',
      {
        type: 'button',
        className: 'match-main-btn',
        ariaLabel: buildMatchAriaLabel(match),
        dataset: {
          action: 'open-match',
          matchId: match.id,
        },
      },
      el('span', { className: 'match-teams' }, homeLine, awayLine),
      scoreBox,
    );

    const quickFollowCol = canFollowTeams
      ? el(
          'div',
          { className: 'match-quick-follow' },
          createTeamStarButton(match.home, match.leagueSlug, match.leagueName, homeFollowed, sport),
          createTeamStarButton(match.away, match.leagueSlug, match.leagueName, awayFollowed, sport),
        )
      : null;

    return el(
      'li',
      {
        className: [
          'match-row',
          anyFollowed ? 'is-followed-match' : '',
          !canFollowTeams ? 'is-no-follow' : '',
        ].filter(Boolean).join(' '),
      },
      el('div', { className: 'match-status-col' }, ...statusColChildren),
      mainBtn,
      quickFollowCol,
    );
  }

  function createLeagueStarButton(leagueSlug, leagueName, isFavorite) {
    const label = isFavorite
      ? `Quitar ${leagueName} de ligas favoritas`
      : `Marcar ${leagueName} como liga favorita`;
    return el(
      'button',
      {
        type: 'button',
        className: 'star-btn',
        ariaLabel: label,
        ariaPressed: isFavorite ? 'true' : 'false',
        dataset: {
          action: 'toggle-favorite-league',
          leagueSlug,
          leagueName,
        },
      },
      createStarSvg(isFavorite),
    );
  }

  function createLeagueGroup(leagueName, region, matches, followedSet, options = {}) {
    const { showDateLabel = false, leagueSlug = '', isFavoriteLeague = false, sportId = '' } = options;
    const resolvedSport = sportId || matches[0]?.sport || 'soccer';
    const sportMeta = App.config.getSportMeta(resolvedSport);
    const list = el(
      'ul',
      { className: 'match-list' },
      ...matches.map((m) => createMatchRow(m, followedSet, { showDateLabel })),
    );

    const countText =
      matches.length === 1
        ? `1 ${sportMeta.eventUnit}`
        : `${matches.length} ${sportMeta.eventUnitPlural}`;
    const canStarLeague = Boolean(resolvedSport === 'soccer' && leagueSlug && App.config.LEAGUE_MAP.has(leagueSlug));

    return el(
      'article',
      { className: `league-group${isFavoriteLeague ? ' is-favorite-league' : ''}` },
      el(
        'header',
        { className: 'league-group-header' },
        el(
          'div',
          { className: 'league-group-title-wrap' },
          el(
            'div',
            {},
            el('h2', { className: 'league-group-title', text: leagueName }),
            region ? el('span', { className: 'league-group-region', text: region }) : null,
          ),
        ),
        el(
          'div',
          { className: 'league-group-actions' },
          el('span', { className: 'league-group-count', text: countText }),
          canStarLeague ? createLeagueStarButton(leagueSlug, leagueName, isFavoriteLeague) : null,
        ),
      ),
      list,
    );
  }

  function createTeamCard(team, isFollowed) {
    const sport = team.sport || 'soccer';
    const sportMeta = App.config.getSportMeta(sport);
    const openBtn = el(
      'button',
      {
        type: 'button',
        className: 'team-card-open',
        dataset: {
          action: 'open-team',
          sport,
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || team.abbr || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || sportMeta.name,
        },
      },
      createCrest(team, 34),
      el(
        'span',
        {},
        el('span', { className: 'team-card-name', text: team.name }),
        el('span', { className: 'team-card-meta', text: team.leagueName || sportMeta.name }),
      ),
    );

    const followBtn = el(
      'button',
      {
        type: 'button',
        className: 'follow-pill-btn',
        ariaPressed: isFollowed ? 'true' : 'false',
        dataset: {
          action: 'toggle-follow',
          sport,
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || team.abbr || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || sportMeta.name,
        },
      },
      createStarSvg(isFollowed),
      el('span', { text: isFollowed ? 'Siguiendo' : 'Seguir' }),
    );

    return el('article', { className: 'team-card' }, openBtn, followBtn);
  }

  function createSidebarTeamItem(team, isFollowed) {
    const sport = team.sport || 'soccer';
    const sportMeta = App.config.getSportMeta(sport);
    const openBtn = el(
      'button',
      {
        type: 'button',
        className: 'sidebar-team-btn',
        dataset: {
          action: 'open-team',
          sport,
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || team.abbr || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || sportMeta.name,
        },
      },
      createCrest(team, 24),
      el(
        'span',
        { className: 'sidebar-team-info' },
        el('span', { className: 'sidebar-team-name', text: team.name }),
        el('span', { className: 'sidebar-team-league', text: team.leagueName || sportMeta.name }),
      ),
    );

    return el(
      'div',
      { className: 'sidebar-team-item' },
      openBtn,
      createTeamStarButton(team, team.leagueSlug, team.leagueName, isFollowed, sport),
    );
  }

  function createFormBadges(formArray) {
    const labelMap = { V: 'Victoria', E: 'Empate', D: 'Derrota' };
    const classMap = { V: 'is-win', E: 'is-draw', D: 'is-loss' };
    return el(
      'div',
      { className: 'form-badges', ariaLabel: 'Últimos resultados' },
      ...formArray.map((code) =>
        el('span', {
          className: `form-badge ${classMap[code] || 'is-draw'}`,
          text: code,
          ariaLabel: labelMap[code] || code,
        }),
      ),
    );
  }

  function summarizeFixtureForTeam(match, teamId) {
    const isHome = String(match.home.id) === String(teamId);
    const opponent = isHome ? match.away : match.home;
    const prefix = isHome ? 'vs' : 'en';
    const score =
      match.state === 'pre'
        ? `${App.config.formatShortDate(match.dateKeyLocal)} · ${match.statusText}`
        : `${match.home.score}–${match.away.score}`;
    return {
      text: `${prefix} ${opponent.shortName || opponent.name}`,
      score,
    };
  }

  function createFollowedTeamCard(team, scheduleEntry, options = {}) {
    const { loading, error, data } = scheduleEntry || { loading: true };
    const { showSportTag = false } = options;
    const sport = team.sport || 'soccer';
    const sportMeta = App.config.getSportMeta(sport);
    const leagueLabel = data?.team?.standingSummary || team.leagueName || sportMeta.name;
    const subtitleText = showSportTag ? `${sportMeta.shortName} · ${leagueLabel}` : leagueLabel;

    const top = el(
      'div',
      { className: 'followed-team-top' },
      el(
        'div',
        { className: 'followed-team-identity' },
        createCrest(team, 40),
        el(
          'div',
          {},
          el('h2', { className: 'followed-team-name', text: team.name }),
          el('p', {
            className: 'followed-team-league',
            text: subtitleText,
          }),
        ),
      ),
      data?.recentForm?.length ? createFormBadges(data.recentForm) : null,
    );

    let fixtureBlock;
    if (loading) {
      fixtureBlock = el(
        'div',
        { className: 'mini-fixtures' },
        el('p', { className: 'sidebar-hint', text: 'Cargando resultados y agenda…' }),
      );
    } else if (error) {
      fixtureBlock = el(
        'div',
        { className: 'mini-fixtures' },
        el('p', { className: 'sidebar-hint', text: 'No se pudo obtener la agenda en este momento.' }),
      );
    } else {
      const rows = [];
      const liveMatch = data?.liveMatches?.[0];
      const lastMatch = data?.pastMatches?.[0];
      const nextMatch = data?.upcomingMatches?.[0];

      if (liveMatch) {
        const s = summarizeFixtureForTeam(liveMatch, team.id);
        rows.push(
          el(
            'div',
            { className: 'mini-fixture-row' },
            el('span', { className: 'status-chip is-live', text: liveMatch.statusText }),
            el('span', { className: 'mini-fixture-text', text: s.text }),
            el('span', { className: 'mini-fixture-score', text: s.score }),
          ),
        );
      }

      if (lastMatch) {
        const s = summarizeFixtureForTeam(lastMatch, team.id);
        rows.push(
          el(
            'div',
            { className: 'mini-fixture-row' },
            el('span', { className: 'mini-fixture-label', text: 'Último' }),
            el('span', { className: 'mini-fixture-text', text: s.text }),
            el('span', { className: 'mini-fixture-score', text: s.score }),
          ),
        );
      }

      if (nextMatch) {
        const s = summarizeFixtureForTeam(nextMatch, team.id);
        rows.push(
          el(
            'div',
            { className: 'mini-fixture-row' },
            el('span', { className: 'mini-fixture-label', text: 'Próximo' }),
            el('span', { className: 'mini-fixture-text', text: s.text }),
            el('span', { className: 'mini-fixture-score', text: s.score }),
          ),
        );
      }

      if (rows.length === 0) {
        rows.push(el('p', { className: 'sidebar-hint', text: 'Sin partidos registrados esta temporada.' }));
      }

      fixtureBlock = el('div', { className: 'mini-fixtures' }, ...rows);
    }

    const actions = el(
      'div',
      { className: 'followed-card-actions' },
      el('button', {
        type: 'button',
        className: 'text-link-btn',
        text: 'Ver historial y próximos',
        dataset: {
          action: 'open-team',
          sport,
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || sportMeta.name,
        },
      }),
      el('button', {
        type: 'button',
        className: 'follow-pill-btn',
        ariaPressed: 'true',
        text: 'Dejar de seguir',
        dataset: {
          action: 'toggle-follow',
          sport,
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || sportMeta.name,
        },
      }),
    );

    return el('article', { className: 'followed-team-card' }, top, fixtureBlock, actions);
  }

  // === Utilidades del campo táctico simulado ===
  function parseHexRgb(hex) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }

  function getContrastInk(hex) {
    const rgb = parseHexRgb(hex);
    if (!rgb) return '#ffffff';
    const [r, g, b] = rgb.map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.42 ? '#161916' : '#ffffff';
  }

  function colorDistance(hexA, hexB) {
    const a = parseHexRgb(hexA);
    const b = parseHexRgb(hexB);
    if (!a || !b) return 999;
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }

  function resolvePitchKits(homeLineup, awayLineup) {
    let homeBg = homeLineup?.teamColor || '#1e3a8a';
    let awayBg = awayLineup?.teamColor || '#b91c1c';

    // Evitar camisetas demasiado parecidas al césped verde
    if (colorDistance(homeBg, '#1f7040') < 85) homeBg = '#161916';
    if (colorDistance(awayBg, '#1f7040') < 85) awayBg = '#f6f3ec';

    // Si ambos clubes visten colores parecidos, darle camiseta blanca visitante al equipo de visita
    if (colorDistance(homeBg, awayBg) < 120) {
      awayBg = colorDistance(homeBg, '#f6f3ec') > 120 ? '#f6f3ec' : '#161916';
    }

    const homeInk = getContrastInk(homeBg);
    const awayInk = getContrastInk(awayBg);

    return {
      home: { bg: homeBg, ink: homeInk, border: homeInk === '#161916' ? '#161916' : '#ffffff' },
      away: { bg: awayBg, ink: awayInk, border: awayInk === '#161916' ? '#161916' : '#ffffff' },
    };
  }

  function getTacticalCoords(player) {
    const cname = String(player.positionName || '').toLowerCase();
    const raw = String(player.rawPosition || '').toUpperCase();
    const pos = String(player.position || '').toUpperCase();

    if (cname) {
      if (cname.includes('goalkeeper')) return { tier: 0, x: 0 };

      let x = 0;
      if (cname.includes('left wing') || cname.includes('left back') || cname.includes('left winger')) x = -2.0;
      else if (cname.includes('right wing') || cname.includes('right back') || cname.includes('right winger')) x = 2.0;
      else if (cname.includes('center left')) x = -0.7;
      else if (cname.includes('center right')) x = 0.7;
      else if (cname.includes('left')) x = -1.6;
      else if (cname.includes('right')) x = 1.6;

      if (cname.includes('wingback') || cname.includes('wing back')) return { tier: 1.3, x };
      if (cname.includes('back') || cname.includes('defender') || cname.includes('sweeper')) return { tier: 1.0, x };
      if (cname.includes('defensive midfielder')) return { tier: 2.0, x };
      if (cname.includes('attacking midfielder')) return { tier: 3.4, x };
      if (cname.includes('midfielder')) return { tier: 2.5, x };
      if (cname.includes('winger')) return { tier: 4.2, x };
      if (cname.includes('forward') || cname.includes('striker')) return { tier: 4.5, x };
    }

    // Respaldo por abreviatura en caso de no venir positionName
    const table = {
      G: [0, 0],
      GK: [0, 0],
      LB: [1, -2.0],
      LWB: [1.2, -2.0],
      'CD-L': [1, -0.7],
      CD: [1, 0],
      'CD-R': [1, 0.7],
      RB: [1, 2.0],
      RWB: [1.2, 2.0],
      'DM-L': [2, -0.7],
      DM: [2, 0],
      'DM-R': [2, 0.7],
      LM: [2.5, -1.8],
      'CM-L': [2.5, -0.7],
      CM: [2.5, 0],
      'CM-R': [2.5, 0.7],
      RM: [2.5, 1.8],
      'AM-L': [3.4, -1.6],
      AM: [3.4, 0],
      'AM-R': [3.4, 1.6],
      LW: [4.2, -1.8],
      'CF-L': [4.3, -0.7],
      CF: [4.5, 0],
      ST: [4.5, 0],
      F: [4.5, 0],
      'CF-R': [4.3, 0.7],
      RW: [4.2, 1.8],
    };

    if (table[raw]) return { tier: table[raw][0], x: table[raw][1] };
    if (pos === 'POR') return { tier: 0, x: 0 };
    if (pos === 'DEF') return { tier: 1, x: 0 };
    if (pos === 'MED') return { tier: 2.5, x: 0 };
    if (pos === 'DEL') return { tier: 4.5, x: 0 };
    return { tier: 2.5, x: 0 };
  }

  function buildFormationRows(teamLineup) {
    const starters = Array.isArray(teamLineup?.starters) ? teamLineup.starters : [];
    if (starters.length === 0) return [];

    const annotated = starters.map((p) => ({ player: p, ...getTacticalCoords(p) }));
    const gkIndex = annotated.findIndex((item) => item.tier === 0);
    const gk = gkIndex >= 0 ? annotated[gkIndex] : annotated[0];
    const outfield = annotated
      .filter((item) => item !== gk)
      .toSorted((a, b) => a.tier - b.tier || a.x - b.x || a.player.formationPlace - b.player.formationPlace);

    const parsedCounts = String(teamLineup?.formation || '')
      .split('-')
      .map((n) => parseInt(n, 10))
      .filter((n) => !Number.isNaN(n) && n > 0);

    const sumOutfield = parsedCounts.reduce((acc, n) => acc + n, 0);

    if (sumOutfield === outfield.length && parsedCounts.length > 0) {
      const rows = [[gk.player]];
      let cursor = 0;
      for (const count of parsedCounts) {
        const slice = outfield
          .slice(cursor, cursor + count)
          .toSorted((a, b) => a.x - b.x || a.player.formationPlace - b.player.formationPlace)
          .map((item) => item.player);
        rows.push(slice);
        cursor += count;
      }
      return rows;
    }

    // Respaldo cuando ESPN no trae string de formación: agrupar por línea posicional
    // y dividir mediocampo si hay >= 5 jugadores para evitar filas sobrepobladas en móvil
    const defs = outfield.filter((i) => i.tier < 1.8).toSorted((a, b) => a.x - b.x);
    const mids = outfield.filter((i) => i.tier >= 1.8 && i.tier < 3.8).toSorted((a, b) => a.x - b.x);
    const fwds = outfield.filter((i) => i.tier >= 3.8).toSorted((a, b) => a.x - b.x);

    const rawRows = [[gk.player]];
    if (defs.length) rawRows.push(defs.map((i) => i.player));
    if (mids.length >= 5) {
      const dm = mids.filter((i) => i.tier < 2.8);
      const am = mids.filter((i) => i.tier >= 2.8);
      if (dm.length > 0 && am.length > 0) {
        rawRows.push(dm.map((i) => i.player), am.map((i) => i.player));
      } else {
        const half = Math.ceil(mids.length / 2);
        rawRows.push(mids.slice(0, half).map((i) => i.player), mids.slice(half).map((i) => i.player));
      }
    } else if (mids.length) {
      rawRows.push(mids.map((i) => i.player));
    }
    if (fwds.length) rawRows.push(fwds.map((i) => i.player));
    return rawRows.filter((r) => r.length > 0);
  }

  function createPitchMarkingsSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'pitch-markings');
    svg.setAttribute('viewBox', '0 0 400 620');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const stroke = 'rgba(255, 255, 255, 0.42)';
    const add = (tag, attrs) => {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      svg.appendChild(node);
    };

    // Contorno exterior
    add('rect', { x: 14, y: 14, width: 372, height: 592, fill: 'none', stroke, 'stroke-width': 2 });
    // Línea central y círculo central
    add('line', { x1: 14, y1: 310, x2: 386, y2: 310, stroke, 'stroke-width': 2 });
    add('circle', { cx: 200, cy: 310, r: 48, fill: 'none', stroke, 'stroke-width': 2 });
    add('circle', { cx: 200, cy: 310, r: 3.5, fill: stroke });
    // Área superior (Local)
    add('rect', { x: 96, y: 14, width: 208, height: 84, fill: 'none', stroke, 'stroke-width': 2 });
    add('rect', { x: 148, y: 14, width: 104, height: 32, fill: 'none', stroke, 'stroke-width': 2 });
    add('circle', { cx: 200, cy: 70, r: 2.5, fill: stroke });
    add('path', { d: 'M 156 98 A 48 48 0 0 0 244 98', fill: 'none', stroke, 'stroke-width': 2 });
    // Área inferior (Visitante)
    add('rect', { x: 96, y: 522, width: 208, height: 84, fill: 'none', stroke, 'stroke-width': 2 });
    add('rect', { x: 148, y: 574, width: 104, height: 32, fill: 'none', stroke, 'stroke-width': 2 });
    add('circle', { cx: 200, cy: 550, r: 2.5, fill: stroke });
    add('path', { d: 'M 156 522 A 48 48 0 0 1 244 522', fill: 'none', stroke, 'stroke-width': 2 });
    // Arcos de esquina
    add('path', { d: 'M 14 26 A 12 12 0 0 0 26 14', fill: 'none', stroke, 'stroke-width': 1.8 });
    add('path', { d: 'M 374 14 A 12 12 0 0 0 386 26', fill: 'none', stroke, 'stroke-width': 1.8 });
    add('path', { d: 'M 14 594 A 12 12 0 0 1 26 606', fill: 'none', stroke, 'stroke-width': 1.8 });
    add('path', { d: 'M 374 606 A 12 12 0 0 1 386 594', fill: 'none', stroke, 'stroke-width': 1.8 });

    return svg;
  }

  function createRatingPill(rating, isMvp = false, extraClass = '') {
    if (rating === null || rating === undefined) return null;
    const tier =
      rating >= 8.0 ? 'is-elite' : rating >= 7.0 ? 'is-good' : rating >= 6.0 ? 'is-avg' : 'is-low';
    const text = isMvp ? `${rating.toFixed(1)} ★` : rating.toFixed(1);
    return el('span', {
      className: ['rating-pill', tier, isMvp ? 'is-mvp' : '', extraClass].filter(Boolean).join(' '),
      text,
      ariaLabel: isMvp
        ? `Puntuación ${rating.toFixed(1)}, figura del partido`
        : `Puntuación ${rating.toFixed(1)}`,
    });
  }

  function formatPitchName(player) {
    const raw = String(player?.shortName || player?.name || 'Jugador').trim();
    if (!raw) return 'Jugador';
    // Si viene con inicial tipo "K. Mbappé", "F. de Jong", "V. van Dijk" -> mostrar apellido limpio
    const initialStripped = raw.replace(/^[A-ZÁÉÍÓÚÑ]\.\s+/i, '').trim();
    if (initialStripped.length <= 13) return initialStripped;

    const parts = initialStripped.split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return initialStripped;

    const connectors = new Set(['de', 'del', 'da', 'do', 'dos', 'das', 'di', 'van', 'von', 'la', 'le', 'el', 'san', 'st', 'st.']);
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    if (prev && (connectors.has(prev.toLowerCase()) || /^jr\.?$/i.test(last))) {
      return `${prev} ${last}`;
    }
    return last;
  }

  function createPitchPlayerToken(player, kit, isGk, teamSide, isSelected) {
    const pips = [];
    if (player.goalMins?.length) {
      pips.push(
        el('span', {
          className: 'pitch-pip is-goal',
          text: player.goalMins.length > 1 ? String(player.goalMins.length) : '●',
          ariaLabel: `${player.goalMins.length} gol(es)`,
        }),
      );
    }
    if (player.assistMins?.length) {
      pips.push(
        el('span', {
          className: 'pitch-pip is-assist',
          text: player.assistMins.length > 1 ? `A${player.assistMins.length}` : 'A',
          ariaLabel: `${player.assistMins.length} asistencia(s)`,
        }),
      );
    }
    if (player.redCard) {
      pips.push(el('span', { className: 'pitch-pip is-red', ariaLabel: 'Tarjeta roja' }));
    } else if (player.yellowCard) {
      pips.push(el('span', { className: 'pitch-pip is-yellow', ariaLabel: 'Tarjeta amarilla' }));
    }
    if (player.subbedOut) {
      pips.push(el('span', { className: 'pitch-pip is-sub', text: '↓', ariaLabel: 'Sustituido' }));
    }

    const shirt = el(
      'span',
      {
        className: `pitch-shirt${isGk ? ' is-gk' : ''}`,
        style: {
          '--kit-bg': kit.bg,
          '--kit-ink': kit.ink,
          '--kit-border': isGk ? '#fbbf24' : kit.border,
        },
      },
      player.jersey,
      ...pips,
    );

    const compactLabel = formatPitchName(player);
    const ratingNode = createRatingPill(player.rating, player.isMvp, 'pitch-rating');

    return el(
      'button',
      {
        type: 'button',
        className: `pitch-player${isSelected ? ' is-selected' : ''}`,
        ariaPressed: isSelected ? 'true' : 'false',
        ariaLabel: `${player.name}, dorsal ${player.jersey}${player.rating !== null ? `, puntuación ${player.rating.toFixed(1)}` : ''}. Ver estadísticas del partido.`,
        dataset: {
          action: 'select-lineup-player',
          playerKey: `${teamSide}:${player.id || player.jersey}`,
        },
      },
      shirt,
      el('span', { className: 'pitch-name', text: compactLabel }),
      ratingNode,
    );
  }

  function createPlayerSpotlightCard(selectedPlayer, teamLineup, kit) {
    const isGk = selectedPlayer.position === 'POR';
    const roleLabel = selectedPlayer.starter ? 'Titular' : selectedPlayer.subbedIn ? 'Ingresó de cambio' : 'Suplente';
    const metaParts = [
      teamLineup.teamName,
      selectedPlayer.positionDisplay || selectedPlayer.position,
      roleLabel,
    ].filter(Boolean);

    const eventsNotes = [];
    if (selectedPlayer.goalMins?.length) eventsNotes.push(`Gol: ${selectedPlayer.goalMins.join(', ')}`);
    if (selectedPlayer.assistMins?.length) eventsNotes.push(`Asistencia: ${selectedPlayer.assistMins.join(', ')}`);
    if (selectedPlayer.yellowCard) eventsNotes.push('Tarjeta amarilla');
    if (selectedPlayer.redCard) eventsNotes.push('Tarjeta roja');
    if (selectedPlayer.subbedOut) {
      eventsNotes.push(
        selectedPlayer.subbedOutFor
          ? `Salió ${selectedPlayer.subMinute || ''} por ${selectedPlayer.subbedOutFor}`.trim()
          : `Sustituido ${selectedPlayer.subMinute || ''}`.trim(),
      );
    }
    if (selectedPlayer.subbedIn && selectedPlayer.subMinute) {
      eventsNotes.push(`Ingresó al ${selectedPlayer.subMinute}`);
    }

    const statsNodes = (selectedPlayer.matchStats || []).map((st) =>
      el(
        'div',
        { className: 'player-stat-box' },
        el('span', { className: 'player-stat-val', text: st.value }),
        el('span', { className: 'player-stat-lbl', text: st.label }),
      ),
    );

    const ratingBadge = createRatingPill(selectedPlayer.rating, selectedPlayer.isMvp);

    return el(
      'section',
      { className: 'player-spotlight', ariaLabel: `Estadísticas de ${selectedPlayer.name}` },
      el(
        'div',
        { className: 'player-spotlight-head' },
        el(
          'div',
          { className: 'player-spotlight-id' },
          el(
            'span',
            {
              className: `pitch-shirt${isGk ? ' is-gk' : ''}`,
              style: {
                '--kit-bg': kit.bg,
                '--kit-ink': kit.ink,
                '--kit-border': isGk ? '#fbbf24' : kit.border,
              },
            },
            selectedPlayer.jersey,
          ),
          el(
            'div',
            {},
            el('h4', { className: 'player-spotlight-name', text: selectedPlayer.name }),
            el('p', { className: 'player-spotlight-meta', text: metaParts.join(' · ') }),
          ),
        ),
        el(
          'div',
          { className: 'league-group-actions' },
          ratingBadge,
          selectedPlayer.id
            ? el('button', {
                type: 'button',
                className: 'text-link-btn',
                text: 'Ver ficha',
                dataset: {
                  action: 'open-player',
                  playerId: selectedPlayer.id,
                  playerName: selectedPlayer.name,
                  teamName: teamLineup.teamName || '',
                },
              })
            : null,
          el('button', {
            type: 'button',
            className: 'text-link-btn',
            text: 'Cerrar',
            dataset: { action: 'close-player-spotlight' },
          }),
        ),
      ),
      eventsNotes.length ? el('p', { className: 'player-spotlight-meta', text: eventsNotes.join(' · ') }) : null,
      statsNodes.length
        ? el('div', { className: 'player-stats-grid' }, ...statsNodes)
        : el('p', { className: 'sidebar-hint', text: 'Sin estadísticas individuales registradas en este encuentro.' }),
      selectedPlayer.rating !== null
        ? el('p', {
            className: 'rating-footnote',
            text: selectedPlayer.isMvp
              ? '★ Mayor puntuación del partido · Calculada según estadísticas oficiales del encuentro.'
              : 'Puntuación calculada según goles, asistencias, remates, atajadas, disciplina y resultado.',
          })
        : null,
    );
  }

  function createSimulatedPitch(lineups, selectedPlayerKey, kits) {
    const homeLineup = lineups.find((l) => l.side === 'home') || lineups[0];
    const awayLineup = lineups.find((l) => l.side === 'away') || lineups[1];

    const buildTeamBar = (lineup, kit, isBottom) =>
      el(
        'div',
        { className: `pitch-team-bar${isBottom ? ' is-bottom' : ''}` },
        el(
          'span',
          { className: 'pitch-team-id' },
          el('span', {
            className: 'kit-dot',
            style: { '--kit-bg': kit.bg, '--kit-border': kit.border },
            'aria-hidden': 'true',
          }),
          createCrest({ logo: lineup.teamLogo, name: lineup.teamName }, 22),
          el('span', { text: lineup.teamName }),
        ),
        lineup.formation ? el('span', { className: 'lineup-formation', text: lineup.formation }) : null,
      );

    const homeRows = buildFormationRows(homeLineup);
    const awayRows = buildFormationRows(awayLineup).toReversed();

    const buildRowEl = (row, side, kit, isGkRow) =>
      el(
        'div',
        {
          className: `pitch-row${row.length >= 4 ? ' is-grid-row' : ''}${row.length >= 5 ? ' is-dense-row' : ''}`,
          style: row.length >= 4 ? { '--row-cols': String(row.length) } : undefined,
        },
        ...row.map((p) =>
          createPitchPlayerToken(
            p,
            kit,
            isGkRow,
            side,
            selectedPlayerKey === `${side}:${p.id || p.jersey}`,
          ),
        ),
      );

    const homeHalf = el(
      'div',
      { className: 'pitch-half is-home', ariaLabel: `Alineación de ${homeLineup.teamName}` },
      ...homeRows.map((row, rIdx) => buildRowEl(row, homeLineup.side, kits.home, rIdx === 0)),
    );

    const awayHalf = el(
      'div',
      { className: 'pitch-half is-away', ariaLabel: `Alineación de ${awayLineup.teamName}` },
      ...awayRows.map((row, rIdx) => buildRowEl(row, awayLineup.side, kits.away, rIdx === awayRows.length - 1)),
    );

    const field = el('div', { className: 'pitch-field' }, createPitchMarkingsSvg(), homeHalf, awayHalf);

    return el(
      'div',
      { className: 'pitch-wrapper' },
      homeLineup ? buildTeamBar(homeLineup, kits.home, false) : null,
      field,
      awayLineup ? buildTeamBar(awayLineup, kits.away, true) : null,
    );
  }

  function createMatchDialogBody(match, summaryState, followedSet, options = {}) {
    const {
      activeTab = 'summary',
      lineupMode = 'pitch',
      selectedPlayerKey = null,
      commentaryFilter = 'all',
    } = options;
    const frag = document.createDocumentFragment();
    const sport = match.sport || 'soccer';
    const sportMeta = App.config.getSportMeta(sport);

    // === Caso 1: Sesión de Fórmula 1 (clasificación completa de pilotos) ===
    if (match.kind === 'racing-session') {
      const grid = Array.isArray(match.grid) ? match.grid : [];
      const hero = el(
        'div',
        { className: 'scoreboard-hero is-racing-hero' },
        el(
          'div',
          { className: 'hero-score-block' },
          createStatusChip(match),
          el('p', { className: 'hero-racing-title', text: match.sessionLabel || match.home.name }),
          el('p', {
            className: 'hero-venue',
            text: [
              match.dateKeyLocal ? App.config.formatMediumDate(match.dateKeyLocal) : '',
              match.dateIso ? App.config.formatKickoffTime(match.dateIso) : '',
            ].filter(Boolean).join(' · '),
          }),
          match.venue ? el('p', { className: 'hero-venue', text: match.venue }) : null,
        ),
      );
      frag.appendChild(hero);

      if (grid.length > 0) {
        const rows = grid.map((d) => {
          const rankClass = d.pos <= 3 ? `leader-rank is-top-${d.pos}` : 'leader-rank';
          return el(
            'li',
            { className: `f1-grid-row${d.pos <= 3 ? ' is-podium' : ''}` },
            el('span', { className: rankClass, text: String(d.pos) }),
            d.flagUrl
              ? el('img', {
                  className: 'player-flag-mini',
                  src: d.flagUrl,
                  alt: '',
                  width: 18,
                  height: 13,
                  loading: 'lazy',
                  decoding: 'async',
                })
              : null,
            el('button', {
              type: 'button',
              className: 'leader-player-btn',
              text: d.name,
              dataset: {
                action: 'open-player',
                playerId: d.id,
                playerName: d.name,
                sport: 'racing',
                leagueSlug: 'f1',
                teamName: 'Fórmula 1',
              },
            }),
            el('span', { className: 'f1-driver-abbr', text: d.abbr || d.country || '' }),
          );
        });

        frag.appendChild(
          el(
            'section',
            { className: 'detail-block' },
            el('h3', {
              className: 'detail-heading',
              text: match.state === 'pre' ? `Parrilla prevista (${grid.length} pilotos)` : `Clasificación de la sesión (${grid.length} pilotos)`,
            }),
            el('ol', { className: 'f1-grid-list' }, ...rows),
          ),
        );
      } else {
        frag.appendChild(el('p', { className: 'sidebar-hint', text: 'Aún no hay clasificación registrada para esta sesión.' }));
      }
      return frag;
    }

    // === Caso 2: Tenis (ATP/WTA) y MMA (UFC) — duelo individual entre atletas ===
    if (match.isAthleteMatch) {
      const buildAthleteHero = (side) =>
        el(
          'div',
          { className: 'hero-team' },
          el(
            'button',
            {
              type: 'button',
              className: 'hero-team-trigger',
              dataset: {
                action: 'open-player',
                playerId: side.id,
                playerName: side.shortName || side.name,
                sport,
                leagueSlug: match.leagueSlug || sportMeta.defaultLeague,
                teamName: match.leagueName || sportMeta.name,
              },
            },
            createCrest(side, 52),
            el('span', { className: 'hero-team-name', text: side.name }),
          ),
          side.id
            ? el('button', {
                type: 'button',
                className: 'follow-pill-btn',
                text: 'Ver ficha',
                dataset: {
                  action: 'open-player',
                  playerId: side.id,
                  playerName: side.shortName || side.name,
                  sport,
                  leagueSlug: match.leagueSlug || sportMeta.defaultLeague,
                  teamName: match.leagueName || sportMeta.name,
                },
              })
            : null,
        );

      const centerScore =
        match.sport === 'tennis' && match.state !== 'pre'
          ? `${match.home.score || '0'}  /  ${match.away.score || '0'}`
          : match.sport === 'mma' && match.completed
            ? match.home.winner
              ? `Ganador: ${match.home.shortName}`
              : match.away.winner
                ? `Ganador: ${match.away.shortName}`
                : 'Final'
            : 'vs';

      frag.appendChild(
        el(
          'div',
          { className: 'scoreboard-hero' },
          buildAthleteHero(match.home),
          el(
            'div',
            { className: 'hero-score-block' },
            createStatusChip(match),
            el('p', { className: `hero-score${centerScore.length > 10 ? ' is-compact-score' : ''}`, text: centerScore }),
            match.roundName || match.weightClass
              ? el('p', { className: 'hero-venue', text: match.roundName || match.weightClass })
              : null,
            el('p', {
              className: 'hero-venue',
              text: [
                match.dateKeyLocal ? App.config.formatMediumDate(match.dateKeyLocal) : '',
                match.dateIso ? App.config.formatKickoffTime(match.dateIso) : '',
              ].filter(Boolean).join(' · '),
            }),
            match.venue ? el('p', { className: 'hero-venue', text: match.venue }) : null,
          ),
          buildAthleteHero(match.away),
        ),
      );

      frag.appendChild(
        el('p', {
          className: 'sidebar-hint',
          text: 'Toca cualquiera de los nombres arriba para abrir su ficha completa y estadísticas.',
        }),
      );
      return frag;
    }

    const homeFollowed = followedSet.has(String(match.home.id));
    const awayFollowed = followedSet.has(String(match.away.id));

    const buildHeroTeam = (side, isFollowed) =>
      el(
        'div',
        { className: 'hero-team' },
        el(
          'button',
          {
            type: 'button',
            className: 'hero-team-trigger',
            dataset: {
              action: 'open-team',
              sport,
              teamId: side.id,
              teamName: side.name,
              teamShort: side.shortName || side.name,
              teamAbbr: side.abbr || '',
              teamLogo: side.logo || '',
              leagueSlug: match.leagueSlug || 'all',
              leagueName: match.leagueName || sportMeta.name,
            },
          },
          createCrest(side, 52),
          el('span', { className: 'hero-team-name', text: side.name }),
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'follow-pill-btn',
            ariaPressed: isFollowed ? 'true' : 'false',
            dataset: {
              action: 'toggle-follow',
              sport,
              teamId: side.id,
              teamName: side.name,
              teamShort: side.shortName || side.name,
              teamAbbr: side.abbr || '',
              teamLogo: side.logo || '',
              leagueSlug: match.leagueSlug || 'all',
              leagueName: match.leagueName || sportMeta.name,
            },
          },
          createStarSvg(isFollowed),
          el('span', { text: isFollowed ? 'Siguiendo' : 'Seguir' }),
        ),
      );

    const scoreString =
      match.state === 'pre'
        ? 'vs'
        : `${match.home.score || '0'} – ${match.away.score || '0'}`;

    const venueParts = [
      summaryState?.data?.venueName || match.venue,
      summaryState?.data?.venueCity || match.city,
    ].filter(Boolean);

    const hero = el(
      'div',
      { className: 'scoreboard-hero' },
      buildHeroTeam(match.home, homeFollowed),
      el(
        'div',
        { className: 'hero-score-block' },
        createStatusChip(match),
        el('p', { className: 'hero-score', text: scoreString }),
        el('p', {
          className: 'hero-venue',
          text: `${App.config.formatMediumDate(match.dateKeyLocal)} · ${App.config.formatKickoffTime(match.dateIso)}`,
        }),
        venueParts.length
          ? el('p', { className: 'hero-venue', text: venueParts.join(', ') })
          : null,
      ),
      buildHeroTeam(match.away, awayFollowed),
    );
    frag.appendChild(hero);

    if (match.isDemo) {
      frag.appendChild(
        el('p', {
          className: 'sidebar-hint',
          text: 'Vista de demostración sin conexión. Al reconectarte verás alineaciones, incidencias y estadísticas reales.',
        }),
      );
      return frag;
    }

    if (summaryState?.loading) {
      frag.appendChild(
        el('p', { className: 'sidebar-hint', text: 'Cargando resumen, alineaciones y racha reciente…' }),
      );
      return frag;
    }

    if (summaryState?.error) {
      frag.appendChild(
        el('p', { className: 'sidebar-hint', text: 'No hay datos detallados disponibles para este partido.' }),
      );
      return frag;
    }

    const summary = summaryState?.data || {};
    const isTeamBoxscore = summary.sportKind === 'team-boxscore';
    const tabs = [
      { id: 'summary', label: 'Resumen' },
      { id: 'lineups', label: isTeamBoxscore ? 'Jugadores' : 'Alineaciones' },
      { id: 'commentary', label: isTeamBoxscore ? 'Jugadas' : 'Relato' },
      { id: 'form', label: 'Últimos 5' },
    ];

    const tablist = el(
      'div',
      {
        className: 'dialog-tablist',
        role: 'tablist',
        ariaLabel: 'Secciones del partido',
      },
      ...tabs.map((t) =>
        el('button', {
          type: 'button',
          role: 'tab',
          id: `match-tab-${t.id}`,
          className: 'dialog-tab',
          ariaSelected: activeTab === t.id ? 'true' : 'false',
          tabIndex: activeTab === t.id ? 0 : -1,
          text: t.label,
          dataset: { action: 'select-match-tab', matchTab: t.id },
        }),
      ),
    );
    frag.appendChild(tablist);

    const panelContent = el('div', { className: 'dialog-tabpanel-inner' });

    if (activeTab === 'summary') {
      if (summary.linescores?.headers?.length) {
        const ls = summary.linescores;
        const lsTable = el(
          'div',
          { className: 'table-wrapper' },
          el(
            'table',
            { className: 'linescore-table' },
            el(
              'thead',
              {},
              el(
                'tr',
                {},
                el('th', { scope: 'col', text: 'Equipo' }),
                ...ls.headers.map((h) => el('th', { scope: 'col', text: h })),
                el('th', { scope: 'col', className: 'col-pts', text: 'TOT' }),
              ),
            ),
            el(
              'tbody',
              {},
              el(
                'tr',
                {},
                el('th', { scope: 'row', text: ls.homeName }),
                ...ls.headers.map((_, i) => el('td', { text: ls.homeValues[i] ?? '–' })),
                el('td', { className: 'col-pts', text: ls.homeTotal }),
              ),
              el(
                'tr',
                {},
                el('th', { scope: 'row', text: ls.awayName }),
                ...ls.headers.map((_, i) => el('td', { text: ls.awayValues[i] ?? '–' })),
                el('td', { className: 'col-pts', text: ls.awayTotal }),
              ),
            ),
          ),
        );
        panelContent.appendChild(
          el(
            'section',
            { className: 'detail-block' },
            el('h3', { className: 'detail-heading', text: 'Marcador por parciales' }),
            lsTable,
          ),
        );
      }

      if (summary.events?.length) {
        const iconTextMap = { goal: '●', yellow: '', red: '' };
        const iconClassMap = { goal: 'is-goal', yellow: 'is-yellow', red: 'is-red' };

        const timeline = el(
          'ul',
          { className: 'timeline-list' },
          ...summary.events.map((ev) =>
            el(
              'li',
              { className: 'timeline-item' },
              el('span', { className: 'timeline-minute', text: ev.minute || '—' }),
              el('span', {
                className: `timeline-icon ${iconClassMap[ev.kind] || ''}`,
                text: iconTextMap[ev.kind] ?? '·',
                ariaLabel: ev.label,
              }),
              el(
                'span',
                {},
                el('strong', { text: ev.player || ev.label }),
                ev.player ? el('span', { className: 'timeline-team-tag', text: `· ${ev.label}` }) : null,
                ev.assister ? el('span', { className: 'timeline-team-tag', text: `(asist. ${ev.assister})` }) : null,
                ev.teamAbbr ? el('span', { className: 'timeline-team-tag', text: `[${ev.teamAbbr}]` }) : null,
              ),
            ),
          ),
        );

        panelContent.appendChild(
          el(
            'section',
            { className: 'detail-block' },
            el('h3', { className: 'detail-heading', text: 'Incidencias del partido' }),
            timeline,
          ),
        );
      } else if (match.state !== 'pre' && !isTeamBoxscore) {
        panelContent.appendChild(
          el(
            'section',
            { className: 'detail-block' },
            el('h3', { className: 'detail-heading', text: 'Incidencias del partido' }),
            el('p', { className: 'sidebar-hint', text: 'Sin goles ni tarjetas registradas en el acta pública.' }),
          ),
        );
      }

      if (summary.stats?.length) {
        const statsList = el(
          'div',
          { className: 'stats-list' },
          ...summary.stats.map((st) =>
            el(
              'div',
              { className: 'stat-row' },
              el(
                'div',
                { className: 'stat-numbers' },
                el('span', { className: 'stat-home', text: st.homeDisplay }),
                el('span', { className: 'stat-label', text: st.label }),
                el('span', { className: 'stat-away', text: st.awayDisplay }),
              ),
              el(
                'div',
                { className: 'stat-bar-track', 'aria-hidden': 'true' },
                el(
                  'div',
                  { className: 'stat-bar-left' },
                  el('div', { className: 'stat-bar-fill', style: { width: `${st.homePct}%` } }),
                ),
                el(
                  'div',
                  { className: 'stat-bar-right' },
                  el('div', { className: 'stat-bar-fill', style: { width: `${st.awayPct}%` } }),
                ),
              ),
            ),
          ),
        );

        panelContent.appendChild(
          el(
            'section',
            { className: 'detail-block' },
            el('h3', { className: 'detail-heading', text: 'Estadísticas' }),
            statsList,
          ),
        );
      } else if (match.state === 'pre') {
        panelContent.appendChild(
          el('p', {
            className: 'sidebar-hint',
            text: 'Las incidencias y estadísticas aparecerán cuando inicie el encuentro. Mientras tanto puedes revisar la pestaña "Últimos 5" o "Alineaciones".',
          }),
        );
      }
    } else if (activeTab === 'lineups') {
      if (isTeamBoxscore) {
        const boxBlocks = Array.isArray(summary.boxscorePlayers) ? summary.boxscorePlayers : [];
        if (boxBlocks.length === 0) {
          panelContent.appendChild(
            el('p', {
              className: 'sidebar-hint',
              text:
                match.state === 'pre'
                  ? 'Las estadísticas individuales de jugadores aparecerán al iniciar el encuentro.'
                  : 'No hay estadísticas individuales disponibles para este encuentro.',
            }),
          );
        } else {
          for (const block of boxBlocks) {
            const thead = el(
              'thead',
              {},
              el(
                'tr',
                {},
                el('th', { scope: 'col', text: 'Jugador' }),
                ...block.labels.map((lbl) => el('th', { scope: 'col', text: lbl })),
              ),
            );
            const tbody = el(
              'tbody',
              {},
              ...block.athletes.map((ath) =>
                el(
                  'tr',
                  {},
                  el(
                    'th',
                    { scope: 'row' },
                    el(
                      'button',
                      {
                        type: 'button',
                        className: 'boxscore-player-btn',
                        dataset: {
                          action: 'open-player',
                          playerId: ath.id,
                          playerName: ath.name,
                          sport: block.sport || sport,
                          leagueSlug: block.leagueSlug || match.leagueSlug,
                          teamName: block.teamName,
                        },
                      },
                      el('span', { className: 'boxscore-player-name', text: ath.shortName || ath.name }),
                      ath.position ? el('span', { className: 'boxscore-player-pos', text: ath.position }) : null,
                    ),
                  ),
                  ...block.labels.map((_, idx) => el('td', { text: ath.stats[idx] ?? '–' })),
                ),
              ),
            );
            panelContent.appendChild(
              el(
                'article',
                { className: 'standings-card boxscore-card' },
                el(
                  'header',
                  { className: 'standings-card-head' },
                  el(
                    'span',
                    { className: 'lineup-team-title' },
                    createCrest({ logo: block.teamLogo, name: block.teamName }, 22),
                    el('span', { text: block.teamName }),
                  ),
                ),
                el(
                  'div',
                  { className: 'table-wrapper' },
                  el('table', { className: 'standings-table boxscore-table' }, thead, tbody),
                ),
              ),
            );
          }
        }
      } else {
        const lineups = Array.isArray(summary.lineups) ? summary.lineups : [];
      const hasAnyPlayers = lineups.some((l) => l.starters.length > 0 || l.subs.length > 0);

      if (!hasAnyPlayers) {
        panelContent.appendChild(
          el('p', {
            className: 'sidebar-hint',
            text:
              match.state === 'pre'
                ? 'Las alineaciones oficiales suelen publicarse aproximadamente una hora antes del pitazo inicial.'
                : 'No hay alineaciones registradas para este encuentro.',
          }),
        );
      } else {
        const homeLineup = lineups.find((l) => l.side === 'home') || lineups[0];
        const awayLineup = lineups.find((l) => l.side === 'away') || lineups[1];
        const kits = resolvePitchKits(homeLineup, awayLineup);

        // Buscar jugador seleccionado si el usuario tocó una camiseta o fila
        let spotlightNode = null;
        if (selectedPlayerKey) {
          for (const teamLineup of lineups) {
            const allP = [...teamLineup.starters, ...teamLineup.subs];
            const found = allP.find((p) => `${teamLineup.side}:${p.id || p.jersey}` === selectedPlayerKey);
            if (found) {
              const kit = teamLineup.side === 'away' ? kits.away : kits.home;
              spotlightNode = createPlayerSpotlightCard(found, teamLineup, kit);
              break;
            }
          }
        }

        const renderPlayerRow = (p, teamSide) => {
          const pKey = `${teamSide}:${p.id || p.jersey}`;
          const isSel = selectedPlayerKey === pKey;
          const badges = [];
          if (p.goalMins.length) {
            badges.push(
              el('span', {
                className: 'player-badge-goal',
                text: `● ${p.goalMins.join(', ')}`,
                ariaLabel: `Gol al ${p.goalMins.join(', ')}`,
              }),
            );
          }
          if (p.assistMins?.length) {
            badges.push(
              el('span', {
                className: 'player-badge-assist',
                text: `A ${p.assistMins.join(', ')}`,
                ariaLabel: `Asistencia al ${p.assistMins.join(', ')}`,
              }),
            );
          }
          if (p.yellowCard) {
            badges.push(el('span', { className: 'player-badge-yellow', ariaLabel: 'Tarjeta amarilla' }));
          }
          if (p.redCard) {
            badges.push(el('span', { className: 'player-badge-red', ariaLabel: 'Tarjeta roja' }));
          }
          if (p.subbedOut) {
            badges.push(
              el('span', {
                className: 'player-badge-sub',
                text: p.subMinute ? `↓ ${p.subMinute}` : '↓',
                ariaLabel: 'Sustituido',
              }),
            );
          }
          if (p.subbedIn) {
            badges.push(
              el('span', {
                className: 'player-badge-sub',
                text: p.subMinute ? `↑ ${p.subMinute}` : '↑',
                ariaLabel: 'Ingresó de cambio',
              }),
            );
          }
          if (p.rating !== null) {
            badges.push(createRatingPill(p.rating, p.isMvp));
          }

          return el(
            'li',
            { className: 'lineup-player' },
            el(
              'button',
              {
                type: 'button',
                className: `lineup-player-btn${isSel ? ' is-selected' : ''}`,
                ariaPressed: isSel ? 'true' : 'false',
                dataset: { action: 'select-lineup-player', playerKey: pKey },
              },
              el('span', { className: 'player-jersey', text: p.jersey }),
              el(
                'span',
                { className: 'player-main' },
                el('span', { className: 'player-name', text: p.name }),
                p.position && p.starter ? el('span', { className: 'player-pos', text: p.position }) : null,
              ),
              el('span', { className: 'player-badges' }, ...badges),
            ),
          );
        };

        const toolbar = el(
          'div',
          { className: 'lineup-toolbar' },
          el('p', {
            className: 'pitch-legend',
            text: 'Toca un jugador para ver sus estadísticas.',
          }),
          el(
            'div',
            { className: 'lineup-view-toggle', role: 'group', ariaLabel: 'Modo de vista de alineaciones' },
            el('button', {
              type: 'button',
              className: 'lineup-view-btn',
              ariaPressed: lineupMode === 'pitch' ? 'true' : 'false',
              text: 'Campo',
              dataset: { action: 'set-lineup-mode', lineupMode: 'pitch' },
            }),
            el('button', {
              type: 'button',
              className: 'lineup-view-btn',
              ariaPressed: lineupMode === 'list' ? 'true' : 'false',
              text: 'Lista',
              dataset: { action: 'set-lineup-mode', lineupMode: 'list' },
            }),
          ),
        );
        panelContent.appendChild(toolbar);

        if (lineupMode === 'pitch' && lineups.length >= 2 && lineups.every((l) => l.starters.length > 0)) {
          panelContent.appendChild(createSimulatedPitch(lineups, selectedPlayerKey, kits));
          if (spotlightNode) panelContent.appendChild(spotlightNode);

          const hasSubs = lineups.some((l) => l.subs.length > 0);
          if (hasSubs) {
            const subCards = lineups.map((teamLineup) =>
              el(
                'article',
                { className: 'lineup-card' },
                el(
                  'header',
                  { className: 'lineup-head' },
                  el(
                    'span',
                    { className: 'lineup-team-title' },
                    createCrest({ logo: teamLineup.teamLogo, name: teamLineup.teamName }, 22),
                    el('span', { text: `Suplentes · ${teamLineup.teamName}` }),
                  ),
                ),
                teamLineup.subs.length
                  ? el(
                      'ul',
                      { className: 'lineup-list' },
                      ...teamLineup.subs.map((p) => renderPlayerRow(p, teamLineup.side)),
                    )
                  : el('p', { className: 'sidebar-hint', style: { padding: '0.75rem' }, text: 'Sin suplentes registrados.' }),
              ),
            );
            panelContent.appendChild(el('div', { className: 'lineups-grid' }, ...subCards));
          }
        } else {
          if (spotlightNode) panelContent.appendChild(spotlightNode);
          const cards = lineups.map((teamLineup) =>
            el(
              'article',
              { className: 'lineup-card' },
              el(
                'header',
                { className: 'lineup-head' },
                el(
                  'span',
                  { className: 'lineup-team-title' },
                  createCrest({ logo: teamLineup.teamLogo, name: teamLineup.teamName }, 22),
                  el('span', { text: teamLineup.teamName }),
                ),
                teamLineup.formation ? el('span', { className: 'lineup-formation', text: teamLineup.formation }) : null,
              ),
              teamLineup.starters.length
                ? el('p', { className: 'lineup-subhead', text: `Titulares (${teamLineup.starters.length})` })
                : null,
              teamLineup.starters.length
                ? el(
                    'ul',
                    { className: 'lineup-list' },
                    ...teamLineup.starters.map((p) => renderPlayerRow(p, teamLineup.side)),
                  )
                : null,
              teamLineup.subs.length
                ? el('p', { className: 'lineup-subhead', text: `Suplentes (${teamLineup.subs.length})` })
                : null,
              teamLineup.subs.length
                ? el(
                    'ul',
                    { className: 'lineup-list' },
                    ...teamLineup.subs.map((p) => renderPlayerRow(p, teamLineup.side)),
                  )
                : null,
            ),
          );

          panelContent.appendChild(el('div', { className: 'lineups-grid' }, ...cards));
        }
      }
      }
    } else if (activeTab === 'commentary') {
      const commentary = Array.isArray(summary.commentary) ? summary.commentary : [];
      if (commentary.length === 0) {
        panelContent.appendChild(
          el('p', {
            className: 'sidebar-hint',
            text:
              match.state === 'pre'
                ? 'El relato minuto a minuto comenzará cuando arranque el partido.'
                : 'No hay relato minuto a minuto disponible para este encuentro.',
          }),
        );
      } else {
        const items = commentaryFilter === 'key' ? commentary.filter((c) => c.isKey) : commentary;
        panelContent.appendChild(
          el(
            'div',
            { className: 'lineup-toolbar' },
            el('p', {
              className: 'pitch-legend',
              text: `${items.length} entradas · más reciente arriba`,
            }),
            el(
              'div',
              { className: 'lineup-view-toggle', role: 'group', ariaLabel: 'Filtrar relato' },
              el('button', {
                type: 'button',
                className: 'lineup-view-btn',
                ariaPressed: commentaryFilter === 'all' ? 'true' : 'false',
                text: 'Todo',
                dataset: { action: 'set-commentary-filter', filter: 'all' },
              }),
              el('button', {
                type: 'button',
                className: 'lineup-view-btn',
                ariaPressed: commentaryFilter === 'key' ? 'true' : 'false',
                text: 'Jugadas clave',
                dataset: { action: 'set-commentary-filter', filter: 'key' },
              }),
            ),
          ),
        );

        if (items.length === 0) {
          panelContent.appendChild(
            el('p', { className: 'sidebar-hint', text: 'Sin jugadas destacadas registradas todavía.' }),
          );
        } else {
          panelContent.appendChild(
            el(
              'ul',
              { className: 'commentary-list' },
              ...items.map((item) =>
                el(
                  'li',
                  { className: `commentary-item${item.kind !== 'info' ? ` is-${item.kind}` : ''}` },
                  el('span', { className: 'commentary-min', text: item.minute || '—' }),
                  el('span', { text: item.text }),
                ),
              ),
            ),
          );
        }
      }
    } else if (activeTab === 'form') {
      const lastFive = Array.isArray(summary.lastFive) ? summary.lastFive : [];
      const hasData = lastFive.some((b) => b.events.length > 0);
      const labelMap = { V: 'Victoria', E: 'Empate', D: 'Derrota' };
      const classMap = { V: 'is-win', E: 'is-draw', D: 'is-loss' };

      if (!hasData) {
        panelContent.appendChild(
          el('p', {
            className: 'sidebar-hint',
            text: 'No hay racha previa disponible en este partido. Puedes pulsar el escudo de cada equipo arriba para abrir su calendario completo.',
          }),
        );
      } else {
        const cards = lastFive.map((block) =>
          el(
            'article',
            { className: 'last-five-card' },
            el(
              'header',
              { className: 'last-five-head' },
              el(
                'span',
                { className: 'lineup-team-title' },
                createCrest({ logo: block.teamLogo, name: block.teamName }, 22),
                el('span', { text: block.teamName }),
              ),
              createFormBadges(block.events.map((e) => e.result)),
            ),
            el(
              'ul',
              {},
              ...block.events.map((ev) =>
                el(
                  'li',
                  { className: 'last-five-row' },
                  el('span', {
                    className: `form-badge ${classMap[ev.result] || 'is-draw'}`,
                    text: ev.result,
                    ariaLabel: labelMap[ev.result] || ev.result,
                  }),
                  el(
                    'span',
                    { className: 'last-five-opp' },
                    el('span', { className: 'schedule-side', text: ev.atVs }),
                    createCrest({ logo: ev.opponentLogo, name: ev.opponentName }, 18),
                    el('span', { className: 'last-five-opp-name', text: ev.opponentName }),
                  ),
                  el('span', { className: 'last-five-score', text: ev.score }),
                ),
              ),
            ),
          ),
        );

        panelContent.appendChild(el('div', { className: 'last-five-grid' }, ...cards));
      }
    }

    frag.appendChild(
      el(
        'div',
        {
          role: 'tabpanel',
          ariaLabelledby: `match-tab-${activeTab}`,
        },
        panelContent,
      ),
    );

    return frag;
  }

  function createScheduleList(matches, teamId, isPast) {
    const labelMap = { V: 'Victoria', E: 'Empate', D: 'Derrota' };
    const classMap = { V: 'is-win', E: 'is-draw', D: 'is-loss' };

    return el(
      'ul',
      { className: 'schedule-list' },
      ...matches.map((m) => {
        const isHome = String(m.home.id) === String(teamId);
        const opp = isHome ? m.away : m.home;
        const myScore = Number(isHome ? m.home.score : m.away.score);
        const oppScore = Number(isHome ? m.away.score : m.home.score);
        let outcome = null;
        if (isPast && !Number.isNaN(myScore) && !Number.isNaN(oppScore)) {
          outcome = myScore > oppScore ? 'V' : myScore < oppScore ? 'D' : 'E';
        }

        const rightNodes = [];
        if (isPast) {
          rightNodes.push(el('span', { text: `${m.home.score}–${m.away.score}` }));
          if (outcome) {
            rightNodes.push(
              el('span', {
                className: `form-badge ${classMap[outcome]}`,
                text: outcome,
                ariaLabel: labelMap[outcome],
              }),
            );
          }
        } else {
          rightNodes.push(el('span', { text: m.statusText }));
        }

        return el(
          'li',
          { className: 'schedule-item-li' },
          el(
            'button',
            {
              type: 'button',
              className: 'schedule-item schedule-item-btn',
              dataset: { action: 'open-match', matchId: m.id },
            },
            el('span', { className: 'schedule-date', text: App.config.formatShortDate(m.dateKeyLocal) }),
            el(
              'span',
              { className: 'schedule-matchup' },
              el('span', { className: 'schedule-side', text: isHome ? 'LOC' : 'VIS' }),
              createCrest(opp, 20),
              el('span', { className: 'schedule-opponent', text: opp.name }),
            ),
            el('span', { className: 'schedule-result' }, ...rightNodes),
          ),
        );
      }),
    );
  }

  function createTeamDialogBody(team, scheduleState, isFollowed) {
    const frag = document.createDocumentFragment();
    const resolvedTeam = scheduleState?.data?.team || team;

    const hero = el(
      'div',
      { className: 'team-hero' },
      el(
        'div',
        { className: 'team-hero-main' },
        createCrest(resolvedTeam, 56),
        el(
          'div',
          {},
          el('strong', { className: 'followed-team-name', text: resolvedTeam.name }),
          el('p', {
            className: 'team-hero-record',
            text: [resolvedTeam.leagueName, resolvedTeam.standingSummary, resolvedTeam.recordSummary]
              .filter(Boolean)
              .join(' · '),
          }),
          scheduleState?.data?.recentForm?.length
            ? el('div', { style: { 'margin-top': '0.5rem' } }, createFormBadges(scheduleState.data.recentForm))
            : null,
        ),
      ),
      el(
        'button',
        {
          type: 'button',
          className: isFollowed ? 'btn-secondary' : 'btn-primary',
          ariaPressed: isFollowed ? 'true' : 'false',
          dataset: {
            action: 'toggle-follow',
            sport: resolvedTeam.sport || team.sport || 'soccer',
            teamId: resolvedTeam.id,
            teamName: resolvedTeam.name,
            teamShort: resolvedTeam.shortName || resolvedTeam.name,
            teamAbbr: resolvedTeam.abbreviation || '',
            teamLogo: resolvedTeam.logo || '',
            leagueSlug: resolvedTeam.leagueSlug || team.leagueSlug || 'all',
            leagueName: resolvedTeam.leagueName || team.leagueName || 'Fútbol',
          },
        },
        createStarSvg(isFollowed),
        el('span', { text: isFollowed ? 'Siguiendo' : 'Seguir equipo' }),
      ),
    );
    frag.appendChild(hero);

    if (scheduleState?.loading) {
      frag.appendChild(el('p', { className: 'sidebar-hint', text: 'Cargando resultados pasados y próximos partidos…' }));
      return frag;
    }

    if (scheduleState?.error) {
      frag.appendChild(
        el('p', {
          className: 'sidebar-hint',
          text: 'No pudimos cargar el calendario de este club ahora mismo. Puedes seguirlo igualmente para destacar sus partidos.',
        }),
      );
      return frag;
    }

    const { upcomingMatches = [], pastMatches = [], liveMatches = [] } = scheduleState?.data || {};

    if (liveMatches.length) {
      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: 'Jugando ahora' }),
          createScheduleList(liveMatches, resolvedTeam.id, true),
        ),
      );
    }

    frag.appendChild(
      el(
        'section',
        { className: 'detail-block' },
        el('h3', { className: 'detail-heading', text: 'Resultados pasados' }),
        pastMatches.length
          ? createScheduleList(pastMatches.slice(0, 12), resolvedTeam.id, true)
          : el('p', { className: 'sidebar-hint', text: 'Sin resultados recientes registrados en esta temporada.' }),
      ),
    );

    frag.appendChild(
      el(
        'section',
        { className: 'detail-block' },
        el('h3', { className: 'detail-heading', text: 'Próximos partidos' }),
        upcomingMatches.length
          ? createScheduleList(upcomingMatches.slice(0, 8), resolvedTeam.id, false)
          : el('p', { className: 'sidebar-hint', text: 'No hay próximos encuentros programados todavía.' }),
      ),
    );

    return frag;
  }

  function createEmptyState({ title, description, buttons = [] }) {
    const actionsEl = buttons.length
      ? el(
          'div',
          { className: 'state-actions' },
          ...buttons.map((b) =>
            el('button', {
              type: 'button',
              className: b.primary ? 'btn-primary' : 'btn-secondary',
              text: b.label,
              dataset: b.dataset || {},
            }),
          ),
        )
      : null;

    return el(
      'div',
      { className: 'empty-state' },
      el('h2', { text: title }),
      el('p', { text: description }),
      actionsEl,
    );
  }

  function createNoticeBanner(text, buttonLabel, buttonAction) {
    return el(
      'div',
      { className: 'notice-banner' },
      el('span', { text }),
      buttonLabel
        ? el('button', {
            type: 'button',
            className: 'text-link-btn',
            text: buttonLabel,
            dataset: { action: buttonAction },
          })
        : null,
    );
  }

  function createCalendarEventsCard(leagueName, seasonName, calendarEvents = []) {
    const rows = calendarEvents.map((ev) =>
      el(
        'li',
        { className: `calendar-event-row${ev.isUpcoming ? '' : ' is-past'}` },
        el('span', { className: 'calendar-event-title', text: ev.label }),
        ev.rangeText ? el('span', { className: 'calendar-event-date', text: ev.rangeText }) : null,
      ),
    );
    return el(
      'article',
      { className: 'standings-card' },
      el(
        'header',
        { className: 'standings-card-head' },
        el('h2', { className: 'league-group-title', text: `Calendario · ${leagueName}` }),
        seasonName ? el('span', { className: 'league-group-count', text: seasonName }) : null,
      ),
      rows.length > 0
        ? el('ul', { className: 'calendar-event-list' }, ...rows)
        : el('p', { className: 'sidebar-hint', style: { padding: '0.85rem' }, text: 'Sin eventos próximos publicados.' }),
    );
  }

  function createStandingsView(standingsData, followedSet, isFavoriteLeague = false) {
    const frag = document.createDocumentFragment();
    const sport = standingsData?.sport || 'soccer';

    // === Tenis: Ranking oficial ATP / WTA ===
    if (standingsData?.kind === 'rankings') {
      const ranks = standingsData.ranks || [];
      const rows = ranks.map((r) => {
        const rankClass = r.rank <= 3 ? `leader-rank is-top-${r.rank}` : 'leader-rank';
        return el(
          'li',
          { className: 'leader-row' },
          el('span', { className: rankClass, text: String(r.rank) }),
          el(
            'div',
            { className: 'leader-main' },
            el(
              'button',
              {
                type: 'button',
                className: 'leader-player-btn',
                dataset: {
                  action: 'open-player',
                  playerId: r.id,
                  playerName: r.name,
                  sport: 'tennis',
                  leagueSlug: standingsData.leagueSlug,
                  teamName: standingsData.leagueName,
                },
              },
              r.name,
            ),
            r.country || r.flagUrl
              ? el(
                  'span',
                  { className: 'player-card-meta' },
                  r.flagUrl
                    ? el('img', {
                        className: 'player-flag-mini',
                        src: r.flagUrl,
                        alt: '',
                        width: 16,
                        height: 12,
                        loading: 'lazy',
                        decoding: 'async',
                      })
                    : null,
                  r.country ? el('span', { text: r.country }) : null,
                )
              : null,
          ),
          el(
            'div',
            { className: 'leader-metrics' },
            el(
              'span',
              { className: 'leader-stat-badge' },
              el('strong', { className: 'leader-stat-num', text: r.points }),
              el('span', { className: 'leader-stat-unit', text: 'pts' }),
            ),
          ),
        );
      });

      frag.appendChild(
        el(
          'article',
          { className: 'standings-card' },
          el(
            'header',
            { className: 'standings-card-head' },
            el('h2', { className: 'league-group-title', text: standingsData.seasonName || `Ranking ${standingsData.leagueName}` }),
            el('span', { className: 'league-group-count', text: `Top ${ranks.length}` }),
          ),
          el('ol', { className: 'leaders-list' }, ...rows),
        ),
      );
      return frag;
    }

    // === Fórmula 1: Pilotos + Constructores ===
    if (standingsData?.kind === 'racing-standings') {
      const drivers = standingsData.drivers || [];
      const constructors = standingsData.constructors || [];

      if (drivers.length > 0) {
        const driverRows = drivers.map((d) => {
          const rankClass = d.rank <= 3 ? `leader-rank is-top-${d.rank}` : 'leader-rank';
          const sub = [
            d.wins && d.wins !== '0' ? `${d.wins} vict.` : '',
            d.poles && d.poles !== '0' ? `${d.poles} poles` : '',
          ].filter(Boolean).join(' · ');
          return el(
            'li',
            { className: 'leader-row' },
            el('span', { className: rankClass, text: String(d.rank) }),
            el(
              'div',
              { className: 'leader-main' },
              el('button', {
                type: 'button',
                className: 'leader-player-btn',
                text: d.name,
                dataset: {
                  action: 'open-player',
                  playerId: d.id,
                  playerName: d.name,
                  sport: 'racing',
                  leagueSlug: 'f1',
                  teamName: 'Fórmula 1',
                },
              }),
              d.flagUrl || d.country
                ? el(
                    'span',
                    { className: 'player-card-meta' },
                    d.flagUrl
                      ? el('img', {
                          className: 'player-flag-mini',
                          src: d.flagUrl,
                          alt: '',
                          width: 16,
                          height: 12,
                          loading: 'lazy',
                          decoding: 'async',
                        })
                      : null,
                    d.abbr || d.country ? el('span', { text: d.abbr || d.country }) : null,
                  )
                : null,
            ),
            el(
              'div',
              { className: 'leader-metrics' },
              el(
                'span',
                { className: 'leader-stat-badge' },
                el('strong', { className: 'leader-stat-num', text: d.points }),
                el('span', { className: 'leader-stat-unit', text: 'pts' }),
              ),
              sub ? el('span', { className: 'leader-stat-sub', text: sub }) : null,
            ),
          );
        });

        frag.appendChild(
          el(
            'article',
            { className: 'standings-card' },
            el(
              'header',
              { className: 'standings-card-head' },
              el('h2', { className: 'league-group-title', text: 'Campeonato de Pilotos' }),
              standingsData.seasonName ? el('span', { className: 'league-group-count', text: standingsData.seasonName }) : null,
            ),
            el('ol', { className: 'leaders-list' }, ...driverRows),
          ),
        );
      }

      if (constructors.length > 0) {
        const teamRows = constructors.map((c) => {
          const rankClass = c.rank <= 3 ? `leader-rank is-top-${c.rank}` : 'leader-rank';
          return el(
            'li',
            { className: 'leader-row' },
            el('span', { className: rankClass, text: String(c.rank) }),
            el(
              'div',
              { className: 'leader-main' },
              el(
                'span',
                { className: 'f1-constructor-name' },
                c.color
                  ? el('span', {
                      className: 'f1-constructor-swatch',
                      style: { 'background-color': c.color },
                      'aria-hidden': 'true',
                    })
                  : null,
                el('span', { text: c.name }),
              ),
            ),
            el(
              'div',
              { className: 'leader-metrics' },
              el(
                'span',
                { className: 'leader-stat-badge' },
                el('strong', { className: 'leader-stat-num', text: c.points }),
                el('span', { className: 'leader-stat-unit', text: 'pts' }),
              ),
              c.wins && c.wins !== '0' ? el('span', { className: 'leader-stat-sub', text: `${c.wins} vict.` }) : null,
            ),
          );
        });

        frag.appendChild(
          el(
            'article',
            { className: 'standings-card' },
            el(
              'header',
              { className: 'standings-card-head' },
              el('h2', { className: 'league-group-title', text: 'Campeonato de Constructores' }),
              standingsData.seasonName ? el('span', { className: 'league-group-count', text: standingsData.seasonName }) : null,
            ),
            el('ol', { className: 'leaders-list' }, ...teamRows),
          ),
        );
      }
      return frag;
    }

    // === Calendario (UFC) ===
    if (standingsData?.kind === 'calendar') {
      frag.appendChild(
        createCalendarEventsCard(standingsData.leagueName, standingsData.seasonName, standingsData.calendarEvents),
      );
      return frag;
    }

    // === Tabla genérica de deportes de equipo (NBA, WNBA, MLB, NFL, NHL) ===
    if (standingsData?.kind === 'generic-table') {
      const groups = standingsData.groups || [];
      groups.forEach((group, groupIdx) => {
        const capId = `standings-caption-${standingsData.leagueSlug.replaceAll('.', '-')}-${groupIdx}`;
        const cols = group.columns || [];

        const thead = el(
          'thead',
          {},
          el(
            'tr',
            {},
            el('th', { scope: 'col', text: 'Equipo' }),
            ...cols.map((c) => el('th', { scope: 'col', text: c.label })),
          ),
        );

        const tbody = el(
          'tbody',
          {},
          ...group.rows.map((row) => {
            const isFollowed = followedSet.has(String(row.team.id));
            return el(
              'tr',
              { className: isFollowed ? 'is-followed-row' : '' },
              el(
                'th',
                { scope: 'row' },
                el(
                  'div',
                  { className: 'standings-club-cell' },
                  el('span', {
                    className: 'rank-pill',
                    text: String(row.rank),
                    style: row.zoneColor ? { '--zone-color': row.zoneColor } : undefined,
                  }),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'standings-team-btn',
                      dataset: {
                        action: 'open-team',
                        sport,
                        teamId: row.team.id,
                        teamName: row.team.name,
                        teamShort: row.team.shortName || row.team.name,
                        teamAbbr: row.team.abbreviation || '',
                        teamLogo: row.team.logo || '',
                        leagueSlug: row.team.leagueSlug || standingsData.leagueSlug,
                        leagueName: row.team.leagueName || standingsData.leagueName,
                      },
                    },
                    createCrest(row.team, 22),
                    el('span', { className: 'standings-team-name', text: row.team.name }),
                  ),
                ),
              ),
              ...cols.map((c) =>
                el('td', {
                  className: c.highlight ? 'col-pts' : undefined,
                  text: row.values?.[c.key] ?? '—',
                }),
              ),
            );
          }),
        );

        frag.appendChild(
          el(
            'article',
            { className: 'standings-card' },
            el(
              'header',
              { className: 'standings-card-head' },
              el('h2', { className: 'league-group-title', text: group.name }),
              standingsData.seasonName
                ? el('span', { className: 'league-group-count', text: standingsData.seasonName })
                : null,
            ),
            el(
              'div',
              { className: 'table-wrapper', tabIndex: 0, role: 'region', ariaLabelledby: capId },
              el(
                'table',
                { className: 'standings-table' },
                el('caption', { id: capId, className: 'visually-hidden', text: `Posiciones ${group.name}` }),
                thead,
                tbody,
              ),
            ),
          ),
        );
      });
      return frag;
    }

    const groups = standingsData?.groups || [];
    const canStar = Boolean(sport === 'soccer' && standingsData?.leagueSlug && App.config.LEAGUE_MAP.has(standingsData.leagueSlug));

    groups.forEach((group, groupIdx) => {
      const capId = `standings-caption-${standingsData.leagueSlug.replaceAll('.', '-')}-${groupIdx}`;

      const thead = el(
        'thead',
        {},
        el(
          'tr',
          {},
          el('th', { scope: 'col', text: 'Club' }),
          el('th', { scope: 'col', text: 'PJ' }),
          el('th', { scope: 'col', text: 'G' }),
          el('th', { scope: 'col', text: 'E' }),
          el('th', { scope: 'col', text: 'P' }),
          el('th', { scope: 'col', text: 'GF' }),
          el('th', { scope: 'col', text: 'GC' }),
          el('th', { scope: 'col', text: 'DG' }),
          el('th', { scope: 'col', text: 'Pts' }),
        ),
      );

      const tbody = el(
        'tbody',
        {},
        ...group.rows.map((row) => {
          const isFollowed = followedSet.has(String(row.team.id));
          return el(
            'tr',
            { className: isFollowed ? 'is-followed-row' : '' },
            el(
              'th',
              { scope: 'row' },
              el(
                'div',
                { className: 'standings-club-cell' },
                el('span', {
                  className: 'rank-pill',
                  text: String(row.rank),
                  style: row.zoneColor ? { '--zone-color': row.zoneColor } : undefined,
                }),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'standings-team-btn',
                    dataset: {
                      action: 'open-team',
                      teamId: row.team.id,
                      teamName: row.team.name,
                      teamShort: row.team.shortName || row.team.name,
                      teamAbbr: row.team.abbreviation || '',
                      teamLogo: row.team.logo || '',
                      leagueSlug: row.team.leagueSlug || standingsData.leagueSlug,
                      leagueName: row.team.leagueName || standingsData.leagueName,
                    },
                  },
                  createCrest(row.team, 22),
                  el('span', { className: 'standings-team-name', text: row.team.name }),
                ),
              ),
            ),
            el('td', { text: row.played }),
            el('td', { text: row.wins }),
            el('td', { text: row.draws }),
            el('td', { text: row.losses }),
            el('td', { text: row.gf }),
            el('td', { text: row.ga }),
            el('td', { text: row.gd }),
            el('td', { className: 'col-pts', text: row.points }),
          );
        }),
      );

      const tableWrap = el(
        'div',
        {
          className: 'table-wrapper',
          tabIndex: 0,
          role: 'region',
          ariaLabelledby: capId,
        },
        el(
          'table',
          { className: 'standings-table' },
          el('caption', { id: capId, className: 'visually-hidden', text: `Tabla de posiciones ${group.name}` }),
          thead,
          tbody,
        ),
      );

      const legend = group.zones.length
        ? el(
            'div',
            { className: 'standings-legend' },
            ...group.zones.map((z) =>
              el(
                'span',
                { className: 'legend-item' },
                el('span', { className: 'legend-swatch', style: { '--zone-color': z.color }, 'aria-hidden': 'true' }),
                el('span', { text: z.description }),
              ),
            ),
          )
        : null;

      frag.appendChild(
        el(
          'article',
          { className: 'standings-card' },
          el(
            'header',
            { className: 'standings-card-head' },
            el('h2', { className: 'league-group-title', text: group.name }),
            el(
              'div',
              { className: 'league-group-actions' },
              standingsData.seasonName
                ? el('span', { className: 'league-group-count', text: standingsData.seasonName })
                : null,
              groupIdx === 0 && canStar
                ? createLeagueStarButton(standingsData.leagueSlug, standingsData.leagueName, isFavoriteLeague)
                : null,
            ),
          ),
          tableWrap,
          legend,
        ),
      );
    });

    return frag;
  }

  function createUpcomingRoundsView(roundsData, followedSet, isFavoriteLeague = false) {
    const frag = document.createDocumentFragment();
    if (roundsData?.kind === 'calendar') {
      frag.appendChild(
        createCalendarEventsCard(roundsData.leagueName, roundsData.seasonName, roundsData.calendarEvents),
      );
      return frag;
    }

    const rounds = roundsData?.rounds || [];
    const sportId = roundsData?.sport || 'soccer';

    rounds.forEach((round, idx) => {
      frag.appendChild(
        createLeagueGroup(round.title, `${roundsData.leagueName} · ${round.rangeText}`, round.matches, followedSet, {
          showDateLabel: true,
          sportId,
          leagueSlug: idx === 0 ? roundsData.leagueSlug : '',
          isFavoriteLeague: idx === 0 ? isFavoriteLeague : false,
        }),
      );
    });

    return frag;
  }

  function createLeadersView(leadersData, mode, followedSet, isFavoriteLeague = false) {
    const isScorers = mode === 'scorers';
    const sport = leadersData?.sport || 'soccer';
    const isSoccer = sport === 'soccer';
    const list = isScorers ? leadersData?.scorers || [] : leadersData?.assists || [];
    const title = isSoccer
      ? isScorers
        ? `Máximos goleadores · ${leadersData.leagueName}`
        : `Máximos asistidores · ${leadersData.leagueName}`
      : `${isScorers ? leadersData.primaryLabel || 'Líderes' : leadersData.secondaryLabel || 'Líderes'} · ${leadersData.leagueName}`;
    const mainUnitSingular = isScorers ? 'gol' : 'asist.';
    const mainUnitPlural = isScorers ? 'goles' : 'asist.';
    const canStar = Boolean(isSoccer && leadersData?.leagueSlug && App.config.LEAGUE_MAP.has(leadersData.leagueSlug));

    const rows = list.map((row) => {
      const isFollowed = row.team?.id && followedSet.has(String(row.team.id));
      let mainDisplay;
      let mainUnit;
      const secondaryParts = [];

      if (isSoccer) {
        const mainCount = Number(isScorers ? row.goals : row.assists);
        mainDisplay = Number.isNaN(mainCount) ? String(row.value || '0') : String(mainCount);
        mainUnit = mainCount === 1 ? mainUnitSingular : mainUnitPlural;
        if (row.matches && row.matches !== '—') secondaryParts.push(`${row.matches} PJ`);
        if (isScorers) secondaryParts.push(`${row.assists} A`);
        else secondaryParts.push(`${row.goals} G`);
      } else {
        mainDisplay = String(row.value ?? '0');
        mainUnit = row.unitLabel || '';
        if (row.subLabel) secondaryParts.push(row.subLabel);
      }

      const rankClass = row.rank <= 3 ? `leader-rank is-top-${row.rank}` : 'leader-rank';

      return el(
        'li',
        { className: `leader-row${isFollowed ? ' is-followed-row' : ''}` },
        el('span', { className: rankClass, text: String(row.rank) }),
        el(
          'div',
          { className: 'leader-main' },
          el('button', {
            type: 'button',
            className: 'leader-player-btn',
            text: row.name,
            dataset: {
              action: 'open-player',
              playerId: row.id,
              playerName: row.name,
              sport: row.sport || sport,
              leagueSlug: row.leagueSlug || leadersData.leagueSlug,
              teamName: row.team?.name || '',
            },
          }),
          row.team?.name
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'leader-club-btn',
                  dataset: {
                    action: 'open-team',
                    sport: row.team.sport || sport,
                    teamId: row.team.id,
                    teamName: row.team.name,
                    teamShort: row.team.shortName || row.team.name,
                    teamAbbr: row.team.abbreviation || '',
                    teamLogo: row.team.logo || '',
                    leagueSlug: row.team.leagueSlug || leadersData.leagueSlug,
                    leagueName: row.team.leagueName || leadersData.leagueName,
                  },
                },
                createCrest(row.team, 18),
                el('span', { text: row.team.shortName || row.team.name }),
              )
            : null,
        ),
        el(
          'div',
          { className: 'leader-metrics' },
          el(
            'span',
            {
              className: 'leader-stat-badge',
              ariaLabel: `${mainDisplay} ${mainUnit}`.trim(),
            },
            el('strong', { className: 'leader-stat-num', text: mainDisplay }),
            mainUnit ? el('span', { className: 'leader-stat-unit', text: mainUnit }) : null,
          ),
          secondaryParts.length ? el('span', { className: 'leader-stat-sub', text: secondaryParts.join(' · ') }) : null,
        ),
      );
    });

    return el(
      'article',
      { className: 'standings-card' },
      el(
        'header',
        { className: 'standings-card-head' },
        el('h2', { className: 'league-group-title', text: title }),
        el(
          'div',
          { className: 'league-group-actions' },
          leadersData.seasonName ? el('span', { className: 'league-group-count', text: leadersData.seasonName }) : null,
          canStar ? createLeagueStarButton(leadersData.leagueSlug, leadersData.leagueName, isFavoriteLeague) : null,
        ),
      ),
      el('ol', { className: 'leaders-list' }, ...rows),
    );
  }

  function createPlayerAvatar(player, size = 44) {
    const initials = (player.name || 'J')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();

    const makeFallback = () => {
      if (player.team?.logo && /^https?:\/\//i.test(player.team.logo)) {
        return el(
          'span',
          { className: 'player-avatar-crest-wrap', style: { width: `${size}px`, height: `${size}px` } },
          createCrest(player.team, Math.round(size * 0.72)),
          player.jersey ? el('span', { className: 'player-avatar-jersey', text: player.jersey }) : null,
        );
      }
      return el('span', {
        className: 'player-avatar-fallback',
        style: { width: `${size}px`, height: `${size}px` },
        text: player.jersey || initials || 'J',
        'aria-hidden': 'true',
      });
    };

    if (!player.headshot || !/^https?:\/\//i.test(player.headshot)) {
      return makeFallback();
    }

    const img = el('img', {
      className: 'player-avatar-img',
      src: player.headshot,
      alt: '',
      width: size,
      height: size,
      loading: 'lazy',
      decoding: 'async',
    });
    img.addEventListener('error', () => img.replaceWith(makeFallback()));
    return img;
  }

  function createPlayerCard(player) {
    const sport = player.sport || 'soccer';
    const sportMeta = App.config.getSportMeta(sport);
    const metaParts = [];
    if (player.position) metaParts.push(player.position);
    if (player.team?.shortName || player.team?.name) metaParts.push(player.team.shortName || player.team.name);
    if (player.country) metaParts.push(player.country);

    return el(
      'article',
      { className: 'player-card' },
      el(
        'button',
        {
          type: 'button',
          className: 'player-card-btn',
          dataset: {
            action: 'open-player',
            playerId: player.id,
            playerName: player.name,
            sport,
            leagueSlug: player.leagueSlug || player.team?.leagueSlug || sportMeta.defaultLeague,
            teamName: player.team?.name || sportMeta.name,
          },
        },
        createPlayerAvatar(player, 44),
        el(
          'span',
          { className: 'player-card-info' },
          el(
            'span',
            { className: 'player-card-name-row' },
            el('span', { className: 'player-card-name', text: player.name }),
            player.jersey ? el('span', { className: 'player-card-jersey', text: `#${player.jersey}` }) : null,
          ),
          el(
            'span',
            { className: 'player-card-meta' },
            player.flagUrl && /^https?:\/\//i.test(player.flagUrl)
              ? el('img', {
                  className: 'player-flag-mini',
                  src: player.flagUrl,
                  alt: '',
                  width: 16,
                  height: 12,
                  loading: 'lazy',
                  decoding: 'async',
                })
              : null,
            el('span', { text: metaParts.join(' · ') || sportMeta.name }),
          ),
        ),
        el('span', { className: 'player-card-chevron', text: '›', 'aria-hidden': 'true' }),
      ),
    );
  }

  function createPlayerDialogBody(playerSeed, profileState) {
    const frag = document.createDocumentFragment();

    if (profileState?.loading) {
      frag.appendChild(createSkeletonFeed(1, 4));
      return frag;
    }

    if (profileState?.error || !profileState?.data) {
      frag.appendChild(
        createEmptyState({
          title: 'No se pudo cargar la ficha del jugador',
          description: 'Verifica tu conexión a internet o intenta nuevamente en unos segundos.',
          buttons: [
            {
              label: 'Reintentar',
              primary: true,
              dataset: {
                action: 'open-player',
                playerId: playerSeed.id,
                playerName: playerSeed.name,
                sport: playerSeed.sport || 'soccer',
                leagueSlug: playerSeed.leagueSlug || 'all',
                teamName: playerSeed.teamName || '',
                forceRefresh: '1',
              },
            },
          ],
        }),
      );
      return frag;
    }

    const p = profileState.data;

    // 1. Hero del jugador (avatar, nombre, dorsal, posición, club clicable, país)
    const clubNode = p.team?.id
      ? el(
          'button',
          {
            type: 'button',
            className: 'player-hero-club-btn',
            dataset: {
              action: 'open-team',
              sport: p.team.sport || p.sport || 'soccer',
              teamId: p.team.id,
              teamName: p.team.name,
              teamShort: p.team.shortName || p.team.name,
              teamAbbr: p.team.abbreviation || '',
              teamLogo: p.team.logo || '',
              leagueSlug: p.team.leagueSlug || 'all',
              leagueName: p.team.leagueName || 'Fútbol',
            },
          },
          createCrest(p.team, 22),
          el('span', { text: p.team.name }),
        )
      : null;

    const countryNode = p.citizenship
      ? el(
          'span',
          { className: 'player-hero-country' },
          p.flagUrl && /^https?:\/\//i.test(p.flagUrl)
            ? el('img', {
                className: 'player-flag-mini',
                src: p.flagUrl,
                alt: '',
                width: 18,
                height: 14,
                loading: 'lazy',
                decoding: 'async',
              })
            : null,
          el('span', { text: p.citizenship }),
        )
      : null;

    const hero = el(
      'div',
      { className: 'player-hero' },
      createPlayerAvatar(p, 64),
      el(
        'div',
        { className: 'player-hero-info' },
        el(
          'div',
          { className: 'player-hero-badges' },
          p.position ? el('span', { className: 'player-pos-chip', text: p.position }) : null,
          p.jersey ? el('span', { className: 'player-jersey-chip', text: `Dorsal #${p.jersey}` }) : null,
        ),
        el('div', { className: 'player-hero-links' }, clubNode, countryNode),
      ),
    );
    frag.appendChild(hero);

    // 2. Ficha biométrica / datos personales
    const bioItems = [];
    if (p.age) bioItems.push({ label: 'Edad', value: `${p.age} años` });
    if (p.dob) bioItems.push({ label: 'Nacimiento', value: p.dob });
    if (p.height) bioItems.push({ label: 'Estatura', value: p.height });
    if (p.weight) bioItems.push({ label: 'Peso', value: p.weight });

    if (bioItems.length > 0) {
      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: 'Datos del jugador' }),
          el(
            'div',
            { className: 'player-stats-grid' },
            ...bioItems.map((b) =>
              el(
                'div',
                { className: 'player-stat-box' },
                el('span', { className: 'player-stat-val player-bio-val', text: b.value }),
                el('span', { className: 'player-stat-lbl', text: b.label }),
              ),
            ),
          ),
        ),
      );
    }

    // 3. Resumen principal de temporada
    if (p.seasonSummary?.stats?.length > 0) {
      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: p.seasonSummary.title || 'Resumen de temporada' }),
          el(
            'div',
            { className: 'player-stats-grid' },
            ...p.seasonSummary.stats.map((st) =>
              el(
                'div',
                { className: 'player-stat-box' },
                el('span', { className: 'player-stat-val', text: st.value }),
                el('span', { className: 'player-stat-lbl', text: st.label }),
              ),
            ),
          ),
        ),
      );
    }

    // 4. Estadísticas detalladas por competición (temporada actual)
    if (p.competitions?.length > 0) {
      const compCards = p.competitions.map((comp) => {
        const metrics = p.isGoalkeeper
          ? [
              { lbl: 'TIT', val: comp.starts },
              { lbl: 'Ataj.', val: comp.saves ?? '0' },
              { lbl: 'G. Rec.', val: comp.goalsConceded ?? '0' },
              { lbl: 'TA', val: comp.yellowCards },
            ]
          : [
              { lbl: 'TIT', val: comp.starts },
              { lbl: 'Goles', val: comp.goals, accent: true },
              { lbl: 'Asist.', val: comp.assists, accent: true },
              { lbl: 'Rem.', val: comp.shots },
              { lbl: 'TA', val: comp.yellowCards },
            ];

        return el(
          'li',
          { className: 'player-comp-row' },
          el('p', { className: 'player-comp-name', text: comp.name }),
          el(
            'div',
            { className: 'player-comp-metrics' },
            ...metrics.map((m) =>
              el(
                'span',
                { className: `player-comp-pill${m.accent ? ' is-accent' : ''}` },
                el('strong', { text: m.val }),
                el('span', { text: m.lbl }),
              ),
            ),
          ),
        );
      });

      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: 'Estadísticas por competición' }),
          el('ul', { className: 'player-comp-list' }, ...compCards),
        ),
      );
    }

    // 4B. Splits de temporada para otros deportes (NBA, MLB, NFL, NHL)
    if (p.genericSplits?.length > 0) {
      const splitRows = p.genericSplits.map((sp) =>
        el(
          'li',
          { className: 'player-comp-row' },
          el('p', { className: 'player-comp-name', text: sp.name }),
          el(
            'div',
            { className: 'player-comp-metrics' },
            ...(sp.pairs || []).map((pair, idx) =>
              el(
                'span',
                { className: `player-comp-pill${idx < 2 ? ' is-accent' : ''}` },
                el('strong', { text: pair.val }),
                el('span', { text: pair.lbl }),
              ),
            ),
          ),
        ),
      );

      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: 'Rendimiento por temporada' }),
          el('ul', { className: 'player-comp-list' }, ...splitRows),
        ),
      );
    }

    // 5. Próximo partido
    if (p.nextGame?.name) {
      const whenParts = [];
      if (p.nextGame.dateKeyLocal) whenParts.push(App.config.formatMediumDate(p.nextGame.dateKeyLocal));
      if (p.nextGame.timeText) whenParts.push(p.nextGame.timeText);
      const subParts = [p.nextGame.leagueName, p.nextGame.location].filter(Boolean);

      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: 'Próximo partido' }),
          el(
            'div',
            { className: 'player-next-card' },
            el('p', { className: 'player-next-title', text: p.nextGame.name }),
            whenParts.length ? el('p', { className: 'player-next-when', text: whenParts.join(' · ') }) : null,
            subParts.length ? el('p', { className: 'player-next-sub', text: subParts.join(' · ') }) : null,
          ),
        ),
      );
    }

    // 6. Trayectoria de clubes y selecciones
    if (p.teamHistory?.length > 0) {
      frag.appendChild(
        el(
          'section',
          { className: 'detail-block' },
          el('h3', { className: 'detail-heading', text: 'Trayectoria' }),
          el(
            'ul',
            { className: 'player-history-list' },
            ...p.teamHistory.map((th) =>
              el(
                'li',
                { className: 'player-history-row' },
                el(
                  'span',
                  { className: 'player-history-club' },
                  createCrest({ logo: th.logo, name: th.name }, 22),
                  el('span', { className: 'player-history-name', text: th.name }),
                ),
                el('span', { className: 'player-history-years', text: th.seasons || '—' }),
              ),
            ),
          ),
        ),
      );
    }

    return frag;
  }

  function createGoogleIconSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'google-g-icon');

    const paths = [
      {
        fill: '#4285F4',
        d: 'M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z',
      },
      {
        fill: '#34A853',
        d: 'M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z',
      },
      {
        fill: '#FBBC05',
        d: 'M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z',
      },
      {
        fill: '#EA4335',
        d: 'M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z',
      },
    ];

    for (const item of paths) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('fill', item.fill);
      path.setAttribute('d', item.d);
      svg.appendChild(path);
    }

    return svg;
  }

  function createUserAvatar(user) {
    const initials = (user.displayName || user.email || 'U').trim().slice(0, 1).toUpperCase();
    const fallback = () => el('span', { className: 'sync-avatar-fallback', text: initials, 'aria-hidden': 'true' });

    if (!user.photoURL || !/^https?:\/\//i.test(user.photoURL)) {
      return fallback();
    }

    const img = el('img', {
      className: 'sync-avatar',
      src: user.photoURL,
      alt: '',
      width: 40,
      height: 40,
      loading: 'lazy',
      decoding: 'async',
      referrerPolicy: 'no-referrer',
    });
    img.addEventListener('error', () => {
      img.replaceWith(fallback());
    });
    return img;
  }

  function createAccountDialogBody(cloudInfo = {}) {
    const frag = document.createDocumentFragment();
    const {
      user = null,
      status = 'idle',
      busy = false,
      supported = false,
      teamsCount = 0,
      favLeaguesCount = 0,
      favSportsCount = 1,
    } = cloudInfo;

    let syncBodyNodes;

    if (user) {
      const statusText =
        status === 'synced'
          ? 'Sincronización automática activa'
          : status === 'connecting'
            ? 'Sincronizando con la nube…'
            : status === 'error'
              ? 'Sin conexión (se actualizará al reconectar)'
              : 'Conectado';

      syncBodyNodes = [
        el(
          'div',
          { className: 'sync-account-card' },
          el(
            'div',
            { className: 'sync-account-id' },
            createUserAvatar(user),
            el(
              'div',
              { className: 'sync-account-meta' },
              el('p', { className: 'sync-account-name', text: user.displayName || 'Cuenta Google' }),
              el('p', { className: 'sync-account-email', text: user.email }),
            ),
          ),
          el(
            'span',
            { className: 'sync-status-line' },
            el('span', { className: `sync-dot is-${status}`, 'aria-hidden': 'true' }),
            el('span', { text: statusText }),
          ),
        ),
        el(
          'div',
          { className: 'sync-summary-chips' },
          el('span', { className: 'sync-chip', text: `${favSportsCount} deporte${favSportsCount === 1 ? '' : 's'} favorito${favSportsCount === 1 ? '' : 's'}` }),
          el('span', { className: 'sync-chip', text: `${teamsCount} equipo${teamsCount === 1 ? '' : 's'} seguido${teamsCount === 1 ? '' : 's'}` }),
          el('span', { className: 'sync-chip', text: `${favLeaguesCount} liga${favLeaguesCount === 1 ? '' : 's'} favorita${favLeaguesCount === 1 ? '' : 's'}` }),
        ),
        el('p', {
          className: 'sidebar-hint',
          style: { 'margin-block-end': '0' },
          text: 'Tus deportes favoritos, equipos seguidos, ligas y preferencias se sincronizan automáticamente en cualquier dispositivo donde inicies sesión con esta cuenta.',
        }),
        el(
          'div',
          { className: 'state-actions', style: { 'justify-content': 'flex-start' } },
          el('button', {
            type: 'button',
            className: 'btn-secondary',
            text: busy ? 'Sincronizando…' : 'Sincronizar ahora',
            disabled: busy,
            dataset: { action: 'cloud-sync-now' },
          }),
          el('button', {
            type: 'button',
            className: 'text-link-btn',
            text: 'Cerrar sesión',
            disabled: busy,
            dataset: { action: 'cloud-signout-google' },
          }),
        ),
      ];
    } else if (!supported) {
      syncBodyNodes = [
        el('p', {
          className: 'sidebar-hint',
          style: { 'margin-block-end': '0' },
          text: 'Estás abriendo la página como archivo local. Para iniciar sesión con Google y sincronizar tu PC con el celular, ábrela desde tu enlace de GitHub Pages (HTTPS). Aquí tus favoritos siguen guardándose normalmente en este navegador.',
        }),
      ];
    } else {
      syncBodyNodes = [
        el('p', {
          className: 'sidebar-hint',
          style: { 'margin-block-end': '0' },
          text: 'Inicia sesión con tu cuenta de Google para mantener tus equipos seguidos, ligas favoritas y alertas sincronizados automáticamente entre tu PC y celular. Tus datos son privados y solo accesibles desde tu cuenta.',
        }),
        status === 'unauthorized'
          ? el('p', {
              className: 'sync-error-note',
              text: 'No se pudo validar tu cuenta de Google. Verifica tu correo e intenta iniciar sesión de nuevo.',
            })
          : null,
        el(
          'div',
          { className: 'state-actions', style: { 'justify-content': 'flex-start' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn-google',
              disabled: busy,
              dataset: { action: 'cloud-signin-google' },
            },
            createGoogleIconSvg(),
            el('span', { text: busy ? 'Conectando con Google…' : 'Iniciar sesión con Google' }),
          ),
        ),
      ].filter(Boolean);
    }

    frag.appendChild(el('div', { className: 'sync-box' }, ...syncBodyNodes));
    return frag;
  }

  function createSettingsDialogBody(prefs, notifInfo, favoriteLeagueSet = new Set(), sportsState = {}) {
    const frag = document.createDocumentFragment();
    const enabledSet = new Set(prefs.enabledLeagues);
    const currentTheme = sportsState.theme === 'dark' ? 'dark' : 'light';

    // 0A. Apariencia rápida (claro/oscuro) e instalación móvil
    const appearanceActions = [
      el(
        'div',
        { className: 'lineup-view-toggle', role: 'group', ariaLabel: 'Tema visual' },
        el('button', {
          type: 'button',
          className: 'lineup-view-btn',
          ariaPressed: currentTheme === 'light' ? 'true' : 'false',
          text: 'Claro',
          dataset: { action: 'set-theme', themeVal: 'light' },
        }),
        el('button', {
          type: 'button',
          className: 'lineup-view-btn',
          ariaPressed: currentTheme === 'dark' ? 'true' : 'false',
          text: 'Oscuro',
          dataset: { action: 'set-theme', themeVal: 'dark' },
        }),
      ),
    ];

    if (sportsState.canInstall) {
      appearanceActions.push(
        el('button', {
          type: 'button',
          className: 'btn-secondary settings-install-btn',
          text: 'Instalar como app',
          dataset: { action: 'open-install-modal' },
        }),
      );
    }

    frag.appendChild(
      el(
        'section',
        { className: 'settings-section' },
        el(
          'div',
          { className: 'settings-head-row' },
          el('h3', { className: 'detail-heading', text: 'Apariencia' }),
          el('div', { className: 'settings-inline-actions' }, ...appearanceActions),
        ),
      ),
    );

    // 0B. Mis deportes favoritos y visibles en la barra superior
    const enabledSports = Array.isArray(sportsState.enabledSports)
      ? sportsState.enabledSports
      : App.storage.getEnabledSports();
    const favoriteSportSet = new Set(
      Array.isArray(sportsState.favoriteSports)
        ? sportsState.favoriteSports
        : App.storage.getFavoriteSports(),
    );
    const enabledSportsSet = new Set(enabledSports);
    const orderedSportIds = [
      ...enabledSports,
      ...App.config.SPORTS.map((s) => s.id).filter((id) => !enabledSportsSet.has(id)),
    ];

    const sportRows = orderedSportIds
      .map((sportId) => {
        const meta = App.config.SPORT_MAP.get(sportId);
        if (!meta) return null;
        const checked = enabledSportsSet.has(sportId);
        const isFav = favoriteSportSet.has(sportId);
        const enabledIdx = enabledSports.indexOf(sportId);
        const inputId = `pref-sport-${sportId}`;
        const leaguesHint =
          meta.id === 'soccer'
            ? `${meta.leagues.length} ligas`
            : meta.leagues.map((l) => l.shortName).join(', ');

        return el(
          'li',
          { className: `league-pref-row${isFav ? ' is-fav-sport-row' : ''}` },
          el(
            'label',
            { className: 'league-pref-label', htmlFor: inputId },
            el('input', {
              type: 'checkbox',
              id: inputId,
              className: 'pref-checkbox',
              checked,
              dataset: { sportToggle: sportId },
            }),
            createSportIconSvg(sportId),
            el(
              'span',
              {},
              el('span', { text: meta.name }),
              el('span', { className: 'league-pref-region', text: `· ${leaguesHint}` }),
            ),
          ),
          el(
            'div',
            { className: 'pref-move-btns' },
            el(
              'button',
              {
                type: 'button',
                className: 'star-btn',
                ariaLabel: isFav ? `Quitar ${meta.name} de deportes favoritos` : `Marcar ${meta.name} como deporte favorito`,
                ariaPressed: isFav ? 'true' : 'false',
                dataset: { action: 'toggle-favorite-sport', sportId },
              },
              createStarSvg(isFav),
            ),
            el('button', {
              type: 'button',
              className: 'pref-move-btn',
              ariaLabel: `Subir ${meta.name}`,
              disabled: !checked || enabledIdx <= 0,
              text: '↑',
              dataset: { action: 'move-sport', sportId, dir: '-1' },
            }),
            el('button', {
              type: 'button',
              className: 'pref-move-btn',
              ariaLabel: `Bajar ${meta.name}`,
              disabled: !checked || enabledIdx < 0 || enabledIdx >= enabledSports.length - 1,
              text: '↓',
              dataset: { action: 'move-sport', sportId, dir: '1' },
            }),
          ),
        );
      })
      .filter(Boolean);

    frag.appendChild(
      el(
        'section',
        { className: 'settings-section', id: 'settings-sports-section' },
        el(
          'div',
          { className: 'settings-head-row' },
          el('h3', { className: 'detail-heading', text: 'Mis deportes' }),
          el(
            'div',
            { className: 'settings-inline-actions' },
            favoriteSportSet.size > 0
              ? el('button', {
                  type: 'button',
                  className: 'text-link-btn',
                  text: 'Solo favoritos',
                  dataset: { action: 'only-favorite-sports' },
                })
              : null,
            el('button', {
              type: 'button',
              className: 'text-link-btn',
              text: 'Todos',
              dataset: { action: 'reset-sports' },
            }),
          ),
        ),
        el('p', {
          className: 'sidebar-hint',
          text: 'Marca con ★ tus favoritos y desmarca los deportes que no sigues para mantener la barra limpia.',
        }),
        el('ul', { className: 'league-pref-list' }, ...sportRows),
      ),
    );

    // 1. Alertas de gol y partido
    const alertsCheck = el('input', {
      type: 'checkbox',
      id: 'pref-alerts-enabled',
      className: 'pref-checkbox',
      checked: prefs.alertsEnabled,
      dataset: { prefToggle: 'alertsEnabled' },
    });

    const soundCheck = el('input', {
      type: 'checkbox',
      id: 'pref-alert-sound',
      className: 'pref-checkbox',
      checked: prefs.alertSound,
      dataset: { prefToggle: 'alertSound' },
    });

    const scopeButtons = el(
      'div',
      { className: 'pref-scope-row', role: 'group', ariaLabel: 'Alcance de las alertas' },
      el('button', {
        type: 'button',
        className: `pill${prefs.alertScope === 'following' ? ' is-active' : ''}`,
        text: 'Solo mis equipos seguidos',
        dataset: { action: 'set-alert-scope', scope: 'following' },
      }),
      el('button', {
        type: 'button',
        className: `pill${prefs.alertScope === 'all' ? ' is-active' : ''}`,
        text: 'Todos los partidos en vivo',
        dataset: { action: 'set-alert-scope', scope: 'all' },
      }),
    );

    const alertActions = [
      el('button', {
        type: 'button',
        className: 'btn-secondary',
        text: 'Probar alerta ahora',
        dataset: { action: 'test-alert' },
      }),
    ];

    if (notifInfo.canRequestNative) {
      alertActions.push(
        el('button', {
          type: 'button',
          className: 'btn-primary',
          text: notifInfo.permission === 'granted' ? 'Notificaciones activas' : 'Permitir notificaciones del navegador',
          disabled: notifInfo.permission === 'granted',
          dataset: { action: 'request-notif-perm' },
        }),
      );
    }

    const alertHintText = notifInfo.isFileProtocol
      ? 'Al abrir la página como archivo local, las alertas funcionan con aviso en pantalla y sonido opcional. Al publicarla en HTTPS (o abrirla como app), también soporta notificaciones del sistema.'
      : notifInfo.permission === 'granted'
        ? 'Notificaciones del navegador activas. Mantén esta pestaña abierta en los partidos en vivo para recibir avisos de gol e inicio.'
        : 'Mantén la página abierta mientras hay partidos en vivo para recibir avisos de gol y pitazo inicial.';

    frag.appendChild(
      el(
        'section',
        { className: 'settings-section' },
        el('h3', { className: 'detail-heading', text: 'Alertas en vivo (goles e inicio)' }),
        el(
          'div',
          { className: 'pref-switch-list' },
          el(
            'label',
            { className: 'pref-switch-row', htmlFor: 'pref-alerts-enabled' },
            el('span', { text: 'Avisarme cuando haya goles o comiencen partidos' }),
            alertsCheck,
          ),
          el(
            'label',
            { className: 'pref-switch-row', htmlFor: 'pref-alert-sound' },
            el('span', { text: 'Sonido discreto de gol' }),
            soundCheck,
          ),
          scopeButtons,
          el('p', { className: 'sidebar-hint', text: alertHintText }),
          el('div', { className: 'state-actions', style: { 'justify-content': 'flex-start' } }, ...alertActions),
        ),
      ),
    );

    // 2. Ligas activas y orden en portada
    const leagueRows = prefs.leagueOrder
      .map((slug, index) => {
        const meta = App.config.LEAGUE_MAP.get(slug);
        if (!meta) return null;
        const checked = enabledSet.has(slug);
        const inputId = `pref-league-${slug.replaceAll('.', '-')}`;
        return el(
          'li',
          { className: 'league-pref-row' },
          el(
            'label',
            { className: 'league-pref-label', htmlFor: inputId },
            el('input', {
              type: 'checkbox',
              id: inputId,
              className: 'pref-checkbox',
              checked,
              dataset: { leagueToggle: slug },
            }),
            el(
              'span',
              {},
              el('span', { text: meta.name }),
              el('span', { className: 'league-pref-region', text: `· ${meta.region}` }),
            ),
          ),
          el(
            'div',
            { className: 'pref-move-btns' },
            createLeagueStarButton(slug, meta.name, favoriteLeagueSet.has(slug)),
            el('button', {
              type: 'button',
              className: 'pref-move-btn',
              ariaLabel: `Subir ${meta.name}`,
              disabled: index === 0,
              text: '↑',
              dataset: { action: 'move-league', leagueSlug: slug, dir: '-1' },
            }),
            el('button', {
              type: 'button',
              className: 'pref-move-btn',
              ariaLabel: `Bajar ${meta.name}`,
              disabled: index === prefs.leagueOrder.length - 1,
              text: '↓',
              dataset: { action: 'move-league', leagueSlug: slug, dir: '1' },
            }),
          ),
        );
      })
      .filter(Boolean);

    frag.appendChild(
      el(
        'section',
        { className: 'settings-section' },
        el(
          'div',
          { className: 'settings-head-row' },
          el('h3', { className: 'detail-heading', text: 'Ligas de Fútbol en portada (orden y visibilidad)' }),
          el('button', {
            type: 'button',
            className: 'text-link-btn',
            text: 'Restablecer',
            dataset: { action: 'reset-prefs' },
          }),
        ),
        el('p', {
          className: 'sidebar-hint',
          text: 'Activa solo las competiciones que sigues y usa las flechas para fijar arriba tu liga favorita. Esto también acelera la carga.',
        }),
        el('ul', { className: 'league-pref-list' }, ...leagueRows),
      ),
    );

    return frag;
  }

  function createCheckSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('class', 'league-picker-check');
    svg.setAttribute('aria-hidden', 'true');
    const poly = document.createElementNS(SVG_NS, 'polyline');
    poly.setAttribute('points', '20 6 9 17 4 12');
    svg.appendChild(poly);
    return svg;
  }

  function createLeaguePickerBody(groups, selectedSlug, target = 'matches') {
    const frag = document.createDocumentFragment();
    for (const grp of groups) {
      if (!grp.items || grp.items.length === 0) continue;
      const list = el(
        'ul',
        { className: 'league-picker-list' },
        ...grp.items.map((item) => {
          const isActive = item.slug === selectedSlug;
          return el(
            'li',
            {},
            el(
              'button',
              {
                type: 'button',
                className: `league-picker-item${isActive ? ' is-active' : ''}`,
                ariaCurrent: isActive ? 'true' : undefined,
                dataset: {
                  action: 'pick-league',
                  leagueSlug: item.slug,
                  pickerTarget: target,
                },
              },
              el(
                'span',
                { className: 'league-picker-item-main' },
                el(
                  'span',
                  { className: 'league-picker-item-title' },
                  item.isFav ? el('span', { className: 'pill-star', text: '★', 'aria-hidden': 'true' }) : null,
                  el('span', { text: item.label }),
                ),
                item.sub ? el('span', { className: 'league-picker-item-sub', text: item.sub }) : null,
              ),
              isActive ? createCheckSvg() : null,
            ),
          );
        }),
      );

      frag.appendChild(
        el(
          'section',
          { className: 'league-picker-group' },
          grp.title ? el('h3', { className: 'detail-heading', text: grp.title }) : null,
          list,
        ),
      );
    }
    return frag;
  }

  function createInstallDialogBody(platformInfo) {
    const frag = document.createDocumentFragment();
    const { isIOS, isAndroid, isInAppBrowser } = platformInfo;

    if (isInAppBrowser) {
      frag.appendChild(
        el('p', {
          text: 'Parece que abriste la página dentro de otra app (WhatsApp, Instagram, etc.). Primero ábrela en tu navegador principal (Chrome o Safari) para poder instalarla.',
        }),
      );
    }

    if (isIOS) {
      frag.appendChild(
        el('p', {
          text: 'En iPhone y iPad (Safari), la instalación se hace desde el botón Compartir:',
        }),
      );
      frag.appendChild(
        el(
          'ol',
          { className: 'install-steps' },
          el('li', { text: 'Asegúrate de abrir este enlace en Safari.' }),
          el('li', { text: 'Toca el botón Compartir (el cuadrado con la flecha hacia arriba) en la barra inferior.' }),
          el('li', { text: 'Desliza hacia abajo y elige "Agregar a pantalla de inicio".' }),
          el('li', { text: 'Pulsa "Agregar" arriba a la derecha. ¡Listo! Se abrirá como una app propia.' }),
        ),
      );
    } else if (isAndroid) {
      frag.appendChild(
        el('p', {
          text: 'En Android (Chrome, Edge o Samsung Internet) puedes instalarla directo en tu pantalla principal:',
        }),
      );
      frag.appendChild(
        el(
          'ol',
          { className: 'install-steps' },
          el('li', { text: 'Abre el menú del navegador (los tres puntos ⋮ arriba a la derecha).' }),
          el('li', { text: 'Toca "Instalar aplicación" o "Agregar a la pantalla principal".' }),
          el('li', { text: 'Confirma en "Instalar" y aparecerá el ícono verde de El Marcador entre tus apps.' }),
        ),
      );
    } else {
      frag.appendChild(
        el('p', {
          text: 'Puedes instalar El Marcador como app de escritorio o en tu teléfono:',
        }),
      );
      frag.appendChild(
        el(
          'ol',
          { className: 'install-steps' },
          el('li', { text: 'En Chrome o Edge de escritorio: haz clic en el ícono de instalar dentro de la barra de direcciones (a la derecha de la URL).' }),
          el('li', { text: 'En Android: abre este enlace en Chrome → menú ⋮ → "Instalar aplicación".' }),
          el('li', { text: 'En iPhone/iPad: abre este enlace en Safari → botón Compartir → "Agregar a pantalla de inicio".' }),
        ),
      );
    }

    return frag;
  }

  function createSidebarLeagueItem(league) {
    const openBtn = el(
      'button',
      {
        type: 'button',
        className: 'sidebar-team-btn',
        dataset: { action: 'jump-favorite-league', leagueSlug: league.slug },
      },
      el(
        'span',
        { className: 'sidebar-team-info' },
        el('span', { className: 'sidebar-team-name', text: league.name }),
        el('span', { className: 'sidebar-team-league', text: league.region }),
      ),
    );

    return el(
      'div',
      { className: 'sidebar-team-item' },
      openBtn,
      createLeagueStarButton(league.slug, league.name, true),
    );
  }

  App.dom = {
    el,
    createStarSvg,
    createSportIconSvg,
    createSportBarItems,
    createGoogleIconSvg,
    createCrest,
    createSkeletonFeed,
    createLeagueGroup,
    createTeamCard,
    createPlayerCard,
    createSidebarTeamItem,
    createSidebarLeagueItem,
    createFollowedTeamCard,
    createMatchDialogBody,
    createTeamDialogBody,
    createPlayerDialogBody,
    createStandingsView,
    createUpcomingRoundsView,
    createLeadersView,
    createAccountDialogBody,
    createSettingsDialogBody,
    createLeaguePickerBody,
    createInstallDialogBody,
    createEmptyState,
    createNoticeBanner,
  };
})();
