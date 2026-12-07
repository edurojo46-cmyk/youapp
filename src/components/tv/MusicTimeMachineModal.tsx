import React, { useState } from 'react';
import { Globe2, Sparkles, X } from 'lucide-react';

export interface TimeMachineSelection {
  countryCode: string;
  countryLabel: string;
  flag: string;
  decade: string;
  query: string;
  vaultTag?: string;
  signalTitle: string;
}

const COUNTRIES: Array<{ code: string; label: string; flag: string; hint: string; vaultTag?: string }> = [
  { code: 'AR', label: 'Argentina', flag: '🇦🇷', hint: 'Charly Garcia Spinetta Soda Stereo Piazzolla Mercedes Sosa', vaultTag: 'top100-argentina' },
  { code: 'BR', label: 'Brasil', flag: '🇧🇷', hint: 'Tim Maia Jorge Ben Jor Elis Regina Caetano Veloso Milton Nascimento', vaultTag: 'top100-brasil' },
  { code: 'JP', label: 'Japón', flag: '🇯🇵', hint: 'Tatsuro Yamashita Mariya Takeuchi Ryo Fukui Casiopea Sakamoto', vaultTag: 'top100-japon' },
  { code: 'ET', label: 'Etiopía', flag: '🇪🇹', hint: 'Mulatu Astatke Hailu Mergia Mahmoud Ahmed Alemayehu Eshete', vaultTag: 'ethio-jazz' },
  { code: 'FR', label: 'Francia', flag: '🇫🇷', hint: 'Serge Gainsbourg Edith Piaf Cortex Air Francoise Hardy Aznavour', vaultTag: 'top100-francia' },
  { code: 'IT', label: 'Italia', flag: '🇮🇹', hint: 'Lucio Battisti Pino Daniele Paolo Conte Mina Ennio Morricone', vaultTag: 'top100-italia' },
  { code: 'CU', label: 'Cuba', flag: '🇨🇺', hint: 'Buena Vista Social Club Celia Cruz Compay Segundo Omara Portuondo', vaultTag: 'top100-cuba' },
  { code: 'US', label: 'EE.UU.', flag: '🇺🇸', hint: 'Etta James Aretha Franklin Marvin Gaye Miles Davis Stevie Wonder', vaultTag: 'top100-usa' },
  { code: 'UK', label: 'Reino Unido', flag: '🇬🇧', hint: 'Pink Floyd David Bowie Dire Straits Portishead Cymande Beatles', vaultTag: 'top100-uk' },
  { code: 'TR', label: 'Turquía', flag: '🇹🇷', hint: 'Erkin Koray Baris Manco Selda Bagcan Altin Gun', vaultTag: 'top100-turquia' },
  { code: 'PE', label: 'Perú', flag: '🇵🇪', hint: 'Los Mirlos Juaneco Los Destellos Chabuca Granda', vaultTag: 'top100-peru' },
  { code: 'UY', label: 'Uruguay', flag: '🇺🇾', hint: 'Eduardo Mateo Ruben Rada Hugo Fattoruso Alfredo Zitarrosa', vaultTag: 'top100-uruguay' },
  { code: 'ES', label: 'España', flag: '🇪🇸', hint: 'Paco de Lucia Camaron Serrat Sabina Mecano Triana', vaultTag: 'top100-espana' },
  { code: 'MX', label: 'México', flag: '🇲🇽', hint: 'Chavela Vargas Los Panchos Cafe Tacvba Jose Jose Juan Gabriel', vaultTag: 'top100-mexico' },
  { code: 'CO', label: 'Colombia', flag: '🇨🇴', hint: 'Joe Arroyo Fruko Los Gaiteros de San Jacinto Totó la Momposina', vaultTag: 'top100-colombia' },
  { code: 'JM', label: 'Jamaica', flag: '🇯🇲', hint: 'Bob Marley Jimmy Cliff Toots Maytals King Tubby Augustus Pablo', vaultTag: 'top100-jamaica' },
  { code: 'NG', label: 'Nigeria', flag: '🇳🇬', hint: 'Fela Kuti William Onyeabor King Sunny Ade Tony Allen', vaultTag: 'afrobeat' },
  { code: 'DE', label: 'Alemania', flag: '🇩🇪', hint: 'Kraftwerk Can Neu! Tangerine Dream Harmonia Scorpions Faust Nena', vaultTag: 'top100-alemania' },
  { code: 'GR', label: 'Grecia', flag: '🇬🇷', hint: 'Markos Vamvakaris Mikis Theodorakis Haris Alexiou Rebetiko', vaultTag: 'top100-grecia' },
  { code: 'PT', label: 'Portugal', flag: '🇵🇹', hint: 'Amalia Rodrigues Carlos Paredes Mariza Madredeus Fado', vaultTag: 'top100-portugal' },
  { code: 'IN', label: 'India', flag: '🇮🇳', hint: 'Ravi Shankar Nusrat Fateh Ali Khan Lata Mangeshkar RD Burman', vaultTag: 'top100-india' },
  { code: 'CL', label: 'Chile', flag: '🇨🇱', hint: 'Violeta Parra Victor Jara Los Jaivas Los Prisioneros Inti Illimani', vaultTag: 'top100-chile' },
  { code: 'MA', label: 'Marruecos', flag: '🇲🇦', hint: 'Mahmoud Guinia Nass El Ghiwane Gnawa Marruecos', vaultTag: 'vault-marruecos' },
  { code: 'SN', label: 'Senegal', flag: '🇸🇳', hint: 'Orchestra Baobab Youssou NDour Baaba Maal Senegal', vaultTag: 'vault-senegal' },
  { code: 'GH', label: 'Ghana', flag: '🇬🇭', hint: 'Ebo Taylor Pat Thomas Gyedu Blay Ambolley Highlife Ghana', vaultTag: 'vault-ghana' },
  { code: 'ZA', label: 'Sudáfrica', flag: '🇿🇦', hint: 'Hugh Masekela Miriam Makeba Abdullah Ibrahim Mahlathini', vaultTag: 'vault-sudafrica' },
  { code: 'LB', label: 'Líbano', flag: '🇱🇧', hint: 'Fairuz Ziad Rahbani Roger Fakhr Habibi Funk Beirut', vaultTag: 'vault-libano' },
  { code: 'TH', label: 'Tailandia', flag: '🇹🇭', hint: 'Molam Thai Funk Phin Luk Thung Khun Narin', vaultTag: 'top100-tailandia' },
  { code: 'KR', label: 'Corea del Sur', flag: '🇰🇷', hint: 'Shin Joong Hyun Sanulrim Kim Jung Mi Korean rock', vaultTag: 'top100-corea' },
  { code: 'SE', label: 'Suecia', flag: '🇸🇪', hint: 'Jan Johansson Bo Hansson ABBA Roxette Swedish jazz', vaultTag: 'vault-suecia' },
  { code: 'IE', label: 'Irlanda', flag: '🇮🇪', hint: 'Van Morrison Rory Gallagher The Dubliners Thin Lizzy', vaultTag: 'top100-irlanda' },
  { code: 'PR', label: 'Puerto Rico', flag: '🇵🇷', hint: 'Hector Lavoe Ismael Rivera Willie Colon El Gran Combo', vaultTag: 'top100-puerto-rico' }
];

