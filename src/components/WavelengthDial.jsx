import React, { useId, useRef } from 'react';

const CX = 200;
const CY = 205;
const R = 164;

function valToRad(v) {
  const clamped = Math.max(0, Math.min(100, v));
  return ((180 - (clamped / 100) * 180) * Math.PI) / 180;
}

function polarToXY(v, radius = R) {
  const rad = valToRad(v);
  return {
    x: CX + radius * Math.cos(rad),
    y: CY - radius * Math.sin(rad),
  };
}

function wedgePath(vStart, vEnd, radius = R) {
  const s = Math.max(0, Math.min(100, vStart));
  const e = Math.max(0, Math.min(100, vEnd));
  if (e <= s) return '';
  const p1 = polarToXY(s, radius);
  const p2 = polarToXY(e, radius);
  return `M ${CX} ${CY} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
}

export default function WavelengthDial({
  target = null,
  revealed = false,
  needleValue = null,
  needleColor = '#ff2d78',
  markers = [], // [{ id, name, color, value, points }]
  interactive = false,
  onChange = null,
  leftLabel = '',
  rightLabel = '',
  size = 'large', // 'large' | 'compact'
}) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef(null);
  const draggingRef = useRef(false);

  const computeValFromPointer = (clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 400;
    const y = ((clientY - rect.top) / rect.height) * 245;
    const dx = x - CX;
    const dy = CY - y;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (deg < 0) {
      deg = dx < 0 ? 180 : 0;
    }
    const val = Math.round(((180 - deg) / 180) * 100);
    return Math.max(0, Math.min(100, val));
  };

  const handlePointerDown = (e) => {
    if (!interactive || !onChange) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const v = computeValFromPointer(e.clientX, e.clientY);
    if (v !== null) onChange(v);
  };

  const handlePointerMove = (e) => {
    if (!interactive || !draggingRef.current || !onChange) return;
    const v = computeValFromPointer(e.clientX, e.clientY);
    if (v !== null) onChange(v);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  // Sort markers so close pins stagger slightly in height
  const sortedMarkers = [...markers].sort((a, b) => a.value - b.value);
  const positionedMarkers = sortedMarkers.map((m, idx) => {
    let tier = 0;
    if (idx > 0 && Math.abs(m.value - sortedMarkers[idx - 1].value) < 9) {
      tier = (idx % 2 === 1) ? 1 : 0;
    }
    return { ...m, tier };
  });

  const ticks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  // Band label positions
  const label4 = target !== null ? polarToXY(target, R - 26) : null;
  const label3L = target !== null && target - 7.5 >= 2 ? polarToXY(target - 7.5, R - 26) : null;
  const label3R = target !== null && target + 7.5 <= 98 ? polarToXY(target + 7.5, R - 26) : null;
  const label2L = target !== null && target - 14.5 >= 2 ? polarToXY(target - 14.5, R - 26) : null;
  const label2R = target !== null && target + 14.5 <= 98 ? polarToXY(target + 14.5, R - 26) : null;

  const needleTip = needleValue !== null ? polarToXY(needleValue, R + 6) : null;

  return (
    <div className={`dial-wrapper ${size === 'compact' ? 'dial-compact' : 'dial-large'}`}>
      <svg
        ref={svgRef}
        viewBox="0 0 400 245"
        className={`dial-svg ${interactive ? 'dial-interactive' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="img"
        aria-label="Wavelength Dial"
      >
        <defs>
          <clipPath id={`semi-clip-${uid}`}>
            <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY} Z`} />
          </clipPath>
          <radialGradient id={`dial-bg-${uid}`} cx="50%" cy="100%" r="100%">
            <stop offset="0%" stopColor="#1e2240" />
            <stop offset="100%" stopColor="#0f1224" />
          </radialGradient>
          <linearGradient id={`shutter-grad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#262c52" />
            <stop offset="100%" stopColor="#141830" />
          </linearGradient>
          <linearGradient id={`rim-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ff2d78" />
          </linearGradient>
          <filter id={`glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer glow rim */}
        <path
          d={`M ${CX - R - 4} ${CY} A ${R + 4} ${R + 4} 0 0 1 ${CX + R + 4} ${CY}`}
          fill="none"
          stroke={`url(#rim-grad-${uid})`}
          strokeWidth="4"
          opacity="0.75"
        />

        {/* Semicircle interior */}
        <g clipPath={`url(#semi-clip-${uid})`}>
          {/* Dial base */}
          <path
            d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY} Z`}
            fill={`url(#dial-bg-${uid})`}
          />

          {/* Subtle concentric rings */}
          <circle cx={CX} cy={CY} r={R * 0.72} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          <circle cx={CX} cy={CY} r={R * 0.44} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

          {/* Target Scoring Wedges */}
          {target !== null && (
            <g className="dial-target-wedges">
              {/* 2 pts outer band */}
              <path d={wedgePath(target - 18, target + 18, R)} fill="#38bdf8" opacity="0.88" />
              {/* 3 pts middle band */}
              <path d={wedgePath(target - 11, target + 11, R)} fill="#ff7a29" opacity="0.94" />
              {/* 4 pts bullseye band */}
              <path d={wedgePath(target - 4, target + 4, R)} fill="#ffb800" />
              {/* Bullseye center line */}
              {(() => {
                const centerPt = polarToXY(target, R);
                return (
                  <line
                    x1={CX}
                    y1={CY}
                    x2={centerPt.x}
                    y2={centerPt.y}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    opacity="0.75"
                  />
                );
              })()}

              {/* Band point numbers */}
              {label4 && (
                <text x={label4.x} y={label4.y} className="dial-band-num dial-band-4">
                  4
                </text>
              )}
              {label3L && (
                <text x={label3L.x} y={label3L.y} className="dial-band-num">
                  3
                </text>
              )}
              {label3R && (
                <text x={label3R.x} y={label3R.y} className="dial-band-num">
                  3
                </text>
              )}
              {label2L && (
                <text x={label2L.x} y={label2L.y} className="dial-band-num">
                  2
                </text>
              )}
              {label2R && (
                <text x={label2R.x} y={label2R.y} className="dial-band-num">
                  2
                </text>
              )}
            </g>
          )}

          {/* Animated Shutter Blades */}
          <g
            className={`dial-shutter-left ${revealed ? 'open' : ''}`}
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          >
            <path
              d={`M ${CX} ${CY} L ${CX - R - 10} ${CY} A ${R + 10} ${R + 10} 0 0 1 ${CX} ${CY - R - 10} Z`}
              fill={`url(#shutter-grad-${uid})`}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.5"
            />
            {/* Decorative wave arcs on closed left shutter */}
            <path
              d={`M ${CX - 115} ${CY - 22} Q ${CX - 70} ${CY - 68} ${CX - 10} ${CY - 55}`}
              fill="none"
              stroke="rgba(56, 189, 248, 0.28)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>

          <g
            className={`dial-shutter-right ${revealed ? 'open' : ''}`}
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          >
            <path
              d={`M ${CX} ${CY} L ${CX} ${CY - R - 10} A ${R + 10} ${R + 10} 0 0 1 ${CX + R + 10} ${CY} Z`}
              fill={`url(#shutter-grad-${uid})`}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.5"
            />
            {/* Decorative wave arcs on closed right shutter */}
            <path
              d={`M ${CX + 10} ${CY - 55} Q ${CX + 70} ${CY - 68} ${CX + 115} ${CY - 22}`}
              fill="none"
              stroke="rgba(255, 45, 120, 0.28)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Tick marks around outer edge */}
        {ticks.map((t) => {
          const inner = polarToXY(t, R - (t === 50 ? 10 : 6));
          const outer = polarToXY(t, R + 1);
          return (
            <line
              key={t}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke={t === 50 ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.32)'}
              strokeWidth={t === 50 ? 2 : 1.2}
            />
          );
        })}

        {/* Multi-player reveal pins */}
        {positionedMarkers.map((m) => {
          const outerR = R + (m.tier === 1 ? 22 : 8);
          const tip = polarToXY(m.value, outerR);
          const edge = polarToXY(m.value, R);
          return (
            <g key={m.id} className="dial-marker-group">
              <line
                x1={CX}
                y1={CY}
                x2={edge.x}
                y2={edge.y}
                stroke={m.color}
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity="0.92"
              />
              <line
                x1={edge.x}
                y1={edge.y}
                x2={tip.x}
                y2={tip.y}
                stroke={m.color}
                strokeWidth="2"
                opacity="0.9"
              />
              <circle
                cx={tip.x}
                cy={tip.y}
                r="8"
                fill={m.color}
                stroke="#090a14"
                strokeWidth="2"
                filter={`url(#glow-${uid})`}
              />
              <text
                x={tip.x}
                y={tip.y + 3.5}
                textAnchor="middle"
                fill="#090a14"
                fontSize="8.5"
                fontWeight="900"
              >
                {(m.name || '?').slice(0, 1).toUpperCase()}
              </text>
            </g>
          );
        })}

        {/* Single interactive / team needle */}
        {needleTip && (
          <g className="dial-needle-group">
            <line
              x1={CX}
              y1={CY}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke={needleColor}
              strokeWidth="5"
              strokeLinecap="round"
              filter={`url(#glow-${uid})`}
            />
            <circle
              cx={needleTip.x}
              cy={needleTip.y}
              r={interactive ? 11 : 7}
              fill={needleColor}
              stroke="#ffffff"
              strokeWidth="2.5"
            />
          </g>
        )}

        {/* Base bar */}
        <line
          x1={CX - R - 8}
          y1={CY}
          x2={CX + R + 8}
          y2={CY}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Center hub */}
        <circle cx={CX} cy={CY} r="15" fill="#191c34" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />
        <circle cx={CX} cy={CY} r="6" fill={needleTip ? needleColor : '#a855f7'} />
      </svg>

      {/* Spectrum pole labels underneath the dial */}
      {(leftLabel || rightLabel) && (
        <div className="dial-spectrum-poles">
          <div className="pole pole-left">
            <span className="pole-arrow">←</span>
            <span className="pole-text">{leftLabel}</span>
          </div>
          <div className="pole pole-right">
            <span className="pole-text">{rightLabel}</span>
            <span className="pole-arrow">→</span>
          </div>
        </div>
      )}
    </div>
  );
}
