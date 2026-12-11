import React, { useState } from 'react';
import { Bell, Calendar, Check, Mic, Play, Plus, Square, Trash2, X } from 'lucide-react';
import { ARGENTINA_CITIES, type ArgentinaCityKey } from '../../lib/tv/signalStationExtrasStore';
import {
  loadPiperProfileConfig,
  savePiperProfileConfig,
  type PiperProfileConfig
} from '../../lib/audio/piperProfileConfig';
import {
  stopHomeDailyBriefing,
  toggleHomeDailyBriefing,
  type HomeBriefingState
} from '../../lib/audio/homeDailyBriefing';

interface PiperEditorModalProps {
  open: boolean;
  onClose: () => void;
}

export const PiperEditorModal: React.FC<PiperEditorModalProps> = ({ open, onClose }) => {
  const [cfg, setCfg] = useState<PiperProfileConfig>(() => loadPiperProfileConfig());
  const [savedToast, setSavedToast] = useState(false);
  const [briefing, setBriefing] = useState<HomeBriefingState>({
    active: false,
    loading: false,
    label: '',
    usingPiper: false
  });

  // Campos para agregar agenda
  const [agDate, setAgDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [agTime, setAgTime] = useState('10:00');
  const [agTitle, setAgTitle] = useState('');

  // Campos para agregar alarma
  const [alTime, setAlTime] = useState('09:00');
  const [alLabel, setAlLabel] = useState('');

  if (!open) return null;

  const persist = (next: PiperProfileConfig) => {
    const saved = savePiperProfileConfig(next);
    setCfg(saved);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1600);
  };

  const handleAddAgenda = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = agTitle.trim();
    if (!cleanTitle) return;
    persist({
      ...cfg,
      agenda: [
        ...cfg.agenda,
        {
          id: `ag-${Date.now().toString(36)}`,
          date: agDate || new Date().toISOString().slice(0, 10),
          time: agTime || '',
          title: cleanTitle.slice(0, 90)
        }
      ]
    });
    setAgTitle('');
  };

  const handleAddAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{2}:\d{2}$/.test(alTime)) return;
    persist({
      ...cfg,
      alarms: [
        ...cfg.alarms,
        {
          id: `al-${Date.now().toString(36)}`,
          time: alTime,
          label: alLabel.trim().slice(0, 70) || 'Recordatorio',
          enabled: true
        }
      ]
    });
    setAlLabel('');
  };

  const handleClose = () => {
    stopHomeDailyBriefing(setBriefing);
    onClose();
  };

  return (
    <div className="yapp-pm-backdrop" role="dialog" aria-modal="true" aria-label="Editar Piper" onClick={handleClose}>
      <div className="yapp-pm-card" onClick={(e) => e.stopPropagation()}>
        <div className="yapp-pm-head">
          <div className="yapp-pm-title-wrap">
            <span className="yapp-pm-icon">
              <Mic size={16} color="#38bdf8" />
            </span>
            <div>
              <h3>Editar Piper</h3>
              <p>Configurá qué te cuenta cuando tocás la torre de señal en Inicio</p>
            </div>
          </div>
          <button type="button" className="yapp-pm-close" onClick={handleClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="yapp-pm-body">
          {/* 1. IDENTIDAD Y CLIMA */}
          <section className="yapp-pm-sec">
            <h4>Saludo, clima y noticias</h4>
            <div className="yapp-pm-grid2">
              <label className="yapp-pm-field">
                <span>¿Cómo querés que te llame?</span>
                <input
                  type="text"
                  value={cfg.userName}
                  onChange={(e) => persist({ ...cfg, userName: e.target.value })}
                  placeholder="Ej: Eduardo"
                  maxLength={40}
                />
              </label>

              <label className="yapp-pm-field">
                <span>Ciudad para el clima</span>
                <select
                  value={cfg.city}
                  onChange={(e) => persist({ ...cfg, city: e.target.value as ArgentinaCityKey })}
                >
                  {Object.entries(ARGENTINA_CITIES).map(([key, info]) => (
                    <option key={key} value={key}>
                      {info.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="yapp-pm-grid2">
              <div className="yapp-pm-field">
                <span>Tu edad (para personalizar Sorprendeme)</span>
                <div className="yapp-pm-pills">
                  {(
                    [
                      { id: '18-29', label: '18-29' },
                      { id: '30-44', label: '30-44' },
                      { id: '45-59', label: '45-59' },
                      { id: '60+', label: '60+' },
                      { id: '', label: 'Auto' }
                    ] as const
                  ).map((a) => (
                    <button
                      key={a.id || 'auto'}
                      type="button"
                      className={`yapp-pm-pill ${cfg.ageRange === a.id ? 'is-on' : ''}`}
                      onClick={() => persist({ ...cfg, ageRange: a.id })}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="yapp-pm-field">
                <span>Sexo (para afinar Sorprendeme)</span>
                <div className="yapp-pm-pills">
                  {(
                    [
                      { id: 'masculino', label: 'Masculino' },
                      { id: 'femenino', label: 'Femenino' },
                      { id: 'otro', label: 'Otro' },
                      { id: '', label: 'Auto' }
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id || 'auto'}
                      type="button"
                      className={`yapp-pm-pill ${cfg.gender === g.id ? 'is-on' : ''}`}
                      onClick={() => persist({ ...cfg, gender: g.id })}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="yapp-pm-field">
              <span>Voz profesional Aura-2 Español (Deepgram)</span>
              <div className="yapp-pm-pills">
                {(
                  [
                    { id: 'DanielaAR', label: 'Daniela · Argentina real (Piper)' },
                    { id: 'Elite', label: 'Élite · Valerio grave (estilo Jarvis)' },
                    { id: 'Javier', label: 'Javier · Masculino calmo' },
                    { id: 'Selena', label: 'Selena · Latina neutra y calma' },
                    { id: 'Valentina', label: 'Gloria · Latina suave natural' },
                    { id: 'Zephyr', label: 'Zephyr · FM Fresca Argentina (Gemini 2.5)' },
                    { id: 'Kore', label: 'Kore · Radio Argentina (Gemini 2.5)' },
                    { id: 'Charon', label: 'Charon · JARVIS Argentino (Gemini 2.5)' },
                    { id: 'Puck', label: 'Puck · Conductor Argentino (Gemini 2.5)' },
                    { id: 'Antonia', label: 'Antonia · Argentina (Aura-2 · Oficial)' },
                    { id: 'Carina', label: 'Carina · Bilingüe cálida (Aura-2)' },
                    { id: 'Alvaro', label: 'Álvaro · Estilo JARVIS (Aura-2)' },
                    { id: 'Celeste', label: 'Celeste · Locutora cálida' },
                    { id: 'Estrella', label: 'Estrella · Femenina clara' },
                    { id: 'Sirio', label: 'Sirio · Locutor grave' },
                    { id: 'Nestor', label: 'Néstor · Masculino ágil' },
                    { id: 'Dispositivo', label: 'Elena · Dispositivo (Edge)' }
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`yapp-pm-pill ${cfg.voice === v.id ? 'is-on' : ''}`}
                    onClick={() => {
                      stopHomeDailyBriefing(setBriefing);
                      persist({ ...cfg, voice: v.id });
                    }}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="yapp-pm-toggles">
              <label className="yapp-pm-check">
                <input
                  type="checkbox"
                  checked={cfg.hostEnabled}
                  onChange={(e) => persist({ ...cfg, hostEnabled: e.target.checked })}
                />
                <span>Voz anfitriona activa (presenta señales y sorpresas)</span>
              </label>
              <label className="yapp-pm-check">
                <input
                  type="checkbox"
                  checked={cfg.includeWeather}
                  onChange={(e) => persist({ ...cfg, includeWeather: e.target.checked })}
                />
                <span>Clima en vivo</span>
              </label>
              <label className="yapp-pm-check">
                <input
                  type="checkbox"
                  checked={cfg.includeDollar}
                  onChange={(e) => persist({ ...cfg, includeDollar: e.target.checked })}
                />
                <span>Cotización Dólar (Oficial / Blue)</span>
              </label>
            </div>

            <div className="yapp-pm-field">
              <span>Cantidad de noticias de hoy</span>
              <div className="yapp-pm-pills">
                {([0, 3, 5, 8] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`yapp-pm-pill ${cfg.newsCount === n ? 'is-on' : ''}`}
                    onClick={() => persist({ ...cfg, newsCount: n })}
                  >
                    {n === 0 ? 'Sin noticias' : `${n} noticias`}
                  </button>
                ))}
              </div>
            </div>

            <div className="yapp-pm-grid2">
              <label className="yapp-pm-field">
                <span>Tema especial a priorizar (opcional)</span>
                <input
                  type="text"
                  value={cfg.specialTopic}
                  onChange={(e) => persist({ ...cfg, specialTopic: e.target.value })}
                  placeholder="Ej: economía, Boca, tecnología…"
                  maxLength={60}
                />
              </label>

              <label className="yapp-pm-field">
                <span>Mensaje o recordatorio fijo (opcional)</span>
                <input
                  type="text"
                  value={cfg.customNote}
                  onChange={(e) => persist({ ...cfg, customNote: e.target.value })}
                  placeholder="Ej: Revisar mails y tomar agua"
                  maxLength={180}
                />
              </label>
            </div>
          </section>

          {/* 2. AGENDA */}
          <section className="yapp-pm-sec">
            <h4>
              <Calendar size={14} color="#38bdf8" /> Mi Agenda ({cfg.agenda.length})
            </h4>
            <form className="yapp-pm-add-row" onSubmit={handleAddAgenda}>
              <input type="date" value={agDate} onChange={(e) => setAgDate(e.target.value)} aria-label="Fecha" />
              <input type="time" value={agTime} onChange={(e) => setAgTime(e.target.value)} aria-label="Hora" />
              <input
                type="text"
                className="grow"
                value={agTitle}
                onChange={(e) => setAgTitle(e.target.value)}
                placeholder="Ej: Reunión / Turno médico…"
                maxLength={90}
              />
              <button type="submit" className="yapp-pm-add-btn" title="Agregar a agenda">
                <Plus size={14} />
              </button>
            </form>
            {cfg.agenda.length > 0 && (
              <div className="yapp-pm-list">
                {cfg.agenda.map((item) => (
                  <div key={item.id} className="yapp-pm-item">
                    <span className="yapp-pm-item-time">
                      {item.date} {item.time ? `· ${item.time}` : ''}
                    </span>
                    <span className="yapp-pm-item-title">{item.title}</span>
                    <button
                      type="button"
                      className="yapp-pm-del"
                      onClick={() => persist({ ...cfg, agenda: cfg.agenda.filter((a) => a.id !== item.id) })}
                      aria-label="Eliminar de agenda"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. ALARMAS HABLADAS */}
          <section className="yapp-pm-sec">
            <h4>
              <Bell size={14} color="#fbbf24" /> Alarmas habladas ({cfg.alarms.length})
            </h4>
            <form className="yapp-pm-add-row" onSubmit={handleAddAlarm}>
              <input type="time" value={alTime} onChange={(e) => setAlTime(e.target.value)} aria-label="Hora alarma" />
              <input
                type="text"
                className="grow"
                value={alLabel}
                onChange={(e) => setAlLabel(e.target.value)}
                placeholder="Ej: Tomar remedio / Llamar a…"
                maxLength={70}
              />
              <button type="submit" className="yapp-pm-add-btn" title="Agregar alarma">
                <Plus size={14} />
              </button>
            </form>
            {cfg.alarms.length > 0 && (
              <div className="yapp-pm-list">
                {cfg.alarms.map((al) => (
                  <div key={al.id} className={`yapp-pm-item ${al.enabled ? '' : 'is-off'}`}>
                    <input
                      type="checkbox"
                      checked={al.enabled}
                      onChange={(e) =>
                        persist({
                          ...cfg,
                          alarms: cfg.alarms.map((x) =>
                            x.id === al.id ? { ...x, enabled: e.target.checked } : x
                          )
                        })
                      }
                      aria-label={`Activar alarma ${al.time}`}
                    />
                    <span className="yapp-pm-item-time">{al.time}</span>
                    <span className="yapp-pm-item-title">{al.label}</span>
                    <button
                      type="button"
                      className="yapp-pm-del"
                      onClick={() => persist({ ...cfg, alarms: cfg.alarms.filter((x) => x.id !== al.id) })}
                      aria-label="Eliminar alarma"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="yapp-pm-foot">
          <button
            type="button"
            className={`yapp-pm-test-btn ${briefing.active ? 'is-live' : ''}`}
            onClick={() => void toggleHomeDailyBriefing(setBriefing)}
          >
            {briefing.active ? <Square size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
            <span>{briefing.active ? briefing.label || 'Detener prueba' : 'Probar Piper ahora'}</span>
          </button>

          <div className="yapp-pm-foot-right">
            {savedToast && (
              <span className="yapp-pm-saved">
                <Check size={12} /> Guardado
              </span>
            )}
            <button type="button" className="yapp-pm-done-btn" onClick={handleClose}>
              Listo
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .yapp-pm-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1050;
          background: rgba(4, 8, 18, 0.76);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }
        .yapp-pm-card {
          width: 100%;
          max-width: 580px;
          max-height: 88vh;
          display: flex;
          flex-direction: column;
          border-radius: 22px;
          background: rgba(14, 20, 34, 0.96);
          border: 1px solid rgba(125, 211, 252, 0.34);
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
          color: #f8fafc;
          overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-pm-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .yapp-pm-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .yapp-pm-icon {
          width: 34px;
          height: 34px;
          border-radius: 12px;
          background: rgba(56, 189, 248, 0.18);
          border: 1px solid rgba(125, 211, 252, 0.42);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .yapp-pm-head h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 750;
        }
        .yapp-pm-head p {
          margin: 2px 0 0;
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.72);
        }
        .yapp-pm-close {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #f8fafc;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .yapp-pm-body {
          padding: 16px 18px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .yapp-pm-sec {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 12px 14px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
        }
        .yapp-pm-sec h4 {
          margin: 0;
          font-size: 12.5px;
          font-weight: 750;
          color: #e2e8f0;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .yapp-pm-grid2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 540px) {
          .yapp-pm-grid2 { grid-template-columns: 1fr; }
        }
        .yapp-pm-field {
          display: flex;
          flex-direction: column;
          gap: 5px;
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.8);
        }
        .yapp-pm-field input,
        .yapp-pm-field select,
        .yapp-pm-add-row input {
          height: 34px;
          padding: 0 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(0, 0, 0, 0.34);
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .yapp-pm-field input:focus,
        .yapp-pm-field select:focus,
        .yapp-pm-add-row input:focus {
          border-color: rgba(56, 189, 248, 0.72);
        }
        .yapp-pm-toggles {
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
        }
        .yapp-pm-check {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 12.5px;
          cursor: pointer;
        }
        .yapp-pm-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .yapp-pm-pill {
          height: 28px;
          padding: 0 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(241, 245, 249, 0.86);
          font-size: 11.5px;
          font-weight: 680;
          cursor: pointer;
        }
        .yapp-pm-pill.is-on {
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border-color: rgba(125, 211, 252, 0.8);
          color: #ffffff;
        }
        .yapp-pm-add-row {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .yapp-pm-add-row input.grow {
          flex: 1;
          min-width: 140px;
        }
        .yapp-pm-add-btn {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          border: none;
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-pm-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .yapp-pm-item {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px 10px;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.06);
          font-size: 12px;
        }
        .yapp-pm-item.is-off { opacity: 0.48; }
        .yapp-pm-item-time {
          font-size: 11px;
          font-weight: 750;
          color: #7dd3fc;
          flex-shrink: 0;
        }
        .yapp-pm-item-title {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .yapp-pm-del {
          border: none;
          background: transparent;
          color: rgba(252, 165, 165, 0.82);
          cursor: pointer;
          padding: 3px;
          display: inline-flex;
        }
        .yapp-pm-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 12px 18px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(0, 0, 0, 0.22);
        }
        .yapp-pm-test-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 34px;
          padding: 0 13px;
          border-radius: 999px;
          border: 1px solid rgba(125, 211, 252, 0.55);
          background: rgba(14, 165, 233, 0.2);
          color: #e0f2fe;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .yapp-pm-test-btn.is-live {
          background: rgba(255, 59, 48, 0.28);
          border-color: rgba(255, 90, 82, 0.72);
          color: #ffffff;
        }
        .yapp-pm-foot-right {
          display: inline-flex;
          align-items: center;
          gap: 10px;
        }
        .yapp-pm-saved {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 11.5px;
          font-weight: 700;
          color: #6ee7b7;
        }
        .yapp-pm-done-btn {
          height: 34px;
          padding: 0 16px;
          border-radius: 999px;
          border: none;
          background: #ffffff;
          color: #0f172a;
          font-size: 12.5px;
          font-weight: 750;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
};
