import { GCounter } from '../../src/counters/g-counter';
import { PNCounter } from '../../src/counters/pn-counter';
import { ORSet } from '../../src/sets/or-set';
import { GSet } from '../../src/sets/g-set';
import { TwoPhaseSet } from '../../src/sets/two-phase-set';
import { MVRegister } from '../../src/registers/mv-register';

describe('CRDT Convergence Properties', () => {
  describe('GCounter semilattice properties', () => {
    it('should be commutative: merge(a,b) = merge(b,a)', () => {
      const a = new GCounter('a'); a.increment(3);
      const b = new GCounter('b'); b.increment(5);
      const ab = a.clone(); ab.merge(b.state());
      const ba = b.clone(); ba.merge(a.state());
      expect(ab.value()).toBe(ba.value());
    });

    it('should be associative: merge(merge(a,b),c) = merge(a,merge(b,c))', () => {
      const a = new GCounter('a'); a.increment(2);
      const b = new GCounter('b'); b.increment(3);
      const c = new GCounter('c'); c.increment(4);

      const ab = a.clone(); ab.merge(b.state());
      const ab_c = ab.clone(); ab_c.merge(c.state());

      const bc = b.clone(); bc.merge(c.state());
      const a_bc = a.clone(); a_bc.merge(bc.state());

      expect(ab_c.value()).toBe(a_bc.value());
    });

    it('should be idempotent: merge(a,a) = a', () => {
      const a = new GCounter('a'); a.increment(7);
      const merged = a.clone(); merged.merge(a.state());
      expect(merged.value()).toBe(a.value());
    });
  });

  describe('PNCounter semilattice properties', () => {
    it('should be commutative', () => {
      const a = new PNCounter('a'); a.increment(5); a.decrement(2);
      const b = new PNCounter('b'); b.increment(3); b.decrement(1);
      const ab = a.clone(); ab.merge(b.state());
      const ba = b.clone(); ba.merge(a.state());
      expect(ab.value()).toBe(ba.value());
    });

    it('should be idempotent', () => {
      const a = new PNCounter('a'); a.increment(10); a.decrement(3);
      const merged = a.clone(); merged.merge(a.state());
      expect(merged.value()).toBe(a.value());
    });
  });

  describe('GSet semilattice properties', () => {
    it('should be commutative', () => {
      const a = new GSet('a'); a.add('x'); a.add('y');
      const b = new GSet('b'); b.add('y'); b.add('z');
      const ab = a.clone(); ab.merge(b.state());
      const ba = b.clone(); ba.merge(a.state());
      expect(ab.elements().sort()).toEqual(ba.elements().sort());
    });

    it('should be associative', () => {
      const a = new GSet('a'); a.add('1');
      const b = new GSet('b'); b.add('2');
      const c = new GSet('c'); c.add('3');
      const ab = a.clone(); ab.merge(b.state());
      const ab_c = ab.clone(); ab_c.merge(c.state());
      const bc = b.clone(); bc.merge(c.state());
      const a_bc = a.clone(); a_bc.merge(bc.state());
      expect(ab_c.elements().sort()).toEqual(a_bc.elements().sort());
    });

    it('should be idempotent', () => {
      const a = new GSet('a'); a.add('x');
      const merged = a.clone(); merged.merge(a.state());
      expect(merged.elements()).toEqual(a.elements());
    });
  });

  describe('TwoPhaseSet convergence', () => {
    it('remove-wins on concurrent add/remove across nodes', () => {
      const a = new TwoPhaseSet('a');
      a.add('item');
      const b = new TwoPhaseSet('b');
      b.add('item');
      b.remove('item');

      a.merge(b.state());
      b.merge(a.state());
      expect(a.has('item')).toBe(false);
      expect(b.has('item')).toBe(false);
    });
  });

  describe('ORSet convergence with concurrent ops', () => {
    it('should converge across 5 nodes with mixed operations', () => {
      const nodes = Array.from({ length: 5 }, (_, i) => new ORSet<string>(`node-${i}`));

      nodes[0].add('a'); nodes[0].add('b');
      nodes[1].add('b'); nodes[1].add('c');
      nodes[2].add('c'); nodes[2].add('d');
      nodes[3].add('d'); nodes[3].add('e');
      nodes[4].add('e'); nodes[4].add('a');

      for (let round = 0; round < 3; round++) {
        for (let i = 0; i < nodes.length; i++) {
          for (let j = 0; j < nodes.length; j++) {
            if (i !== j) nodes[i].merge(nodes[j].state());
          }
        }
      }

      const reference = nodes[0].elements().sort();
      for (const node of nodes) {
        expect(node.elements().sort()).toEqual(reference);
      }
    });

    it('should handle add-remove-add across nodes', () => {
      const a = new ORSet('a');
      const b = new ORSet('b');

      a.add('x');
      b.merge(a.state());
      a.remove('x');
      b.merge(a.state());
      a.add('x');
      b.merge(a.state());

      expect(a.has('x')).toBe(true);
      expect(b.has('x')).toBe(true);
    });
  });

  describe('MVRegister convergence', () => {
    it('should track all concurrent values until resolved', () => {
      const nodes = Array.from({ length: 3 }, (_, i) => new MVRegister<number>(`node-${i}`));

      nodes[0].set(100);
      nodes[1].set(200);
      nodes[2].set(300);

      nodes[0].merge(nodes[1].state());
      nodes[0].merge(nodes[2].state());

      expect(nodes[0].isConflicted()).toBe(true);
      const vals = nodes[0].values().sort();
      expect(vals).toEqual([100, 200, 300]);

      nodes[0].resolve(v => Math.max(...v));
      nodes[1].merge(nodes[0].state());
      nodes[2].merge(nodes[0].state());

      expect(nodes[0].value()).toBe(300);
      expect(nodes[1].value()).toBe(300);
      expect(nodes[2].value()).toBe(300);
    });
  });

  describe('Stress test: many operations', () => {
    it('GCounter with 100 increments across 10 nodes', () => {
      const nodes = Array.from({ length: 10 }, (_, i) => new GCounter(`n${i}`));

      for (let i = 0; i < nodes.length; i++) {
        for (let j = 0; j < 10; j++) {
          nodes[i].increment(i + 1);
        }
      }

      for (let i = 0; i < nodes.length; i++) {
        for (let j = 0; j < nodes.length; j++) {
          if (i !== j) nodes[i].merge(nodes[j].state());
        }
      }

      const expected = 10 * (1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10);
      for (const node of nodes) {
        expect(node.value()).toBe(expected);
      }
    });

    it('ORSet with 50 add/remove cycles', () => {
      const s = new ORSet<number>('stress');
      for (let i = 0; i < 50; i++) {
        s.add(i);
      }
      expect(s.size).toBe(50);
      for (let i = 0; i < 25; i++) {
        s.remove(i);
      }
      expect(s.size).toBe(25);
      for (let i = 0; i < 25; i++) {
        s.add(i);
      }
      expect(s.size).toBe(50);
    });
  });
});