import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Plus, Smartphone, Trash2, UserPlus, X } from 'lucide-react';
import {
  buildWhatsAppDirectUrl,
  deleteQuickContact,
  hydrateQuickContactsFromCloud,
  isDeviceContactPickerSupported,
  loadQuickContacts,
  pickPhoneContactsFromDevice,
  syncContactsToCloud,
  upsertQuickContact,
  type QuickWhatsAppContact
} from '../../lib/tv/quickContactsStore';

export interface QuickContactsModalProps {
  open: boolean;
  onClose: () => void;
  /** Si viene desde voz ("compartilo a Edu"), precarga el nombre y al guardar abre WhatsApp directo */
  pendingName?: string;
  pendingShareText?: string;
}

export const QuickContactsModal: React.FC<QuickContactsModalProps> = ({
  open,
  onClose,
  pendingName = '',
  pendingShareText = ''
}) => {
  const [contacts, setContacts] = useState<QuickWhatsAppContact[]>([]);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [importing, setImporting] = useState(false);
  const canPickDevice = isDeviceContactPickerSupported();

  useEffect(() => {
    if (!open) return;
    setContacts(loadQuickContacts());
    void hydrateQuickContactsFromCloud().then((list) => setContacts(list));
    setNameInput(pendingName || '');
    setPhoneInput('');
    setStatusMsg('');
  }, [open, pendingName]);

  if (!open || typeof document === 'undefined') return null;

  const openWhatsAppFor = (contact: QuickWhatsAppContact) => {
    const text = pendingShareText || 'Mirá esto en YOUAPP TV: https://youapptv.com';
    const url = buildWhatsAppDirectUrl(contact.phone, text);
    const popup = window.open(url, '_blank', 'noopener,noreferrer');
    if (!popup) window.location.href = url;
    onClose();
  };

  const handleImportFromPhone = async () => {
    if (!canPickDevice) {
      setStatusMsg('En PC/iPhone cargá el nombre y número abajo (solo una vez).');
      return;
    }
    setImporting(true);
    setStatusMsg('');
    try {
      const added = await pickPhoneContactsFromDevice(pendingName || undefined);
      setContacts(loadQuickContacts());
      if (added.length > 0) {
        if (pendingShareText) {
          openWhatsAppFor(added[0]);
          return;
        }
        setStatusMsg(`✓ ${added[0].name} guardado para siempre.`);
      } else {
        setStatusMsg('No se seleccionó ningún contacto con número.');
      }
    } finally {
      setImporting(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = upsertQuickContact(nameInput, phoneInput);
    if (!saved) {
      setStatusMsg('Ingresá un nombre y un número de WhatsApp válido (ej: 11 5555 1234).');
      return;
    }
    const updatedList = loadQuickContacts();
    setContacts(updatedList);
    setNameInput('');
    setPhoneInput('');
    // Esperar hasta 1.2 s a que se guarde en tu cuenta de Supabase antes de saltar a WhatsApp
    await Promise.race([
      syncContactsToCloud(updatedList),
      new Promise((r) => window.setTimeout(r, 1200))
    ]);
    if (pendingShareText) {
      openWhatsAppFor(saved);
      return;
    }
    setStatusMsg(`✓ ${saved.name} guardado para siempre. Ya podés decir «compartilo a ${saved.name}».`);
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
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          maxHeight: '86vh',
          overflowY: 'auto',
          borderRadius: 22,
          border: '1px solid rgba(125, 211, 252, 0.28)',
          background: 'linear-gradient(160deg, rgba(15, 23, 42, 0.96), rgba(9, 14, 28, 0.98))',
          color: '#f8fafc',
          padding: 20,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Smartphone size={18} color="#38bdf8" />
            <strong style={{ fontSize: 16 }}>Contactos rápidos (WhatsApp)</strong>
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

        <p style={{ margin: '0 0 14px', fontSize: 12.5, color: '#94a3b8', lineHeight: 1.45 }}>
          {pendingName
            ? `Todavía no tenés guardado el WhatsApp de «${pendingName}». Importalo del celular o cargalo una sola vez y abrimos su chat al instante.`
            : 'Guardá tus favoritos una sola vez y decile a ATLAS «compartilo a Edu» para abrir directo su WhatsApp.'}
        </p>

        {/* BOTÓN IMPORTAR CONTACTOS DEL CELULAR (ANDROID CHROME) */}
        <button
          type="button"
          onClick={() => void handleImportFromPhone()}
          disabled={importing}
          style={{
            width: '100%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '10px 14px',
            borderRadius: 12,
            border: '1px solid rgba(56, 189, 248, 0.5)',
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(37, 99, 235, 0.28))',
            color: '#e0f2fe',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            marginBottom: 12
          }}
        >
          <UserPlus size={15} />
          <span>
            {importing
              ? 'Abriendo agenda del celular…'
              : canPickDevice
                ? 'Importar contactos del celular'
                : 'Importar contactos del celular (disponible en Android Chrome)'}
          </span>
        </button>

        {/* CARGA MANUAL RÁPIDA */}
        <form onSubmit={(e) => void handleSaveManual(e)} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Nombre (ej: Edu)"
              style={{
                flex: 1,
                minWidth: 0,
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#ffffff',
                fontSize: 13
              }}
            />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="WhatsApp (ej: 1155551234)"
              style={{
                flex: 1.2,
                minWidth: 0,
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#ffffff',
                fontSize: 13
              }}
            />
          </div>
          <button
            type="submit"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '9px 14px',
              borderRadius: 10,
              border: 'none',
              background: '#22c55e',
              color: '#052e16',
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            <Plus size={15} />
            <span>{pendingShareText ? 'Guardar y abrir WhatsApp' : 'Guardar contacto'}</span>
          </button>
        </form>

        {statusMsg && (
          <p style={{ margin: '0 0 10px', fontSize: 12, color: '#7dd3fc' }}>{statusMsg}</p>
        )}

        {/* LISTA DE CONTACTOS GUARDADOS */}
        {contacts.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
              Tus contactos ({contacts.length})
            </span>
            {contacts.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)'
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#ffffff' }}>{c.name}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>+{c.phone}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {pendingShareText && (
                    <button
                      type="button"
                      onClick={() => openWhatsAppFor(c)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '5px 10px',
                        borderRadius: 999,
                        border: 'none',
                        background: '#22c55e',
                        color: '#052e16',
                        fontSize: 11.5,
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      <MessageCircle size={12} />
                      <span>Enviar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Borrar ${c.name}`}
                    onClick={() => setContacts(deleteQuickContact(c.id))}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 4
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
