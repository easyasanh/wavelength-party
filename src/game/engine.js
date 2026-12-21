import { getCardsForDeck } from '../data/spectrums';

export const PLAYER_COLORS = [
  '#ff2d78',
  '#00e5a0',
  '#ffb800',
  '#38bdf8',
  '#a855f7',
  '#fb7185',
  '#34d399',
  '#f97316',
];

export const DEFAULT_SETTINGS = {
  mode: 'ffa', // 'ffa' | 'teams'
  rounds: 8, // 5 | 8 | 12 | 'per_player'
  deck: 'all', // 'all' | 'universal' | 'quirky' | 'family'
};

export function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function randomTarget() {
  // Keep target between 10 and 90 so the scoring wedges sit nicely inside the semicircle
  return Math.floor(Math.random() * 81) + 10;
}

export function scoreForDistance(dist) {
  if (dist <= 4) return 4;
  if (dist <= 11) return 3;
  if (dist <= 18) return 2;
  return 0;
}

export function createInitialState(roomCode, initialSettings = {}) {
  return {
    roomCode,
    phase: 'LOBBY', // LOBBY | PSYCHIC_CLUE | GUESSING | LEFT_RIGHT | REVEAL | GAME_OVER
    settings: {
      ...DEFAULT_SETTINGS,
      ...initialSettings,
    },
    players: [], // { id, name, color, team: 'red'|'blue', score, bullseyes, connected }
    teamScores: { red: 0, blue: 0 },
    deckQueue: [],
    usedCardIds: [],
    roundIndex: 0,
    totalRounds: 8,
    psychicCursor: 0,
    round: null,
  };
}

export function addOrReconnectPlayer(state, { playerId, name, color }) {
  const cleanName = (name || 'Player').trim().slice(0, 20) || 'Player';
  const existingIdx = state.players.findIndex((p) => p.id === playerId);
  if (existingIdx !== -1) {
    const updated = state.players.map((p, idx) =>
      idx === existingIdx
        ? {
            ...p,
            name: cleanName,
            color: color || p.color,
            connected: true,
          }
        : p
    );
    return { ...state, players: updated };
  }

  const redCount = state.players.filter((p) => p.team === 'red').length;
  const blueCount = state.players.filter((p) => p.team === 'blue').length;
  const assignedTeam = redCount <= blueCount ? 'red' : 'blue';
  const assignedColor =
    color || PLAYER_COLORS[state.players.length % PLAYER_COLORS.length];

  return {
    ...state,
    players: [
      ...state.players,
      {
        id: playerId,
        name: cleanName,
        color: assignedColor,
        team: assignedTeam,
        score: 0,
        bullseyes: 0,
        connected: true,
      },
    ],
  };
}

export function togglePlayerTeam(state, playerId) {
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, team: p.team === 'red' ? 'blue' : 'red' } : p
    ),
  };
}

export function markPlayerDisconnected(state, playerId) {
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p
    ),
  };
}

export function kickPlayerFromState(state, playerId) {
  return {
    ...state,
    players: state.players.filter((p) => p.id !== playerId),
  };
}

export function updateSettings(state, patch) {
  return {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
    },
  };
}

function drawCard(deckQueue, deckName) {
  let queue = [...deckQueue];
  if (queue.length === 0) {
    queue = shuffle(getCardsForDeck(deckName));
  }
  const [card, ...rest] = queue;
  return { card, nextQueue: rest };
}

function pickPsychic(players, mode, roundIndex) {
  if (!players.length) return null;
  if (mode === 'teams') {
    const activeTeam = roundIndex % 2 === 0 ? 'red' : 'blue';
    const teamMembers = players.filter((p) => p.team === activeTeam);
    if (teamMembers.length > 0) {
      const turnForTeam = Math.floor(roundIndex / 2);
      return teamMembers[turnForTeam % teamMembers.length];
    }
  }
  return players[roundIndex % players.length];
}

function buildRound(state, roundIndex, deckQueue) {
  const { card, nextQueue } = drawCard(deckQueue, state.settings.deck);
  const psychic = pickPsychic(state.players, state.settings.mode, roundIndex);
  const activeTeam =
    state.settings.mode === 'teams'
      ? psychic?.team || (roundIndex % 2 === 0 ? 'red' : 'blue')
      : null;

  return {
    nextQueue,
    round: {
      number: roundIndex + 1,
      card,
      target: randomTarget(),
      psychicId: psychic?.id || null,
      activeTeam,
      clue: '',
      clueSpoken: false,
      guesses: {}, // { [playerId]: { value: number, locked: boolean } }
      teamGuess: 50,
      teamLocked: false,
      leftRightChoice: null, // 'left' | 'right' | null
      results: null,
    },
  };
}

