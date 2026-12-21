import React, { useMemo, useState } from 'react';
import { Monitor, Radio, Smartphone } from 'lucide-react';
import { getInitialLang, saveLang, useStrings } from './i18n';
import { generateRoomCode } from './net/hostNet';
import LangToggle from './components/LangToggle';
import WavelengthDial from './components/WavelengthDial';
import HostView from './components/HostView';
import PlayerView from './components/PlayerView';

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const hostFlag = params.get('host') === '1';
  const room = (params.get('room') || '').trim().toUpperCase();
  const fromLobby = params.get('from') === 'lobby';
  const pid = params.get('pid') || '';
  const name = params.get('name') || '';
  const color = params.get('color') || '';
  return { hostFlag, room, fromLobby, pid, name, color };
}

export default function App() {
  const initialParams = useMemo(() => parseUrlParams(), []);
  const [lang, setLang] = useState(() => getInitialLang());

  const [mode, setMode] = useState(() => {
    if (initialParams.hostFlag) return 'host';
    if (initialParams.room) return 'player';
    return 'landing';
  });

  const [hostRoomCode, setHostRoomCode] = useState(
    () => initialParams.room || generateRoomCode()
  );

  const handleChangeLang = (nextLang) => {
    setLang(nextLang);
    saveLang(nextLang);
  };

  const t = useStrings(lang);

  if (mode === 'host') {
    return (
      <HostView
        roomCode={hostRoomCode}
        fromLobby={initialParams.fromLobby}
        lang={lang}
        onChangeLang={handleChangeLang}
        onExit={() => setMode('landing')}
      />
    );
  }

  if (mode === 'player') {
    return (
      <PlayerView
        initialRoom={initialParams.room}
        initialPlayerId={initialParams.pid}
        initialName={initialParams.name}
        initialColor={initialParams.color}
        fromLobby={initialParams.fromLobby}
        lang={lang}
        onChangeLang={handleChangeLang}
        onExit={() => setMode('landing')}
      />
    );
  }

  return (
    <div className="landing">
      <div className="landing-lang">
        <LangToggle lang={lang} onChange={handleChangeLang} />
      </div>

      <div className="brand-badge">
        <Radio size={15} />
        {t.brandBadge}
      </div>

      <h1 className="landing-title">{t.title}</h1>
      <p className="landing-sub">{t.subtitle}</p>

      <div className="landing-dial-preview">
        <WavelengthDial
          target={66}
          revealed={true}
          needleValue={62}
          needleColor="#ff2d78"
          leftLabel={lang === 'fr' ? 'Sous-estimé' : 'Underrated'}
          rightLabel={lang === 'fr' ? 'Surestimé' : 'Overrated'}
          size="compact"
        />
      </div>

      <div className="landing-actions">
        <button
          type="button"
          className="btn-primary btn-xl"
          onClick={() => {
            setHostRoomCode(generateRoomCode());
            setMode('host');
          }}
        >
          <Monitor size={22} />
          {t.hostBtn}
        </button>
        <button
          type="button"
          className="btn-secondary btn-xl"
          onClick={() => setMode('player')}
        >
          <Smartphone size={22} />
          {t.joinBtn}
        </button>
      </div>
    </div>
  );
}
