import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Globe,
  Lock,
  LogIn,
  MapPin,
  RefreshCw,
  Smartphone,
  Users
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAtlasAuthStore } from '../store/atlas/atlasAuthStore';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';

interface PageVisitRow {
  id: string;
  path: string;
  signal_id: string | null;
  country_code: string;
  country_name: string;
  city_zone: string;
  device_type: string;
  referrer_source: string;
  visitor_hash: string | null;
  user_label?: string | null;
  created_at: string;
}

type DateRangeFilter = '24h' | '7d' | 'all';

const FLAG_BY_CODE: Record<string, string> = {
  AR: '🇦🇷',
  PE: '🇵🇪',
  MX: '🇲🇽',
  CO: '🇨🇴',
  CL: '🇨🇱',
  UY: '🇺🇾',
  ES: '🇪🇸',
  US: '🇺🇸'
};

export default function Administrador1Page() {
  const navigate = useNavigate();
  const { user } = useAtlasAuthStore();
  const isGuest = !user || Boolean(user.isAnonymous || !user.email);

  const [rows, setRows] = useState<PageVisitRow[]>([]);
  const [range, setRange] = useState<DateRangeFilter>('7d');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadVisits = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from('page_visits')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) {
        setErrorMsg(error.message || 'No se pudieron cargar las visitas.');
      } else {
        setRows(Array.isArray(data) ? (data as PageVisitRow[]) : []);
      }
    } catch {
      setErrorMsg('Error de red al consultar visitas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isGuest) {
      void loadVisits();
    } else {
      setLoading(false);
    }
  }, [isGuest, loadVisits]);

  const filteredRows = useMemo(() => {
    if (range === 'all') return rows;
    const cutoff = Date.now() - (range === '24h' ? 86_400_000 : 7 * 86_400_000);
    return rows.filter((r) => (Date.parse(r.created_at) || 0) >= cutoff);
  }, [rows, range]);

  const stats = useMemo(() => {
    const now = Date.now();
    const last24h = rows.filter((r) => now - (Date.parse(r.created_at) || 0) <= 86_400_000).length;
    const uniqueVisitors = new Set(filteredRows.map((r) => r.user_label || r.visitor_hash || r.id)).size;

    const byPlace = new Map<string, { label: string; count: number }>();
    const byPath = new Map<string, number>();
    const byDevice = new Map<string, number>();
    const bySource = new Map<string, number>();
    const byUser = new Map<string, number>();
    const countries = new Set<string>();

    for (const r of filteredRows) {
      const flag = FLAG_BY_CODE[r.country_code] || '🌎';
      const country = r.country_name || r.country_code || 'Otro';
      countries.add(country);
      const city = r.city_zone ? ` · ${r.city_zone}` : '';
      const placeKey = `${flag} ${country}${city}`;
      const curr = byPlace.get(placeKey);
      byPlace.set(placeKey, { label: placeKey, count: (curr?.count || 0) + 1 });

      const p = r.signal_id ? `${r.path} (${r.signal_id.slice(0, 24)})` : r.path || '/';
      byPath.set(p, (byPath.get(p) || 0) + 1);

      const dev = r.device_type || 'PC';
      byDevice.set(dev, (byDevice.get(dev) || 0) + 1);

      const src = r.referrer_source || 'Directo';
      bySource.set(src, (bySource.get(src) || 0) + 1);

      if (r.user_label) {
        byUser.set(r.user_label, (byUser.get(r.user_label) || 0) + 1);
      }
    }

    const sortMap = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    return {
      total: filteredRows.length,
      last24h,
      uniqueVisitors,
      countriesCount: countries.size,
      topPlaces: Array.from(byPlace.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 12),
      topPaths: sortMap(byPath),
      topDevices: sortMap(byDevice),
      topSources: sortMap(bySource),
      topUsers: sortMap(byUser)
    };
  }, [rows, filteredRows]);

  return (
    <div className="adm1-page">
      <header className="adm1-top">
        <div className="adm1-top-left">
          <button type="button" className="adm1-back-btn" onClick={() => navigate('/perfil')}>
            <ArrowLeft size={15} />
            <span>Mi Perfil</span>
          </button>
          <YouAppOfficialLogo theme="dark" />
          <span className="adm1-pill">
            <Lock size={11} /> Administrador 1
          </span>
        </div>
        {!isGuest && (
          <button
            type="button"
            className="adm1-refresh"
            onClick={() => void loadVisits()}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'adm1-spin' : ''} />
            <span>{loading ? 'Actualizando…' : 'Actualizar'}</span>
          </button>
        )}
      </header>

      <main className="adm1-shell">
        {isGuest ? (
          <section className="adm1-gate">
            <Lock size={28} color="#7dd3fc" />
            <h1>Administrador 1 · Panel privado</h1>
            <p>Iniciá sesión con tu cuenta para ver desde dónde se abrió YOUAPP.</p>
            <button
              type="button"
              className="adm1-login-btn"
              onClick={() => navigate('/login?returnTo=%2Fadministrador1')}
            >
              <LogIn size={14} />
              <span>Iniciar sesión</span>
            </button>
          </section>
        ) : (
          <>
            <div className="adm1-range-bar" role="tablist" aria-label="Período de visitas">
              {(
                [
                  { id: '24h', label: 'Hoy (24 h)' },
                  { id: '7d', label: 'Últimos 7 días' },
                  { id: 'all', label: 'Todo el historial' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={range === opt.id}
                  className={`adm1-range-pill ${range === opt.id ? 'active' : ''}`}
                  onClick={() => setRange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <section className="adm1-kpis">
              <div className="adm1-kpi">
                <Activity size={16} color="#64d2ff" />
                <strong>{stats.total}</strong>
                <span>Aperturas registradas</span>
              </div>
              <div className="adm1-kpi">
                <Activity size={16} color="#34d399" />
                <strong>{stats.last24h}</strong>
                <span>Últimas 24 horas</span>
              </div>
              <div className="adm1-kpi">
                <Users size={16} color="#a78bfa" />
                <strong>{stats.uniqueVisitors}</strong>
                <span>Dispositivos únicos</span>
              </div>
              <div className="adm1-kpi">
                <Globe size={16} color="#fbbf24" />
                <strong>{stats.countriesCount}</strong>
                <span>Países distintos</span>
              </div>
            </section>

            {errorMsg && <div className="adm1-err">{errorMsg}</div>}

            <div className="adm1-grid">
              <section className="adm1-card">
                <h2>
                  <MapPin size={15} color="#64d2ff" /> Dónde se abrió (País y ciudad/zona)
                </h2>
                {stats.topPlaces.length === 0 ? (
                  <p className="adm1-empty">Todavía no hay aperturas registradas. Navegá por YOUAPP y tocá Actualizar.</p>
                ) : (
                  <div className="adm1-bars">
                    {stats.topPlaces.map((p) => {
                      const pct = Math.max(8, Math.round((p.count / Math.max(1, stats.total)) * 100));
                      return (
                        <div key={p.label} className="adm1-bar-row">
                          <div className="adm1-bar-head">
                            <span>{p.label}</span>
                            <strong>{p.count}</strong>
                          </div>
                          <div className="adm1-bar-track">
                            <span style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="adm1-card">
                <h2>
                  <Smartphone size={15} color="#64d2ff" /> Dispositivos y origen
                </h2>
                <div className="adm1-chips-block">
                  <h3>Dispositivos</h3>
                  <div className="adm1-chips">
                    {stats.topDevices.map((d) => (
                      <span key={d.label} className="adm1-chip">
                        {d.label} <strong>{d.count}</strong>
                      </span>
                    ))}
                  </div>
                  <h3>Desde dónde llegaron</h3>
                  <div className="adm1-chips">
                    {stats.topSources.map((s) => (
                      <span key={s.label} className="adm1-chip">
                        {s.label} <strong>{s.count}</strong>
                      </span>
                    ))}
                  </div>
                  <h3>Páginas más abiertas</h3>
                  <div className="adm1-chips">
                    {stats.topPaths.slice(0, 6).map((p) => (
                      <span key={p.label} className="adm1-chip">
                        {p.label} <strong>{p.count}</strong>
                      </span>
                    ))}
                  </div>
                  {stats.topUsers.length > 0 && (
                    <>
                      <h3>Usuarios con sesión iniciada</h3>
                      <div className="adm1-chips">
                        {stats.topUsers.map((u) => (
                          <span key={u.label} className="adm1-chip">
                            {u.label} <strong>{u.count}</strong>
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>

            <section className="adm1-card">
              <h2>Últimas aperturas ({filteredRows.length})</h2>
              {filteredRows.length === 0 ? (
                <p className="adm1-empty">Sin registros en este período.</p>
              ) : (
                <div className="adm1-table-wrap">
                  <table className="adm1-table">
                    <thead>
                      <tr>
                        <th>Fecha y hora</th>
                        <th>Usuario</th>
                        <th>Lugar</th>
                        <th>Página</th>
                        <th>Dispositivo</th>
                        <th>Origen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.slice(0, 80).map((r) => {
                        const flag = FLAG_BY_CODE[r.country_code] || '🌎';
                        return (
                          <tr key={r.id}>
                            <td>
                              {new Date(r.created_at).toLocaleString('es-AR', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </td>
                            <td>{r.user_label || 'Invitado'}</td>
                            <td>
                              {flag} {r.country_name || r.country_code}
                              {r.city_zone ? ` · ${r.city_zone}` : ''}
                            </td>
                            <td>
                              {r.path}
                              {r.signal_id ? ` (${r.signal_id.slice(0, 20)})` : ''}
                            </td>
                            <td>{r.device_type}</td>
                            <td>{r.referrer_source}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <style>{`
        .adm1-page {
          min-height: 100vh;
          background: radial-gradient(circle at 18% 0%, rgba(10, 132, 255, 0.22), transparent 45%), #070b14;
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', sans-serif;
        }
        .adm1-top {
          position: sticky;
          top: 0;
          z-index: 20;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 18px;
          background: rgba(10, 15, 28, 0.86);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(18px);
        }
        .adm1-top-left {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .adm1-back-btn,
        .adm1-refresh {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .adm1-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.22);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #bae6fd;
          font-size: 11px;
          font-weight: 760;
        }
        .adm1-spin {
          animation: adm1Spin 0.9s linear infinite;
        }
        @keyframes adm1Spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .adm1-shell {
          max-width: 1080px;
          margin: 0 auto;
          padding: 18px 16px 48px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .adm1-gate {
          margin: 40px auto;
          max-width: 420px;
          text-align: center;
          padding: 28px 22px;
          border-radius: 22px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(15, 23, 42, 0.8);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }
        .adm1-gate h1 { margin: 0; font-size: 19px; }
        .adm1-gate p { margin: 0; font-size: 13px; color: rgba(226, 232, 240, 0.78); }
        .adm1-login-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 9px 18px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          color: #ffffff;
          font-weight: 740;
          cursor: pointer;
        }
        .adm1-range-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .adm1-range-pill {
          padding: 7px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(226, 232, 240, 0.85);
          font-size: 12px;
          font-weight: 720;
          cursor: pointer;
        }
        .adm1-range-pill.active {
          border-color: rgba(100, 210, 255, 0.72);
          background: rgba(10, 132, 255, 0.34);
          color: #ffffff;
        }
        .adm1-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        .adm1-kpi {
          padding: 14px 16px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(16, 24, 42, 0.78);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .adm1-kpi strong { font-size: 24px; font-weight: 840; color: #ffffff; }
        .adm1-kpi span { font-size: 12px; color: rgba(203, 213, 225, 0.78); }
        .adm1-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        .adm1-card {
          padding: 16px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(14, 22, 38, 0.8);
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .adm1-card h2 {
          margin: 0;
          font-size: 15px;
          font-weight: 780;
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .adm1-bars { display: flex; flex-direction: column; gap: 9px; }
        .adm1-bar-row { display: flex; flex-direction: column; gap: 4px; }
        .adm1-bar-head {
          display: flex;
          justify-content: space-between;
          font-size: 12.5px;
        }
        .adm1-bar-track {
          height: 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          overflow: hidden;
        }
        .adm1-bar-track span {
          display: block;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #0a84ff, #38bdf8);
        }
        .adm1-chips-block { display: flex; flex-direction: column; gap: 8px; }
        .adm1-chips-block h3 {
          margin: 4px 0 0;
          font-size: 11.5px;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #7dd3fc;
        }
        .adm1-chips { display: flex; flex-wrap: wrap; gap: 6px; }
        .adm1-chip {
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          font-size: 12px;
        }
        .adm1-chip strong { color: #7dd3fc; margin-left: 4px; }
        .adm1-table-wrap { overflow-x: auto; }
        .adm1-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12.5px;
        }
        .adm1-table th,
        .adm1-table td {
          text-align: left;
          padding: 8px 10px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          white-space: nowrap;
        }
        .adm1-table th { color: #7dd3fc; font-weight: 740; }
        .adm1-empty { margin: 0; font-size: 12.5px; color: rgba(203, 213, 225, 0.72); }
        .adm1-err {
          padding: 10px 12px;
          border-radius: 12px;
          background: rgba(239, 68, 68, 0.22);
          border: 1px solid rgba(248, 113, 113, 0.5);
          color: #fecaca;
          font-size: 12.5px;
        }
        @media (max-width: 760px) {
          .adm1-range-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .adm1-range-pill {
          padding: 7px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(226, 232, 240, 0.85);
          font-size: 12px;
          font-weight: 720;
          cursor: pointer;
        }
        .adm1-range-pill.active {
          border-color: rgba(100, 210, 255, 0.72);
          background: rgba(10, 132, 255, 0.34);
          color: #ffffff;
        }
        .adm1-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .adm1-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>
    </div>
  );
}
