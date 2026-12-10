import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Disc3, Headphones, Loader2, Music2, Play, Radio, Tv } from 'lucide-react';
import { supabaseAnonKey, supabaseUrl } from '../../lib/supabase';
import { useSignalStore } from '../../lib/tv/signalStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  extractDailyTrackKeys,
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks,
  syncTodayServedMusicFromCloud
} from '../../lib/tv/dailyServedMusicTracker';
import { interleaveRepeaterPodcasts12x1 } from '../../lib/tv/podcastRepeaterBridge';
import type { CustomSignal, ScheduleBlock } from '../../lib/tv/signalTypes';

type WorldTab = 'musica' | 'cine' | 'podcasts' | 'vivo';

interface VaultCardDef {
  id: string;
  label: string;
  subtitle: string;
  tag: string;
  accent: string;
  minDurSec?: number;
  maxDurSec?: number;
  isMusic?: boolean;
  directRoute?: string;
}

const MUSIC_ELITE_CARDS: VaultCardDef[] = [
  { id: 'diamante', label: 'Diamante', subtitle: '6.500+ obras maestras', tag: 'indice:diamante', accent: '#38bdf8', isMusic: true },
  { id: 'platino', label: 'Platino', subtitle: '12.000+ clásicos HD', tag: 'musica-platino', accent: '#c084fc', isMusic: true },
  { id: 'oro', label: 'Música Oro', subtitle: '19.000+ éxitos curados', tag: 'musica-oro', accent: '#fbbf24', isMusic: true },
  { id: 'joyas', label: 'Joyas Ocultas', subtitle: '20.700+ gemas de culto', tag: 'joya-oculta', accent: '#34d399', isMusic: true }
];

const MUSIC_SUBGENRE_CHIPS: VaultCardDef[] = [
  { id: 'cumbia-santafesina', label: 'Cumbia Santafesina', subtitle: 'Los Palmeras · Mattioli · Gilda', tag: 'cumbia-santafesina', accent: '#f59e0b', isMusic: true },
  { id: 'cumbia-villera', label: 'Cumbia Villera', subtitle: 'Damas Gratis · Pibes Chorros · Ke Personajes', tag: 'cumbia-villera', accent: '#fb7185', isMusic: true },
  { id: 'cumbia-colombiana', label: 'Cumbia Colombiana', subtitle: 'Sonora Dinamita · Lisandro Meza · Totó', tag: 'cumbia-colombiana', accent: '#facc15', isMusic: true },
  { id: 'cumbia-chicha', label: 'Cumbia Chicha & Sonidera', subtitle: 'Los Mirlos · Celso Piña · Ángeles Azules', tag: 'cumbia-chicha', accent: '#2dd4bf', isMusic: true },
  { id: 'cuarteto', label: 'Cuarteto Cordobés', subtitle: 'Rodrigo · La Mona · La Konga · Luck Ra', tag: 'cuarteto-cordobes', accent: '#f97316', isMusic: true },
  { id: 'rap-clasico', label: 'Rap Clásico', subtitle: 'Canserbero · Kase.O · Kendrick · 2Pac', tag: 'rap-clasico', accent: '#a78bfa', isMusic: true },
  { id: 'trap-argentino', label: 'Trap Argentino', subtitle: 'Duki · Wos · Trueno · BZRP · YSY A', tag: 'trap-argentino', accent: '#e879f9', isMusic: true },
  { id: 'urbano-oro', label: 'Urbano & Reggaetón', subtitle: 'Bad Bunny · Daddy Yankee · Karol G · Rosalía', tag: 'urbano-oro', accent: '#f43f5e', isMusic: true },
  { id: 'oro-argentina', label: 'Rock & Cultura AR', subtitle: 'Charly · Spinetta · Cerati · Redondos', tag: 'oro-argentina', accent: '#60a5fa', isMusic: true },
  { id: 'brasil-culto', label: 'Bossa & Brasil', subtitle: 'Jobim · João Gilberto · Caetano · Elis', tag: 'brasil-culto', accent: '#4ade80', isMusic: true },
  { id: 'oro-jazz', label: 'Jazz de Colección', subtitle: 'Miles · Coltrane · Bill Evans · Ella', tag: 'oro-jazz', accent: '#818cf8', isMusic: true },
  { id: 'oro-soul', label: 'Soul & Groove', subtitle: 'Aretha · Stevie · Marvin · Nina Simone', tag: 'oro-soul', accent: '#fb923c', isMusic: true },
  { id: 'tango-culto', label: 'Tango de Oro', subtitle: 'Piazzolla · Gardel · Troilo · Goyeneche', tag: 'tango-culto', accent: '#f472b6', isMusic: true },
  { id: 'clasica-intima', label: 'Clásica Íntima', subtitle: 'Piano · Chelo · Orquesta en vivo', tag: 'clasica-intima', accent: '#94a3b8', isMusic: true }
];

