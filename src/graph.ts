// Pure graph logic. No React in here, so every rule can be tested on its own.

export type NodeId = string;

export interface GraphNode {
  id: NodeId;
  label: string;
  x: number;
  y: number;
}

export interface Edge {
  from: NodeId; // output side
  to: NodeId; // input side
}

export interface Graph {
  nodes: GraphNode[];
  edges: Edge[];
}

export type ConnectError = "self" | "missing" | "duplicate" | "cycle";

export type Action =
  | { type: "add"; node: GraphNode }
  | { type: "move"; id: NodeId; x: number; y: number }
  | { type: "remove"; id: NodeId }
  | { type: "connect"; from: NodeId; to: NodeId }
  | { type: "disconnect"; from: NodeId; to: NodeId }
  | { type: "rename"; id: NodeId; label: string };

export const emptyGraph: Graph = { nodes: [], edges: [] };

const hasNode = (g: Graph, id: NodeId) => g.nodes.some((n) => n.id === id);

/** True if `target` can be reached from `start` by following edges forward. */
export function reaches(g: Graph, start: NodeId, target: NodeId): boolean {
  const seen = new Set<NodeId>();
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === target) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const e of g.edges) if (e.from === cur) stack.push(e.to);
  }
  return false;
}

/** Why a connection would be refused, or null if it's fine. */
export function canConnect(g: Graph, from: NodeId, to: NodeId): ConnectError | null {
  if (from === to) return "self";
  if (!hasNode(g, from) || !hasNode(g, to)) return "missing";
  if (g.edges.some((e) => e.from === from && e.to === to)) return "duplicate";
  if (reaches(g, to, from)) return "cycle";
  return null;
}

export function apply(g: Graph, a: Action): Graph {
  switch (a.type) {
    case "add":
      if (hasNode(g, a.node.id)) return g;
      return { ...g, nodes: [...g.nodes, a.node] };
    case "move":
      return {
        ...g,
        nodes: g.nodes.map((n) => (n.id === a.id ? { ...n, x: a.x, y: a.y } : n)),
      };
    case "rename": {
      const label = a.label.trim();
      if (!label) return g;
      return { ...g, nodes: g.nodes.map((n) => (n.id === a.id ? { ...n, label } : n)) };
    }
    case "remove":
      return {
        nodes: g.nodes.filter((n) => n.id !== a.id),
        edges: g.edges.filter((e) => e.from !== a.id && e.to !== a.id),
      };
    case "connect":
      if (canConnect(g, a.from, a.to)) return g;
      return { ...g, edges: [...g.edges, { from: a.from, to: a.to }] };
    case "disconnect":
      return { ...g, edges: g.edges.filter((e) => !(e.from === a.from && e.to === a.to)) };
  }
}

/** Nodes in an order where every edge points forward. Graph is kept acyclic, so this always succeeds. */
export function topoOrder(g: Graph): NodeId[] {
  const indeg = new Map(g.nodes.map((n) => [n.id, 0]));
  for (const e of g.edges) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const queue = g.nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  const out: NodeId[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    out.push(id);
    for (const e of g.edges) {
      if (e.from !== id) continue;
      const d = indeg.get(e.to)! - 1;
      indeg.set(e.to, d);
      if (d === 0) queue.push(e.to);
    }
  }
  return out;
}

// Undo / redo. Moves made during one drag are collapsed into a single step.

export interface History {
  past: Graph[];
  present: Graph;
  future: Graph[];
}

export const startHistory = (g: Graph = emptyGraph): History => ({ past: [], present: g, future: [] });

export function commit(h: History, a: Action, opts: { merge?: boolean } = {}): History {
  const next = apply(h.present, a);
  if (next === h.present) return h;
  if (opts.merge && h.past.length) return { ...h, present: next, future: [] };
  return { past: [...h.past, h.present], present: next, future: [] };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  const prev = h.past[h.past.length - 1];
  return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  const [next, ...rest] = h.future;
  return { past: [...h.past, h.present], present: next, future: rest };
}
