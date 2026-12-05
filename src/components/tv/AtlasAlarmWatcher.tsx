import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarPlus, Check, Clock, Music, Trash2, X } from 'lucide-react';
import {
  ATLAS_ALARMS_CHANGED_EVENT,
  createAtlasMusicalAlarm,
  deleteAtlasAlarm,
  downloadAlarmIcs,
  formatAlarmClock,
  loadAtlasAlarms,
  markAlarmFired,
  snoozeAlarm,
  type AtlasMusicalAlarm
} from '../../lib/tv/atlasAlarmsStore';
import { buildExquisiteHiddenGemsSignal } from '../../lib/tv/atlasMusicDjEngine';
import { useSignalStore } from '../../lib/tv/signalStore';
import { playAtlasChime } from '../../lib/audio/atlasVoiceUx';
import { speakPiperHostLine } from '../../lib/audio/piperBrowserTts';

export const TEST_ATLAS_ALARM_EVENT = 'youapp:test-atlas-alarm';

/**
 * Vigilante global silencioso: cada 5 s verifica si toca disparar alguna
 * Música-Alarma (1 hora antes de una cita o a la hora exacta de una alarma).
 */
export const AtlasAlarmWatcher: React.FC = () => {
  const navigate = useNavigate();
  const [ringingAlarm, setRingingAlarm] = useState<AtlasMusicalAlarm | null>(null);
  const [launchingMusic, setLaunchingMusic] = useState(false);

  const launchMusicForAlarm = async (alarm: AtlasMusicalAlarm) => {
    if (launchingMusic) return;
    setLaunchingMusic(true);
    try {
      const res = await buildExquisiteHiddenGemsSignal(12, alarm.musicTheme || undefined);
      if (res?.signal) {
        useSignalStore.getState().setSignal(res.signal);
        navigate(`/misenal1?signal=${encodeURIComponent(res.signal.id)}&autoplay=1`);
      }
    } finally {
      setLaunchingMusic(false);
    }
  };

  const triggerAlarmNow = (alarm: AtlasMusicalAlarm, isTest = false) => {
    if (!isTest) markAlarmFired(alarm.id);
    setRingingAlarm(alarm);
    playAtlasChime('start');
    const clock = formatAlarmClock(alarm.eventHour, alarm.eventMinute);
    const spoken =
      alarm.leadMinutes > 0
        ? `Atención: en una hora, a las ${clock}, tenés ${alarm.title}. Te pongo un tema lindo para prepararte.`
        : `Son las ${clock}: ${alarm.title}. Te pongo música para arrancar.`;
    // Notificación del sistema operativo (si la pestaña está en segundo plano)
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(`🔔 ${clock} · ${alarm.title}`, {
          body: alarm.leadMinutes > 0 ? 'Falta 1 hora · Música-Alarma YOUAPP TV' : 'Música-Alarma YOUAPP TV'
        });
      }
    } catch {
      // ignore unsupported Notification API
    }
    void speakPiperHostLine(spoken, true);
    void launchMusicForAlarm(alarm);
  };

  useEffect(() => {
    const check = () => {
      const now = Date.now();
      const pending = loadAtlasAlarms().find((a) => !a.fired && a.triggerTimeMs <= now);
      if (!pending) return;
      triggerAlarmNow(pending, false);
    };

    const onTest = (ev: Event) => {
      const detail = (ev as CustomEvent<AtlasMusicalAlarm>).detail;
      if (detail) triggerAlarmNow(detail, true);
    };

    check();
    const id = window.setInterval(check, 5_000);
    window.addEventListener(TEST_ATLAS_ALARM_EVENT, onTest);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(TEST_ATLAS_ALARM_EVENT, onTest);
    };
  }, []);

  if (!ringingAlarm || typeof document === 'undefined') return null;

  const clock = formatAlarmClock(ringingAlarm.eventHour, ringingAlarm.eventMinute);

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 99998,
        width: 'min(92vw, 430px)',
        borderRadius: 20,
        border: '1px solid rgba(125, 211, 252, 0.55)',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(14, 116, 144, 0.88))',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        color: '#ffffff',
        padding: '14px 16px',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <Bell size={20} color="#7dd3fc" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>
            {clock} · {ringingAlarm.title}
          </div>
          <div style={{ fontSize: 12, color: '#bae6fd' }}>
            {ringingAlarm.leadMinutes > 0
              ? 'Falta 1 hora · Música-Alarma de ATLAS sonando'
              : 'Alarma Musical de ATLAS'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRingingAlarm(null)}
          aria-label="Cerrar aviso"
          style={{
            background: 'rgba(255,255,255,0.12)',
            border: 'none',
            borderRadius: 999,
            width: 28,
            height: 28,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            cursor: 'pointer'
          }}
        >
          <X size={14} />
        </button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => void launchMusicForAlarm(ringingAlarm)}
          disabled={launchingMusic}
          style={{
            flex: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '8px 12px',
            borderRadius: 999,
            border: 'none',
            background: '#38bdf8',
            color: '#082f49',
            fontSize: 12.5,
            fontWeight: 800,
            cursor: 'pointer'
          }}
        >
          <Music size={14} />
          <span>{launchingMusic ? 'Abriendo…' : 'Poner música'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            snoozeAlarm(ringingAlarm.id, 15);
            setRingingAlarm(null);
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '8px 12px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'rgba(255,255,255,0.1)',
            color: '#fff',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          <Clock size={13} />
          <span>+15 min</span>
        </button>
        <button
          type="button"
          onClick={() => setRingingAlarm(null)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '8px 12px',
            borderRadius: 999,
            border: 'none',
            background: 'rgba(34, 197, 94, 0.25)',
            color: '#bbf7d0',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          <Check size={13} />
          <span>Listo</span>
        </button>
      </div>
    </div>,
    document.body
  );
};

