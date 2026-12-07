import React, { useEffect, useState } from 'react';
import { Check, ClipboardPaste, Copy, Plus, X } from 'lucide-react';
import {
  SIGNAL_CLIPBOARD_CHANGED_EVENT,
  clearCopiedSignalClip,
  copySignalToClipboard,
  loadCopiedSignalClip,
  pasteClipboardAsNewSignal,
  pasteClipboardIntoSignal,
  type CopiedSignalClip
} from '../../lib/tv/signalClipboardStore';

export function useSignalClipboard(): CopiedSignalClip | null {
  const [clip, setClip] = useState<CopiedSignalClip | null>(() => loadCopiedSignalClip());
  useEffect(() => {
    const sync = () => setClip(loadCopiedSignalClip());
    window.addEventListener(SIGNAL_CLIPBOARD_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SIGNAL_CLIPBOARD_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return clip;
}

interface SignalCopyPasteButtonsProps {
  signalId: string;
  signalName: string;
  canPaste?: boolean;
  onNotice?: (msg: string) => void;
  style?: React.CSSProperties;
}

export const SignalCopyPasteButtons: React.FC<SignalCopyPasteButtonsProps> = ({
  signalId,
  signalName,
  canPaste = true,
  onNotice,
  style
}) => {
  const clip = useSignalClipboard();
  const [justCopied, setJustCopied] = useState(false);
  const [justPasted, setJustPasted] = useState(false);
  const isSource = clip?.sourceId === signalId;
  const showPaste = Boolean(canPaste && clip && !isSource);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await copySignalToClipboard(signalId, signalName);
    if (res.ok) {
      setJustCopied(true);
      onNotice?.(`📋 Señal copiada: ${res.clip.sourceName} (${res.clip.blocks.length} videos)`);
      window.setTimeout(() => setJustCopied(false), 1800);
    } else {
      onNotice?.(res.error);
    }
  };

  const handlePaste = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await pasteClipboardIntoSignal(signalId, signalName);
    if (res.ok) {
      setJustPasted(true);
      onNotice?.(
        res.addedCount > 0
          ? `✓ ${res.addedCount} ${res.addedCount === 1 ? 'video pegado' : 'videos pegados'} en «${res.targetName}»`
          : `Esos videos ya estaban en «${res.targetName}»`
      );
      window.setTimeout(() => setJustPasted(false), 1800);
    } else {
      onNotice?.(res.error);
    }
  };

  return (
    <div
      className="yapp-cp-group"
      style={style}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`yapp-cp-btn ${isSource || justCopied ? 'is-copied' : ''}`}
        onClick={(e) => void handleCopy(e)}
        title={isSource ? 'Señal copiada (lista para pegar)' : `Copiar señal «${signalName}»`}
        aria-label={`Copiar señal ${signalName}`}
      >
        {justCopied || isSource ? <Check size={13} /> : <Copy size={13} />}
        <span style={{ fontSize: 11, fontWeight: 700 }}>{justCopied || isSource ? 'Copiada' : 'Copiar'}</span>
      </button>

      {showPaste && (
        <button
          type="button"
          className={`yapp-cp-btn is-paste ${justPasted ? 'is-copied' : ''}`}
          onClick={(e) => void handlePaste(e)}
          title={`Pegar «${clip?.sourceName}» al final de «${signalName}»`}
          aria-label={`Pegar ${clip?.sourceName} en ${signalName}`}
        >
          {justPasted ? <Check size={13} /> : <ClipboardPaste size={13} />}
          <span style={{ fontSize: 11, fontWeight: 750 }}>{justPasted ? 'Pegada' : 'Pegar'}</span>
        </button>
      )}

      <style>{`
        .yapp-cp-group {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          z-index: 8;
        }
        .yapp-cp-btn {
          min-width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.34);
          background: rgba(7, 10, 19, 0.78);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          color: rgba(248, 250, 252, 0.96);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          cursor: pointer;
          padding: 0 8px;
          transition: transform 0.14s ease, background 0.15s ease, border-color 0.15s ease;
        }
        .yapp-cp-btn:hover {
          background: rgba(10, 132, 255, 0.86);
          border-color: rgba(125, 211, 252, 0.9);
          color: #ffffff;
          transform: scale(1.05);
        }
        .yapp-cp-btn.is-paste {
          background: rgba(16, 185, 129, 0.92);
          border-color: rgba(110, 231, 183, 0.92);
          color: #ffffff;
          padding: 0 10px;
        }
        .yapp-cp-btn.is-copied {
          background: rgba(10, 132, 255, 0.92);
          border-color: rgba(186, 230, 253, 0.9);
          color: #ffffff;
        }
      `}</style>
    </div>
  );
};

interface SignalClipboardBannerProps {
  onCreatedNew?: (signalId: string, signalName: string) => void;
  onNotice?: (msg: string) => void;
}

export const SignalClipboardBanner: React.FC<SignalClipboardBannerProps> = ({
  onCreatedNew,
  onNotice
}) => {
  const clip = useSignalClipboard();
  if (!clip) return null;

  const handlePasteAsNew = () => {
    const res = pasteClipboardAsNewSignal();
    if (res.ok) {
      onNotice?.(`✓ Señal creada: «${res.signal.name}»`);
      onCreatedNew?.(res.signal.id, res.signal.name);
      clearCopiedSignalClip();
    } else {
      onNotice?.(res.error);
    }
  };

  return (
    <div className="yapp-cp-banner" role="status">
      <div className="yapp-cp-banner-left">
        <Copy size={13} color="#7dd3fc" />
        <span>
          Señal copiada: <strong>{clip.sourceName}</strong> ({clip.blocks.length} videos) · Tocá{' '}
          <ClipboardPaste size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> en otra señal para pegar
        </span>
      </div>
      <div className="yapp-cp-banner-actions">
        <button type="button" className="yapp-cp-new-btn" onClick={handlePasteAsNew}>
          <Plus size={12} />
          <span>Pegar como nueva</span>
        </button>
        <button
          type="button"
          className="yapp-cp-clear-btn"
          onClick={clearCopiedSignalClip}
          title="Cancelar copia"
          aria-label="Cancelar copia"
        >
          <X size={13} />
        </button>
      </div>

      <style>{`
        .yapp-cp-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 8px 12px;
          margin: 8px 0 10px;
          border-radius: 14px;
          border: 1px solid rgba(100, 210, 255, 0.38);
          background: linear-gradient(135deg, rgba(10, 132, 255, 0.22), rgba(15, 23, 42, 0.86));
          backdrop-filter: blur(14px);
          color: #e0f2fe;
          font-size: 12px;
        }
        .yapp-cp-banner-left {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          line-height: 1.35;
        }
        .yapp-cp-banner-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .yapp-cp-new-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 5px 10px;
          border-radius: 999px;
          border: 1px solid rgba(110, 231, 183, 0.6);
          background: rgba(16, 185, 129, 0.28);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 720;
          cursor: pointer;
        }
        .yapp-cp-new-btn:hover {
          background: rgba(16, 185, 129, 0.45);
        }
        .yapp-cp-clear-btn {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
};
