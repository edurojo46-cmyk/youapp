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
 * Logo oficial completo de youapptv (isotipo Aurora Prism + tipografía 3D de cristal exacta).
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
  const heightPx = size === 'sm' ? 36 : size === 'lg' ? 58 : 48;
  const interactive = Boolean(onClick || to);
  const logoFullSrc = `${import.meta.env.BASE_URL}youapp-logo-full.png?v=11`;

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
        lineHeight: 1,
        userSelect: 'none',
        cursor: interactive ? 'pointer' : 'default',
        flexShrink: 0
      }}
    >
      <img
        src={logoFullSrc}
        alt="youapptv"
        className="youapp-official-logo-img"
        draggable={false}
        style={{
          height: heightPx,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
          filter: isDark
            ? 'drop-shadow(0 0 10px rgba(125, 211, 252, 0.25)) drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45))'
            : 'drop-shadow(0 1px 3px rgba(15, 23, 42, 0.45)) contrast(1.06)'
        }}
      />

      <style>{`
        @media (max-width: 480px) {
          .youapp-official-logo-img {
            height: 44px !important;
            max-width: 190px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default YouAppOfficialLogo;
