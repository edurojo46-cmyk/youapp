import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  Play,
  Plus,
  Radio,
  Share2,
  Sparkles,
  Users,
  Waves,
  X
} from 'lucide-react';
import {
  addOndaContribution,
  convertOndaToPlayableSignal,
  createOndaViva,
  getAmplifiedOndaIds,
  listOndasVivas,
  toggleAmplifyOnda,
  type OndaVivaItem
} from '../lib/tv/ondaVivaStore';
import { useSignalStore } from '../lib/tv/signalStore';
import { shareContentUniversal } from '../components/ui/GlobalShareSheet';
import { loadPiperProfileConfig } from '../lib/audio/piperProfileConfig';
import {
  fetchActiveGeoLiveStations,
  type GeoLiveStationRow
} from '../lib/tv/atlasLiveSyncEngine';

export default function OndaViva() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightOndaId = searchParams.get('onda') || '';

  const [ondas, setOndas] = useState<OndaVivaItem[]>(() => listOndasVivas());
  const [amplifiedIds, setAmplifiedIds] = useState<string[]>(() => getAmplifiedOndaIds());
  const [showCreate, setShowCreate] = useState(false);
  const [activeContribOndaId, setActiveContribOndaId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [liveGeoStations, setLiveGeoStations] = useState<GeoLiveStationRow[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const rows = await fetchActiveGeoLiveStations();
      if (active) setLiveGeoStations(rows);
    };
    void load();
    const t = window.setInterval(() => void load(), 15000);
    return () => {
      active = false;
      window.clearInterval(t);
    };
  }, []);

  // Campos de creación de nueva Onda
  const defaultName = useMemo(() => loadPiperProfileConfig().userName || '', []);
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [city, setCity] = useState('Buenos Aires');
  const [signalName, setSignalName] = useState('');
  const [creatorName, setCreatorName] = useState(defaultName);
  const [videoInput, setVideoInput] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [note, setNote] = useState('');
  const [approvalMode, setApprovalMode] = useState<'open' | 'curated'>('open');
  const [formError, setFormError] = useState<string | null>(null);

  // Campos de aporte a Onda existente
  const [cCity, setCCity] = useState('Córdoba');
  const [cSignal, setCSignal] = useState('');
  const [cAuthor, setCAuthor] = useState(defaultName);
  const [cVideo, setCVideo] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cNote, setCNote] = useState('');
  const [cError, setCError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const orderedOndas = useMemo(() => {
    if (!highlightOndaId) return ondas;
    const target = ondas.find((o) => o.id === highlightOndaId);
    if (!target) return ondas;
    return [target, ...ondas.filter((o) => o.id !== highlightOndaId)];
  }, [ondas, highlightOndaId]);

  const handlePlayOnda = (onda: OndaVivaItem) => {
    const sig = convertOndaToPlayableSignal(onda);
    useSignalStore.getState().setSignal(sig);
    navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}&autoplay=1`);
  };

  const handleCreateOnda = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = createOndaViva({
      title,
      question,
      creatorName,
      city,
      signalName,
      videoInput,
      videoTitle,
      note,
      approvalMode
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setOndas(listOndasVivas());
    setShowCreate(false);
    setTitle('');
    setQuestion('');
    setVideoInput('');
    setVideoTitle('');
    setNote('');
    showToast(`🌊 Onda «${res.onda.title}» lanzada al aire`);
  };

  const handleSubmitContribution = (e: React.FormEvent, ondaId: string) => {
    e.preventDefault();
    setCError(null);
    const res = addOndaContribution(ondaId, {
      city: cCity,
      signalName: cSignal,
      authorName: cAuthor,
      videoInput: cVideo,
      videoTitle: cTitle,
      note: cNote
    });
    if (!res.ok) {
      setCError(res.error);
      return;
    }
    setOndas(res.ondas);
    setActiveContribOndaId(null);
    setCVideo('');
    setCTitle('');
    setCNote('');
    showToast('✦ Tu aporte ya viaja en esta Onda Viva');
  };

  const handleAmplify = (onda: OndaVivaItem) => {
    const res = toggleAmplifyOnda(onda.id);
    setOndas(res.ondas);
    setAmplifiedIds(res.amplifiedIds);
    showToast(
      res.nowAmplified
        ? `📡 Amplificaste «${onda.title}» en tu comunidad`
        : 'Amplificación quitada'
    );
  };

  const handleShareOnda = (onda: OndaVivaItem) => {
    const url = `${window.location.origin}/ondas?onda=${encodeURIComponent(onda.id)}`;
    const firstVid = onda.contributions[0]?.videoId;
    void shareContentUniversal({
      title: `🌊 ${onda.title} · YOUAPP Onda Viva`,
      text: `${onda.question} (${onda.contributions.length} aportes viajando en YOUAPP TV)`,
      url,
      thumbnail: firstVid ? `https://i.ytimg.com/vi/${firstVid}/hqdefault.jpg` : undefined
    });
  };

  return (
    <div className="ov-page">
      <header className="ov-topbar">
        <button type="button" className="ov-back-btn" onClick={() => navigate('/')}>
          <ArrowLeft size={16} />
          <span>Inicio</span>
        </button>
        <div className="ov-brand">
          <Waves size={17} color="#38bdf8" />
          <strong>YOUAPP · ONDA VIVA</strong>
        </div>
        <button type="button" className="ov-launch-btn" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? <X size={14} /> : <Plus size={14} />}
          <span>{showCreate ? 'Cerrar' : 'Lanzar Onda'}</span>
        </button>
      </header>

      {toast && <div className="ov-toast" role="status">{toast}</div>}

      <main className="ov-main">
        <section className="ov-hero">
          <span className="ov-eyebrow">
            <Sparkles size={12} /> Una historia que viaja entre señales
          </span>
          <h1>Creá tu señal. Lanzá una onda. Dejá que el mundo la haga crecer.</h1>
          <p>
            Una playlist almacena videos. Una señal transmite. Una <strong>Onda Viva</strong> se propaga entre repetidoras y cada comunidad suma su propio aporte manteniendo al creador original.
          </p>
        </section>

        {/* ── RADAR GEO: EMISORAS EN SINCRONÍA EN VIVO AHORA ── */}
        <section
          aria-label="Emisoras en sincronía en vivo"
          style={{
            marginBottom: '20px',
            padding: '16px',
            borderRadius: '18px',
            background: 'linear-gradient(135deg, rgba(220, 38, 38, 0.14), rgba(15, 23, 42, 0.72))',
            border: '1px solid rgba(248, 113, 113, 0.34)',
            backdropFilter: 'blur(14px)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '999px',
                  background: '#ef4444',
                  boxShadow: '0 0 10px #ef4444'
                }}
              />
              <strong style={{ fontSize: '14px', color: '#f8fafc' }}>
                Radar GEO · Emisoras en Sincronía ahora ({liveGeoStations.length})
              </strong>
            </div>
            <span style={{ fontSize: '12px', color: '#cbd5e1' }}>
              Prendé «Emitir en Sincronía» desde cualquier señal para aparecer acá
            </span>
          </div>

          {liveGeoStations.length === 0 ? (
            <p style={{ margin: 0, fontSize: '12.5px', color: '#94a3b8' }}>
              Todavía no hay emisoras públicas transmitiendo en este minuto. Abrí cualquier señal (como Música Oro) y tocá <strong>«Emitir en Sincronía»</strong> para salir al aire en el Radar GEO.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '12px' }}>
              {liveGeoStations.map((st) => (
                <div
                  key={st.room_id}
                  style={{
                    borderRadius: '14px',
                    padding: '12px',
                    background: 'rgba(15, 23, 42, 0.78)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: '#7dd3fc', fontWeight: 600 }}>
                      <MapPin size={12} /> {st.city_label || 'Argentina'}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: '#fecaca', fontWeight: 600 }}>
                      <Users size={12} /> {st.listeners_count} en vivo
                    </span>
                  </div>
                  <strong style={{ fontSize: '13.5px', color: '#fff', lineHeight: 1.3 }}>
                    {st.station_name}
                  </strong>
                  <span style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.35 }}>
                    {st.host_name} · Sonando: {st.current_title || 'En vivo'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (st.share_url) {
                        try {
                          const u = new URL(st.share_url);
                          navigate(`${u.pathname}${u.search}`);
                          return;
                        } catch {
                          // fallback
                        }
                      }
                      navigate(`/misenal1?sync=${encodeURIComponent(st.room_id)}&autoplay=1`);
                    }}
                    style={{
                      marginTop: 'auto',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '7px 12px',
                      borderRadius: '999px',
                      border: '1px solid rgba(248, 113, 113, 0.5)',
                      background: 'rgba(220, 38, 38, 0.24)',
                      color: '#fff',
                      fontSize: '12px',
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                  >
                    <Play size={12} /> Sintonizar en vivo
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {showCreate && (
          <form className="ov-create-card" onSubmit={handleCreateOnda}>
            <h2>🌊 Lanzar una nueva Onda Viva</h2>
            {formError && <p className="ov-err">{formError}</p>}
            <div className="ov-grid2">
              <label>
                <span>Título de la Onda *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Los lugares más hermosos de Argentina"
                  maxLength={90}
                  required
                />
              </label>
              <label>
                <span>Pregunta para la comunidad</span>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ej: ¿Qué paisaje de tu provincia sumarías?"
                  maxLength={140}
                />
              </label>
            </div>
            <div className="ov-grid3">
              <label>
                <span>Tu ciudad *</span>
                <input type="text" value={city} onChange={(e) => setCity(e.target.value)} maxLength={40} />
              </label>
              <label>
                <span>Tu señal / repetidora</span>
                <input
                  type="text"
                  value={signalName}
                  onChange={(e) => setSignalName(e.target.value)}
                  placeholder="Ej: Mi Señal Buenos Aires"
                  maxLength={50}
                />
              </label>
              <label>
                <span>Tu nombre</span>
                <input
                  type="text"
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Ej: Eduardo"
                  maxLength={40}
                />
              </label>
            </div>
            <div className="ov-grid2">
              <label>
                <span>Link o ID de YouTube inicial *</span>
                <input
                  type="text"
                  value={videoInput}
                  onChange={(e) => setVideoInput(e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                  required
                />
              </label>
              <label>
                <span>Título de tu video</span>
                <input
                  type="text"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="Ej: Glaciar Perito Moreno en 4K"
                  maxLength={100}
                />
              </label>
            </div>
            <div className="ov-grid2">
              <label>
                <span>Nota inicial (opcional)</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contá por qué arrancás la onda con este video…"
                  maxLength={140}
                />
              </label>
              <label>
                <span>Modo de participación</span>
                <select
                  value={approvalMode}
                  onChange={(e) => setApprovalMode(e.target.value === 'curated' ? 'curated' : 'open')}
                >
                  <option value="open">Abierta (cualquier repetidora suma su aporte)</option>
                  <option value="curated">Curada (con revisión del iniciador)</option>
                </select>
              </label>
            </div>
            <div className="ov-form-actions">
              <button type="submit" className="ov-btn-primary">
                <Waves size={14} /> Publicar Onda Viva
              </button>
            </div>
          </form>
        )}

        <section className="ov-list" aria-label="Ondas Vivas en circulación">
          {orderedOndas.map((onda) => {
            const isAmplified = amplifiedIds.includes(onda.id);
            const cities = Array.from(new Set(onda.contributions.map((c) => c.city)));
            const isAdding = activeContribOndaId === onda.id;

            return (
              <article
                key={onda.id}
                className={`ov-card ${highlightOndaId === onda.id ? 'is-featured' : ''}`}
              >
                <div className="ov-card-head">
                  <div>
                    <div className="ov-meta-row">
                      <span className="ov-chip-live">🌊 ONDA VIVA</span>
                      <span>
                        Iniciada por <strong>{onda.creatorName}</strong> · {onda.originCity}
                      </span>
                    </div>
                    <h3>{onda.title}</h3>
                    <p className="ov-question">«{onda.question}»</p>
                  </div>
                  <div className="ov-stats">
                    <span>
                      <Users size={13} /> {onda.contributions.length} aportes
                    </span>
                    <span>
                      <Radio size={13} /> {onda.amplifiersCount} repetidoras
                    </span>
                  </div>
                </div>

                {/* Recorrido geográfico vivo */}
                <div className="ov-route" aria-label="Recorrido de la onda">
                  <MapPin size={13} color="#38bdf8" />
                  <span>{cities.join(' → ')}</span>
                </div>

                {/* Cadena de aportes */}
                <div className="ov-stops">
                  {onda.contributions.map((c, idx) => (
                    <div key={c.id} className="ov-stop">
                      <img
                        src={`https://i.ytimg.com/vi/${c.videoId}/mqdefault.jpg`}
                        alt={c.videoTitle}
                        loading="lazy"
                      />
                      <div className="ov-stop-info">
                        <span className="ov-stop-badge">
                          #{idx + 1} · {c.city} {c.isOrigin ? '· Origen' : ''}
                        </span>
                        <strong>{c.videoTitle}</strong>
                        <small>
                          {c.signalName} · {c.authorName}
                        </small>
                        {c.note && <p>{c.note}</p>}
                      </div>
                    </div>
                  ))}
                </div>

                {/* 4 capacidades: Sintonizar · Sumar aporte · Amplificar · Compartir */}
                <div className="ov-actions">
                  <button type="button" className="ov-btn-primary" onClick={() => handlePlayOnda(onda)}>
                    <Play size={13} fill="currentColor" /> Sintonizar Onda ({onda.contributions.length})
                  </button>
                  <button
                    type="button"
                    className="ov-btn-ghost"
                    onClick={() => {
                      setCError(null);
                      setActiveContribOndaId(isAdding ? null : onda.id);
                    }}
                  >
                    <Plus size={13} /> {isAdding ? 'Cancelar' : 'Sumar mi aporte'}
                  </button>
                  <button
                    type="button"
                    className={`ov-btn-ghost ${isAmplified ? 'is-on' : ''}`}
                    onClick={() => handleAmplify(onda)}
                  >
                    <Radio size={13} /> {isAmplified ? 'Amplificando' : 'Amplificar'}
                  </button>
                  <button type="button" className="ov-btn-ghost" onClick={() => handleShareOnda(onda)}>
                    <Share2 size={13} /> Compartir
                  </button>
                </div>

                {isAdding && (
                  <form
                    className="ov-contrib-form"
                    onSubmit={(e) => handleSubmitContribution(e, onda.id)}
                  >
                    <h4>+ Sumar un nuevo capítulo a «{onda.title}»</h4>
                    {cError && <p className="ov-err">{cError}</p>}
                    <div className="ov-grid3">
                      <input
                        type="text"
                        value={cCity}
                        onChange={(e) => setCCity(e.target.value)}
                        placeholder="Tu ciudad (ej: Salta)"
                        required
                      />
                      <input
                        type="text"
                        value={cSignal}
                        onChange={(e) => setCSignal(e.target.value)}
                        placeholder="Tu señal / repetidora"
                      />
                      <input
                        type="text"
                        value={cAuthor}
                        onChange={(e) => setCAuthor(e.target.value)}
                        placeholder="Tu nombre"
                      />
                    </div>
                    <div className="ov-grid2">
                      <input
                        type="text"
                        value={cVideo}
                        onChange={(e) => setCVideo(e.target.value)}
                        placeholder="Link o ID de YouTube *"
                        required
                      />
                      <input
                        type="text"
                        value={cTitle}
                        onChange={(e) => setCTitle(e.target.value)}
                        placeholder="Título del video"
                      />
                    </div>
                    <div className="ov-contrib-foot">
                      <input
                        type="text"
                        value={cNote}
                        onChange={(e) => setCNote(e.target.value)}
                        placeholder="Tu comentario o por qué elegiste este video…"
                        maxLength={140}
                      />
                      <button type="submit" className="ov-btn-primary">
                        Sumar a la Onda
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </section>
      </main>

      <style>{`
        .ov-page {
          min-height: 100vh;
          background: radial-gradient(circle at top center, #0c1f35 0%, #05070c 58%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
          padding-bottom: 64px;
        }
        .ov-topbar {
          position: sticky;
          top: 0;
          z-index: 30;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 18px;
          background: rgba(5, 8, 15, 0.78);
          backdrop-filter: blur(18px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .ov-brand {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 13.5px;
          letter-spacing: 0.04em;
        }
        .ov-back-btn, .ov-launch-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 999px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .ov-back-btn { background: rgba(255, 255, 255, 0.06); color: #e2e8f0; }
        .ov-launch-btn {
          background: linear-gradient(135deg, #0ea5e9, #2563eb);
          border-color: rgba(125, 211, 252, 0.45);
          color: #ffffff;
        }
        .ov-toast {
          position: fixed;
          bottom: 20px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 60;
          padding: 9px 16px;
          border-radius: 999px;
          background: rgba(14, 165, 233, 0.94);
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        }
        .ov-main {
          max-width: 980px;
          margin: 0 auto;
          padding: 24px 16px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .ov-hero {
          text-align: center;
          padding: 12px 8px 6px;
        }
        .ov-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 12px;
          border-radius: 999px;
          background: rgba(56, 189, 248, 0.14);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #7dd3fc;
          font-size: 11.5px;
          font-weight: 700;
        }
        .ov-hero h1 {
          margin: 12px auto 8px;
          max-width: 720px;
          font-size: clamp(22px, 4vw, 34px);
          line-height: 1.15;
          letter-spacing: -0.02em;
        }
        .ov-hero p {
          margin: 0 auto;
          max-width: 640px;
          color: #94a3b8;
          font-size: 14px;
          line-height: 1.5;
        }
        .ov-create-card, .ov-card {
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.11);
          background: rgba(15, 23, 42, 0.68);
          backdrop-filter: blur(18px);
          padding: 18px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .ov-card.is-featured {
          border-color: rgba(56, 189, 248, 0.55);
          box-shadow: 0 0 28px rgba(56, 189, 248, 0.18);
        }
        .ov-create-card h2 { margin: 0; font-size: 17px; }
        .ov-create-card label {
          display: flex;
          flex-direction: column;
          gap: 5px;
          font-size: 12px;
          color: #cbd5e1;
        }
        .ov-create-card input, .ov-create-card select, .ov-contrib-form input {
          width: 100%;
          box-sizing: border-box;
          padding: 9px 12px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(2, 6, 23, 0.72);
          color: #f8fafc;
          font-size: 13px;
        }
        .ov-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
        .ov-grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
        .ov-err { margin: 0; color: #fda4af; font-size: 12.5px; font-weight: 600; }
        .ov-list { display: flex; flex-direction: column; gap: 18px; }
        .ov-card-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          flex-wrap: wrap;
        }
        .ov-meta-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: #94a3b8;
          flex-wrap: wrap;
        }
        .ov-chip-live {
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(14, 165, 233, 0.2);
          border: 1px solid rgba(56, 189, 248, 0.45);
          color: #7dd3fc;
          font-size: 10.5px;
          font-weight: 800;
        }
        .ov-card h3 { margin: 6px 0 4px; font-size: 19px; }
        .ov-question { margin: 0; color: #cbd5e1; font-size: 13.5px; font-style: italic; }
        .ov-stats {
          display: flex;
          gap: 10px;
          font-size: 12px;
          color: #94a3b8;
        }
        .ov-stats span { display: inline-flex; align-items: center; gap: 4px; }
        .ov-route {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(56, 189, 248, 0.09);
          border: 1px solid rgba(56, 189, 248, 0.22);
          color: #bae6fd;
          font-size: 12px;
          font-weight: 700;
          width: fit-content;
          max-width: 100%;
        }
        .ov-stops {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
          gap: 10px;
        }
        .ov-stop {
          display: flex;
          flex-direction: column;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.09);
          background: rgba(2, 6, 23, 0.55);
        }
        .ov-stop img {
          width: 100%;
          aspect-ratio: 16 / 9;
          object-fit: cover;
          display: block;
        }
        .ov-stop-info {
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .ov-stop-badge {
          font-size: 10.5px;
          font-weight: 800;
          color: #38bdf8;
        }
        .ov-stop-info strong { font-size: 13px; line-height: 1.25; }
        .ov-stop-info small { font-size: 11px; color: #94a3b8; }
        .ov-stop-info p { margin: 4px 0 0; font-size: 11.5px; color: #cbd5e1; line-height: 1.35; }
        .ov-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ov-btn-primary {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 999px;
          border: none;
          background: linear-gradient(135deg, #0ea5e9, #2563eb);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .ov-btn-ghost {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .ov-btn-ghost.is-on {
          border-color: rgba(56, 189, 248, 0.65);
          background: rgba(14, 165, 233, 0.22);
          color: #e0f2fe;
        }
        .ov-contrib-form {
          margin-top: 4px;
          padding: 14px;
          border-radius: 14px;
          background: rgba(2, 6, 23, 0.65);
          border: 1px solid rgba(56, 189, 248, 0.28);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ov-contrib-form h4 { margin: 0; font-size: 13.5px; color: #7dd3fc; }
        .ov-contrib-foot {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ov-contrib-foot input { flex: 1; min-width: 200px; }
        .ov-form-actions { display: flex; justify-content: flex-end; }
      `}</style>
    </div>
  );
}
