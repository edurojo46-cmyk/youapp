/**
 * YOUAPP TV — Agenda Rápida de Contactos WhatsApp para compartir por voz (US$ 0)
 * Soporta importación directa del celular en Android Chrome (Contact Picker API)
 * y carga manual rápida en PC / iPhone. Todo guardado localmente en el dispositivo.
 */

import { supabase } from '../supabase';

export interface QuickWhatsAppContact {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
}

const STORAGE_KEY = 'youapp_quick_whatsapp_contacts_v1';

let cloudHydrated = false;

/** Sincroniza silenciosamente los contactos en el perfil de Supabase Auth del usuario (US$ 0, sin migraciones). */
export async function syncContactsToCloud(list: QuickWhatsAppContact[]): Promise<void> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data?.user) return;
    await supabase.auth.updateUser({
      data: { youapp_quick_contacts: list.slice(0, 60) }
    });
  } catch {
    // ignore offline / guest
  }
}

export async function hydrateQuickContactsFromCloud(): Promise<QuickWhatsAppContact[]> {
  const local = loadQuickContacts();
  if (cloudHydrated && local.length > 0) return local;
  cloudHydrated = true;
  try {
    const { data } = await supabase.auth.getUser();
    const cloudList = data?.user?.user_metadata?.youapp_quick_contacts;
    if (!Array.isArray(cloudList) || cloudList.length === 0) {
      if (local.length > 0 && data?.user) void syncContactsToCloud(local);
      return local;
    }
    const mergedMap = new Map<string, QuickWhatsAppContact>();
    for (const c of [...cloudList, ...local]) {
      if (!c?.name || !c?.phone) continue;
      const key = normalizeWhatsAppPhone(c.phone);
      if (key.length >= 8) {
        mergedMap.set(key, {
          id: String(c.id || `qc-${key}`),
          name: String(c.name).trim(),
          phone: key,
          createdAt: String(c.createdAt || new Date().toISOString())
        });
      }
    }
    const merged = Array.from(mergedMap.values());
    saveQuickContacts(merged, false);
    return merged;
  } catch {
    return local;
  }
}

export function normalizeNameKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  // Argentina: si ingresan 10 dígitos locales (ej: 1155551234), anteponer 549
  if (digits.length === 10) return `549${digits}`;
  // Si empieza con 0 + 10 dígitos (ej: 01155551234)
  if (digits.length === 11 && digits.startsWith('0')) return `549${digits.slice(1)}`;
  // Si empieza con 54 sin el 9 móvil (12 dígitos)
  if (digits.length === 12 && digits.startsWith('54') && !digits.startsWith('549')) {
    return `549${digits.slice(2)}`;
  }
  return digits;
}

export function loadQuickContacts(): QuickWhatsAppContact[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QuickWhatsAppContact[]) : [];
  } catch {
    return [];
  }
}

export function saveQuickContacts(list: QuickWhatsAppContact[], pushCloud = true): void {
  if (typeof window === 'undefined') return;
  const trimmed = list.slice(0, 80);
  const serialized = JSON.stringify(trimmed);
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore
  }
  if (pushCloud) void syncContactsToCloud(trimmed);
}

