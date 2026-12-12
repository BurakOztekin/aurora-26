/**
 * Bütünlük yardımcıları (Web Crypto SHA-256).
 *
 * Not: Gizli anahtar olmadığı için buradaki özetler bir İMZA DEĞİLDİR.
 * Bozulmayı / yanlış sürümü yakalarlar. Asıl koruma; CSP, beyaz liste
 * doğrulaması ve kullanıcı girdisinin hiç HTML olarak yorumlanmamasıdır.
 */
import type { Dataset } from '../data/scenario';
import type { Command } from '../engine/types';

export function hasSubtleCrypto(): boolean {
  return typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle?.digest === 'function';
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type DatasetCheck =
  | { state: 'ok'; hash: string }
  | { state: 'mismatch'; hash: string }
  | { state: 'unavailable' };

export async function verifyDataset(raw: string, expected: string): Promise<DatasetCheck> {
  if (!hasSubtleCrypto()) return { state: 'unavailable' };
  try {
    const hash = await sha256Hex(raw);
    return hash === expected ? { state: 'ok', hash } : { state: 'mismatch', hash };
  } catch {
    return { state: 'unavailable' };
  }
}

/* ---------- Plan kodu (paylaşım) ---------- */

const PREFIX = 'AUR26';
const MAX_LEN = 2000;
const MAX_CMDS = 12;

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export async function encodePlanCode(cmds: Command[], datasetHash: string): Promise<string> {
  const payload = toBase64Url(
    JSON.stringify({ v: 1, d: datasetHash.slice(0, 16), c: cmds.map((c) => [c.bot_id, c.action_id]) }),
  );
  const sum = (await sha256Hex(payload)).slice(0, 16);
  return `${PREFIX}.${payload}.${sum}`;
}

export type DecodeResult = { ok: true; commands: Command[] } | { ok: false; error: string };

export async function decodePlanCode(code: string, data: Dataset, datasetHash: string): Promise<DecodeResult> {
  const text = code.trim();
  if (text.length === 0 || text.length > MAX_LEN) return { ok: false, error: 'Kod boş veya çok uzun.' };
  const parts = text.split('.');
  if (parts.length !== 3 || parts[0] !== PREFIX) return { ok: false, error: 'Kod biçimi tanınmadı.' };
  if (!hasSubtleCrypto()) return { ok: false, error: 'Bu bağlamda SHA-256 doğrulaması yapılamıyor (HTTPS gerekli).' };
  const [, payload, sum] = parts;
  if ((await sha256Hex(payload)).slice(0, 16) !== sum) return { ok: false, error: 'Sağlama toplamı tutmuyor; kod bozulmuş.' };
  let obj: unknown;
  try {
    obj = JSON.parse(fromBase64Url(payload));
  } catch {
    return { ok: false, error: 'Kod çözülemedi.' };
  }
  const o = obj as { v?: unknown; d?: unknown; c?: unknown };
  if (o.v !== 1) return { ok: false, error: 'Desteklenmeyen kod sürümü.' };
  if (o.d !== datasetHash.slice(0, 16)) return { ok: false, error: 'Bu plan farklı bir veri seti sürümü için hazırlanmış.' };
  if (!Array.isArray(o.c) || o.c.length > MAX_CMDS) return { ok: false, error: 'Komut listesi geçersiz.' };
  const botIds = new Set(data.bots.map((b) => b.id));
  const actionIds = new Set(data.repair_actions.map((a) => a.id));
  const commands: Command[] = [];
  for (const item of o.c) {
    if (
      !Array.isArray(item) ||
      item.length !== 2 ||
      typeof item[0] !== 'string' ||
      typeof item[1] !== 'string' ||
      !botIds.has(item[0]) ||
      !actionIds.has(item[1])
    ) {
      return { ok: false, error: 'Kodda bilinmeyen robot veya görev var.' };
    }
    commands.push({ bot_id: item[0], action_id: item[1] });
  }
  return { ok: true, commands };
}
