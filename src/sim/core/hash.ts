/**
 * Empreinte d'état déterministe (64 bits, en hexadécimal).
 *
 * Sérialisation canonique : clés d'objets triées, nombres écrits par Number#toString (défini
 * exactement par la norme ECMAScript), tableaux typés lus élément par élément. Deux états égaux donnent
 * la même empreinte sur tous les moteurs. Sert au test de déterminisme et, plus tard, à détecter une
 * désynchronisation en multijoueur.
 */

/** Écrit une valeur JSON-compatible sous forme canonique. */
export function canonicalize(value: unknown): string {
  const out: string[] = [];
  write(value, out);
  return out.join("");
}

function write(v: unknown, out: string[]): void {
  if (v === null || v === undefined) {
    out.push("null");
    return;
  }
  switch (typeof v) {
    case "number":
      if (Number.isNaN(v)) out.push("NaN");
      else if (Object.is(v, -0)) out.push("-0");
      else out.push(String(v));
      return;
    case "boolean":
      out.push(v ? "true" : "false");
      return;
    case "string":
      out.push(JSON.stringify(v));
      return;
    case "bigint":
      out.push(`${v.toString()}n`);
      return;
    case "object":
      break;
    default:
      throw new Error(`canonicalize: type non sérialisable (${typeof v})`);
  }
  if (ArrayBuffer.isView(v)) {
    const arr = v as unknown as ArrayLike<number>;
    out.push(`${v.constructor.name}[`);
    for (let i = 0; i < arr.length; i++) {
      if (i > 0) out.push(",");
      out.push(String(arr[i]));
    }
    out.push("]");
    return;
  }
  if (Array.isArray(v)) {
    out.push("[");
    for (let i = 0; i < v.length; i++) {
      if (i > 0) out.push(",");
      write(v[i], out);
    }
    out.push("]");
    return;
  }
  if (v instanceof Map || v instanceof Set) {
    throw new Error("canonicalize: Map/Set interdits dans l'état (ordre non garanti) ; utiliser des objets triés");
  }
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  out.push("{");
  keys.forEach((k, i) => {
    if (i > 0) out.push(",");
    out.push(JSON.stringify(k), ":");
    write(obj[k], out);
  });
  out.push("}");
}

/** Hachage 64 bits (deux FNV-1a 32 bits indépendants + mélange final) d'une chaîne. */
export function hash64(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x01000193) ^ (h2 >>> 13);
  }
  h1 = fmix(h1 ^ s.length);
  h2 = fmix(h2 ^ h1);
  return hex8(h1) + hex8(h2);
}

function fmix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function hex8(n: number): string {
  return (n >>> 0).toString(16).padStart(8, "0");
}

/** Empreinte d'une valeur quelconque (état de partie, ordres…). */
export function stateHash(value: unknown): string {
  return hash64(canonicalize(value));
}
