import { DWFlag } from '../../src/flags/dw-flag';

describe('DWFlag', () => {
  let flag: DWFlag;

  beforeEach(() => {
    flag = new DWFlag('node-1');
  });

  describe('constructor', () => {
    it('should start as enabled by default', () => {
      expect(flag.value).toBe(true);
    });

    it('should support starting disabled', () => {
      const f = new DWFlag('node-1', false);
      expect(f.value).toBe(false);
    });
  });

  describe('disable', () => {
    it('should disable the flag', () => {
      flag.disable();
      expect(flag.value).toBe(false);
    });

    it('should return a unique tag', () => {
      const t1 = flag.disable();
      const t2 = flag.disable();
      expect(t1).not.toBe(t2);
    });
  });

  describe('enable', () => {
    it('should re-enable after disable', () => {
      flag.disable();
      expect(flag.value).toBe(false);
      flag.enable();
      expect(flag.value).toBe(true);
    });

    it('should return count of removed disable tokens', () => {
      flag.disable();
      flag.disable();
      const removed = flag.enable();
      expect(removed).toBe(2);
    });
  });

  describe('merge — disable wins', () => {
    it('should converge: concurrent enable + disable → disabled', () => {
      const a = new DWFlag('node-a');
      const b = new DWFlag('node-b');

      // Both start enabled, a disables, b enables concurrently
      a.disable();
      b.disable();
      b.enable();

      const stateA = a.state();
      const stateB = b.state();

      const m1 = new DWFlag('m1', false);
      m1.merge(stateA);
      m1.merge(stateB);

      const m2 = new DWFlag('m2', false);
      m2.merge(stateB);
      m2.merge(stateA);

      // Disable wins
      expect(m1.value).toBe(false);
      expect(m2.value).toBe(false);
    });

    it('should converge when both enable', () => {
      const a = new DWFlag('a');
      const b = new DWFlag('b');
      a.disable();
      b.disable();
      a.enable();
      b.enable();

      const m = new DWFlag('m', false);
      m.merge(a.state());
      m.merge(b.state());
      expect(m.value).toBe(true);
    });

    it('should converge when both disable', () => {
      const a = new DWFlag('a');
      const b = new DWFlag('b');
      a.disable();
      b.disable();

      const m = new DWFlag('m', false);
      m.merge(a.state());
      m.merge(b.state());
      expect(m.value).toBe(false);
    });
  });

  describe('merge — commutativity', () => {
    it('merge(a, b) == merge(b, a)', () => {
      const a = new DWFlag('a');
      const b = new DWFlag('b');
      a.disable();
      b.disable();
      b.enable();

      const m1 = new DWFlag('m1', false);
      m1.merge(a.state());
      m1.merge(b.state());

      const m2 = new DWFlag('m2', false);
      m2.merge(b.state());
      m2.merge(a.state());

      expect(m1.value).toBe(m2.value);
    });
  });

  describe('merge — idempotency', () => {
    it('merge(a, a) preserves value', () => {
      flag.disable();
      const before = flag.value;
      flag.merge(flag.state());
      expect(flag.value).toBe(before);
    });
  });

  describe('clone', () => {
    it('should produce an independent copy', () => {
      flag.disable();
      const cloned = flag.clone();
      expect(cloned.value).toBe(false);
      cloned.enable();
      expect(cloned.value).toBe(true);
      expect(flag.value).toBe(false);
    });
  });

  describe('compact', () => {
    it('should remove enable tokens', () => {
      flag.disable();
      flag.enable();
      expect(flag.enableCount()).toBeGreaterThan(0);
      flag.compact();
      expect(flag.enableCount()).toBe(0);
    });
  });

  describe('serialization', () => {
    it('should round-trip through serialize/deserialize', () => {
      flag.disable();
      const json = flag.serialize();
      const restored = DWFlag.deserialize('node-1', json);
      expect(restored.value).toBe(false);
    });
  });
});