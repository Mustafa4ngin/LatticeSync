export function fnv1a32(data: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) {
    hash ^= data.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0;
  }
  return hash;
}

export function fnv1a64(data: string): [number, number] {
  let low = 0x84222325;
  let high = 0xcbf29ce4;
  for (let i = 0; i < data.length; i++) {
    low ^= data.charCodeAt(i);
    const tmpLow = low;
    low = (low * 0x01000193) >>> 0;
    high = ((high * 0x01000193) + Math.imul(tmpLow, 0x01000193) >>> 16) >>> 0;
  }
  return [high, low];
}

export function hashToHex(hash: number): string {
  return hash.toString(16).padStart(8, '0');
}

export function hashPair(a: string, b: string): string {
  const combined = a < b ? a + b : b + a;
  return hashToHex(fnv1a32(combined));
}

const _hashCache = new WeakMap<object, string>();

export function hashData(data: unknown): string {
  if (typeof data === 'string') return hashToHex(fnv1a32(data));
  if (typeof data === 'object' && data !== null) {
    const cached = _hashCache.get(data);
    if (cached !== undefined) return cached;
    const hash = hashToHex(fnv1a32(JSON.stringify(data)));
    _hashCache.set(data, hash);
    return hash;
  }
  return hashToHex(fnv1a32(JSON.stringify(data)));
}

export function combineHashes(hashes: string[]): string {
  if (hashes.length === 0) return hashToHex(0);
  if (hashes.length === 1) return hashes[0];
  let result = hashes[0];
  for (let i = 1; i < hashes.length; i++) {
    result = hashPair(result, hashes[i]);
  }
  return result;
}

export function verifyHash(data: unknown, expectedHash: string): boolean {
  return hashData(data) === expectedHash;
}

export function fingerprint(data: unknown, bits = 32): string {
  const hash = fnv1a32(JSON.stringify(data));
  const mask = bits < 32 ? (1 << bits) - 1 : 0xffffffff;
  return (hash & mask).toString(16).padStart(Math.ceil(bits / 4), '0');
}