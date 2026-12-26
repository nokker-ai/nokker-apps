import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { publicKeySpkiFromAttestation } from "../src/webauthnKey.js";
import { usableStoredKey } from "../src/auth.js";

const fromB64Url = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"));
const toB64Url = (b: Uint8Array): string => Buffer.from(b).toString("base64url");

// attestationObject RÉELS (Chromium, authentificateur virtuel CTAP2 : attestation « none », puis « packed » avec certificat) et la clé
// que `getPublicKey()` en a rendue au même moment : la lecture à la main doit donner exactement la même.
const NONE = {
  attestationObject: "o2NmbXRkbm9uZWdhdHRTdG10oGhhdXRoRGF0YVikSZYN5YgOjGh0NBcPZHZgW4_krrmihjLHmVzzuoMdl2NFAAAAAQECAwQFBgcIAQIDBAUGBwgAIIPpnXshA95rLI15c5FBZhVIiKjJLMdI1O3PfsKJUrtDpQECAyYgASFYIEQjt1vo-Nu4uFQIWG8dMRuuIDve3-YzPtBiF8YMvUwzIlggzAle0W6YBj8MGn3RuBzqHiHZ5NNfzTT5GeEB2cSgs7U",
  spki: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAERCO3W-j427i4VAhYbx0xG64gO97f5jM-0GIXxgy9TDPMCV7RbpgGPwwafdG4HOoeIdnk01_NNPkZ4QHZxKCztQ",
};
const PACKED = {
  attestationObject: "o2NmbXRmcGFja2VkZ2F0dFN0bXSjY2FsZyZjc2lnWEcwRQIhAOiYVBqPM4EgUu2KyV0JqMvgcmyKecVtl7NbGoxLWITPAiAQEZwZnuD_5dA2nUoQblMW8pXYUHx4tdE-WQ7ti-C9DmN4NWOBWQHYMIIB1DCCAXqgAwIBAgIBATAKBggqhkjOPQQDAjBgMQswCQYDVQQGEwJVUzERMA8GA1UECgwIQ2hyb21pdW0xIjAgBgNVBAsMGUF1dGhlbnRpY2F0b3IgQXR0ZXN0YXRpb24xGjAYBgNVBAMMEUJhdGNoIENlcnRpZmljYXRlMB4XDTE3MDcxNDAyNDAwMFoXDTQ2MTIwMTE2MzEyMVowYDELMAkGA1UEBhMCVVMxETAPBgNVBAoMCENocm9taXVtMSIwIAYDVQQLDBlBdXRoZW50aWNhdG9yIEF0dGVzdGF0aW9uMRowGAYDVQQDDBFCYXRjaCBDZXJ0aWZpY2F0ZTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABI1hfmXJUI5kvMVnOsgqZ5naPBRGaCwljEY__99Y39L6Pmw3i1PXlcSk3_tBme3Xhi8jq68CA7S4kRugVpmU4QGjJTAjMAwGA1UdEwEB_wQCMAAwEwYLKwYBBAGC5RwCAQEEBAMCAwgwCgYIKoZIzj0EAwIDSAAwRQIhAPpyYERMgVXVMkWGNZAfpEUuUml5daO2WLkf3K4j5NBJAiA6oJqgdFqkjwBBLn_D0nuOP96PAuviVicv4it-6LqWx2hhdXRoRGF0YVikSZYN5YgOjGh0NBcPZHZgW4_krrmihjLHmVzzuoMdl2NFAAAAAQECAwQFBgcIAQIDBAUGBwgAIPJO64CF4Il4CoKWRhxZBOSTQh7PT3hWql1ldX9FiUSdpQECAyYgASFYIFek7I5so2hyfFZVXz1Mkh5vD91IY3SuovdymJtIUcgkIlggTRx_Mu_W_pCZ88Sc3dartlhllN_4EyqbwrfuBVUoyYk",
  spki: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEV6TsjmyjaHJ8VlVfPUySHm8P3UhjdK6i93KYm0hRyCRNHH8y79b-kJnzxJzd1qu2WGWU3_gTKpvCt-4FVSjJiQ",
};

