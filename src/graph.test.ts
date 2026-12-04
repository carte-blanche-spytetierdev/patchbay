import { describe, expect, it } from "vitest";
import {
  apply,
  canConnect,
  commit,
  emptyGraph,
  redo,
  startHistory,
  topoOrder,
  undo,
  type Graph,
} from "./graph";

const node = (id: string, x = 0, y = 0) => ({ id, label: id.toUpperCase(), x, y });

const abc: Graph = [node("a"), node("b"), node("c")].reduce(
  (g, n) => apply(g, { type: "add", node: n }),
  emptyGraph,
);

describe("connect rules", () => {
  it("wires two nodes", () => {
    const g = apply(abc, { type: "connect", from: "a", to: "b" });
    expect(g.edges).toEqual([{ from: "a", to: "b" }]);
  });

  it("refuses a node wired to itself", () => {
    expect(canConnect(abc, "a", "a")).toBe("self");
  });

  it("refuses a node that doesn't exist", () => {
    expect(canConnect(abc, "a", "zzz")).toBe("missing");
  });

  it("refuses the same wire twice", () => {
    const g = apply(abc, { type: "connect", from: "a", to: "b" });
    expect(canConnect(g, "a", "b")).toBe("duplicate");
    expect(apply(g, { type: "connect", from: "a", to: "b" })).toBe(g);
  });

  it("refuses a wire that would close a loop", () => {
    let g = apply(abc, { type: "connect", from: "a", to: "b" });
    g = apply(g, { type: "connect", from: "b", to: "c" });
    expect(canConnect(g, "c", "a")).toBe("cycle");
  });
});

describe("editing", () => {
  it("removing a node takes its wires with it", () => {
    let g = apply(abc, { type: "connect", from: "a", to: "b" });
    g = apply(g, { type: "connect", from: "b", to: "c" });
    g = apply(g, { type: "remove", id: "b" });
    expect(g.nodes.map((n) => n.id)).toEqual(["a", "c"]);
    expect(g.edges).toEqual([]);
  });

  it("ignores a blank rename", () => {
    expect(apply(abc, { type: "rename", id: "a", label: "   " })).toBe(abc);
  });

  it("puts every node after the nodes that feed it", () => {
    let g = apply(abc, { type: "connect", from: "c", to: "a" });
    g = apply(g, { type: "connect", from: "a", to: "b" });
    expect(topoOrder(g)).toEqual(["c", "a", "b"]);
  });
});

describe("history", () => {
  it("undoes and redoes", () => {
    let h = startHistory(abc);
    h = commit(h, { type: "connect", from: "a", to: "b" });
    h = undo(h);
    expect(h.present.edges).toEqual([]);
    h = redo(h);
    expect(h.present.edges).toHaveLength(1);
  });

  it("collapses a drag into one undo step", () => {
    let h = startHistory(abc);
    h = commit(h, { type: "move", id: "a", x: 10, y: 10 });
    h = commit(h, { type: "move", id: "a", x: 20, y: 20 }, { merge: true });
    h = commit(h, { type: "move", id: "a", x: 30, y: 30 }, { merge: true });
    expect(h.present.nodes[0]).toMatchObject({ x: 30, y: 30 });
    h = undo(h);
    expect(h.present.nodes[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("a refused action doesn't add an undo step", () => {
    const h = startHistory(abc);
    expect(commit(h, { type: "connect", from: "a", to: "a" })).toBe(h);
  });

  it("a new edit clears redo", () => {
    let h = startHistory(abc);
    h = commit(h, { type: "connect", from: "a", to: "b" });
    h = undo(h);
    h = commit(h, { type: "connect", from: "b", to: "c" });
    expect(h.future).toEqual([]);
  });
});
