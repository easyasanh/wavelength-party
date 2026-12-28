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
  needleColor = '#d64545',
  markers = [], // [{ id, name, color, value, points }]
  interactive = false,
  onChange = null,
  onDragChange = null,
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
    onDragChange?.(true);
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
    if (!draggingRef.current) return;
    draggingRef.current = false;
    onDragChange?.(false);
  };

  // Sort markers so close pins stagger slightly in height
  const sortedMarkers = [...markers].sort((a, b) => a.value - b.value);
  const positionedMarkers = sortedMarkers.map((m, idx) => {
    let tier = 0;
    if (idx > 0 && Math.abs(m.value - sortedMarkers[idx - 1].value) < 9) {
      tier = idx % 2 === 1 ? 1 : 0;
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
            <stop offset="0%" stopColor="#f4ebd9" />
            <stop offset="100%" stopColor="#e5d6bb" />
          </radialGradient>
          <linearGradient id={`shutter-grad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#14453a" />
            <stop offset="100%" stopColor="#0d3129" />
          </linearGradient>
        </defs>

        {/* Outer Boardroom Ink & Ochre Bezel */}
        <path
          d={`M ${CX - R - 8} ${CY} A ${R + 8} ${R + 8} 0 0 1 ${CX + R + 8} ${CY}`}
          fill="none"
          stroke="#111312"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d={`M ${CX - R - 5} ${CY} A ${R + 5} ${R + 5} 0 0 1 ${CX + R + 5} ${CY}`}
          fill="none"
          stroke="#e59f3c"
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Semicircle interior */}
        <g clipPath={`url(#semi-clip-${uid})`}>
          {/* Cream Paper Dial Face */}
          <path
            d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY} Z`}
            fill={`url(#dial-bg-${uid})`}
          />

          {/* Subtle Ink concentric rings */}
          <circle
            cx={CX}
            cy={CY}
            r={R * 0.72}
            fill="none"
            stroke="rgba(17, 19, 18, 0.14)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          <circle
            cx={CX}
            cy={CY}
            r={R * 0.44}
            fill="none"
            stroke="rgba(17, 19, 18, 0.14)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />

          {/* Target Scoring Wedges (Mint 2pt, Crimson 3pt, Ochre 4pt Bullseye) */}
          {target !== null && (
            <g className="dial-target-wedges">
              {/* 2 pts outer band */}
              <path
                d={wedgePath(target - 18, target + 18, R)}
                fill="#2ec4b6"
                stroke="#111312"
                strokeWidth="1.5"
              />
              {/* 3 pts middle band */}
              <path
                d={wedgePath(target - 11, target + 11, R)}
                fill="#d64545"
                stroke="#111312"
                strokeWidth="1.5"
              />
              {/* 4 pts bullseye band */}
              <path
                d={wedgePath(target - 4, target + 4, R)}
                fill="#e59f3c"
                stroke="#111312"
                strokeWidth="1.5"
              />
              {/* Bullseye center line */}
              {(() => {
                const centerPt = polarToXY(target, R);
                return (
                  <line
                    x1={CX}
                    y1={CY}
                    x2={centerPt.x}
                    y2={centerPt.y}
                    stroke="#111312"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    opacity="0.7"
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
                <text x={label3L.x} y={label3L.y} className="dial-band-num dial-band-light">
                  3
                </text>
              )}
              {label3R && (
                <text x={label3R.x} y={label3R.y} className="dial-band-num dial-band-light">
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

          {/* Animated Shutter Blades (Deep Pine with Ochre & Mint cut-paper arcs) */}
          <g
            className={`dial-shutter-left ${revealed ? 'open' : ''}`}
            style={{ transformOrigin: `${CX}px ${CY}px` }}
          >
            <path
              d={`M ${CX} ${CY} L ${CX - R - 10} ${CY} A ${R + 10} ${R + 10} 0 0 1 ${CX} ${CY - R - 10} Z`}
              fill={`url(#shutter-grad-${uid})`}
              stroke="#111312"
              strokeWidth="2.5"
            />
            <path
              d={`M ${CX - 115} ${CY - 22} Q ${CX - 70} ${CY - 68} ${CX - 12} ${CY - 55}`}
              fill="none"
              stroke="rgba(46, 196, 182, 0.55)"
              strokeWidth="3"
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
              stroke="#111312"
              strokeWidth="2.5"
            />
            <path
              d={`M ${CX + 12} ${CY - 55} Q ${CX + 70} ${CY - 68} ${CX + 115} ${CY - 22}`}
              fill="none"
              stroke="rgba(229, 159, 60, 0.65)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>

          {/* Inner border arc */}
          <path
            d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
            fill="none"
            stroke="#111312"
            strokeWidth="3"
          />
        </g>

        {/* Tick marks around outer edge */}
        {ticks.map((t) => {
          const inner = polarToXY(t, R - (t === 50 ? 11 : 7));
          const outer = polarToXY(t, R);
          const isClosed = !revealed && target === null;
          return (
            <line
              key={t}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke={
                isClosed || !revealed
                  ? t === 50
                    ? '#e59f3c'
                    : 'rgba(244, 235, 217, 0.5)'
                  : '#111312'
              }
              strokeWidth={t === 50 ? 2.5 : 1.6}
            />
          );
        })}

        {/* Multi-player reveal pins */}
        {positionedMarkers.map((m) => {
          const outerR = R + (m.tier === 1 ? 22 : 9);
          const tip = polarToXY(m.value, outerR);
          const edge = polarToXY(m.value, R);
          return (
            <g key={m.id} className="dial-marker-group">
              <line
                x1={CX}
                y1={CY}
                x2={edge.x}
                y2={edge.y}
                stroke="#111312"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <line
                x1={CX}
                y1={CY}
                x2={edge.x}
                y2={edge.y}
                stroke={m.color}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <line
                x1={edge.x}
                y1={edge.y}
                x2={tip.x}
                y2={tip.y}
                stroke="#111312"
                strokeWidth="2.5"
              />
              <circle
                cx={tip.x}
                cy={tip.y}
                r="9"
                fill={m.color}
                stroke="#111312"
                strokeWidth="2.2"
              />
              <text
                x={tip.x}
                y={tip.y + 3.5}
                textAnchor="middle"
                fill="#111312"
                fontSize="9"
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
              stroke="#111312"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <line
              x1={CX}
              y1={CY}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke={needleColor}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <circle
              cx={needleTip.x}
              cy={needleTip.y}
              r={interactive ? 11 : 7.5}
              fill={needleColor}
              stroke="#111312"
              strokeWidth="2.5"
            />
          </g>
        )}

        {/* Base bar */}
        <line
          x1={CX - R - 10}
          y1={CY}
          x2={CX + R + 10}
          y2={CY}
          stroke="#111312"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <line
          x1={CX - R - 8}
          y1={CY}
          x2={CX + R + 8}
          y2={CY}
          stroke="#e59f3c"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Center hub */}
        <circle cx={CX} cy={CY} r="16" fill="#111312" stroke="#f4ebd9" strokeWidth="2.5" />
        <circle cx={CX} cy={CY} r="6.5" fill={needleTip ? needleColor : '#e59f3c'} />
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
