import { BloomFilter } from '../../src/merkle/bloom-filter';

describe('BloomFilter', () => {
  it('should add and check items', () => {
    const bf = new BloomFilter();
    bf.add('hello');
    expect(bf.mayContain('hello')).toBe(true);
    expect(bf.mayContain('world')).toBe(false);
  });

  it('should track insert count', () => {
    const bf = new BloomFilter();
    bf.add('a'); bf.add('b');
    expect(bf.insertCount).toBe(2);
  });

  it('should calculate fill ratio', () => {
    const bf = new BloomFilter(100);
    expect(bf.fillRatio()).toBe(0);
    bf.add('x');
    expect(bf.fillRatio()).toBeGreaterThan(0);
  });

  it('should estimate false positive rate', () => {
    const bf = new BloomFilter(1024, 3);
    for (let i = 0; i < 10; i++) bf.add(`item-${i}`);
    expect(bf.falsePositiveRate()).toBeGreaterThanOrEqual(0);
    expect(bf.falsePositiveRate()).toBeLessThan(1);
  });

  it('should merge two filters', () => {
    const a = new BloomFilter(100);
    a.add('x');
    const b = new BloomFilter(100);
    b.add('y');
    a.merge(b);
    expect(a.mayContain('x')).toBe(true);
    expect(a.mayContain('y')).toBe(true);
  });

  it('should clear', () => {
    const bf = new BloomFilter();
    bf.add('x');
    bf.clear();
    expect(bf.fillRatio()).toBe(0);
    expect(bf.insertCount).toBe(0);
  });
});