const DECADES = ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s'];

interface MusicTimeMachineModalProps {
  open: boolean;
  loading?: boolean;
  onClose: () => void;
  onLaunch: (sel: TimeMachineSelection) => void;
}

export const MusicTimeMachineModal: React.FC<MusicTimeMachineModalProps> = ({
  open,
  loading = false,
  onClose,
  onLaunch
}) => {
  const [selectedCountry, setSelectedCountry] = useState(COUNTRIES[0]);
  const [selectedDecade, setSelectedDecade] = useState('1970s');

  if (!open) return null;

  const handleGo = () => {
    const decadeClean = selectedDecade.replace('s', '');
    onLaunch({
      countryCode: selectedCountry.code,
      countryLabel: selectedCountry.label,
      flag: selectedCountry.flag,
      decade: selectedDecade,
      vaultTag: selectedCountry.vaultTag,
      query: `${selectedCountry.hint} ${decadeClean}`,
      signalTitle: `${selectedCountry.flag} ${selectedCountry.label} · ${selectedDecade}`
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Máquina del Tiempo Musical · País y Década"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        background: 'rgba(6, 10, 18, 0.56)',
        backdropFilter: 'blur(18px) saturate(160%)',
        WebkitBackdropFilter: 'blur(18px) saturate(160%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 520,
          borderRadius: 28,
          background:
            'linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(15, 23, 42, 0.52) 55%, rgba(255, 255, 255, 0.08) 100%)',
          backdropFilter: 'blur(28px) saturate(185%)',
          WebkitBackdropFilter: 'blur(28px) saturate(185%)',
          border: '1px solid rgba(255, 255, 255, 0.26)',
          boxShadow:
            'inset 0 1px 1.5px rgba(255, 255, 255, 0.45), inset 0 -1px 1px rgba(255, 255, 255, 0.08), 0 28px 70px rgba(0, 0, 0, 0.5)',
          color: '#f8fafc',
          padding: 22
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                border: '1px solid rgba(56, 189, 248, 0.45)',
                background: 'linear-gradient(155deg, rgba(56, 189, 248, 0.24), rgba(255, 255, 255, 0.06))',
                boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.4)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Globe2 size={18} color="#38bdf8" />
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Máquina del Tiempo Musical
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'rgba(241, 245, 249, 0.72)' }}>
                Elegí país y década — ATLAS arma tu señal al instante
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              width: 32,
              height: 32,
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.22)',
              background: 'rgba(255,255,255,0.1)',
              backdropFilter: 'blur(14px)',
              color: '#f8fafc',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.32)'
            }}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(226,232,240,0.7)', marginBottom: 9 }}>
            1. País ({COUNTRIES.length} destinos)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, maxHeight: 245, overflowY: 'auto', paddingRight: 4 }}>
            {COUNTRIES.map((c) => {
              const active = c.code === selectedCountry.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setSelectedCountry(c)}
                  style={{
                    padding: '10px 10px',
                    borderRadius: 16,
                    border: active ? '1px solid rgba(56, 189, 248, 0.65)' : '1px solid rgba(255,255,255,0.18)',
                    background: active
                      ? 'linear-gradient(155deg, rgba(56, 189, 248, 0.28), rgba(255, 255, 255, 0.1))'
                      : 'linear-gradient(155deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04))',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    boxShadow: active
                      ? 'inset 0 1px 1.5px rgba(255,255,255,0.48), 0 6px 18px rgba(56, 189, 248, 0.2)'
                      : 'inset 0 1px 1px rgba(255,255,255,0.28)',
                    color: '#f8fafc',
                    fontSize: 12.5,
                    fontWeight: active ? 700 : 550,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    cursor: 'pointer'
                  }}
                >
                  <span>{c.flag}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(226,232,240,0.7)', marginBottom: 9 }}>
            2. Década
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 7 }}>
            {DECADES.map((d) => {
              const active = d === selectedDecade;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDecade(d)}
                  style={{
                    padding: '10px 4px',
                    borderRadius: 14,
                    border: active ? '1px solid rgba(251, 191, 36, 0.65)' : '1px solid rgba(255,255,255,0.18)',
                    background: active
                      ? 'linear-gradient(155deg, rgba(251, 191, 36, 0.28), rgba(255, 255, 255, 0.1))'
                      : 'linear-gradient(155deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04))',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    boxShadow: active
                      ? 'inset 0 1px 1.5px rgba(254, 243, 199, 0.5), 0 6px 18px rgba(251, 191, 36, 0.18)'
                      : 'inset 0 1px 1px rgba(255,255,255,0.28)',
                    color: active ? '#fef3c7' : '#f8fafc',
                    fontSize: 12,
                    fontWeight: active ? 700 : 550,
                    cursor: 'pointer'
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGo}
          style={{
            width: '100%',
            padding: '13px 16px',
            borderRadius: 18,
            border: '1px solid rgba(56, 189, 248, 0.6)',
            background:
              'linear-gradient(135deg, rgba(14, 165, 233, 0.45), rgba(16, 185, 129, 0.38))',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            boxShadow:
              'inset 0 1px 1.5px rgba(255, 255, 255, 0.45), 0 12px 28px rgba(14, 165, 233, 0.25)',
            color: '#ffffff',
            fontSize: 14,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            cursor: loading ? 'wait' : 'pointer',
            opacity: loading ? 0.7 : 1
          }}
        >
          <Sparkles size={16} />
          <span>
            {loading
              ? 'Viajando en el tiempo…'
              : `Sintonizar ${selectedCountry.flag} ${selectedCountry.label} · ${selectedDecade}`}
          </span>
        </button>
      </div>
    </div>
  );
};