describe("clé publique lue dans l'attestationObject (repli de getPublicKey)", () => {
  for (const [name, s] of [["none", NONE], ["packed avec certificat", PACKED]] as const) {
    it(`attestation ${name} : même SPKI que getPublicKey()`, () => {
      const got = publicKeySpkiFromAttestation(fromB64Url(s.attestationObject));
      expect(got && toB64Url(got)).toBe(s.spki);
    });
  }

  it("la clé lue est une vraie clé P-256 que WebCrypto accepte", async () => {
    const got = publicKeySpkiFromAttestation(fromB64Url(NONE.attestationObject))!;
    await expect(webcrypto.subtle.importKey("spki", got, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])).resolves.toBeTruthy();
  });

  it("Ed25519 (COSE OKP, alg −8) : SPKI Ed25519, que WebCrypto accepte", async () => {
    const x = webcrypto.getRandomValues(new Uint8Array(32));
    // authData minimal : rpIdHash(32) ‖ flags AT(0x40) ‖ signCount(4) ‖ aaguid(16) ‖ credIdLen(2)=2 ‖ credId(2) ‖ COSE {1:1, 3:-8, -1:6, -2:x}
    const cose = Uint8Array.from([0xa4, 0x01, 0x01, 0x03, 0x27, 0x20, 0x06, 0x21, 0x58, 0x20, ...x]);
    const authData = Uint8Array.from([...new Uint8Array(32), 0x40, 0, 0, 0, 1, ...new Uint8Array(16), 0, 2, 9, 9, ...cose]);
    // attestationObject : {"fmt":"none","attStmt":{},"authData":h'…'} (CBOR)
    const att = Uint8Array.from([0xa3, 0x63, ...Buffer.from("fmt"), 0x64, ...Buffer.from("none"), 0x67, ...Buffer.from("attStmt"), 0xa0, 0x68, ...Buffer.from("authData"), 0x58, authData.length, ...authData]);
    const got = publicKeySpkiFromAttestation(att)!;
    expect(Array.from(got.slice(0, 12))).toEqual([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00]);
    expect(Array.from(got.slice(12))).toEqual(Array.from(x));
    await expect(webcrypto.subtle.importKey("spki", got, { name: "Ed25519" }, false, ["verify"])).resolves.toBeTruthy();
  });

  it("illisible, tronqué, sans clé attestée ou autre algorithme (RS256) : null, jamais une exception", () => {
    const real = fromB64Url(NONE.attestationObject);
    expect(publicKeySpkiFromAttestation(new Uint8Array())).toBeNull();
    expect(publicKeySpkiFromAttestation(real.slice(0, 60))).toBeNull();
    expect(publicKeySpkiFromAttestation(Uint8Array.from([0xff, 0x00, 0x13]))).toBeNull();
    const rs256 = Uint8Array.from(real);
    // passe l'algorithme COSE de −7 (0x26) à −257 : une clé qu'on ne sait pas écrire en SPKI ici
    const i = rs256.findIndex((b, k) => b === 0x03 && rs256[k + 1] === 0x26);
    expect(i).toBeGreaterThan(0);
    rs256[i + 1] = 0x39; // 0x39 = nombre négatif sur 2 octets : la suite n'est plus du COSE valide
    expect(publicKeySpkiFromAttestation(rs256)).toBeNull();
  });
});

describe("clé de connexion rangée : réutilisée, pas régénérée", () => {
  it("une clé lisible est reprise ; absente ou illisible : null (on en génère une)", async () => {
    const pair = (await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"])) as CryptoKeyPair;
    const stored = { deviceId: "dev_1", privateKey: pair.privateKey as unknown as CryptoKey, publicKeySpkiB64Url: "AAAA" };
    expect(usableStoredKey(stored)).toBe(stored);
    expect(usableStoredKey(undefined)).toBeNull();
    expect(usableStoredKey({ ...stored, publicKeySpkiB64Url: "" })).toBeNull();
    expect(usableStoredKey({ ...stored, privateKey: {} as CryptoKey })).toBeNull();
  });
});
