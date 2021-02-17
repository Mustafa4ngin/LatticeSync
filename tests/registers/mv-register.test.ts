import { MVRegister } from '../../src/registers/mv-register';

describe('MVRegister', () => {
  it('should start empty', () => {
    const r = new MVRegister<string>('a');
    expect(r.isEmpty()).toBe(true);
    expect(r.value()).toBeUndefined();
  });

  it('should set a value', () => {
    const r = new MVRegister<string>('a');
    r.set('hello');
    expect(r.value()).toBe('hello');
    expect(r.isEmpty()).toBe(false);
  });

  it('should overwrite on sequential set', () => {
    const r = new MVRegister<number>('a');
    r.set(1);
    r.set(2);
    expect(r.value()).toBe(2);
    expect(r.conflictCount()).toBe(1);
  });

  it('should not be conflicted with single value', () => {
    const r = new MVRegister<string>('a');
    r.set('x');
    expect(r.isConflicted()).toBe(false);
  });

  it('should detect concurrent writes as conflict', () => {
    const a = new MVRegister<string>('a');
    a.set('from-a');
    const b = new MVRegister<string>('b');
    b.set('from-b');
    a.merge(b.state());
    expect(a.isConflicted()).toBe(true);
    expect(a.values().sort()).toEqual(['from-a', 'from-b']);
  });

  it('should resolve conflicts with causal ordering', () => {
    const a = new MVRegister<string>('a');
    a.set('v1');
    const b = new MVRegister<string>('b');
    b.merge(a.state());
    b.set('v2');
    a.merge(b.state());
    expect(a.isConflicted()).toBe(false);
    expect(a.value()).toBe('v2');
  });

  it('should resolve with custom resolver', () => {
    const a = new MVRegister<number>('a');
    a.set(10);
    const b = new MVRegister<number>('b');
    b.set(20);
    a.merge(b.state());
    expect(a.isConflicted()).toBe(true);
    a.resolve(vals => Math.max(...vals));
    expect(a.value()).toBe(20);
    expect(a.isConflicted()).toBe(false);
  });

  it('should merge commutatively', () => {
    const a = new MVRegister<string>('a');
    a.set('x');
    const b = new MVRegister<string>('b');
    b.set('y');
    const a1 = a.clone();
    const b1 = b.clone();
    a1.merge(b.state());
    b1.merge(a.state());
    expect(a1.values().sort()).toEqual(b1.values().sort());
  });

  it('should merge idempotently', () => {
    const a = new MVRegister<string>('a');
    a.set('x');
    const b = new MVRegister<string>('b');
    b.set('y');
    const bState = b.state();
    a.merge(bState);
    const count1 = a.conflictCount();
    a.merge(bState);
    expect(a.conflictCount()).toBe(count1);
  });

  it('should track vector clock', () => {
    const r = new MVRegister<string>('a');
    r.set('v1');
    r.set('v2');
    const vc = r.vectorClock();
    expect(vc.get('a')).toBe(2);
  });

  it('should clone independently', () => {
    const r = new MVRegister<string>('a');
    r.set('original');
    const c = r.clone();
    c.set('modified');
    expect(r.value()).toBe('original');
    expect(c.value()).toBe('modified');
  });

  it('should serialize to JSON', () => {
    const r = new MVRegister<string>('a');
    r.set('test');
    const json = r.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('mv-register');
    expect(parsed.values.length).toBe(1);
  });

  it('should handle three-way concurrent conflict', () => {
    const a = new MVRegister<string>('a');
    a.set('A');
    const b = new MVRegister<string>('b');
    b.set('B');
    const c = new MVRegister<string>('c');
    c.set('C');
    a.merge(b.state());
    a.merge(c.state());
    expect(a.isConflicted()).toBe(true);
    expect(a.conflictCount()).toBe(3);
    expect(a.values().sort()).toEqual(['A', 'B', 'C']);
  });

  it('should discard dominated values on merge', () => {
    const a = new MVRegister<string>('a');
    a.set('v1');
    const b = new MVRegister<string>('b');
    b.merge(a.state());
    b.set('v2');
    const c = new MVRegister<string>('c');
    c.merge(b.state());
    c.set('v3');
    a.merge(c.state());
    expect(a.value()).toBe('v3');
    expect(a.isConflicted()).toBe(false);
  });

  it('should handle no-op resolve on single value', () => {
    const r = new MVRegister<number>('a');
    r.set(42);
    r.resolve(vals => vals[0]);
    expect(r.value()).toBe(42);
  });

  it('should handle object values', () => {
    const r = new MVRegister<{ name: string }>('a');
    r.set({ name: 'Alice' });
    expect(r.value()).toEqual({ name: 'Alice' });
  });

  it('should return all values when conflicted', () => {
    const a = new MVRegister<number>('a');
    a.set(1);
    const b = new MVRegister<number>('b');
    b.set(2);
    a.merge(b.state());
    const vals = a.values();
    expect(vals).toContain(1);
    expect(vals).toContain(2);
  });
});