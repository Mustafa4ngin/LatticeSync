import { EWFlag, EWFlagState } from '../../src/flags/ew-flag';

describe('EWFlag', () => {
  let flag: EWFlag;

  beforeEach(() => {
    flag = new EWFlag('node-1');
  });

  describe('constructor', () => {
    it('should start as disabled', () => {
      expect(flag.value).toBe(false);
      expect(flag.nodeId).toBe('node-1');
    });

    it('should have zero token counts', () => {
      expect(flag.enableCount()).toBe(0);
      expect(flag.disableCount()).toBe(0);
    });
  });

  describe('enable', () => {
    it('should enable the flag', () => {
      flag.enable();
      expect(flag.value).toBe(true);
    });

    it('should return a unique tag', () => {
      const tag1 = flag.enable();
      const tag2 = flag.enable();
      expect(tag1).not.toBe(tag2);
    });

    it('should increment enable count', () => {
      flag.enable();
      flag.enable();
      expect(flag.enableCount()).toBe(2);
    });
  });

  describe('disable', () => {
    it('should disable the flag', () => {
      flag.enable();
      expect(flag.value).toBe(true);
      flag.disable();
      expect(flag.value).toBe(false);
    });

    it('should return count of removed tokens', () => {
      flag.enable();
      flag.enable();
      const removed = flag.disable();
      expect(removed).toBe(2);
    });

    it('should return 0 when already disabled', () => {
      expect(flag.disable()).toBe(0);
    });

    it('should track disable tokens', () => {
      flag.enable();
      flag.disable();
      expect(flag.disableCount()).toBe(1);
    });
  });

  describe('merge — enable wins', () => {
    it('should converge: concurrent enable + disable → enabled', () => {
      const a = new EWFlag('node-a');
      const b = new EWFlag('node-b');

      // Both start enabled via shared state
      a.enable();
      const sharedState = a.state();
      b.merge(sharedState);
      expect(b.value).toBe(true);

      // node-a disables, node-b concurrently enables
      a.disable();
      b.enable();

      // Merge both ways
      const stateA = a.state();
      const stateB = b.state();

      const merged1 = new EWFlag('merge-1');
      merged1.merge(stateA);
      merged1.merge(stateB);

      const merged2 = new EWFlag('merge-2');
      merged2.merge(stateB);
      merged2.merge(stateA);

      // Enable wins — both should be true
      expect(merged1.value).toBe(true);
      expect(merged2.value).toBe(true);
    });

    it('should converge when both disable', () => {
      const a = new EWFlag('node-a');
      const b = new EWFlag('node-b');

      a.enable();
      b.merge(a.state());
      a.disable();
      b.disable();

      const merged = new EWFlag('merge');
      merged.merge(a.state());
      merged.merge(b.state());
      expect(merged.value).toBe(false);
    });

    it('should converge when both enable', () => {
      const a = new EWFlag('node-a');
      const b = new EWFlag('node-b');

      a.enable();
      b.enable();

      const merged = new EWFlag('merge');
      merged.merge(a.state());
      merged.merge(b.state());
      expect(merged.value).toBe(true);
    });
  });

  describe('merge — commutativity', () => {
    it('merge(a, b) == merge(b, a)', () => {
      const a = new EWFlag('a');
      const b = new EWFlag('b');
      a.enable();
      b.enable();
      b.disable();

      const m1 = new EWFlag('m1');
      m1.merge(a.state());
      m1.merge(b.state());

      const m2 = new EWFlag('m2');
      m2.merge(b.state());
      m2.merge(a.state());

      expect(m1.value).toBe(m2.value);
    });
  });

  describe('merge — idempotency', () => {
    it('merge(a, a) == a', () => {
      flag.enable();
      const before = flag.value;
      flag.merge(flag.state());
      expect(flag.value).toBe(before);
    });
  });

  describe('clone', () => {
    it('should produce an independent copy', () => {
      flag.enable();
      const cloned = flag.clone();
      expect(cloned.value).toBe(true);

      cloned.disable();
      expect(cloned.value).toBe(false);
      expect(flag.value).toBe(true);
    });
  });

  describe('compact', () => {
    it('should remove disable tokens', () => {
      flag.enable();
      flag.disable();
      expect(flag.disableCount()).toBe(1);
      const removed = flag.compact();
      expect(removed).toBe(1);
      expect(flag.disableCount()).toBe(0);
    });
  });

  describe('serialization', () => {
    it('should round-trip through serialize/deserialize', () => {
      flag.enable();
      const json = flag.serialize();
      const restored = EWFlag.deserialize('node-1', json);
      expect(restored.value).toBe(true);
    });
  });

  describe('state', () => {
    it('should return correct state shape', () => {
      flag.enable();
      const s = flag.state();
      expect(s.type).toBe('ew-flag');
      expect(s.enableTokens.length).toBe(1);
      expect(s.disableTokens.length).toBe(0);
      expect(typeof s.vectorClock).toBe('object');
    });
  });
});