const CINE_CARDS: VaultCardDef[] = [
  { id: 'cine-diamante', label: 'Cine Diamante', subtitle: '769 obras maestras completas (≥ 60 min)', tag: 'cine-diamante', accent: '#38bdf8', minDurSec: 3600 },
  { id: 'cine-oro', label: 'Cine Oro', subtitle: '3.400+ películas completas verificadas', tag: 'cine-oro', accent: '#fbbf24', minDurSec: 3600 },
  { id: 'documentales', label: 'Documentales', subtitle: 'Historia, música, naturaleza y ciencia', tag: 'documental', accent: '#34d399', minDurSec: 1200 }
];

const PODCAST_CARDS: VaultCardDef[] = [
  { id: 'podcast-historia', label: 'Historia', subtitle: 'Diana Uribe · Felipe Pigna · Historia Universal', tag: 'podcast-historia', accent: '#fbbf24', minDurSec: 420 },
  { id: 'podcast-ciencia', label: 'Ciencia', subtitle: 'Santaolalla · QuantumFracture · Mariano Sigman', tag: 'podcast-ciencia', accent: '#38bdf8', minDurSec: 420 },
  { id: 'podcast-salud', label: 'Salud', subtitle: 'Dr. La Rosa · Marcos Vázquez · Facundo Manes', tag: 'podcast-salud', accent: '#34d399', minDurSec: 420 },
  { id: 'podcast-bienestar', label: 'Bienestar', subtitle: 'Marian Rojas · Mario Alonso Puig · Gabriel Rolón', tag: 'podcast-bienestar', accent: '#c084fc', minDurSec: 420 }
];

const VIVO_CARDS: VaultCardDef[] = [
  { id: 'mitv-vivo', label: 'MiTV En Vivo', subtitle: 'Noticias, Deportes y Streaming en vivo ahora', tag: '', accent: '#ef4444', directRoute: '/mitv' },
  { id: 'buscador-15m', label: 'Buscador 1,5 Millones', subtitle: 'Explorá toda la base completa de YOUAPP', tag: '', accent: '#38bdf8', directRoute: '/search' },
  { id: 'youmusic', label: 'YouMusic', subtitle: 'Tus playlists y música continua', tag: '', accent: '#34d399', directRoute: '/youmusic' }
];

