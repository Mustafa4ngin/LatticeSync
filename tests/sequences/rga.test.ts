import { RGA } from '../../src/sequences/rga';

describe('RGA', () => {
  let rga: RGA<string>;

  beforeEach(() => {
    rga = new RGA<string>('node-1');
  });

  describe('constructor', () => {
    it('should start empty', () => {
      expect(rga.length).toBe(0);
      expect(rga.toArray()).toEqual([]);
    });
  });

  describe('insertFirst / insertLast', () => {
    it('should insert at the beginning', () => {
      rga.insertFirst('a');
      rga.insertFirst('b');
      expect(rga.toArray()).toEqual(['b', 'a']);
    });

    it('should insert at the end', () => {
      rga.insertLast('a');
      rga.insertLast('b');
      expect(rga.toArray()).toEqual(['a', 'b']);
    });
  });

  describe('insertAt', () => {
    it('should insert at arbitrary index', () => {
      rga.insertLast('a');
      rga.insertLast('c');
      rga.insertAt(1, 'b');
      expect(rga.toArray()).toEqual(['a', 'b', 'c']);
    });

    it('should insert at index 0', () => {
      rga.insertLast('b');
      rga.insertAt(0, 'a');
      expect(rga.toArray()).toEqual(['a', 'b']);
    });

    it('should append when index exceeds length', () => {
      rga.insertLast('a');
      rga.insertAt(99, 'b');
      expect(rga.toArray()).toEqual(['a', 'b']);
    });
  });

  describe('deleteAt', () => {
    it('should remove element at index', () => {
      rga.insertLast('a');
      rga.insertLast('b');
      rga.insertLast('c');
      rga.deleteAt(1);
      expect(rga.toArray()).toEqual(['a', 'c']);
    });

    it('should return false for out-of-bounds', () => {
      expect(rga.deleteAt(0)).toBe(false);
    });

    it('should maintain tombstone count', () => {
      rga.insertLast('a');
      rga.deleteAt(0);
      expect(rga.tombstoneCount).toBe(1);
      expect(rga.length).toBe(0);
      expect(rga.totalNodes).toBe(1);
    });
  });

  describe('getAt / indexOf', () => {
    it('should get element by visible index', () => {
      rga.insertLast('x');
      rga.insertLast('y');
      rga.insertLast('z');
      expect(rga.getAt(0)).toBe('x');
      expect(rga.getAt(1)).toBe('y');
      expect(rga.getAt(2)).toBe('z');
      expect(rga.getAt(3)).toBeUndefined();
    });

    it('should find index of value', () => {
      rga.insertLast('a');
      rga.insertLast('b');
      expect(rga.indexOf('b')).toBe(1);
      expect(rga.indexOf('z')).toBe(-1);
    });
  });

  describe('merge — convergence', () => {
    it('should merge inserts from two replicas', () => {
      const a = new RGA<string>('node-a');
      const b = new RGA<string>('node-b');

      a.insertLast('hello');
      b.insertLast('world');

      b.merge(a.state());
      a.merge(b.state());

      expect(a.length).toBe(2);
      expect(b.length).toBe(2);
      expect(a.toArray().sort()).toEqual(b.toArray().sort());
    });

    it('should handle concurrent inserts at same position deterministically', () => {
      const a = new RGA<string>('node-a');
      const b = new RGA<string>('node-b');

      a.insertFirst('x');
      b.insertFirst('y');

      const stateA = a.state();
      const stateB = b.state();

      const m1 = new RGA<string>('merge-1');
      m1.merge(stateA);
      m1.merge(stateB);

      const m2 = new RGA<string>('merge-2');
      m2.merge(stateB);
      m2.merge(stateA);

      expect(m1.toArray()).toEqual(m2.toArray());
    });

    it('should propagate deletes', () => {
      const a = new RGA<string>('node-a');
      a.insertLast('a');
      a.insertLast('b');
      a.insertLast('c');

      const b = new RGA<string>('node-b');
      b.merge(a.state());
      expect(b.toArray()).toEqual(['a', 'b', 'c']);

      a.deleteAt(1); // delete 'b'
      b.merge(a.state());
      expect(b.toArray()).toEqual(['a', 'c']);
    });

    it('should be idempotent', () => {
      rga.insertLast('a');
      rga.insertLast('b');
      const s = rga.state();
      const before = rga.toArray();
      rga.merge(s);
      expect(rga.toArray()).toEqual(before);
    });
  });

  describe('compact', () => {
    it('should remove tombstoned nodes', () => {
      rga.insertLast('a');
      rga.insertLast('b');
      rga.insertLast('c');
      rga.deleteAt(1);
      expect(rga.totalNodes).toBe(3);
      const removed = rga.compact();
      expect(removed).toBe(1);
      expect(rga.totalNodes).toBe(2);
      expect(rga.toArray()).toEqual(['a', 'c']);
    });
  });

  describe('clone', () => {
    it('should produce an independent copy', () => {
      rga.insertLast('a');
      rga.insertLast('b');
      const cloned = rga.clone();
      cloned.insertLast('c');
      expect(cloned.length).toBe(3);
      expect(rga.length).toBe(2);
    });
  });

  describe('serialization', () => {
    it('should round-trip through serialize/deserialize', () => {
      rga.insertLast('hello');
      rga.insertLast('world');
      const json = rga.serialize();
      const restored = RGA.deserialize<string>('node-1', json);
      expect(restored.toArray()).toEqual(['hello', 'world']);
    });
  });

  describe('numeric values', () => {
    it('should work with numbers', () => {
      const numRga = new RGA<number>('node-1');
      numRga.insertLast(1);
      numRga.insertLast(2);
      numRga.insertLast(3);
      numRga.deleteAt(1);
      expect(numRga.toArray()).toEqual([1, 3]);
    });
  });
});