export function upsertQuickContact(name: string, rawPhone: string): QuickWhatsAppContact | null {
  const cleanName = String(name || '').trim();
  const cleanPhone = normalizeWhatsAppPhone(rawPhone);
  if (!cleanName || cleanPhone.length < 8) return null;

  const list = loadQuickContacts();
  const key = normalizeNameKey(cleanName);
  const existingIdx = list.findIndex(
    (c) => normalizeNameKey(c.name) === key || c.phone === cleanPhone
  );

  const item: QuickWhatsAppContact = {
    id: existingIdx >= 0 ? list[existingIdx].id : `qc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    phone: cleanPhone,
    createdAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    list[existingIdx] = item;
  } else {
    list.unshift(item);
  }
  saveQuickContacts(list);
  return item;
}

export function deleteQuickContact(id: string): QuickWhatsAppContact[] {
  const next = loadQuickContacts().filter((c) => c.id !== id);
  saveQuickContacts(next);
  return next;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

export function findQuickContactByName(spokenName: string): QuickWhatsAppContact | null {
  const target = normalizeNameKey(spokenName);
  if (!target || target.length < 2) return null;
  const list = loadQuickContacts();

  // 1) Coincidencia exacta
  const exact = list.find((c) => normalizeNameKey(c.name) === target);
  if (exact) return exact;

  // 2) Prefijo (ej: "edu" -> "Eduardo" o "Edu")
  const prefix = list.find((c) => {
    const k = normalizeNameKey(c.name);
    return k.startsWith(target) || target.startsWith(k);
  });
  if (prefix) return prefix;

  // 3) Palabra contenida o tolerancia fonética (1 letra de diferencia: "edo"/"eedu" -> "Edu")
  return (
    list.find((c) => {
      const words = normalizeNameKey(c.name).split(' ');
      return words.some(
        (w) =>
          w.startsWith(target) ||
          target.startsWith(w) ||
          (target.length >= 3 && w.length >= 3 && levenshtein(w, target) <= 1)
      );
    }) || null
  );
}

export function extractRecipientFromShareSpeech(rawText: string): string | null {
  const norm = String(rawText || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[?.!,]+$/g, '')
    .replace(/\s+/g, ' ');

  // 1) Primero, si el texto menciona alguno de los contactos ya guardados, lo devolvemos directo
  const savedContacts = loadQuickContacts();
  for (const c of savedContacts) {
    const ck = normalizeNameKey(c.name);
    if (ck.length >= 2 && new RegExp(`\\b${ck.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(norm)) {
      return c.name;
    }
  }

  // 2) Patrón general por raíz verbal (compart*, mand*, envi*, whatsapp)
  const m = norm.match(
    /\b(?:compart\w*|mand[ae]\w*|envi[ae]\w*|whatsapp)\s+(?:(?:esto|este video|esta senal|este tema|el video|la senal)\s+)?(?:(?:a|con|para)\s+)?([a-z][a-z0-9\s]{1,28})$/i
  );
  if (!m?.[1]) return null;
  const candidate = m[1]
    .replace(/\b(por whatsapp|en whatsapp|whatsapp|por favor|esto|este video|esta senal|este tema)\b/gi, '')
    .replace(/^(a|con|para)\s+/i, '')
    .trim();
  if (!candidate || /^(whatsapp|todos|amigos|mi grupo|esto|senal|video|tema)$/i.test(candidate)) return null;
  return candidate.charAt(0).toUpperCase() + candidate.slice(1);
}

export function buildWhatsAppDirectUrl(phone: string, text: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function isDeviceContactPickerSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return 'contacts' in navigator && typeof (navigator as any).contacts?.select === 'function';
}

export async function pickPhoneContactsFromDevice(
  aliasOverride?: string
): Promise<QuickWhatsAppContact[]> {
  if (!isDeviceContactPickerSupported()) return [];
  try {
    const picked = await (navigator as any).contacts.select(['name', 'tel'], { multiple: true });
    if (!Array.isArray(picked)) return [];
    const added: QuickWhatsAppContact[] = [];
    for (let idx = 0; idx < picked.length; idx += 1) {
      const entry = picked[idx];
      const rawName = Array.isArray(entry?.name) ? String(entry.name[0] || '').trim() : '';
      const tel = Array.isArray(entry?.tel) ? String(entry.tel[0] || '').trim() : '';
      if (!tel) continue;
      // Si viene desde voz ("compartilo a Edu"), guardar con el apodo pedido ("Edu") para que siempre coincida
      const finalName = idx === 0 && aliasOverride && aliasOverride.trim() ? aliasOverride.trim() : rawName || 'Contacto';
      const saved = upsertQuickContact(finalName, tel);
      if (saved) added.push(saved);
    }
    if (added.length > 0) {
      await Promise.race([
        syncContactsToCloud(loadQuickContacts()),
        new Promise((r) => window.setTimeout(r, 1200))
      ]);
    }
    return added;
  } catch {
    return [];
  }
}