export const SignalsCuratedWorldsHub: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<WorldTab>('musica');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const launchVault = async (card: VaultCardDef) => {
    if (card.directRoute) {
      navigate(card.directRoute);
      return;
    }
    if (loadingId) return;
    setLoadingId(card.id);
    setErrorMsg(null);

    try {
      await syncTodayServedMusicFromCloud().catch(() => undefined);
      const served3d = getTodayServedMusicState();

      const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
      const encTag = encodeURIComponent(`{${card.tag}}`);
      const durFilter = card.minDurSec ? `&duration_seconds=gte.${card.minDurSec}` : '';

      // Ventana aleatoria real sobre toda la bóveda (evita quedar atrapado siempre en los mismos 120 más vistos)
      const VAULT_MAX_OFFSET: Record<string, number> = {
        'indice:diamante': 5200,
        'musica-platino': 9500,
        'musica-oro': 15000,
        'joya-oculta': 16500,
        'cine-oro': 2600,
        'cine-diamante': 480,
        documental: 450,
        'podcast-oro': 80
      };
      const maxOffset = VAULT_MAX_OFFSET[card.tag] || 0;
      const pickRandomOffset = () => (maxOffset > 0 ? Math.floor(Math.random() * maxOffset) : 0);

      const fetchVaultPage = async (offset: number, limit = 250) => {
        const res = await fetch(
          `${base}/rest/v1/youapp_index?select=video_id,provider_content_id,title,creator_name,thumbnail_url,duration_seconds,views,published_at&provider=eq.youtube&embeddable=eq.true&tags=cs.${encTag}${durFilter}&order=views.desc.nullslast&offset=${offset}&limit=${limit}`,
          {
            headers: {
              apikey: supabaseAnonKey,
              Authorization: `Bearer ${supabaseAnonKey}`,
              Accept: 'application/json'
            },
            signal: AbortSignal.timeout(7000)
          }
        );
        return res.ok ? await res.json().catch(() => []) : [];
      };

      const targetLen = card.minDurSec && card.minDurSec >= 3600 ? 12 : 16;
      const offset1 = pickRandomOffset();
      let rows: any[] = await fetchVaultPage(offset1, 250);
      if (!Array.isArray(rows) || rows.length < targetLen) {
        rows = await fetchVaultPage(0, 250);
      }

      const toClean = (list: any[]) =>
        (Array.isArray(list) ? list : []).filter((x: any) => {
          const vid = String(x?.provider_content_id || x?.video_id || '').trim();
          return /^[A-Za-z0-9_-]{11}$/.test(vid) && x?.title;
        });

      let clean = toClean(rows);

      // Si la primera ventana tiene pocos temas nuevos (< targetLen) y la bóveda es grande,
      // probar una segunda ventana aleatoria antes de reciclar nada.
      const countFresh = (list: any[]) =>
        list.filter((x: any) => {
          const vid = String(x.provider_content_id || x.video_id || '').trim();
          return !isTrackServedToday(vid, x.title, served3d);
        });

      let fresh = countFresh(clean);
      if (fresh.length < targetLen && maxOffset > 0) {
        const offset2 = (offset1 + Math.floor(maxOffset * 0.45) + 180) % maxOffset;
        const moreRows = await fetchVaultPage(offset2, 250);
        const moreClean = toClean(moreRows);
        const mergedById = new Map<string, any>();
        for (const item of [...clean, ...moreClean]) {
          const vid = String(item.provider_content_id || item.video_id).trim();
          if (!mergedById.has(vid)) mergedById.set(vid, item);
        }
        clean = Array.from(mergedById.values());
        fresh = countFresh(clean);
      }

      if (clean.length === 0) {
        setErrorMsg(`No encontramos videos disponibles ahora en ${card.label}.`);
        return;
      }

      // Ley universal de no-repetición de 3 días (72 h) + cero temas duplicados dentro de la misma onda
      const pool = fresh.length >= Math.min(8, targetLen) ? fresh : [...fresh, ...clean];
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const chosen: any[] = [];
      const seenVidInWave = new Set<string>();
      const seenKeysInWave = new Set<string>();
      const chCount = new Map<string, number>();

      for (const maxPerChannel of [1, 2, 4]) {
        if (chosen.length >= targetLen) break;
        for (const item of shuffled) {
          if (chosen.length >= targetLen) break;
          const vid = String(item.provider_content_id || item.video_id).trim();
          if (!vid || seenVidInWave.has(vid)) continue;
          const keys = extractDailyTrackKeys(item.title);
          if (keys.some((k) => seenKeysInWave.has(k))) continue;
          const ch = String(item.creator_name || '').toLowerCase().trim();
          const c = chCount.get(ch) || 0;
          if (ch && c >= maxPerChannel) continue;
          seenVidInWave.add(vid);
          for (const k of keys) seenKeysInWave.add(k);
          if (ch) chCount.set(ch, c + 1);
          chosen.push(item);
        }
      }

      recordTodayServedTracks(
        chosen.map((c) => ({
          videoId: String(c.provider_content_id || c.video_id),
          title: String(c.title || '')
        }))
      );

      let offsetSec = 0;
      let schedule: ScheduleBlock[] = chosen.map((item, idx) => {
        const vid = String(item.provider_content_id || item.video_id).trim();
        const dur = Number(item.duration_seconds || (card.minDurSec || 240));
        const blk: ScheduleBlock = {
          id: `vault-${card.id}-${vid}-${idx}`,
          position: idx,
          startOffsetSec: offsetSec,
          durationSec: dur,
          role: 'main',
          contentItem: {
            id: vid,
            provider: 'youtube',
            providerId: vid,
            title: String(item.title || card.label),
            channelTitle: String(item.creator_name || card.label),
            thumbnailUrl: item.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            durationSec: dur,
            views: Number(item.views || 0) || undefined,
            publishedAt: item.published_at || undefined
          } as any
        };
        offsetSec += dur;
        return blk;
      });

      if (card.isMusic) {
        schedule = await interleaveRepeaterPodcasts12x1(schedule, {
          signalName: card.label,
          prompt: card.subtitle
        });
      }

      const nowIso = new Date().toISOString();
      const sigId = `atlas-boveda-${card.id}-${Date.now().toString(36)}`;
      const signal: CustomSignal = {
        id: sigId,
        name: `${card.label} · YOUAPP`,
        seedVersion: 5,
        prompt: `${card.label} · ${card.subtitle}`,
        visibility: 'public',
        created_at: nowIso,
        updated_at: nowIso,
        schedule
      } as any;

      useSignalStore.getState().setSignal(signal, { saveToOwn: false });
      usePlayerStore.getState().setIsMuted(false, true);
      navigate(`/misenal1?signal=${encodeURIComponent(sigId)}&autoplay=1`);
    } catch {
      setErrorMsg(`No se pudo abrir ${card.label} en este momento.`);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section className="scw-hub" aria-label="Bóvedas curadas de YOUAPP">
      <div className="scw-head">
        <div className="scw-title-wrap">
          <Disc3 size={17} color="#7dd3fc" />
          <div>
            <h2>Bóvedas Curadas ATLAS</h2>
            <span>293 mil temas de música · 19 mil películas · Podcasts de Historia, Ciencia, Salud y Bienestar</span>
          </div>
        </div>
      </div>

      {/* 4 PESTAÑAS LIMPIAS */}
      <div className="scw-tabs" role="tablist" aria-label="Mundos de contenido">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'musica'}
          className={`scw-tab ${activeTab === 'musica' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('musica')}
        >
          <Music2 size={14} />
          <span>Música</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cine'}
          className={`scw-tab ${activeTab === 'cine' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('cine')}
        >
          <Clapperboard size={14} />
          <span>Cine</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'podcasts'}
          className={`scw-tab ${activeTab === 'podcasts' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('podcasts')}
        >
          <Headphones size={14} />
          <span>Podcasts</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'vivo'}
          className={`scw-tab ${activeTab === 'vivo' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('vivo')}
        >
          <Tv size={14} />
          <span>Vivo / MiTV</span>
        </button>
      </div>

      {errorMsg && <div className="scw-error">{errorMsg}</div>}

      {/* CONTENIDO DE CADA MUNDO */}
      {activeTab === 'musica' && (
        <div className="scw-body">
          <div className="scw-cards-grid">
            {MUSIC_ELITE_CARDS.map((card) => (
              <button
                key={card.id}
                type="button"
                className="scw-card"
                disabled={Boolean(loadingId)}
                onClick={() => void launchVault(card)}
                style={{ borderColor: `${card.accent}44` }}
              >
                <span className="scw-card-dot" style={{ background: card.accent }} />
                <div className="scw-card-txt">
                  <strong>{card.label}</strong>
                  <span>{card.subtitle}</span>
                </div>
                <span className="scw-card-play">
                  {loadingId === card.id ? <Loader2 size={14} className="scw-spin" /> : <Play size={13} fill="currentColor" />}
                </span>
              </button>
            ))}
          </div>

          <div className="scw-subgenres-label">Subgéneros listos en 1 toque</div>
          <div className="scw-chips-wrap">
            {MUSIC_SUBGENRE_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className="scw-chip"
                disabled={Boolean(loadingId)}
                onClick={() => void launchVault(chip)}
                title={chip.subtitle}
              >
                <span className="scw-chip-dot" style={{ background: chip.accent }} />
                <span>{loadingId === chip.id ? 'Armando…' : chip.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'cine' && (
        <div className="scw-cards-grid">
          {CINE_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className="scw-card"
              disabled={Boolean(loadingId)}
              onClick={() => void launchVault(card)}
              style={{ borderColor: `${card.accent}44` }}
            >
              <span className="scw-card-dot" style={{ background: card.accent }} />
              <div className="scw-card-txt">
                <strong>{card.label}</strong>
                <span>{card.subtitle}</span>
              </div>
              <span className="scw-card-play">
                {loadingId === card.id ? <Loader2 size={14} className="scw-spin" /> : <Play size={13} fill="currentColor" />}
              </span>
            </button>
          ))}
        </div>
      )}

      {activeTab === 'podcasts' && (
        <div className="scw-cards-grid">
          {PODCAST_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className="scw-card"
              disabled={Boolean(loadingId)}
              onClick={() => void launchVault(card)}
              style={{ borderColor: `${card.accent}44` }}
            >
              <span className="scw-card-dot" style={{ background: card.accent }} />
              <div className="scw-card-txt">
                <strong>{card.label}</strong>
                <span>{card.subtitle}</span>
              </div>
              <span className="scw-card-play">
                {loadingId === card.id ? <Loader2 size={14} className="scw-spin" /> : <Play size={13} fill="currentColor" />}
              </span>
            </button>
          ))}
        </div>
      )}

      {activeTab === 'vivo' && (
        <div className="scw-cards-grid">
          {VIVO_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className="scw-card"
              onClick={() => void launchVault(card)}
              style={{ borderColor: `${card.accent}44` }}
            >
              <span className="scw-card-dot" style={{ background: card.accent }} />
              <div className="scw-card-txt">
                <strong>{card.label}</strong>
                <span>{card.subtitle}</span>
              </div>
              <span className="scw-card-play">
                <Radio size={13} />
              </span>
            </button>
          ))}
        </div>
      )}

      <style>{`
        .scw-hub {
          margin: 14px 0 22px;
          padding: 16px;
          border-radius: 22px;
          background: linear-gradient(155deg, rgba(15, 23, 42, 0.78), rgba(15, 23, 42, 0.56));
          border: 1px solid rgba(255, 255, 255, 0.13);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.14);
        }
        .scw-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 12px;
        }
        .scw-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .scw-title-wrap h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 800;
          color: #f8fafc;
          letter-spacing: -0.02em;
        }
        .scw-title-wrap span {
          display: block;
          font-size: 11.5px;
          color: rgba(148, 163, 184, 0.92);
          margin-top: 2px;
        }
        .scw-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          padding-bottom: 4px;
          margin-bottom: 12px;
          scrollbar-width: none;
        }
        .scw-tabs::-webkit-scrollbar { display: none; }
        .scw-tab {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 34px;
          padding: 0 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.85);
          font-size: 12.5px;
          font-weight: 700;
          white-space: nowrap;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .scw-tab.is-active {
          background: linear-gradient(135deg, rgba(14, 165, 233, 0.34), rgba(56, 189, 248, 0.18));
          border-color: rgba(125, 211, 252, 0.65);
          color: #ffffff;
        }
        .scw-error {
          margin-bottom: 10px;
          padding: 8px 12px;
          border-radius: 12px;
          background: rgba(239, 68, 68, 0.18);
          border: 1px solid rgba(248, 113, 113, 0.4);
          color: #fecaca;
          font-size: 12px;
        }
        .scw-cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
          gap: 10px;
        }
        .scw-card {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 13px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          text-align: left;
          color: #f8fafc;
          cursor: pointer;
          transition: transform 0.14s ease, background 0.16s ease;
        }
        .scw-card:hover:not(:disabled) {
          transform: translateY(-1px);
          background: rgba(255, 255, 255, 0.09);
        }
        .scw-card:disabled { opacity: 0.65; cursor: wait; }
        .scw-card-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          flex-shrink: 0;
          box-shadow: 0 0 10px currentColor;
        }
        .scw-card-txt {
          flex: 1;
          min-width: 0;
        }
        .scw-card-txt strong {
          display: block;
          font-size: 13.5px;
          font-weight: 750;
          color: #f8fafc;
        }
        .scw-card-txt span {
          display: block;
          font-size: 11px;
          color: rgba(148, 163, 184, 0.92);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .scw-card-play {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.08);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: #e0f2fe;
        }
        .scw-subgenres-label {
          margin: 14px 0 8px;
          font-size: 11px;
          font-weight: 750;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: rgba(148, 163, 184, 0.85);
        }
        .scw-chips-wrap {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .scw-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 30px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #e2e8f0;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .scw-chip:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(125, 211, 252, 0.45);
        }
        .scw-chip-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
        }
        .scw-spin {
          animation: scwSpin 0.9s linear infinite;
        }
        @keyframes scwSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </section>
  );
};