export function startGame(state) {
  if (state.players.length < 2) return state;
  if (state.settings.mode === 'teams') {
    const hasRed = state.players.some((p) => p.team === 'red');
    const hasBlue = state.players.some((p) => p.team === 'blue');
    if (!hasRed || !hasBlue) return state;
  }

  const totalRounds =
    state.settings.rounds === 'per_player'
      ? Math.max(state.players.length, 2)
      : Number(state.settings.rounds) || 8;

  const freshPlayers = state.players.map((p) => ({
    ...p,
    score: 0,
    bullseyes: 0,
  }));

  const initialQueue = shuffle(getCardsForDeck(state.settings.deck));
  const baseState = {
    ...state,
    players: freshPlayers,
    teamScores: { red: 0, blue: 0 },
    roundIndex: 0,
    totalRounds,
  };

  const { round, nextQueue } = buildRound(baseState, 0, initialQueue);

  return {
    ...baseState,
    phase: 'PSYCHIC_CLUE',
    deckQueue: nextQueue,
    round,
  };
}

export function rerollCard(state) {
  if (state.phase !== 'PSYCHIC_CLUE' || !state.round) return state;
  const { card, nextQueue } = drawCard(state.deckQueue, state.settings.deck);
  return {
    ...state,
    deckQueue: nextQueue,
    round: {
      ...state.round,
      card,
      target: randomTarget(),
    },
  };
}

export function submitClue(state, { clueText = '', spoken = false }) {
  if (state.phase !== 'PSYCHIC_CLUE' || !state.round) return state;
  const trimmed = (clueText || '').trim().slice(0, 100);
  return {
    ...state,
    phase: 'GUESSING',
    round: {
      ...state.round,
      clue: trimmed,
      clueSpoken: spoken || !trimmed,
    },
  };
}

function finalizeReveal(state) {
  const { round, settings } = state;
  if (!round) return state;

  if (settings.mode === 'ffa') {
    const playerScores = {};
    const guesserPoints = [];

    for (const p of state.players) {
      if (p.id === round.psychicId) continue;
      const g = round.guesses[p.id];
      if (!g) {
        playerScores[p.id] = { guess: null, points: 0, dist: null };
        continue;
      }
      const dist = Math.abs(g.value - round.target);
      const pts = scoreForDistance(dist);
      playerScores[p.id] = { guess: g.value, points: pts, dist };
      guesserPoints.push(pts);
    }

    // Psychic earns rounded average of guessers' points (rewards clear clues!)
    const psychicPoints =
      guesserPoints.length > 0
        ? Math.round(
            guesserPoints.reduce((acc, v) => acc + v, 0) / guesserPoints.length
          )
        : 0;
    if (round.psychicId) {
      playerScores[round.psychicId] = {
        guess: null,
        points: psychicPoints,
        dist: null,
        isPsychic: true,
      };
    }

    const updatedPlayers = state.players.map((p) => {
      const r = playerScores[p.id];
      if (!r) return p;
      return {
        ...p,
        score: p.score + r.points,
        bullseyes: p.bullseyes + (!r.isPsychic && r.points === 4 ? 1 : 0),
      };
    });

    return {
      ...state,
      phase: 'REVEAL',
      players: updatedPlayers,
      round: {
        ...round,
        results: {
          mode: 'ffa',
          playerScores,
          psychicPoints,
        },
      },
    };
  }

  // TEAMS mode
  const activeTeam = round.activeTeam || 'red';
  const oppTeam = activeTeam === 'red' ? 'blue' : 'red';
  const dist = Math.abs(round.teamGuess - round.target);
  const activePoints = scoreForDistance(dist);

  let oppPoints = 0;
  let oppHit = false;
  let bonusBlockedByBullseye = false;

  if (round.leftRightChoice) {
    if (activePoints === 4) {
      bonusBlockedByBullseye = true;
    } else if (
      (round.leftRightChoice === 'left' && round.target < round.teamGuess) ||
      (round.leftRightChoice === 'right' && round.target > round.teamGuess)
    ) {
      oppPoints = 1;
      oppHit = true;
    }
  }

  const nextTeamScores = {
    ...state.teamScores,
    [activeTeam]: (state.teamScores[activeTeam] || 0) + activePoints,
    [oppTeam]: (state.teamScores[oppTeam] || 0) + oppPoints,
  };

  return {
    ...state,
    phase: 'REVEAL',
    teamScores: nextTeamScores,
    round: {
      ...round,
      results: {
        mode: 'teams',
        activeTeam,
        oppTeam,
        activePoints,
        oppPoints,
        oppHit,
        bonusBlockedByBullseye,
        dist,
      },
    },
  };
}

