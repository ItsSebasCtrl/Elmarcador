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

  function createTeamStarButton(team, leagueSlug, leagueName, isFollowed) {
    const label = isFollowed ? `Dejar de seguir a ${team.name}` : `Seguir a ${team.name}`;
    return el(
      'button',
      {
        type: 'button',
        className: 'star-btn',
        ariaLabel: label,
        ariaPressed: isFollowed ? 'true' : 'false',
        dataset: {
          action: 'toggle-follow',
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbr || team.abbreviation || '',
          teamLogo: team.logo || '',
          leagueSlug: leagueSlug || 'all',
          leagueName: leagueName || 'Fútbol',
        },
      },
      createStarSvg(isFollowed),
    );
  }

  function createMatchRow(match, followedSet, options = {}) {
    const { showDateLabel = false } = options;
    const homeFollowed = followedSet.has(String(match.home.id));
    const awayFollowed = followedSet.has(String(match.away.id));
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
      createCrest(match.home, 24),
      el('span', { className: 'team-name', text: match.home.name }),
    );

    const awayLine = el(
      'span',
      {
        className: [
          'team-line',
          match.away.winner ? 'is-winner' : '',
          awayFollowed ? 'is-followed' : '',
        ].filter(Boolean).join(' '),
      },
      createCrest(match.away, 24),
      el('span', { className: 'team-name', text: match.away.name }),
    );

    const formatScoreCell = (side) => {
      if (match.state === 'pre') return '–';
      const base = side.score === '' ? '0' : side.score;
      return side.shootoutScore ? `${base} (${side.shootoutScore})` : base;
    };

    const scoreBox = el(
      'span',
      { className: 'match-scores', 'aria-hidden': 'true' },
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

    const quickFollowCol = el(
      'div',
      { className: 'match-quick-follow' },
      createTeamStarButton(match.home, match.leagueSlug, match.leagueName, homeFollowed),
      createTeamStarButton(match.away, match.leagueSlug, match.leagueName, awayFollowed),
    );

    return el(
      'li',
      {
        className: `match-row${anyFollowed ? ' is-followed-match' : ''}`,
      },
      el('div', { className: 'match-status-col' }, ...statusColChildren),
      mainBtn,
      quickFollowCol,
    );
  }

  function createLeagueGroup(leagueName, region, matches, followedSet, options = {}) {
    const list = el(
      'ul',
      { className: 'match-list' },
      ...matches.map((m) => createMatchRow(m, followedSet, options)),
    );

    const countText = matches.length === 1 ? '1 partido' : `${matches.length} partidos`;

    return el(
      'article',
      { className: 'league-group' },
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
        el('span', { className: 'league-group-count', text: countText }),
      ),
      list,
    );
  }

  function createTeamCard(team, isFollowed) {
    const openBtn = el(
      'button',
      {
        type: 'button',
        className: 'team-card-open',
        dataset: {
          action: 'open-team',
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || team.abbr || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || 'Fútbol',
        },
      },
      createCrest(team, 34),
      el(
        'span',
        {},
        el('span', { className: 'team-card-name', text: team.name }),
        el('span', { className: 'team-card-meta', text: team.leagueName || 'Fútbol' }),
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
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || team.abbr || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || 'Fútbol',
        },
      },
      createStarSvg(isFollowed),
      el('span', { text: isFollowed ? 'Siguiendo' : 'Seguir' }),
    );

    return el('article', { className: 'team-card' }, openBtn, followBtn);
  }

  function createSidebarTeamItem(team, isFollowed) {
    const openBtn = el(
      'button',
      {
        type: 'button',
        className: 'sidebar-team-btn',
        dataset: {
          action: 'open-team',
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || team.abbr || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || 'Fútbol',
        },
      },
      createCrest(team, 24),
      el(
        'span',
        { className: 'sidebar-team-info' },
        el('span', { className: 'sidebar-team-name', text: team.name }),
        el('span', { className: 'sidebar-team-league', text: team.leagueName || 'Fútbol' }),
      ),
    );

    return el(
      'div',
      { className: 'sidebar-team-item' },
      openBtn,
      createTeamStarButton(team, team.leagueSlug, team.leagueName, isFollowed),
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

  function createFollowedTeamCard(team, scheduleEntry) {
    const { loading, error, data } = scheduleEntry || { loading: true };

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
            text: data?.team?.standingSummary || team.leagueName || 'Fútbol',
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
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || 'Fútbol',
        },
      }),
      el('button', {
        type: 'button',
        className: 'follow-pill-btn',
        ariaPressed: 'true',
        text: 'Dejar de seguir',
        dataset: {
          action: 'toggle-follow',
          teamId: team.id,
          teamName: team.name,
          teamShort: team.shortName || team.name,
          teamAbbr: team.abbreviation || '',
          teamLogo: team.logo || '',
          leagueSlug: team.leagueSlug || 'all',
          leagueName: team.leagueName || 'Fútbol',
        },
      }),
    );

    return el('article', { className: 'followed-team-card' }, top, fixtureBlock, actions);
  }

  function createMatchDialogBody(match, summaryState, followedSet, activeTab = 'summary') {
    const frag = document.createDocumentFragment();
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
              teamId: side.id,
              teamName: side.name,
              teamShort: side.shortName || side.name,
              teamAbbr: side.abbr || '',
              teamLogo: side.logo || '',
              leagueSlug: match.leagueSlug || 'all',
              leagueName: match.leagueName || 'Fútbol',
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
              teamId: side.id,
              teamName: side.name,
              teamShort: side.shortName || side.name,
              teamAbbr: side.abbr || '',
              teamLogo: side.logo || '',
              leagueSlug: match.leagueSlug || 'all',
              leagueName: match.leagueName || 'Fútbol',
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
    const tabs = [
      { id: 'summary', label: 'Resumen' },
      { id: 'lineups', label: 'Alineaciones' },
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
      if (summary.events?.length) {
        const iconTextMap = { goal: '●', yellow: '■', red: '■' };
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
                text: iconTextMap[ev.kind] || '·',
                ariaLabel: ev.label,
              }),
              el(
                'span',
                {},
                el('strong', { text: ev.player || ev.label }),
                ev.player ? el('span', { className: 'timeline-team-tag', text: `· ${ev.label}` }) : null,
                ev.teamAbbr ? el('span', { className: 'timeline-team-tag', text: `(${ev.teamAbbr})` }) : null,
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
      } else if (match.state !== 'pre') {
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
        const renderPlayerRow = (p) => {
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
          if (p.yellowCard) {
            badges.push(el('span', { className: 'player-badge-yellow', text: '■', ariaLabel: 'Tarjeta amarilla' }));
          }
          if (p.redCard) {
            badges.push(el('span', { className: 'player-badge-red', text: '■', ariaLabel: 'Tarjeta roja' }));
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

          return el(
            'li',
            { className: 'lineup-player' },
            el('span', { className: 'player-jersey', text: p.jersey }),
            el(
              'span',
              { className: 'player-main' },
              el('span', { className: 'player-name', text: p.name }),
              p.position && p.starter ? el('span', { className: 'player-pos', text: p.position }) : null,
            ),
            el('span', { className: 'player-badges' }, ...badges),
          );
        };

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
              ? el('ul', { className: 'lineup-list' }, ...teamLineup.starters.map(renderPlayerRow))
              : null,
            teamLineup.subs.length
              ? el('p', { className: 'lineup-subhead', text: `Suplentes (${teamLineup.subs.length})` })
              : null,
            teamLineup.subs.length
              ? el('ul', { className: 'lineup-list' }, ...teamLineup.subs.map(renderPlayerRow))
              : null,
          ),
        );

        panelContent.appendChild(el('div', { className: 'lineups-grid' }, ...cards));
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
          { className: 'schedule-item' },
          el('span', { className: 'schedule-date', text: App.config.formatShortDate(m.dateKeyLocal) }),
          el(
            'div',
            { className: 'schedule-matchup' },
            el('span', { className: 'schedule-side', text: isHome ? 'LOC' : 'VIS' }),
            createCrest(opp, 20),
            el('span', { className: 'schedule-opponent', text: opp.name }),
          ),
          el('div', { className: 'schedule-result' }, ...rightNodes),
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

  function createStandingsView(standingsData, followedSet) {
    const frag = document.createDocumentFragment();
    const groups = standingsData?.groups || [];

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
            standingsData.seasonName
              ? el('span', { className: 'league-group-count', text: standingsData.seasonName })
              : null,
          ),
          tableWrap,
          legend,
        ),
      );
    });

    return frag;
  }

  function createSettingsDialogBody(prefs, notifInfo) {
    const frag = document.createDocumentFragment();
    const enabledSet = new Set(prefs.enabledLeagues);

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
          el('h3', { className: 'detail-heading', text: 'Mis ligas en portada (orden y visibilidad)' }),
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

  App.dom = {
    el,
    createStarSvg,
    createCrest,
    createSkeletonFeed,
    createLeagueGroup,
    createTeamCard,
    createSidebarTeamItem,
    createFollowedTeamCard,
    createMatchDialogBody,
    createTeamDialogBody,
    createStandingsView,
    createSettingsDialogBody,
    createInstallDialogBody,
    createEmptyState,
    createNoticeBanner,
  };
})();
