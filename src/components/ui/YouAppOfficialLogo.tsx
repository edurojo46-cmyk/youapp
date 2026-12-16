import React from 'react';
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
 * Isotipo exacto de capas de cristal superpuestas con Play calado + tipografía "youapptv".
 */
export const YouAppOfficialLogo: React.FC<YouAppOfficialLogoProps> = ({
  theme = 'light',
  size = 'md',
  to = '/',
  onClick,
  className = ''
}) => {
  const navigate = useNavigate();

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
  const iconPx = size === 'sm' ? 30 : size === 'lg' ? 46 : 38;
  const fontSize = size === 'sm' ? '1.22rem' : size === 'lg' ? '1.68rem' : '1.46rem';
  const mainColor = isDark ? '#f8fafc' : '#0f172a';
  const tvGradient = isDark
    ? 'linear-gradient(135deg, #e0f2fe 0%, #93c5fd 52%, #60a5fa 100%)'
    : 'linear-gradient(135deg, #2563eb 0%, #0284c7 100%)';
  const interactive = Boolean(onClick || to);
  const logoMarkSrc = `${import.meta.env.BASE_URL}youapp-logo-mark.png`;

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
      <img
        src={logoMarkSrc}
        alt=""
        aria-hidden="true"
        className="youapp-official-logo-mark"
        width={iconPx}
        height={iconPx}
        draggable={false}
        style={{
          width: iconPx,
          height: iconPx,
          objectFit: 'contain',
          flexShrink: 0,
          display: 'block',
          filter: isDark
            ? 'drop-shadow(0 0 8px rgba(147, 197, 253, 0.32)) drop-shadow(0 2px 5px rgba(0, 0, 0, 0.45))'
            : 'drop-shadow(0 2px 6px rgba(30, 58, 138, 0.24))'
        }}
      />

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
            font-size: 1.36rem !important;
            gap: 8px !important;
          }
          .youapp-official-logo-mark {
            width: 34px !important;
            height: 34px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default YouAppOfficialLogo;
