import React, { useId } from 'react';
import { useNavigate } from 'react-router-dom';
import { goYouAppRoute } from '../tv/TvUserSessionMenu';

export interface YouAppOfficialLogoProps {
  theme?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  to?: string | null;
  onClick?: () => void;
  className?: string;
}

/**
 * Logo oficial de youapptv:
 * Isotipo de capas de cristal superpuestas con Play calado + tipografía geométrica "youapptv".
 */
export const YouAppOfficialLogo: React.FC<YouAppOfficialLogoProps> = ({
  theme = 'light',
  size = 'md',
  to = '/',
  onClick,
  className = ''
}) => {
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');
  const maskId = `youapp-play-cut-${uid}`;
  const g1Id = `youapp-glass-1-${uid}`;
  const g2Id = `youapp-glass-2-${uid}`;
  const g3Id = `youapp-glass-3-${uid}`;

  const handleClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    if (to) {
      goYouAppRoute(navigate, to);
    }
  };

  const isDark = theme === 'dark';
  const iconPx = size === 'sm' ? 24 : size === 'lg' ? 34 : 28;
  const fontSize = size === 'sm' ? '1.12rem' : size === 'lg' ? '1.52rem' : '1.3rem';
  const mainColor = isDark ? '#f8fafc' : '#0f172a';
  const tvGradient = isDark
    ? 'linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 52%, #38bdf8 100%)'
    : 'linear-gradient(135deg, #2563eb 0%, #0284c7 100%)';
  const interactive = Boolean(onClick || to);

  return (
    <div
      role={interactive ? 'link' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label="youapptv — Ir al Inicio"
      onClick={interactive ? handleClick : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleClick();
              }
            }
          : undefined
      }
      className={`youapp-official-logo ${className}`.trim()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: size === 'sm' ? '7px' : '9px',
        fontFamily: "var(--you-font-display, 'Space Grotesk', 'Geist', -apple-system, BlinkMacSystemFont, sans-serif)",
        fontSize,
        fontWeight: 800,
        letterSpacing: '-0.03em',
        lineHeight: 1,
        whiteSpace: 'nowrap',
        userSelect: 'none',
        cursor: interactive ? 'pointer' : 'default',
        flexShrink: 0
      }}
    >
      <svg
        className="youapp-official-logo-mark"
        width={iconPx}
        height={iconPx}
        viewBox="0 0 48 48"
        aria-hidden="true"
        style={{
          flexShrink: 0,
          overflow: 'visible',
          filter: isDark
            ? 'drop-shadow(0 0 8px rgba(125, 211, 252, 0.36)) drop-shadow(0 3px 6px rgba(0, 0, 0, 0.45))'
            : 'drop-shadow(0 2px 5px rgba(37, 99, 235, 0.22))'
        }}
      >
        <defs>
          <linearGradient id={g1Id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isDark ? '#7dd3fc' : '#38bdf8'} stopOpacity={isDark ? '0.62' : '0.78'} />
            <stop offset="100%" stopColor={isDark ? '#1d4ed8' : '#1d4ed8'} stopOpacity={isDark ? '0.45' : '0.68'} />
          </linearGradient>
          <linearGradient id={g2Id} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isDark ? '#e0f2fe' : '#60a5fa'} stopOpacity={isDark ? '0.72' : '0.82'} />
            <stop offset="100%" stopColor={isDark ? '#38bdf8' : '#2563eb'} stopOpacity={isDark ? '0.38' : '0.58'} />
          </linearGradient>
          <linearGradient id={g3Id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isDark ? '#ffffff' : '#bae6fd'} stopOpacity={isDark ? '0.84' : '0.92'} />
            <stop offset="55%" stopColor={isDark ? '#cbd5e1' : '#38bdf8'} stopOpacity={isDark ? '0.46' : '0.72'} />
            <stop offset="100%" stopColor={isDark ? '#93c5fd' : '#1d4ed8'} stopOpacity={isDark ? '0.62' : '0.82'} />
          </linearGradient>
          <mask id={maskId}>
            <rect x="0" y="0" width="48" height="48" fill="white" />
            <path
              d="M19.5 16.4 C19.5 15.1 20.9 14.3 22 15 L33.4 22.6 C34.4 23.3 34.4 24.7 33.4 25.4 L22 33 C20.9 33.7 19.5 32.9 19.5 31.6 Z"
              fill="black"
            />
          </mask>
        </defs>

        <g mask={`url(#${maskId})`}>
          {/* Capa trasera inclinada izquierda */}
          <rect
            x="9"
            y="9"
            width="30"
            height="30"
            rx="8.5"
            transform="rotate(-14 24 24)"
            fill={`url(#${g1Id})`}
            stroke={isDark ? 'rgba(186, 230, 253, 0.55)' : 'rgba(37, 99, 235, 0.4)'}
            strokeWidth="1.1"
          />
          {/* Capa media inclinada derecha */}
          <rect
            x="9"
            y="9"
            width="30"
            height="30"
            rx="8.5"
            transform="rotate(14 24 24)"
            fill={`url(#${g2Id})`}
            stroke={isDark ? 'rgba(224, 242, 254, 0.65)' : 'rgba(59, 130, 246, 0.45)'}
            strokeWidth="1.1"
          />
          {/* Capa frontal de cristal esmerilado */}
          <rect
            x="10"
            y="10"
            width="28"
            height="28"
            rx="8"
            fill={`url(#${g3Id})`}
            stroke={isDark ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.9)'}
            strokeWidth="1.25"
          />
        </g>

        {/* Borde fino luminoso del triángulo Play calado */}
        <path
          d="M19.5 16.4 C19.5 15.1 20.9 14.3 22 15 L33.4 22.6 C34.4 23.3 34.4 24.7 33.4 25.4 L22 33 C20.9 33.7 19.5 32.9 19.5 31.6 Z"
          fill="none"
          stroke={isDark ? 'rgba(224, 242, 254, 0.78)' : 'rgba(30, 64, 175, 0.42)'}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>

      <span style={{ display: 'inline-flex', alignItems: 'baseline' }}>
        <span style={{ color: mainColor }}>youapp</span>
        <span
          style={{
            background: tvGradient,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text'
          }}
        >
          tv
        </span>
      </span>

      <style>{`
        @media (max-width: 480px) {
          .youapp-official-logo {
            font-size: 1.12rem !important;
            gap: 6px !important;
          }
          .youapp-official-logo-mark {
            width: 24px !important;
            height: 24px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default YouAppOfficialLogo;