export function updateGuess(state, playerId, value, locked = false) {
  if (state.phase !== 'GUESSING' || !state.round) return state;
  const clamped = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;

  if (state.settings.mode === 'ffa') {
    if (playerId === state.round.psychicId) return state;
    const prev = state.round.guesses[playerId];
    if (prev?.locked) return state;

    const nextGuesses = {
      ...state.round.guesses,
      [playerId]: { value: clamped, locked: Boolean(locked) },
    };

    const nextState = {
      ...state,
      round: {
        ...state.round,
        guesses: nextGuesses,
      },
    };

    // Check if all connected guessers have locked in
    const eligibleGuessers = nextState.players.filter(
      (p) => p.id !== nextState.round.psychicId && p.connected
    );
    const targetList =
      eligibleGuessers.length > 0
        ? eligibleGuessers
        : nextState.players.filter((p) => p.id !== nextState.round.psychicId);

    const allLocked =
      targetList.length > 0 &&
      targetList.every((p) => nextGuesses[p.id]?.locked);

    return allLocked ? finalizeReveal(nextState) : nextState;
  }

  // TEAMS mode: active team's non-psychic players (or any teammate if solo) tune the dial
  const activeTeam = state.round.activeTeam;
  if (player.team !== activeTeam) return state;
  const teamNonPsychics = state.players.filter(
    (p) => p.team === activeTeam && p.id !== state.round.psychicId
  );
  if (teamNonPsychics.length > 0 && playerId === state.round.psychicId) {
    return state;
  }

  const nextState = {
    ...state,
    round: {
      ...state.round,
      teamGuess: clamped,
      teamLocked: Boolean(locked),
    },
  };

  if (locked) {
    return {
      ...nextState,
      phase: 'LEFT_RIGHT',
    };
  }
  return nextState;
}

export function submitLeftRight(state, playerId, side) {
  if (state.phase !== 'LEFT_RIGHT' || !state.round) return state;
  if (side !== 'left' && side !== 'right') return state;
  if (playerId) {
    const player = state.players.find((p) => p.id === playerId);
    if (player && player.team === state.round.activeTeam) return state;
  }
  const nextState = {
    ...state,
    round: {
      ...state.round,
      leftRightChoice: side,
    },
  };
  return finalizeReveal(nextState);
}

export function forceAdvance(state) {
  if (!state.round) return state;
  if (state.phase === 'GUESSING') {
    if (state.settings.mode === 'teams') {
      return {
        ...state,
        phase: 'LEFT_RIGHT',
        round: { ...state.round, teamLocked: true },
      };
    }
    return finalizeReveal(state);
  }
  if (state.phase === 'LEFT_RIGHT') {
    return finalizeReveal(state);
  }
  return state;
}

export function nextRound(state) {
  if (state.phase !== 'REVEAL') return state;
  const nextIdx = state.roundIndex + 1;
  if (nextIdx >= state.totalRounds) {
    return {
      ...state,
      phase: 'GAME_OVER',
    };
  }
  const { round, nextQueue } = buildRound(state, nextIdx, state.deckQueue);
  return {
    ...state,
    phase: 'PSYCHIC_CLUE',
    roundIndex: nextIdx,
    deckQueue: nextQueue,
    round,
  };
}

export function resetToLobby(state) {
  return {
    ...state,
    phase: 'LOBBY',
    teamScores: { red: 0, blue: 0 },
    roundIndex: 0,
    round: null,
    players: state.players.map((p) => ({ ...p, score: 0, bullseyes: 0 })),
  };
}

export function buildPlayerView(state, playerId) {
  const me = state.players.find((p) => p.id === playerId) || null;
  const isPsychic = Boolean(state.round && state.round.psychicId === playerId);
  const canSeeTarget =
    state.phase === 'REVEAL' ||
    state.phase === 'GAME_OVER' ||
    (isPsychic && (state.phase === 'PSYCHIC_CLUE' || state.phase === 'GUESSING' || state.phase === 'LEFT_RIGHT'));

  const psychicPlayer = state.round
    ? state.players.find((p) => p.id === state.round.psychicId) || null
    : null;

  const myGuess = state.round?.guesses?.[playerId] || null;
  const lockedCount = state.round
    ? Object.values(state.round.guesses || {}).filter((g) => g.locked).length
    : 0;
  const totalGuessers = state.round
    ? state.players.filter((p) => p.id !== state.round.psychicId).length
    : 0;

  const sortedPlayers = [...state.players].sort((a, b) => b.score - a.score);
  const myRank = sortedPlayers.findIndex((p) => p.id === playerId) + 1;

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    settings: state.settings,
    me,
    myRank,
    totalRounds: state.totalRounds,
    roundIndex: state.roundIndex,
    teamScores: state.teamScores,
    playerCount: state.players.length,
    round: state.round
      ? {
          number: state.round.number,
          card: state.round.card,
          target: canSeeTarget ? state.round.target : null,
          isPsychic,
          psychicName: psychicPlayer?.name || '',
          psychicColor: psychicPlayer?.color || '#a855f7',
          activeTeam: state.round.activeTeam,
          clue: state.round.clue,
          clueSpoken: state.round.clueSpoken,
          myGuess,
          teamGuess: state.round.teamGuess,
          teamLocked: state.round.teamLocked,
          leftRightChoice: state.round.leftRightChoice,
          lockedCount,
          totalGuessers,
          results: state.phase === 'REVEAL' ? state.round.results : null,
        }
      : null,
  };
}
