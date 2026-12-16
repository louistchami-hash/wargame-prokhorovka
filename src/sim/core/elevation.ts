/**
 * Décodage du raster d'altitude (format « int16le-base64 », en décimètres). Pur et déterministe :
 * lecture petit-boutiste explicite, indépendante de la plateforme.
 */
export interface ElevationFileLike { format: "int16le-base64"; cols: number; rows: number; data: string }

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const LOOKUP = new Uint8Array(128);
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i;

export function base64ToBytes(s: string): Uint8Array {
  let len = s.length;
  while (len > 0 && s[len - 1] === "=") len--;
  const out = new Uint8Array(Math.floor((len * 3) / 4));
  let o = 0;
  for (let i = 0; i < len; i += 4) {
    const a = LOOKUP[s.charCodeAt(i)]!;
    const b = LOOKUP[s.charCodeAt(i + 1)]!;
    const c = i + 2 < len ? LOOKUP[s.charCodeAt(i + 2)]! : 0;
    const d = i + 3 < len ? LOOKUP[s.charCodeAt(i + 3)]! : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Altitudes en décimètres, rangées du nord au sud, colonnes d'ouest en est. */
export function decodeElevation(f: ElevationFileLike): Int16Array {
  if (f.format !== "int16le-base64") throw new Error(`format d'altitude inconnu : ${f.format}`);
  const bytes = base64ToBytes(f.data);
  const n = f.cols * f.rows;
  if (bytes.length !== n * 2) throw new Error(`raster d'altitude : ${bytes.length} octets, ${n * 2} attendus`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true);
  return out;
}
