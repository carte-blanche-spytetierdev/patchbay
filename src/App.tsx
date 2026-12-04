import { useCallback, useEffect, useRef, useState } from "react";
import {
  apply,
  canConnect,
  commit,
  redo,
  startHistory,
  topoOrder,
  undo,
  type Action,
  type ConnectError,
  type Graph,
  type GraphNode,
  type History,
  type NodeId,
} from "./graph";

const W = 140; // node width
const H = 48; // node height

const seed: Graph = [
  { id: "n1", label: "Input", x: 60, y: 80 },
  { id: "n2", label: "Filter", x: 300, y: 60 },
  { id: "n3", label: "Output", x: 540, y: 140 },
].reduce<Graph>((g, node) => apply(g, { type: "add", node }), { nodes: [], edges: [] });
const seeded = apply(apply(seed, { type: "connect", from: "n1", to: "n2" }), {
  type: "connect",
  from: "n2",
  to: "n3",
});

const refusal: Record<ConnectError, string> = {
  self: "A node can't feed itself.",
  missing: "That node is gone.",
  duplicate: "Those two are already wired.",
  cycle: "That wire would make a loop. Loops aren't allowed.",
};

const outPort = (n: GraphNode) => ({ x: n.x + W, y: n.y + H / 2 });
const inPort = (n: GraphNode) => ({ x: n.x, y: n.y + H / 2 });

function wirePath(a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

// Frame the board around whatever nodes exist, so it fits a phone as well as a monitor.
function fitView(g: Graph) {
  if (!g.nodes.length) return "0 0 720 420";
  const pad = 48;
  let minX = Math.min(...g.nodes.map((n) => n.x)) - pad;
  let minY = Math.min(...g.nodes.map((n) => n.y)) - pad;
  let w = Math.max(...g.nodes.map((n) => n.x + W)) + pad - minX;
  let h = Math.max(...g.nodes.map((n) => n.y + H)) + pad - minY;
  if (w < 720) (minX -= (720 - w) / 2), (w = 720);
  if (h < 420) (minY -= (420 - h) / 2), (h = 420);
  return `${minX} ${minY} ${w} ${h}`;
}

export function App() {
  const [hist, setHist] = useState<History>(() => startHistory(seeded));
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [pending, setPending] = useState<NodeId | null>(null); // output port picked, waiting for an input
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [message, setMessage] = useState("Drag nodes around. Tap a red dot, then a white dot, to wire them.");
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: NodeId; dx: number; dy: number; moved: boolean } | null>(null);
  const counter = useRef(4);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState(() => fitView(seeded));

  const g = hist.present;
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const order = topoOrder(g);

  // Refit when the graph changes, but never mid-drag or the board would slide out from under the pointer.
  useEffect(() => {
    if (!dragging) setView(fitView(g));
  }, [g, dragging]);

  const run = useCallback((a: Action, merge = false) => setHist((h) => commit(h, a, { merge })), []);

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: pt.x, y: pt.y };
  };

  // Keyboard: undo, redo, delete, escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setHist((h) => (e.shiftKey ? redo(h) : undo(h)));
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        setHist(redo);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        run({ type: "remove", id: selected });
        setSelected(null);
      } else if (e.key === "Escape") {
        setPending(null);
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, run]);

  const addNode = () => {
    const id = `n${counter.current++}`;
    const offset = (g.nodes.length % 5) * 24;
    run({ type: "add", node: { id, label: `Node ${id.slice(1)}`, x: 80 + offset, y: 260 + offset } });
    setSelected(id);
  };

  const pickOutput = (id: NodeId) => {
    setPending(id);
    setMessage("Now tap a white dot to finish the wire. Esc cancels.");
  };

  const pickInput = (id: NodeId) => {
    if (!pending) return;
    const err = canConnect(g, pending, id);
    if (err) setMessage(refusal[err]);
    else {
      run({ type: "connect", from: pending, to: id });
      setMessage("Wired.");
    }
    setPending(null);
  };

  const selectedNode = selected ? byId.get(selected) : undefined;

  return (
    <div className="app">
      <header>
        <h1>Patchbay</h1>
        <div className="tools">
          <button onClick={addNode}>Add node</button>
          <button onClick={() => setHist(undo)} disabled={!hist.past.length}>
            Undo
          </button>
          <button onClick={() => setHist(redo)} disabled={!hist.future.length}>
            Redo
          </button>
        </div>
      </header>

      <svg
        ref={svgRef}
        className="board"
        viewBox={view}
        preserveAspectRatio="xMidYMid meet"
        role="application"
        aria-label="Node graph"
        onPointerMove={(e) => {
          const p = toSvg(e);
          if (pending) setPointer(p);
          const d = drag.current;
          if (!d) return;
          run({ type: "move", id: d.id, x: p.x - d.dx, y: p.y - d.dy }, d.moved);
          d.moved = true;
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerDown={(e) => {
          if (e.target === svgRef.current) {
            setSelected(null);
            setPending(null);
          }
        }}
      >
        {g.edges.map((e) => {
          const a = byId.get(e.from)!;
          const b = byId.get(e.to)!;
          const d = wirePath(outPort(a), inPort(b));
          return (
            <g
              key={`${e.from}-${e.to}`}
              className="wire-group"
              onClick={() => {
                run({ type: "disconnect", from: e.from, to: e.to });
                setMessage("Wire removed.");
              }}
            >
              <title>Remove this wire</title>
              {/* fat invisible twin so a thumb can actually hit a 2px line */}
              <path className="wire-hit" d={d} />
              <path className="wire" d={d} />
            </g>
          );
        })}

        {pending && pointer && (
          <path className="wire ghost" d={wirePath(outPort(byId.get(pending)!), pointer)} />
        )}

        {g.nodes.map((n) => (
          <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
            <rect
              className={`node ${selected === n.id ? "selected" : ""}`}
              width={W}
              height={H}
              rx={10}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const p = toSvg(e);
                drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y, moved: false };
                setDragging(true);
                setSelected(n.id);
              }}
            />
            <text className="label" x={W / 2} y={H / 2 + 5} textAnchor="middle">
              {n.label}
            </text>
            <text className="step" x={W - 8} y={14} textAnchor="end">
              {order.indexOf(n.id) + 1}
            </text>
            <circle className={`port in ${pending ? "armed" : ""}`} cx={0} cy={H / 2} r={8} />
            <circle
              className="port-hit"
              cx={0}
              cy={H / 2}
              r={20}
              onPointerDown={(e) => {
                e.stopPropagation();
                pickInput(n.id);
              }}
            />
            <circle className={`port out ${pending === n.id ? "armed" : ""}`} cx={W} cy={H / 2} r={8} />
            <circle
              className="port-hit"
              cx={W}
              cy={H / 2}
              r={20}
              onPointerDown={(e) => {
                e.stopPropagation();
                pickOutput(n.id);
              }}
            />
          </g>
        ))}
      </svg>

      <footer>
        <p className="message" role="status">
          {message}
        </p>
        {selectedNode && (
          <label className="rename">
            Name
            <input
              key={selectedNode.id}
              defaultValue={selectedNode.label}
              onBlur={(e) => run({ type: "rename", id: selectedNode.id, label: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <button
              onClick={() => {
                run({ type: "remove", id: selectedNode.id });
                setSelected(null);
              }}
            >
              Delete node
            </button>
          </label>
        )}
        <p className="hint">Numbers show run order. Tap a wire to remove it. Ctrl or Cmd + Z undoes.</p>
      </footer>
    </div>
  );
}