export interface AtlasAlarmsModalProps {
  open: boolean;
  onClose: () => void;
}

export const AtlasAlarmsModal: React.FC<AtlasAlarmsModalProps> = ({ open, onClose }) => {
  const [alarms, setAlarms] = useState<AtlasMusicalAlarm[]>([]);
  const [title, setTitle] = useState('');
  const [timeStr, setTimeStr] = useState('18:00');
  const [leadMinutes, setLeadMinutes] = useState<number>(60);

  useEffect(() => {
    if (!open) return;
    const sync = () => setAlarms(loadAtlasAlarms());
    sync();
    window.addEventListener(ATLAS_ALARMS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(ATLAS_ALARMS_CHANGED_EVENT, sync);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const [hh, mm] = timeStr.split(':').map((n) => parseInt(n, 10));
    if (Number.isNaN(hh) || Number.isNaN(mm)) return;
    createAtlasMusicalAlarm({
      title: title.trim() || 'Recordatorio',
      hour: hh,
      minute: mm,
      leadMinutes
    });
    setTitle('');
    setAlarms(loadAtlasAlarms());
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(2, 6, 23, 0.74)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          maxHeight: '86vh',
          overflowY: 'auto',
          borderRadius: 22,
          border: '1px solid rgba(125, 211, 252, 0.3)',
          background: 'linear-gradient(160deg, rgba(15, 23, 42, 0.97), rgba(9, 14, 28, 0.98))',
          color: '#f8fafc',
          padding: 20,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.68)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={18} color="#38bdf8" />
            <strong style={{ fontSize: 15.5 }}>Agenda y Música-Alarma</strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              borderRadius: 999,
              width: 30,
              height: 30,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#cbd5e1',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#94a3b8', lineHeight: 1.45 }}>
          Decile a ATLAS <strong>«agendame a las 18 horas psicólogo»</strong> y 1 hora antes te avisa con voz y música. También podés bajar el evento a tu calendario.
        </p>

        <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Psicólogo, Asado, Dentista…"
              style={{
                flex: 1.5,
                minWidth: 0,
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#fff',
                fontSize: 13
              }}
            />
            <input
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              style={{
                flex: 0.9,
                padding: '9px 10px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#fff',
                fontSize: 13
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              value={leadMinutes}
              onChange={(e) => setLeadMinutes(Number(e.target.value))}
              style={{
                flex: 1,
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: '#0f172a',
                color: '#e2e8f0',
                fontSize: 12.5
              }}
            >
              <option value={60}>Avisar con música 1 hora antes</option>
              <option value={30}>Avisar con música 30 min antes</option>
              <option value={0}>Sonar a la hora exacta (alarma)</option>
            </select>
            <button
              type="submit"
              style={{
                padding: '8px 14px',
                borderRadius: 10,
                border: 'none',
                background: '#38bdf8',
                color: '#082f49',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Agendar
            </button>
          </div>
        </form>

        {alarms.length === 0 ? (
          <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', textAlign: 'center', padding: '14px 0' }}>
            Todavía no tenés citas ni alarmas musicales agendadas.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {alarms.map((a) => {
              const evClock = formatAlarmClock(a.eventHour, a.eventMinute);
              const trigDate = new Date(a.triggerTimeMs);
              const trigClock = formatAlarmClock(trigDate.getHours(), trigDate.getMinutes());
              return (
                <div
                  key={a.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '9px 11px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    opacity: a.fired ? 0.55 : 1
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 750, color: '#fff' }}>
                      {evClock} · {a.title}
                    </div>
                    <div style={{ fontSize: 11, color: '#7dd3fc' }}>
                      {a.fired
                        ? 'Ya avisado'
                        : `🎵 Música-Alarma a las ${trigClock}${a.musicTheme ? ` (${a.musicTheme})` : ''}`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      title="Probar música-alarma ahora"
                      onClick={() => {
                        onClose();
                        window.dispatchEvent(new CustomEvent(TEST_ATLAS_ALARM_EVENT, { detail: a }));
                      }}
                      style={{
                        background: 'rgba(34, 197, 94, 0.2)',
                        border: 'none',
                        borderRadius: 8,
                        padding: '5px 8px',
                        color: '#86efac',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Probar
                    </button>
                    <button
                      type="button"
                      title="Guardar en el calendario del celular (.ics)"
                      onClick={() => downloadAlarmIcs(a)}
                      style={{
                        background: 'rgba(56, 189, 248, 0.16)',
                        border: 'none',
                        borderRadius: 8,
                        padding: 6,
                        color: '#7dd3fc',
                        cursor: 'pointer'
                      }}
                    >
                      <CalendarPlus size={14} />
                    </button>
                    <button
                      type="button"
                      title="Borrar"
                      onClick={() => setAlarms(deleteAtlasAlarm(a.id))}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 4,
                        color: '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
