/**
 * CRDT Algebraic Property Tests
 *
 * Every CRDT must satisfy these semilattice laws:
 * 1. Commutativity: merge(a,b) = merge(b,a)
 * 2. Associativity: merge(merge(a,b),c) = merge(a,merge(b,c))
 * 3. Idempotency: merge(a,a) = a
 * 4. Convergence: after exchanging all states, all replicas converge
 */

import { GCounter } from '../../src/counters/g-counter';
import { PNCounter } from '../../src/counters/pn-counter';
import { GSet } from '../../src/sets/g-set';
import { ORSet } from '../../src/sets/or-set';
import { LWWMap } from '../../src/maps/lww-map';
import { ORMap } from '../../src/maps/or-map';

function randomOps(count: number): string[] {
  const ops: string[] = [];
  for (let i = 0; i < count; i++) {
    ops.push(`op-${Math.floor(Math.random() * 10000)}`);
  }
  return ops;
}

describe('CRDT Semilattice Laws', () => {
  describe('GCounter', () => {
    it('commutativity: merge(a,b) == merge(b,a)', () => {
      for (let trial = 0; trial < 20; trial++) {
        const a = new GCounter('a');
        const b = new GCounter('b');
        for (let i = 0; i < 10; i++) a.increment(Math.floor(Math.random() * 10) + 1);
        for (let i = 0; i < 10; i++) b.increment(Math.floor(Math.random() * 10) + 1);

        const ab = new GCounter('x');
        ab.merge(a.state());
        ab.merge(b.state());

        const ba = new GCounter('x');
        ba.merge(b.state());
        ba.merge(a.state());

        expect(ab.value()).toBe(ba.value());
      }
    });

    it('idempotency: merge(a,a) == a', () => {
      const a = new GCounter('a');
      for (let i = 0; i < 20; i++) a.increment();
      const before = a.value();
      a.merge(a.state());
      expect(a.value()).toBe(before);
    });

    it('associativity: merge(merge(a,b),c) == merge(a,merge(b,c))', () => {
      const a = new GCounter('a');
      const b = new GCounter('b');
      const c = new GCounter('c');
      for (let i = 0; i < 5; i++) { a.increment(i+1); b.increment(i+2); c.increment(i+3); }

      const ab_c = new GCounter('x');
      ab_c.merge(a.state());
      ab_c.merge(b.state());
      ab_c.merge(c.state());

      const a_bc = new GCounter('x');
      const bc = new GCounter('y');
      bc.merge(b.state());
      bc.merge(c.state());
      a_bc.merge(a.state());
      a_bc.merge(bc.state());

      expect(ab_c.value()).toBe(a_bc.value());
    });
  });

  describe('PNCounter', () => {
    it('commutativity: merge(a,b) == merge(b,a)', () => {
      for (let trial = 0; trial < 20; trial++) {
        const a = new PNCounter('a');
        const b = new PNCounter('b');
        for (let i = 0; i < 5; i++) { a.increment(); a.decrement(); }
        for (let i = 0; i < 7; i++) { b.increment(); b.decrement(); }

        const ab = new PNCounter('x');
        ab.merge(a.state());
        ab.merge(b.state());

        const ba = new PNCounter('x');
        ba.merge(b.state());
        ba.merge(a.state());

        expect(ab.value()).toBe(ba.value());
      }
    });

    it('idempotency', () => {
      const a = new PNCounter('a');
      for (let i = 0; i < 10; i++) a.increment();
      for (let i = 0; i < 3; i++) a.decrement();
      const before = a.value();
      a.merge(a.state());
      expect(a.value()).toBe(before);
    });
  });

  describe('GSet', () => {
    it('commutativity', () => {
      for (let trial = 0; trial < 20; trial++) {
        const a = new GSet<string>('a');
        const b = new GSet<string>('b');
        const aOps = randomOps(10);
        const bOps = randomOps(10);
        for (const op of aOps) a.add(op);
        for (const op of bOps) b.add(op);

        const ab = new GSet<string>('x');
        ab.merge(a.state());
        ab.merge(b.state());

        const ba = new GSet<string>('x');
        ba.merge(b.state());
        ba.merge(a.state());

        expect(ab.size).toBe(ba.size);
        expect(new Set(ab.elements())).toEqual(new Set(ba.elements()));
      }
    });

    it('idempotency', () => {
      const a = new GSet<string>('a');
      for (const op of randomOps(20)) a.add(op);
      const before = a.size;
      a.merge(a.state());
      expect(a.size).toBe(before);
    });
  });

  describe('ORSet', () => {
    it('commutativity of merge', () => {
      for (let trial = 0; trial < 10; trial++) {
        const a = new ORSet<string>('a');
        const b = new ORSet<string>('b');
        a.add('x'); a.add('y'); a.add('z');
        b.add('y'); b.add('z'); b.add('w');

        const ab = new ORSet<string>('x');
        ab.merge(a.state());
        ab.merge(b.state());

        const ba = new ORSet<string>('x');
        ba.merge(b.state());
        ba.merge(a.state());

        const abElems = new Set(ab.elements());
        const baElems = new Set(ba.elements());
        expect(abElems).toEqual(baElems);
      }
    });

    it('add-wins semantics: concurrent add and remove preserves element', () => {
      const a = new ORSet<string>('a');
      const b = new ORSet<string>('b');
      a.add('x');
      b.merge(a.state());
      a.remove('x');
      b.add('x');
      a.merge(b.state());
      b.merge(a.state());
      expect(a.has('x')).toBe(true);
      expect(b.has('x')).toBe(true);
    });
  });

  describe('Multi-replica convergence', () => {
    it('3 replicas converge after full state exchange', () => {
      const r1 = new GCounter('r1');
      const r2 = new GCounter('r2');
      const r3 = new GCounter('r3');

      r1.increment(10);
      r2.increment(20);
      r3.increment(30);

      const s1 = r1.state(), s2 = r2.state(), s3 = r3.state();
      r1.merge(s2); r1.merge(s3);
      r2.merge(s1); r2.merge(s3);
      r3.merge(s1); r3.merge(s2);

      expect(r1.value()).toBe(r2.value());
      expect(r2.value()).toBe(r3.value());
      expect(r1.value()).toBe(60);
    });

    it('5 GSet replicas converge', () => {
      const replicas = Array.from({ length: 5 }, (_, i) => new GSet<string>(`r${i}`));
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 10; j++) {
          replicas[i].add(`r${i}-item-${j}`);
        }
      }

      const states = replicas.map(r => r.state());
      for (const r of replicas) {
        for (const s of states) r.merge(s);
      }

      const sizes = replicas.map(r => r.size);
      expect(new Set(sizes).size).toBe(1);
      expect(sizes[0]).toBe(50);
    });
  });
});