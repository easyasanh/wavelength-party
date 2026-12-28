import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mic,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ClientNetwork,
  clearSession,
  generatePlayerId,
  loadSession,
  saveSession,
} from '../net/playerNet';
import { PLAYER_COLORS } from '../game/engine';
import { playDialTick, playLockClick } from '../audio/sfx';
import { useStrings } from '../i18n';
import LangToggle from './LangToggle';
import WavelengthDial from './WavelengthDial';

export default function PlayerView({
  initialRoom = '',
  initialPlayerId = '',
  initialName = '',
  initialColor = '',
  fromLobby = false,
  isEmbedded = false,
  lang,
  onChangeLang,
  onExit,
}) {
  const t = useStrings(lang);

  const saved = useRef(loadSession()).current;
  const shouldAutoJoin = Boolean(initialRoom && initialName && (fromLobby || initialPlayerId));

  const [roomInput, setRoomInput] = useState(
    (initialRoom || saved?.roomCode || '').toUpperCase()
  );
  const [nameInput, setNameInput] = useState(initialName || saved?.name || '');
  const [colorInput, setColorInput] = useState(
    initialColor || saved?.color || PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]
  );
  const [playerId] = useState(
    () => initialPlayerId || saved?.playerId || generatePlayerId()
  );

  const [joined, setJoined] = useState(shouldAutoJoin);
  const [status, setStatus] = useState('idle'); // idle | connecting | connected | reconnecting | not_found
  const [kicked, setKicked] = useState(false);
  const [view, setView] = useState(null);

  // Local interactive states
  const [clueInput, setClueInput] = useState('');
  const [localDial, setLocalDial] = useState(50);

  const netRef = useRef(null);
  const lastTeamSyncRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastLocalInputAtRef = useRef(0);
  const localDialRef = useRef(localDial);
  localDialRef.current = localDial;
  const langRef = useRef(lang);
  langRef.current = lang;

  // Reset local inputs on new round
  const roundNum = view?.round?.number;
  useEffect(() => {
    setClueInput('');
    setLocalDial(50);
    isDraggingRef.current = false;
    lastLocalInputAtRef.current = 0;
  }, [roundNum]);

  // Keep localDial synced with teamGuess in teams mode when someone else moves it,
  // while ignoring echoed Firebase updates during local drag + cooldown window.
  useEffect(() => {
    if (view?.settings?.mode !== 'teams' || typeof view?.round?.teamGuess !== 'number') {
      return;
    }
    if (isDraggingRef.current || Date.now() - lastLocalInputAtRef.current < 480) {
      return;
    }
    setLocalDial(view.round.teamGuess);
  }, [view?.round?.teamGuess, view?.settings?.mode]);

  // Connect to Firebase when joined
  useEffect(() => {
    if (!joined) return;
    const cleanRoom = roomInput.trim().toUpperCase();
    const cleanName = nameInput.trim() || 'Player';
    if (!cleanRoom) return;

    saveSession({
      roomCode: cleanRoom,
      playerId,
      name: cleanName,
      color: colorInput,
    });

    const net = new ClientNetwork({
      roomCode: cleanRoom,
      playerId,
      name: cleanName,
      color: colorInput,
      fromLobby,
      onStatusChange: (s) => setStatus(s),
      onState: (nextState) => setView(nextState),
      onKicked: () => {
        setKicked(true);
        setJoined(false);
        setView(null);
      },
      onReturnLobby: (msg) => {
        if (isEmbedded || window.location.search.includes('embed=1') || window.parent !== window) {
          window.parent.postMessage({ type: 'HARIZ_RETURN_LOBBY' }, '*');
          return;
        }
        const lobbyUrl = msg?.lobbyUrl || 'https://boardroomarcade.com';
        const rc = msg?.roomCode || cleanRoom;
        const targetUrl = `${lobbyUrl}/?room=${encodeURIComponent(rc)}&pid=${encodeURIComponent(
          playerId
        )}&name=${encodeURIComponent(cleanName)}&color=${encodeURIComponent(
          colorInput
        )}&lang=${langRef.current}`;
        window.location.href = targetUrl;
      },
    });

    netRef.current = net;
    return () => {
      net.destroy();
      netRef.current = null;
    };
  }, [joined, roomInput, nameInput, colorInput, playerId, fromLobby, isEmbedded]);

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    if (!roomInput.trim() || !nameInput.trim()) return;
    setKicked(false);
    setJoined(true);
  };

  const handleLeave = () => {
    clearSession();
    netRef.current?.destroy();
    setJoined(false);
    setView(null);
    setStatus('idle');
    onExit?.();
  };

  const handleDialChange = (val) => {
    setLocalDial(val);
    localDialRef.current = val;
    lastLocalInputAtRef.current = Date.now();
    playDialTick(val);
    if (view?.settings?.mode === 'teams') {
      const now = Date.now();
      if (now - lastTeamSyncRef.current > 90) {
        lastTeamSyncRef.current = now;
        netRef.current?.sendAction('UPDATE_GUESS', { value: val, locked: false });
      }
    }
  };

  const handleDragStateChange = (dragging) => {
    isDraggingRef.current = dragging;
    lastLocalInputAtRef.current = Date.now();
    if (!dragging && view?.settings?.mode === 'teams') {
      netRef.current?.sendAction('UPDATE_GUESS', {
        value: localDialRef.current,
        locked: false,
      });
    }
  };

  const handleLockGuess = () => {
    playLockClick();
    netRef.current?.sendAction('UPDATE_GUESS', { value: localDial, locked: true });
  };

  const handleSendClue = (spoken = false) => {
    playLockClick();
    netRef.current?.sendAction('SUBMIT_CLUE', {
      clueText: spoken ? '' : clueInput,
      spoken,
    });
  };

  // ===================== JOIN FORM =====================
  if (!joined) {
    return (
      <div className="player-shell">
        <header className="player-topbar">
          <button type="button" className="btn-ghost btn-sm" onClick={onExit}>
            <ArrowLeft size={16} />
          </button>
          <span className="player-brand">{t.title}</span>
          <LangToggle lang={lang} onChange={onChangeLang} />
        </header>

        <main className="player-join-wrap">
          <form className="glass-card join-form" onSubmit={handleJoinSubmit}>
            <div className="join-header">
              <Radio size={28} className="accent-pink" />
              <h2>{t.joinTitle}</h2>
            </div>

            {kicked && <div className="error-banner">{t.kickedMsg}</div>}

            <div className="field">
              <label htmlFor="wl-room-input">{t.roomCode}</label>
              <input
                id="wl-room-input"
                type="text"
                maxLength={6}
                value={roomInput}
                onChange={(e) =>
                  setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
                className="input-code"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="wl-name-input">{t.nameLabel}</label>
              <input
                id="wl-name-input"
                type="text"
                maxLength={20}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>{t.colorLabel}</label>
              <div className="color-picker-row">
                {PLAYER_COLORS.slice(0, 7).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`color-swatch ${colorInput === c ? 'active' : ''}`}
                    style={{ background: c }}
                    onClick={() => setColorInput(c)}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary btn-lg full-width"
              disabled={!roomInput.trim() || !nameInput.trim()}
            >
              {t.joinGameBtn}
            </button>
          </form>
        </main>
      </div>
    );
  }

  // ===================== CONNECTING / NOT FOUND =====================
  if (!view || status === 'not_found') {
    return (
      <div className="player-shell">
        <header className="player-topbar">
          <span className="player-brand">{t.title}</span>
          <LangToggle lang={lang} onChange={onChangeLang} />
        </header>

        <main className="player-center-card">
          <div className="glass-card status-card">
            {status === 'not_found' ? (
              <>
                <WifiOff size={40} className="accent-pink" />
                <p>{t.roomNotFound}</p>
                <div
                  style={{
                    display: 'flex',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                  }}
                >
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => netRef.current?.reconnect()}
                  >
                    {t.tryAgain}
                  </button>
                  {!fromLobby && !isEmbedded && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setJoined(false);
                        setStatus('idle');
                      }}
                    >
                      {lang === 'fr' ? 'Changer de salle' : 'Change Room'}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <Radio size={40} className="pulse-icon accent-pink" />
                <p>{status === 'reconnecting' ? t.reconnecting : t.connecting}</p>
                <span className="room-pill">{roomInput}</span>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ===================== CONNECTED GAMEPLAY =====================
  const { phase, settings, me, round } = view;
  const cardLeft = round?.card?.left?.[lang] || round?.card?.left?.en || '';
  const cardRight = round?.card?.right?.[lang] || round?.card?.right?.en || '';
  const myTeam = me?.team || 'red';
  const teamName = (team) => (team === 'red' ? t.teamRed : t.teamBlue);

  const myResult =
    phase === 'REVEAL' && round?.results
      ? round.results.mode === 'ffa'
        ? round.results.playerScores?.[playerId]
        : null
      : null;

  const pointsLabel = (pts) => {
    if (pts === 4) return t.bullseye;
    if (pts === 3) return t.closeCall;
    if (pts === 2) return t.onTarget;
    return t.missed;
  };

  return (
    <div className="player-shell">
      <header className="player-topbar">
        <div className="player-identity">
          <span className="player-dot" style={{ background: me?.color || colorInput }} />
          <span className="player-id-name">{me?.name || nameInput}</span>
          {status === 'connected' ? (
            <Wifi size={14} className="accent-mint" />
          ) : (
            <WifiOff size={14} className="accent-pink" />
          )}
        </div>
        <div className="player-topbar-right">
          <LangToggle lang={lang} onChange={onChangeLang} />
          {!fromLobby && !isEmbedded && phase === 'LOBBY' && (
            <button type="button" className="btn-ghost btn-xs" onClick={handleLeave}>
              {t.leaveRoom}
            </button>
          )}
        </div>
      </header>

      <main className="player-main">
        {/* ---------- LOBBY ---------- */}
        {phase === 'LOBBY' && (
          <div className="glass-card player-card center-stack">
            <div className="big-avatar" style={{ background: me?.color || colorInput }}>
              {(me?.name || nameInput).slice(0, 1).toUpperCase()}
            </div>
            <h2>{t.youAreIn}</h2>
            <p className="muted">{t.waitingHostStart}</p>
            {!isEmbedded && <div className="room-pill">{view.roomCode}</div>}

            {settings.mode === 'teams' && (
              <div className="player-team-box">
                <span className={`team-badge team-${myTeam}`}>{teamName(myTeam)}</span>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => netRef.current?.sendAction('SWITCH_TEAM')}
                >
                  {t.switchTeam}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ---------- PSYCHIC CLUE ---------- */}
        {phase === 'PSYCHIC_CLUE' && round && (
          <div className="glass-card player-card">
            <div className="round-eyebrow">
              {t.roundOf(view.roundIndex + 1, view.totalRounds)}
            </div>

            {round.isPsychic ? (
              <div className="psychic-panel">
                <div className="psychic-badge-big">
                  <Sparkles size={18} />
                  {t.youArePsychic}
                </div>
                <p className="muted-sm">{t.psychicHint}</p>

                <WavelengthDial
                  target={round.target}
                  revealed={true}
                  leftLabel={cardLeft}
                  rightLabel={cardRight}
                  size="compact"
                />

                <div className="clue-form">
                  <div className="field full-width">
                    <label htmlFor="psychic-clue-input" className="clue-input-label">
                      {t.clueInputLabel}
                    </label>
                    <input
                      id="psychic-clue-input"
                      type="text"
                      maxLength={80}
                      value={clueInput}
                      onChange={(e) => setClueInput(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-primary full-width"
                    disabled={!clueInput.trim()}
                    onClick={() => handleSendClue(false)}
                  >
                    <Send size={18} />
                    {t.sendClueBtn}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary full-width"
                    onClick={() => handleSendClue(true)}
                  >
                    <Mic size={18} />
                    {t.saidClueBtn}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => netRef.current?.sendAction('REROLL_CARD')}
                  >
                    <RefreshCw size={15} />
                    {t.newCard}
                  </button>
                </div>
              </div>
            ) : (
              <div className="center-stack">
                <div className="spectrum-mini-card">
                  <span>← {cardLeft}</span>
                  <span>{cardRight} →</span>
                </div>
                <Radio size={36} className="pulse-icon accent-gold" />
                <h3>{t.waitForPsychic(round.psychicName)}</h3>
              </div>
            )}
          </div>
        )}

        {/* ---------- GUESSING ---------- */}
        {phase === 'GUESSING' && round && (
          <div className="glass-card player-card">
            <div className="player-clue-box">
              <span className="clue-eyebrow">{t.clueLabel}</span>
              <div className="player-clue-text">
                {round.clue ? `“${round.clue}”` : t.clueSpoken(round.psychicName)}
              </div>
            </div>

            {round.isPsychic ? (
              <div className="center-stack">
                <WavelengthDial
                  target={round.target}
                  revealed={true}
                  needleValue={settings.mode === 'teams' ? round.teamGuess : null}
                  needleColor={round.activeTeam === 'blue' ? '#2ec4b6' : '#d64545'}
                  leftLabel={cardLeft}
                  rightLabel={cardRight}
                  size="compact"
                />
                <p className="muted">{t.psychicWaitingGuessers}</p>
                {settings.mode === 'ffa' && (
                  <div className="round-pill">
                    {t.lockedInCount(round.lockedCount, round.totalGuessers)}
                  </div>
                )}
              </div>
            ) : settings.mode === 'teams' && myTeam !== round.activeTeam ? (
              <div className="center-stack">
                <div className="spectrum-mini-card">
                  <span>← {cardLeft}</span>
                  <span>{cardRight} →</span>
                </div>
                <Radio size={34} className="pulse-icon accent-mint" />
                <h3>{t.opposingTeamWait(teamName(round.activeTeam))}</h3>
              </div>
            ) : settings.mode === 'ffa' && round.myGuess?.locked ? (
              <div className="center-stack">
                <WavelengthDial
                  revealed={false}
                  needleValue={round.myGuess.value}
                  needleColor={me?.color || colorInput}
                  leftLabel={cardLeft}
                  rightLabel={cardRight}
                  size="compact"
                />
                <div className="locked-banner">
                  <Check size={20} /> {t.guessLocked}
                </div>
                <p className="muted-sm">
                  {t.waitingOthers} ({t.lockedInCount(round.lockedCount, round.totalGuessers)})
                </p>
              </div>
            ) : (
              <div className="guesser-panel">
                <p className="muted-sm center-text">
                  {settings.mode === 'teams' ? t.teamDialHint : t.tuneYourDial}
                </p>

                <WavelengthDial
                  revealed={false}
                  needleValue={localDial}
                  needleColor={
                    settings.mode === 'teams'
                      ? round.activeTeam === 'blue'
                        ? '#2ec4b6'
                        : '#d64545'
                      : me?.color || colorInput
                  }
                  interactive={true}
                  onChange={handleDialChange}
                  onDragChange={handleDragStateChange}
                  leftLabel={cardLeft}
                  rightLabel={cardRight}
                  size="compact"
                />

                <div className="slider-wrap">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={localDial}
                    aria-label={settings.mode === 'teams' ? t.teamDialHint : t.tuneYourDial}
                    onPointerDown={() => handleDragStateChange(true)}
                    onPointerUp={() => handleDragStateChange(false)}
                    onPointerCancel={() => handleDragStateChange(false)}
                    onTouchStart={() => handleDragStateChange(true)}
                    onTouchEnd={() => handleDragStateChange(false)}
                    onChange={(e) => handleDialChange(Number(e.target.value))}
                    className="dial-range"
                  />
                </div>

                <button
                  type="button"
                  className="btn-primary btn-lg full-width"
                  onClick={handleLockGuess}
                >
                  <Check size={20} />
                  {settings.mode === 'teams' ? t.lockTeamDialBtn : t.lockGuessBtn}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ---------- LEFT / RIGHT BONUS (Teams) ---------- */}
        {phase === 'LEFT_RIGHT' && round && (
          <div className="glass-card player-card center-stack">
            <div className="player-clue-box full-width">
              <span className="clue-eyebrow">{t.clueLabel}</span>
              <div className="player-clue-text">
                {round.clue ? `“${round.clue}”` : t.clueSpoken(round.psychicName)}
              </div>
            </div>

            <WavelengthDial
              revealed={false}
              needleValue={round.teamGuess}
              needleColor={round.activeTeam === 'blue' ? '#2ec4b6' : '#d64545'}
              leftLabel={cardLeft}
              rightLabel={cardRight}
              size="compact"
            />

            {myTeam !== round.activeTeam ? (
              <>
                <h3 className="accent-gold">{t.guessLeftRightTitle}</h3>
                <p className="muted-sm center-text">{t.guessLeftRightSub}</p>
                <div className="lr-phone-btns">
                  <button
                    type="button"
                    className="btn-primary btn-lg"
                    onClick={() => {
                      playLockClick();
                      netRef.current?.sendAction('SUBMIT_LEFT_RIGHT', { side: 'left' });
                    }}
                  >
                    <ArrowLeft size={20} /> {t.leftBtn}
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-lg"
                    onClick={() => {
                      playLockClick();
                      netRef.current?.sendAction('SUBMIT_LEFT_RIGHT', { side: 'right' });
                    }}
                  >
                    {t.rightBtn} <ArrowRight size={20} />
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">
                {t.waitingOpponents(teamName(round.activeTeam === 'red' ? 'blue' : 'red'))}
              </p>
            )}
          </div>
        )}

        {/* ---------- REVEAL ---------- */}
        {phase === 'REVEAL' && round && (
          <div className="glass-card player-card center-stack">
            <WavelengthDial
              target={round.target}
              revealed={true}
              needleValue={
                settings.mode === 'teams'
                  ? round.teamGuess
                  : round.myGuess?.value ?? null
              }
              needleColor={me?.color || colorInput}
              leftLabel={cardLeft}
              rightLabel={cardRight}
              size="compact"
            />

            {settings.mode === 'ffa' && myResult && (
              <div className={`result-callout pts-${myResult.points}`}>
                <div className="rc-title">
                  {myResult.isPsychic ? t.psychicBonus : pointsLabel(myResult.points)}
                </div>
                <div className="rc-pts">
                  +{myResult.points} {t.pts}
                </div>
              </div>
            )}

            {settings.mode === 'teams' && round.results && (
              <div className={`result-callout pts-${round.results.activePoints}`}>
                <div className="rc-title">{teamName(round.results.activeTeam)}</div>
                <div className="rc-pts">
                  +{round.results.activePoints} {t.pts}
                </div>
              </div>
            )}

            <p className="muted-sm">{t.roundComplete}</p>
          </div>
        )}

        {/* ---------- GAME OVER ---------- */}
        {phase === 'GAME_OVER' && (
          <div className="glass-card player-card center-stack">
            <Trophy size={48} className="accent-gold" />
            <h2>{t.gameOver}</h2>
            {settings.mode === 'ffa' && me && (
              <>
                <div className="final-rank-pill">{t.finalRank(view.myRank)}</div>
                <div className="final-score-big">
                  {me.score} {t.pts}
                </div>
              </>
            )}
            {settings.mode === 'teams' && (
              <div className="final-teams-mini">
                <span className="team-badge team-red">
                  {t.teamRed}: {view.teamScores?.red ?? 0}
                </span>
                <span className="team-badge team-blue">
                  {t.teamBlue}: {view.teamScores?.blue ?? 0}
                </span>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
