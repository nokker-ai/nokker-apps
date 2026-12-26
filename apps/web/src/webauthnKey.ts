/**
 * Clé publique d'une passkey lue dans l'`attestationObject` (CBOR → authData → clé COSE → SPKI), pour les navigateurs sans
 * `AuthenticatorAttestationResponse.getPublicKey()`. Safari / WebKit iOS la sert depuis iOS 16 (caniuse, MDN ; seulement pour les
 * clés ES256, pas RS256 ni EdDSA) : avant, ou si la méthode est absente, on lit la clé à la main. Même résultat que `getPublicKey()` :
 * SubjectPublicKeyInfo DER.
 *
 * Sous-ensemble de CBOR suffisant pour un attestationObject : entiers, octets, textes, tableaux, tables, booléens/null, longueurs
 * définies. Une forme inattendue rend `null` (jamais une exception) : l'appelant dit alors que le navigateur ne convient pas.
 */

type Cbor = number | bigint | string | boolean | null | Uint8Array | Cbor[] | Map<Cbor, Cbor>;

function readCbor(buf: Uint8Array, at: number, depth = 0): { v: Cbor; next: number } {
  if (depth > 8 || at >= buf.length) throw new Error("cbor");
  const head = buf[at]!;
  const major = head >> 5;
  const info = head & 31;
  let p = at + 1;
  let n: number;
  if (info < 24) n = info;
  else if (info === 24) n = buf[p++]!;
  else if (info === 25) {
    n = (buf[p]! << 8) | buf[p + 1]!;
    p += 2;
  } else if (info === 26) {
    n = ((buf[p]! << 24) | (buf[p + 1]! << 16) | (buf[p + 2]! << 8) | buf[p + 3]!) >>> 0;
    p += 4;
  } else throw new Error("cbor: length");
  switch (major) {
    case 0:
      return { v: n, next: p };
    case 1:
      return { v: -1 - n, next: p };
    case 2:
    case 3: {
      if (p + n > buf.length) throw new Error("cbor: short");
      const bytes = buf.slice(p, p + n);
      return { v: major === 2 ? bytes : new TextDecoder().decode(bytes), next: p + n };
    }
    case 4: {
      const out: Cbor[] = [];
      for (let i = 0; i < n; i++) {
        const r = readCbor(buf, p, depth + 1);
        out.push(r.v);
        p = r.next;
      }
      return { v: out, next: p };
    }
    case 5: {
      const out = new Map<Cbor, Cbor>();
      for (let i = 0; i < n; i++) {
        const k = readCbor(buf, p, depth + 1);
        const v = readCbor(buf, k.next, depth + 1);
        out.set(k.v, v.v);
        p = v.next;
      }
      return { v: out, next: p };
    }
    case 7:
      if (info === 20) return { v: false, next: p };
      if (info === 21) return { v: true, next: p };
      if (info === 22 || info === 23) return { v: null, next: p };
      throw new Error("cbor: simple");
    default:
      throw new Error("cbor: major");
  }
}

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of parts) {
    out.set(a, o);
    o += a.length;
  }
  return out;
};
const hex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g)!.map((h) => parseInt(h, 16)));

/** SPKI DER d'une clé P-256 : SEQ { SEQ { id-ecPublicKey, prime256v1 }, BIT STRING { 04 ‖ x ‖ y } }. */
const SPKI_P256 = hex("3059301306072a8648ce3d020106082a8648ce3d030107034200");
/** SPKI DER d'une clé Ed25519 : SEQ { SEQ { id-Ed25519 }, BIT STRING { x } }. */
const SPKI_ED25519 = hex("302a300506032b6570032100");

/** SPKI DER de la clé publique de l'attestationObject (ES256 / P-256 ou EdDSA / Ed25519) ; `null` si illisible ou autre algorithme. */
export function publicKeySpkiFromAttestation(attestationObject: ArrayBuffer | Uint8Array): Uint8Array | null {
  try {
    const buf = attestationObject instanceof Uint8Array ? attestationObject : new Uint8Array(attestationObject);
    const top = readCbor(buf, 0).v;
    if (!(top instanceof Map)) return null;
    const authData = top.get("authData");
    if (!(authData instanceof Uint8Array) || authData.length < 55) return null;
    if (!(authData[32]! & 0x40)) return null; // AT : pas de données d'identifiant attesté, donc pas de clé
    const credIdLen = (authData[53]! << 8) | authData[54]!;
    const keyAt = 55 + credIdLen;
    const cose = readCbor(authData, keyAt).v;
    if (!(cose instanceof Map)) return null;
    const kty = cose.get(1);
    const alg = cose.get(3);
    const crv = cose.get(-1);
    const x = cose.get(-2);
    if (kty === 2 && alg === -7 && crv === 1) {
      const y = cose.get(-3);
      if (!(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) return null;
      return concat(SPKI_P256, Uint8Array.of(4), x, y);
    }
    if (kty === 1 && alg === -8 && crv === 6) {
      if (!(x instanceof Uint8Array) || x.length !== 32) return null;
      return concat(SPKI_ED25519, x);
    }
    return null;
  } catch {
    return null;
  }
}
