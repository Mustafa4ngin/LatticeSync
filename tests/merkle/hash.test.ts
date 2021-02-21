import { fnv1a32, hashToHex, hashPair, hashData, combineHashes, verifyHash, fingerprint } from '../../src/merkle/hash';

describe('Hash utilities', () => {
  it('should compute fnv1a32 deterministically', () => {
    const h1 = fnv1a32('hello');
    const h2 = fnv1a32('hello');
    expect(h1).toBe(h2);
  });

  it('should produce different hashes for different input', () => {
    expect(fnv1a32('hello')).not.toBe(fnv1a32('world'));
  });

  it('should convert hash to hex string', () => {
    const hex = hashToHex(255);
    expect(hex).toBe('000000ff');
  });

  it('should produce consistent hash pairs regardless of order', () => {
    const h1 = hashPair('abc', 'def');
    const h2 = hashPair('def', 'abc');
    expect(h1).toBe(h2);
  });

  it('should hash arbitrary data', () => {
    const h1 = hashData({ key: 'value' });
    const h2 = hashData({ key: 'value' });
    expect(h1).toBe(h2);
    expect(h1.length).toBe(8);
  });

  it('should hash string data', () => {
    const h = hashData('test string');
    expect(typeof h).toBe('string');
  });

  it('should combine multiple hashes', () => {
    const combined = combineHashes(['aabb', 'ccdd', 'eeff']);
    expect(typeof combined).toBe('string');
  });

  it('should return zero hash for empty array', () => {
    const h = combineHashes([]);
    expect(h).toBe(hashToHex(0));
  });

  it('should return single hash for single element', () => {
    expect(combineHashes(['abcd1234'])).toBe('abcd1234');
  });

  it('should verify hash correctness', () => {
    const data = { test: 123 };
    const hash = hashData(data);
    expect(verifyHash(data, hash)).toBe(true);
    expect(verifyHash(data, 'wrong')).toBe(false);
  });

  it('should compute fingerprint with default bits', () => {
    const fp = fingerprint({ key: 'val' });
    expect(typeof fp).toBe('string');
  });

  it('should compute fingerprint with custom bits', () => {
    const fp16 = fingerprint('data', 16);
    expect(fp16.length).toBe(4);
  });
});