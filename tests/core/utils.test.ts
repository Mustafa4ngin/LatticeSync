import { deepClone, mapToObject, objectToMap, sortedKeys, arrayEqual, clamp } from '../../src/core/utils';

describe('Utils', () => {
  it('should deep clone objects', () => {
    const obj = { a: { b: 1 } };
    const cloned = deepClone(obj);
    cloned.a.b = 2;
    expect(obj.a.b).toBe(1);
  });

  it('should convert map to object', () => {
    const map = new Map([['a', 1], ['b', 2]]);
    const obj = mapToObject(map);
    expect(obj).toEqual({ a: 1, b: 2 });
  });

  it('should convert object to map', () => {
    const map = objectToMap({ x: 10, y: 20 });
    expect(map.get('x')).toBe(10);
    expect(map.size).toBe(2);
  });

  it('should return sorted keys', () => {
    expect(sortedKeys({ c: 1, a: 2, b: 3 })).toEqual(['a', 'b', 'c']);
  });

  it('should compare arrays', () => {
    expect(arrayEqual([1, 2, 3], [1, 2, 3])).toBe(true);
    expect(arrayEqual([1, 2], [1, 3])).toBe(false);
    expect(arrayEqual([1], [1, 2])).toBe(false);
  });

  it('should clamp values', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});