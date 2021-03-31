import { NodeId } from '../core/types';

export interface ITCStamp {
  id: ITCId;
  event: ITCEvent;
}

export type ITCId = 0 | 1 | [ITCId, ITCId];
export type ITCEvent = number | [number, ITCEvent, ITCEvent];

export function itcSeed(): ITCStamp {
  return { id: 1, event: 0 };
}

export function itcFork(stamp: ITCStamp): [ITCStamp, ITCStamp] {
  const [left, right] = splitId(stamp.id);
  return [
    { id: left, event: cloneEvent(stamp.event) },
    { id: right, event: cloneEvent(stamp.event) },
  ];
}

export function itcEvent(stamp: ITCStamp): ITCStamp {
  return {
    id: stamp.id,
    event: fillEvent(stamp.id, stamp.event),
  };
}

export function itcJoin(a: ITCStamp, b: ITCStamp): ITCStamp {
  return {
    id: sumId(a.id, b.id),
    event: joinEvent(a.event, b.event),
  };
}

export function itcLeq(a: ITCEvent, b: ITCEvent): boolean {
  const minA = minEvent(a);
  const minB = minEvent(b);
  const maxA = maxEvent(a);
  const maxB = maxEvent(b);
  return minA <= minB || maxA <= maxB;
}

function splitId(id: ITCId): [ITCId, ITCId] {
  if (id === 0) return [0, 0];
  if (id === 1) return [[1, 0], [0, 1]];
  const [left, right] = id;
  if (left === 0) {
    const [rl, rr] = splitId(right);
    return [[0, rl], [0, rr]];
  }
  if (right === 0) {
    const [ll, lr] = splitId(left);
    return [[ll, 0], [lr, 0]];
  }
  return [[left, 0], [0, right]];
}

function sumId(a: ITCId, b: ITCId): ITCId {
  if (a === 0) return b;
  if (b === 0) return a;
  if (a === 1 || b === 1) return 1;
  return [sumId(a[0], b[0]), sumId(a[1], b[1])];
}

function joinEvent(a: ITCEvent, b: ITCEvent): ITCEvent {
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  const na = normalizeEvent(a);
  const nb = normalizeEvent(b);
  if (typeof na === 'number' && typeof nb === 'number') return Math.max(na, nb);
  const [ba, la, ra] = destructEvent(na);
  const [bb, lb, rb] = destructEvent(nb);
  const base = Math.max(ba, bb);
  return liftEvent(base,
    joinEvent(sinkEvent(ba, la, base), sinkEvent(bb, lb, base)),
    joinEvent(sinkEvent(ba, ra, base), sinkEvent(bb, rb, base))
  );
}

function fillEvent(id: ITCId, event: ITCEvent): ITCEvent {
  if (id === 0) return event;
  if (id === 1) {
    if (typeof event === 'number') return event + 1;
    return maxEvent(event) + 1;
  }
  const [il, ir] = id;
  const [b, el, er] = destructEvent(event);
  if (il === 0) return liftEvent(b, el, fillEvent(ir, er));
  if (ir === 0) return liftEvent(b, fillEvent(il, el), er);
  return liftEvent(b, fillEvent(il, el), fillEvent(ir, er));
}

function minEvent(e: ITCEvent): number {
  if (typeof e === 'number') return e;
  return e[0] + Math.min(minEvent(e[1]), minEvent(e[2]));
}

function maxEvent(e: ITCEvent): number {
  if (typeof e === 'number') return e;
  return e[0] + Math.max(maxEvent(e[1]), maxEvent(e[2]));
}

function normalizeEvent(e: ITCEvent): ITCEvent {
  if (typeof e === 'number') return e;
  const [b, l, r] = e;
  const nl = normalizeEvent(l);
  const nr = normalizeEvent(r);
  if (typeof nl === 'number' && typeof nr === 'number' && nl === nr) return b + nl;
  return [b, nl, nr];
}

function destructEvent(e: ITCEvent): [number, ITCEvent, ITCEvent] {
  if (typeof e === 'number') return [e, 0, 0];
  return [e[0], e[1], e[2]];
}

function liftEvent(base: number, left: ITCEvent, right: ITCEvent): ITCEvent {
  const nl = normalizeEvent(left);
  const nr = normalizeEvent(right);
  if (typeof nl === 'number' && typeof nr === 'number' && nl === 0 && nr === 0) return base;
  return [base, nl, nr];
}

function sinkEvent(oldBase: number, child: ITCEvent, newBase: number): ITCEvent {
  const diff = oldBase - newBase;
  if (typeof child === 'number') return child + diff;
  return [child[0] + diff, child[1], child[2]];
}

function cloneEvent(e: ITCEvent): ITCEvent {
  if (typeof e === 'number') return e;
  return [e[0], cloneEvent(e[1]), cloneEvent(e[2])];
}