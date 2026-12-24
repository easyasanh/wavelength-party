import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Eye,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { HostNetwork, LOBBY_URL, readLobbyLaunch } from '../net/hostNet';
import {
  addOrReconnectPlayer,
  buildPlayerView,
  createInitialState,
  forceAdvance,
  kickPlayerFromState,
  markPlayerDisconnected,
  nextRound,
  rerollCard,
  resetToLobby,
  startGame,
  submitClue,
  submitLeftRight,
  togglePlayerTeam,
  updateGuess,
  updateSettings,
} from '../game/engine';
import { useStrings } from '../i18n';
import LangToggle from './LangToggle';
import WavelengthDial from './WavelengthDial';

export default function HostView({ roomCode, fromLobby, lang, onChangeLang, onExit }) {
  const t = useStrings(lang);
  const [gameState, setGameState] = useState(() => createInitialState(roomCode));
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [hostReady, setHostReady] = useState(false);
  const [netError, setNetError] = useState('');
  const [revealOpen, setRevealOpen] = useState(false);

  const netRef = useRef(null);
  const stateRef = useRef(gameState);
  stateRef.current = gameState;

  const joinUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?room=${encodeURIComponent(roomCode)}&lang=${lang}`;
  }, [roomCode, lang]);

  // Generate QR code
  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#090a14', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  // Trigger smooth shutter open animation shortly after entering REVEAL
  useEffect(() => {
    if (gameState.phase === 'REVEAL') {
      setRevealOpen(false);
      const id = setTimeout(() => setRevealOpen(true), 120);
      return () => clearTimeout(id);
    }
    setRevealOpen(false);
  }, [gameState.phase, gameState.roundIndex]);

  // Load settings from lobby launch if coming from lobby
  useEffect(() => {
    if (!fromLobby) return;
    let active = true;
    readLobbyLaunch(roomCode).then((launch) => {
      if (!active || !launch) return;
      const incoming = launch.settings || launch;
      const patch = {};
      if (incoming.mode === 'ffa' || incoming.mode === 'teams') patch.mode = incoming.mode;
      if (incoming.rounds !== undefined) patch.rounds = incoming.rounds;
      if (['all', 'universal', 'quirky', 'family'].includes(incoming.deck)) {
        patch.deck = incoming.deck;
      }
      if (Object.keys(patch).length > 0) {
        setGameState((prev) => updateSettings(prev, patch));
      }
    });
    return () => {
      active = false;
    };
  }, [fromLobby, roomCode]);

  // Initialize HostNetwork
  useEffect(() => {
    const net = new HostNetwork({
      roomCode,
      onReady: () => setHostReady(true),
      onError: (err) => setNetError(err?.message || 'Connection error'),
      onPlayerMessage: (playerId, msg) => {
        if (!playerId || !msg) return;
        if (msg.type === 'JOIN') {
          setGameState((prev) =>
            addOrReconnectPlayer(prev, {
              playerId,
              name: msg.name,
              color: msg.color,
            })
          );
        } else if (msg.type === 'ACTION') {
          const { action, payload } = msg;
          setGameState((prev) => {
            switch (action) {
              case 'SWITCH_TEAM':
                return prev.phase === 'LOBBY' ? togglePlayerTeam(prev, playerId) : prev;
              case 'REROLL_CARD':
                return prev.round?.psychicId === playerId ? rerollCard(prev) : prev;
              case 'SUBMIT_CLUE':
                return prev.round?.psychicId === playerId
                  ? submitClue(prev, payload || {})
                  : prev;
              case 'UPDATE_GUESS':
                return updateGuess(prev, playerId, payload?.value, Boolean(payload?.locked));
              case 'SUBMIT_LEFT_RIGHT':
                return submitLeftRight(prev, playerId, payload?.side);
              default:
                return prev;
            }
          });
        }
      },
      onPlayerDisconnect: (playerId) => {
        setGameState((prev) => markPlayerDisconnected(prev, playerId));
      },
    });

    netRef.current = net;
    return () => {
      net.destroy();
      netRef.current = null;
    };
  }, [roomCode]);

  // Broadcast personalized spoiler-free state to all players
  useEffect(() => {
    const net = netRef.current;
    if (!net) return;
    for (const p of gameState.players) {
      net.sendToPlayer(p.id, {
        type: 'STATE',
        state: buildPlayerView(gameState, p.id),
        ts: Date.now(),
      });
    }
  }, [gameState]);

  const handleBackToLobby = async () => {
    const net = netRef.current;
    const ids = stateRef.current.players.map((p) => p.id);
    if (net) {
      await net.returnAllToLobby(ids);
    }
    if (window.self !== window.top) {
      window.parent.postMessage({ type: 'HARIZ_RETURN_LOBBY' }, '*');
      return;
    }
    window.location.href = `${LOBBY_URL}/?host=1&room=${encodeURIComponent(roomCode)}&lang=${lang}`;
  };

  const handleKick = (playerId) => {
    netRef.current?.kickPlayer(playerId);
    setGameState((prev) => kickPlayerFromState(prev, playerId));
  };

  const { phase, settings, players, round, teamScores } = gameState;
  const psychic = round ? players.find((p) => p.id === round.psychicId) : null;
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  const canStart =
    settings.mode === 'ffa'
      ? players.length >= 2
      : players.some((p) => p.team === 'red') && players.some((p) => p.team === 'blue');

  const cardLeft = round?.card?.left?.[lang] || round?.card?.left?.en || '';
  const cardRight = round?.card?.right?.[lang] || round?.card?.right?.en || '';

  const teamName = (team) => (team === 'red' ? t.teamRed : t.teamBlue);

  // Build markers for reveal in FFA mode
  const revealMarkers = useMemo(() => {
    if (phase !== 'REVEAL' || !round || settings.mode !== 'ffa') return [];
    return players
      .filter((p) => p.id !== round.psychicId && round.guesses[p.id])
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        value: round.guesses[p.id].value,
        points: round.results?.playerScores?.[p.id]?.points ?? 0,
      }));
  }, [phase, round, settings.mode, players]);

  const lockedGuessersCount = round
    ? Object.values(round.guesses || {}).filter((g) => g.locked).length
    : 0;
  const totalGuessersCount = round
    ? players.filter((p) => p.id !== round.psychicId).length
    : 0;

  return (
    <div className="host-shell">
      {/* Top Bar */}
      <header className="host-topbar">
        <div className="host-brand" onClick={phase === 'LOBBY' && !fromLobby ? onExit : undefined}>
          <Radio size={22} className="accent-pink" />
          <span className="host-brand-title">{t.title}</span>
          <span className="room-pill">{roomCode}</span>
          {phase !== 'LOBBY' && phase !== 'GAME_OVER' && (
            <span className="round-pill">
              {t.roundOf(gameState.roundIndex + 1, gameState.totalRounds)}
            </span>
          )}
        </div>

        <div className="host-topbar-actions">
          <LangToggle lang={lang} onChange={onChangeLang} />
          <button type="button" className="btn-ghost btn-sm" onClick={handleBackToLobby}>
            <ArrowLeft size={16} />
            {t.backToLobby}
          </button>
        </div>
      </header>

      {netError && <div className="error-banner">{netError}</div>}

      {/* ===================== LOBBY ===================== */}
      {phase === 'LOBBY' && (
        <main className="host-lobby-grid">
          {/* Left: QR + Settings */}
          <section className="glass-card lobby-join-panel">
            <div className="qr-block">
              <div className="qr-frame">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Join QR Code" className="qr-img" />
                ) : (
                  <div className="qr-placeholder">…</div>
                )}
              </div>
              <div className="qr-info">
                <div className="muted-label">{t.roomCode}</div>
                <div className="big-room-code">{roomCode}</div>
                <p className="qr-hint">{t.scanToJoin}</p>
                <div className="join-url-pill">{window.location.host}</div>
              </div>
            </div>

            <div className="settings-section">
              <h3 className="section-heading">{t.settings}</h3>

              {/* Mode */}
              <div className="setting-group">
                <label className="setting-label">{t.modeLabel}</label>
                <div className="segmented-grid two-col">
                  <button
                    type="button"
                    className={`seg-card ${settings.mode === 'ffa' ? 'active' : ''}`}
                    onClick={() => setGameState((s) => updateSettings(s, { mode: 'ffa' }))}
                  >
                    <span className="seg-title">{t.modeFfa}</span>
                    <span className="seg-desc">{t.modeFfaDesc}</span>
                  </button>
                  <button
                    type="button"
                    className={`seg-card ${settings.mode === 'teams' ? 'active' : ''}`}
                    onClick={() => setGameState((s) => updateSettings(s, { mode: 'teams' }))}
                  >
                    <span className="seg-title">{t.modeTeams}</span>
                    <span className="seg-desc">{t.modeTeamsDesc}</span>
                  </button>
                </div>
              </div>

              {/* Rounds */}
              <div className="setting-group">
                <label className="setting-label">{t.roundsLabel}</label>
                <div className="pill-row">
                  {[5, 8, 12, 'per_player'].map((opt) => (
                    <button
                      key={String(opt)}
                      type="button"
                      className={`opt-pill ${settings.rounds === opt ? 'active' : ''}`}
                      onClick={() => setGameState((s) => updateSettings(s, { rounds: opt }))}
                    >
                      {opt === 'per_player' ? t.roundsPerPlayer : opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Deck */}
              <div className="setting-group">
                <label className="setting-label">{t.deckLabel}</label>
                <div className="pill-row">
                  {[
                    { id: 'all', label: t.deckAll },
                    { id: 'universal', label: t.deckUniversal },
                    { id: 'quirky', label: t.deckQuirky },
                    { id: 'family', label: t.deckFamily },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`opt-pill ${settings.deck === d.id ? 'active' : ''}`}
                      onClick={() => setGameState((s) => updateSettings(s, { deck: d.id }))}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Right: Players + Start */}
          <section className="glass-card lobby-players-panel">
            <div className="panel-header">
              <h3 className="section-heading">
                <Users size={20} /> {t.players} ({players.length})
              </h3>
              {!hostReady && <span className="muted-sm">{t.connecting}</span>}
            </div>

            {players.length === 0 ? (
              <div className="empty-players">
                <Radio size={40} className="pulse-icon" />
                <p>{t.waitingPlayers}</p>
              </div>
            ) : (
              <div className="player-grid">
                {players.map((p) => (
                  <div
                    key={p.id}
                    className={`player-chip ${!p.connected ? 'disconnected' : ''}`}
                    style={{ '--p-color': p.color }}
                  >
                    <span className="player-dot" style={{ background: p.color }} />
                    <span className="player-name">{p.name}</span>
                    {settings.mode === 'teams' && (
                      <button
                        type="button"
                        className={`team-badge team-${p.team}`}
                        onClick={() => setGameState((s) => togglePlayerTeam(s, p.id))}
                        title={t.switchTeam}
                      >
                        {p.team === 'red' ? t.teamRed : t.teamBlue}
                      </button>
                    )}
                    <button
                      type="button"
                      className="kick-btn"
                      onClick={() => handleKick(p.id)}
                      title={t.kick}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="lobby-footer">
              {!canStart && (
                <p className="start-hint">
                  {settings.mode === 'ffa' ? t.needTwoPlayers : t.needTeamPlayers}
                </p>
              )}
              <button
                type="button"
                className="btn-primary btn-xl full-width"
                disabled={!canStart}
                onClick={() => setGameState((s) => startGame(s))}
              >
                <Play size={22} />
                {t.startGame}
              </button>
            </div>
          </section>
        </main>
      )}

      {/* ===================== IN-GAME PHASES ===================== */}
      {(phase === 'PSYCHIC_CLUE' ||
        phase === 'GUESSING' ||
        phase === 'LEFT_RIGHT' ||
        phase === 'REVEAL') &&
        round && (
          <main className="host-game-layout">
            <div className="host-stage">
              {/* Top Status / Clue Banner */}
              <div className="stage-banner">
                <div className="psychic-tag" style={{ '--p-color': psychic?.color || '#a855f7' }}>
                  <Sparkles size={16} />
                  <span>
                    {t.psychic}: <strong>{psychic?.name}</strong>
                  </span>
                  {settings.mode === 'teams' && round.activeTeam && (
                    <span className={`team-badge team-${round.activeTeam}`}>
                      {teamName(round.activeTeam)}
                    </span>
                  )}
                </div>

                {phase === 'PSYCHIC_CLUE' && (
                  <div className="clue-hero thinking">
                    <h2 className="thinking-title">{t.psychicThinking(psychic?.name || '')}</h2>
                    <p className="thinking-sub">{t.psychicThinkingSub}</p>
                  </div>
                )}

                {(phase === 'GUESSING' || phase === 'LEFT_RIGHT' || phase === 'REVEAL') && (
                  <div className="clue-hero">
                    <div className="clue-eyebrow">{t.clueLabel}</div>
                    <div className="clue-text">
                      {round.clue ? `“${round.clue}”` : t.clueSpoken(psychic?.name || '')}
                    </div>
                  </div>
                )}
              </div>

              {/* Center Wavelength Dial */}
              <div className="stage-dial-area">
                <WavelengthDial
                  target={phase === 'REVEAL' ? round.target : null}
                  revealed={phase === 'REVEAL' && revealOpen}
                  needleValue={
                    settings.mode === 'teams' &&
                    (phase === 'GUESSING' || phase === 'LEFT_RIGHT' || phase === 'REVEAL')
                      ? round.teamGuess
                      : null
                  }
                  needleColor={
                    round.activeTeam === 'blue' ? '#38bdf8' : '#ff2d78'
                  }
                  markers={revealMarkers}
                  leftLabel={cardLeft}
                  rightLabel={cardRight}
                  size="large"
                />
              </div>

              {/* Phase Controls & Feedback */}
              <div className="stage-controls">
                {phase === 'PSYCHIC_CLUE' && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setGameState((s) => rerollCard(s))}
                  >
                    <RefreshCw size={18} />
                    {t.newCard}
                  </button>
                )}

                {phase === 'GUESSING' && settings.mode === 'ffa' && (
                  <div className="guessing-bar">
                    <div className="lock-pills">
                      {players
                        .filter((p) => p.id !== round.psychicId)
                        .map((p) => {
                          const locked = Boolean(round.guesses[p.id]?.locked);
                          return (
                            <span
                              key={p.id}
                              className={`lock-pill ${locked ? 'locked' : ''}`}
                              style={{ '--p-color': p.color }}
                            >
                              <span className="player-dot" style={{ background: p.color }} />
                              {p.name}
                              {locked && <Check size={14} />}
                            </span>
                          );
                        })}
                    </div>
                    <div className="guessing-actions">
                      <span className="muted-sm">
                        {t.lockedInCount(lockedGuessersCount, totalGuessersCount)}
                      </span>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => setGameState((s) => forceAdvance(s))}
                      >
                        <Eye size={18} />
                        {t.revealNow}
                      </button>
                    </div>
                  </div>
                )}

                {phase === 'GUESSING' && settings.mode === 'teams' && (
                  <div className="guessing-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setGameState((s) => forceAdvance(s))}
                    >
                      <Check size={18} />
                      {t.lockAndContinue}
                    </button>
                  </div>
                )}

                {phase === 'LEFT_RIGHT' && (
                  <div className="left-right-banner">
                    <p className="lr-prompt">
                      {t.leftRightPrompt(
                        teamName(round.activeTeam === 'red' ? 'blue' : 'red')
                      )}
                    </p>
                    <div className="lr-host-btns">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setGameState((s) => submitLeftRight(s, null, 'left'))}
                      >
                        <ArrowLeft size={18} /> {t.leftBtn}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setGameState((s) => submitLeftRight(s, null, 'right'))}
                      >
                        {t.rightBtn} <ArrowRight size={18} />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => setGameState((s) => forceAdvance(s))}
                      >
                        {t.skipBonus}
                      </button>
                    </div>
                  </div>
                )}

                {phase === 'REVEAL' && round.results && (
                  <div className="reveal-footer">
                    {round.results.mode === 'ffa' ? (
                      <div className="reveal-cards-row">
                        {players
                          .filter((p) => p.id !== round.psychicId)
                          .map((p) => {
                            const r = round.results.playerScores[p.id];
                            const pts = r?.points ?? 0;
                            return (
                              <div
                                key={p.id}
                                className={`reveal-score-pill pts-${pts}`}
                                style={{ '--p-color': p.color }}
                              >
                                <span className="player-dot" style={{ background: p.color }} />
                                <span className="rsp-name">{p.name}</span>
                                <span className="rsp-pts">
                                  +{pts} {t.pts}
                                </span>
                              </div>
                            );
                          })}
                        {psychic && (
                          <div className="reveal-score-pill psychic-pts-pill">
                            <Sparkles size={14} />
                            <span className="rsp-name">{psychic.name}</span>
                            <span className="rsp-pts">
                              +{round.results.psychicPoints} {t.pts}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="team-reveal-summary">
                        <div className={`team-pts-big pts-${round.results.activePoints}`}>
                          {teamName(round.results.activeTeam)}: +{round.results.activePoints}{' '}
                          {t.pts}
                        </div>
                        {round.results.bonusBlockedByBullseye && (
                          <div className="bonus-note gold">{t.teamBonusBlocked}</div>
                        )}
                        {!round.results.bonusBlockedByBullseye && round.leftRightChoice && (
                          <div className={`bonus-note ${round.results.oppHit ? 'mint' : 'muted'}`}>
                            {round.results.oppHit
                              ? t.teamBonusHit(teamName(round.results.oppTeam))
                              : t.teamBonusMiss(teamName(round.results.oppTeam))}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn-primary btn-lg"
                      onClick={() => setGameState((s) => nextRound(s))}
                    >
                      {gameState.roundIndex + 1 >= gameState.totalRounds
                        ? t.seeFinalResults
                        : t.nextRound}
                      <ArrowRight size={20} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar Scoreboard */}
            <aside className="glass-card host-scoreboard">
              <h3 className="section-heading">
                <Trophy size={18} className="accent-gold" /> {t.scoreboard}
              </h3>

              {settings.mode === 'teams' ? (
                <div className="team-scoreboard">
                  <div className="team-score-card team-red">
                    <span className="ts-name">{t.teamRed}</span>
                    <span className="ts-val">{teamScores.red}</span>
                  </div>
                  <div className="team-score-card team-blue">
                    <span className="ts-name">{t.teamBlue}</span>
                    <span className="ts-val">{teamScores.blue}</span>
                  </div>
                  <div className="team-rosters">
                    {players.map((p) => (
                      <div key={p.id} className="mini-roster-row">
                        <span className={`mini-team-dot team-${p.team}`} />
                        <span>{p.name}</span>
                        {p.id === round.psychicId && <Sparkles size={13} className="accent-gold" />}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="ffa-scoreboard">
                  {sortedPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`score-row ${p.id === round.psychicId ? 'is-psychic' : ''}`}
                    >
                      <span className="score-rank">#{idx + 1}</span>
                      <span className="player-dot" style={{ background: p.color }} />
                      <span className="score-name">{p.name}</span>
                      <span className="score-val">{p.score}</span>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </main>
        )}

      {/* ===================== GAME OVER ===================== */}
      {phase === 'GAME_OVER' && (
        <main className="gameover-screen">
          <div className="glass-card gameover-card">
            <Crown size={54} className="accent-gold crown-bounce" />
            <h1 className="gameover-title">{t.gameOver}</h1>

            {settings.mode === 'teams' ? (
              <>
                <p className="gameover-sub">
                  {teamScores.red === teamScores.blue
                    ? t.tieBanner
                    : t.winnerBanner(teamScores.red > teamScores.blue ? t.teamRed : t.teamBlue)}
                </p>
                <div className="final-teams-row">
                  <div className="team-score-card team-red big">
                    <span className="ts-name">{t.teamRed}</span>
                    <span className="ts-val">{teamScores.red}</span>
                  </div>
                  <div className="team-score-card team-blue big">
                    <span className="ts-name">{t.teamBlue}</span>
                    <span className="ts-val">{teamScores.blue}</span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className="gameover-sub">
                  {sortedPlayers.length >= 2 && sortedPlayers[0].score === sortedPlayers[1].score
                    ? t.tieBanner
                    : t.winnerBanner(sortedPlayers[0]?.name || '')}
                </p>
                <div className="podium-list">
                  {sortedPlayers.map((p, idx) => (
                    <div key={p.id} className={`podium-row rank-${idx + 1}`}>
                      <span className="podium-rank">#{idx + 1}</span>
                      <span className="player-dot" style={{ background: p.color }} />
                      <span className="podium-name">{p.name}</span>
                      {p.bullseyes > 0 && (
                        <span className="bullseye-chip">🎯 ×{p.bullseyes}</span>
                      )}
                      <span className="podium-score">
                        {p.score} {t.pts}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="gameover-actions">
              <button
                type="button"
                className="btn-primary btn-lg"
                onClick={() => setGameState((s) => resetToLobby(s))}
              >
                <RotateCcw size={20} />
                {t.playAgain}
              </button>
              <button type="button" className="btn-ghost btn-lg" onClick={handleBackToLobby}>
                <ArrowLeft size={20} />
                {t.backToLobby}
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
