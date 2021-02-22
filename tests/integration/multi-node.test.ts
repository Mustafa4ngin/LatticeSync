import { GCounter } from '../../src/counters/g-counter';
import { PNCounter } from '../../src/counters/pn-counter';
import { ORSet } from '../../src/sets/or-set';
import { LWWMap } from '../../src/maps/lww-map';
import { MVRegister } from '../../src/registers/mv-register';
import { DeltaStateManager } from '../../src/sync/delta-state';
import { OperationLog } from '../../src/sync/operation-log';
import { MerkleDAG } from '../../src/merkle/dag';
import { SnapshotManager } from '../../src/storage/snapshot';
import { WriteAheadLog } from '../../src/storage/wal';

describe('Multi-Node Integration', () => {
  describe('GCounter three-node convergence', () => {
    it('should converge after all-to-all merge', () => {
      const a = new GCounter('a');
      const b = new GCounter('b');
      const c = new GCounter('c');

      a.increment(3);
      b.increment(5);
      c.increment(2);

      a.merge(b.state());
      a.merge(c.state());
      b.merge(a.state());
      b.merge(c.state());
      c.merge(a.state());
      c.merge(b.state());

      expect(a.value()).toBe(10);
      expect(b.value()).toBe(10);
      expect(c.value()).toBe(10);
    });

    it('should converge with partial merges', () => {
      const a = new GCounter('a');
      const b = new GCounter('b');
      const c = new GCounter('c');

      a.increment(1);
      b.increment(2);
      c.increment(3);

      a.merge(b.state());
      c.merge(a.state());
      b.merge(c.state());
      a.merge(b.state());

      expect(a.value()).toBe(b.value());
      expect(b.value()).toBe(c.value());
    });
  });

  describe('PNCounter distributed scenario', () => {
    it('should handle concurrent increments and decrements', () => {
      const a = new PNCounter('a');
      const b = new PNCounter('b');

      a.increment(10);
      b.decrement(3);
      a.decrement(2);
      b.increment(5);

      a.merge(b.state());
      b.merge(a.state());

      expect(a.value()).toBe(b.value());
      expect(a.value()).toBe(10);
    });
  });

  describe('ORSet concurrent operations', () => {
    it('should handle concurrent add-remove with add-wins', () => {
      const a = new ORSet('a');
      const b = new ORSet('b');

      a.add('x');
      const aState = a.state();
      b.merge(aState);

      b.remove('x');
      a.add('x');

      a.merge(b.state());
      b.merge(a.state());

      expect(a.has('x')).toBe(true);
      expect(b.has('x')).toBe(true);
    });

    it('should handle multiple items across nodes', () => {
      const nodes = ['a', 'b', 'c'].map(id => new ORSet<number>(id));

      nodes[0].add(1); nodes[0].add(2);
      nodes[1].add(2); nodes[1].add(3);
      nodes[2].add(3); nodes[2].add(4);

      for (let i = 0; i < nodes.length; i++) {
        for (let j = 0; j < nodes.length; j++) {
          if (i !== j) nodes[i].merge(nodes[j].state());
        }
      }

      for (const node of nodes) {
        expect(node.elements().sort()).toEqual([1, 2, 3, 4]);
      }
    });
  });

  describe('MVRegister conflict resolution chain', () => {
    it('should track and resolve multi-node conflicts', () => {
      const a = new MVRegister<string>('a');
      const b = new MVRegister<string>('b');
      const c = new MVRegister<string>('c');

      a.set('A-val');
      b.set('B-val');
      c.set('C-val');

      a.merge(b.state());
      a.merge(c.state());
      expect(a.isConflicted()).toBe(true);
      expect(a.conflictCount()).toBe(3);

      a.resolve(vals => vals.sort()[0]);
      expect(a.isConflicted()).toBe(false);

      b.merge(a.state());
      c.merge(a.state());
      expect(b.value()).toBe(a.value());
      expect(c.value()).toBe(a.value());
    });
  });

  describe('DeltaState sync pipeline', () => {
    it('should sync deltas between two nodes', () => {
      const dmA = new DeltaStateManager('a');
      const dmB = new DeltaStateManager('b');

      dmA.recordDelta({ type: 'g-counter', entries: { a: 1 } });
      dmA.recordDelta({ type: 'g-counter', entries: { a: 2 } });

      const batch = dmA.prepareBatch('b')!;
      const applied: string[] = [];
      dmB.receiveBatch(batch, (d) => applied.push(d.type));

      expect(applied.length).toBe(2);
      dmA.acknowledge('b', batch.sequenceEnd);
      expect(dmA.isFullySynced('b')).toBe(true);
    });
  });

  describe('OperationLog causal delivery', () => {
    it('should deliver operations in causal order', () => {
      const logA = new OperationLog('a');
      logA.append('add', 'k1', 'v1');
      logA.append('set', 'k1', 'v2');

      const logB = new OperationLog('b');
      logB.receive(logA.state().entries);

      expect(logB.length).toBe(2);
      expect(logB.entriesForKey('k1').length).toBe(2);
    });
  });

  describe('MerkleDAG merge', () => {
    it('should merge two independent histories', () => {
      const dagA = new MerkleDAG('a');
      dagA.append({ type: 'a1' });
      dagA.append({ type: 'a2' });

      const dagB = new MerkleDAG('b');
      dagB.append({ type: 'b1' });

      dagA.merge(dagB);
      expect(dagA.size).toBe(3);
      expect(dagA.roots().length).toBe(2);
    });
  });

  describe('Snapshot + WAL recovery', () => {
    it('should snapshot and replay WAL for recovery', () => {
      const snapMgr = new SnapshotManager('a');
      const wal = new WriteAheadLog('a');

      const counter = new GCounter('a');
      counter.increment(5);
      snapMgr.create('g-counter', counter.state());
      wal.append('increment', 'g-counter', { after: 5 });

      counter.increment(3);
      wal.append('increment', 'g-counter', { after: 8 });

      const snap = snapMgr.getLatest('g-counter')!;
      const recovered = GCounter.fromState('a', snap.data as any);
      expect(recovered.value()).toBe(5);

      const entries = wal.entriesSince(1);
      expect(entries.length).toBe(1);
    });
  });

  describe('LWWMap distributed editing', () => {
    let wallTime: number;
    const fakeClock = () => wallTime;

    it('should converge on concurrent edits', () => {
      wallTime = 1000;
      const a = new LWWMap<string>('a', { physicalClock: fakeClock });
      wallTime = 1001;
      a.set('key', 'from-a');

      wallTime = 1002;
      const b = new LWWMap<string>('b', { physicalClock: fakeClock });
      wallTime = 1003;
      b.set('key', 'from-b');

      a.merge(b.state());
      b.merge(a.state());

      expect(a.get('key')).toBe(b.get('key'));
    });
  });

  describe('Full pipeline: CRDT -> DAG -> Snapshot', () => {
    it('should track CRDT changes in DAG and snapshot', () => {
      const dag = new MerkleDAG('a');
      const snapMgr = new SnapshotManager('a');
      const counter = new GCounter('a');

      counter.increment(10);
      dag.append(counter.state());
      snapMgr.create('g-counter', counter.state());

      counter.increment(5);
      dag.append(counter.state());

      expect(dag.size).toBe(2);
      expect(dag.verify(dag.tips()[0])).toBe(true);
      expect(snapMgr.count).toBe(1);
      expect(snapMgr.getLatest()?.data).toBeDefined();
    });
  });
});