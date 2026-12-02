import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  MoreHorizontal,
  Pin,
  Share2,
  Star,
  Trash2
} from 'lucide-react';
import {
  copySignalToClipboard,
  pasteClipboardIntoSignal
} from '../../lib/tv/signalClipboardStore';
import { useSignalClipboard } from './SignalCopyPasteOverlay';

export interface SignalCardMenuProps {
  signalId: string;
  signalName: string;
  allowCopyPaste?: boolean;
  canPaste?: boolean;
  isPinned?: boolean;
  onPin?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  onNotice?: (msg: string) => void;
}

export const SignalCardMenu: React.FC<SignalCardMenuProps> = ({
  signalId,
  signalName,
  allowCopyPaste = true,
  canPaste = true,
  isPinned = false,
  onPin,
  isFavorite = false,
  onToggleFavorite,
  onShare,
  onDelete,
  onNotice
}) => {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const clip = useSignalClipboard();

  const isSource = clip?.sourceId === signalId;
  const showPaste = Boolean(allowCopyPaste && canPaste && clip && !isSource);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const hasAnyAction = Boolean(allowCopyPaste || onPin || onToggleFavorite || onShare || onDelete);
  if (!hasAnyAction) return null;

  const handleCopy = async () => {
    const res = await copySignalToClipboard(signalId, signalName);
    if (res.ok) {
      setFeedback('Copiada ✓');
      onNotice?.(`Señal copiada: ${res.clip.sourceName} (${res.clip.blocks.length} videos)`);
      window.setTimeout(() => {
        setFeedback(null);
        setOpen(false);
      }, 650);
    } else {
      onNotice?.(res.error);
      setOpen(false);
    }
  };

  const handlePaste = async () => {
    const res = await pasteClipboardIntoSignal(signalId, signalName);
    if (res.ok) {
      setFeedback('Pegada ✓');
      onNotice?.(
        res.addedCount > 0
          ? `${res.addedCount} ${res.addedCount === 1 ? 'video pegado' : 'videos pegados'} en «${res.targetName}»`
          : `Esos videos ya estaban en «${res.targetName}»`
      );
      window.setTimeout(() => {
        setFeedback(null);
        setOpen(false);
      }, 650);
    } else {
      onNotice?.(res.error);
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="yapp-scm-root"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`yapp-scm-trigger ${open ? 'is-open' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Opciones de ${signalName}`}
        title={`Opciones de ${signalName}`}
      >
        <MoreHorizontal size={15} strokeWidth={2.4} />
      </button>

      {open && (
        <div className="yapp-scm-menu" role="menu">
          {feedback && <div className="yapp-scm-feedback">{feedback}</div>}

          {allowCopyPaste && (
            <button
              type="button"
              role="menuitem"
              className="yapp-scm-item"
              onClick={() => void handleCopy()}
            >
              {isSource ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
              <span>{isSource ? 'Señal copiada' : 'Copiar señal'}</span>
            </button>
          )}

          {showPaste && (
            <button
              type="button"
              role="menuitem"
              className="yapp-scm-item is-accent"
              onClick={() => void handlePaste()}
            >
              <ClipboardPaste size={13} />
              <span>Pegar aquí</span>
            </button>
          )}

          {onPin && (
            <button
              type="button"
              role="menuitem"
              className="yapp-scm-item"
              onClick={() => {
                onPin();
                setOpen(false);
              }}
            >
              <Pin size={13} color={isPinned ? '#38bdf8' : undefined} />
              <span>{isPinned ? 'Señal principal ✓' : 'Fijar como principal'}</span>
            </button>
          )}

          {onToggleFavorite && (
            <button
              type="button"
              role="menuitem"
              className="yapp-scm-item"
              onClick={() => {
                onToggleFavorite();
                setOpen(false);
              }}
            >
              <Star
                size={13}
                fill={isFavorite ? '#fbbf24' : 'none'}
                color={isFavorite ? '#fbbf24' : undefined}
              />
              <span>{isFavorite ? 'Quitar de favoritas' : 'Agregar a favoritas'}</span>
            </button>
          )}

          {onShare && (
            <button
              type="button"
              role="menuitem"
              className="yapp-scm-item"
              onClick={() => {
                onShare();
                setOpen(false);
              }}
            >
              <Share2 size={13} />
              <span>Compartir</span>
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              role="menuitem"
              className="yapp-scm-item is-danger"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <Trash2 size={13} />
              <span>Eliminar</span>
            </button>
          )}
        </div>
      )}

      <style>{`
        .yapp-scm-root {
          position: absolute;
          top: 9px;
          left: 9px;
          z-index: 12;
        }
        .yapp-scm-trigger {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.48);
          background: rgba(255, 255, 255, 0.22);
          backdrop-filter: blur(14px) saturate(165%);
          -webkit-backdrop-filter: blur(14px) saturate(165%);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          cursor: pointer;
          box-shadow:
            0 4px 14px rgba(0, 0, 0, 0.32),
            inset 0 1px 1px rgba(255, 255, 255, 0.48);
          transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease;
        }
        .yapp-scm-trigger:hover,
        .yapp-scm-trigger.is-open {
          transform: scale(1.06);
          background: rgba(255, 255, 255, 0.34);
          border-color: rgba(255, 255, 255, 0.72);
        }
        .yapp-scm-menu {
          position: absolute;
          top: 34px;
          left: 0;
          min-width: 176px;
          padding: 5px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(10, 14, 24, 0.94);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 14px 34px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          gap: 2px;
          max-height: 158px;
          overflow-y: auto;
          z-index: 50;
        }
        .yapp-scm-feedback {
          padding: 5px 9px;
          font-size: 11px;
          font-weight: 700;
          color: #6ee7b7;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          margin-bottom: 2px;
        }
        .yapp-scm-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px 9px;
          border-radius: 9px;
          border: none;
          background: transparent;
          color: #f1f5f9;
          font-size: 12px;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
          transition: background 0.12s ease;
        }
        .yapp-scm-item:hover {
          background: rgba(255, 255, 255, 0.11);
        }
        .yapp-scm-item.is-accent {
          color: #7dd3fc;
        }
        .yapp-scm-item.is-danger {
          color: #fca5a5;
        }
        .yapp-scm-item.is-danger:hover {
          background: rgba(220, 38, 38, 0.24);
          color: #fecaca;
        }
      `}</style>
    </div>
  );
};
