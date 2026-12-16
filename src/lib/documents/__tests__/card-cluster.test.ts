import { describe, expect, it } from "vitest";
import { cardPosition, clusterBoxes, clusterCards, clusterColumns, groupFrame } from "../card-cluster";

const card = { width: 1, height: 1.2 };
const gaps = { card: 0.1, group: 0.25 };

function box(ids: string[], at: Map<string, { x: number; y: number }>) {
  const xs = ids.map((id) => at.get(id)!.x);
  const ys = ids.map((id) => at.get(id)!.y);
  return {
    left: Math.min(...xs) - card.width / 2,
    right: Math.max(...xs) + card.width / 2,
    bottom: Math.min(...ys) - card.height / 2,
    top: Math.max(...ys) + card.height / 2,
  };
}

describe("clusterColumns", () => {
  it("uses the smallest odd count at or above the square root, at most 5", () => {
    expect([1, 2, 3, 4, 9, 10, 25, 26, 200].map(clusterColumns)).toEqual([1, 3, 3, 3, 3, 5, 5, 5, 5]);
  });
});

describe("clusterCards", () => {
  it("puts a lone card on the group's centre", () => {
    const at = clusterCards([{ key: "g", ids: ["a"], centre: { x: 3, y: -2 } }], card, gaps);
    expect(at.get("a")).toEqual({ x: 3, y: -2 });
  });

  it("puts the first card in the middle column, then fills left before right, side columns lowered", () => {
    const at = clusterCards([{ key: "g", ids: ["hero", "b", "c"], centre: { x: 0, y: 0 } }], card, gaps);
    const hero = at.get("hero")!;
    const b = at.get("b")!;
    const c = at.get("c")!;
    expect(b.x).toBeCloseTo(hero.x - 1.1);
    expect(c.x).toBeCloseTo(hero.x + 1.1);
    // y grows upwards: lowered means a smaller y, by half a card.
    expect(b.y).toBeCloseTo(hero.y - 0.6);
    expect(c.y).toBeCloseTo(hero.y - 0.6);
  });

  it("centres the cluster's box on the group's centre", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"];
    const at = clusterCards([{ key: "g", ids, centre: { x: 10, y: 5 } }], card, gaps);
    const b = box(ids, at);
    expect((b.left + b.right) / 2).toBeCloseTo(10);
    expect((b.top + b.bottom) / 2).toBeCloseTo(5);
  });

  it("never puts two cards on top of each other in a big group", () => {
    const ids = Array.from({ length: 40 }, (_, i) => `d${i}`);
    const at = clusterCards([{ key: "g", ids, centre: { x: 0, y: 0 } }], card, gaps);
    const points = ids.map((id) => at.get(id)!);
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const apart = Math.abs(points[i].x - points[j].x) >= card.width || Math.abs(points[i].y - points[j].y) >= card.height;
        expect(apart).toBe(true);
      }
    expect(new Set(points.map((p) => p.x.toFixed(3))).size).toBe(5);
  });

  it("pushes overlapping groups apart by at least the group gap", () => {
    const one = Array.from({ length: 6 }, (_, i) => `a${i}`);
    const two = Array.from({ length: 6 }, (_, i) => `b${i}`);
    const at = clusterCards(
      [
        { key: "one", ids: one, centre: { x: 0, y: 0 } },
        { key: "two", ids: two, centre: { x: 0.5, y: 0 } },
      ],
      card,
      gaps,
    );
    const p = box(one, at);
    const q = box(two, at);
    const apart = Math.max(q.left - p.right, p.left - q.right, q.bottom - p.top, p.bottom - q.top);
    expect(apart).toBeGreaterThanOrEqual(gaps.group - 1e-6);
  });

  it("skips empty groups", () => {
    expect(clusterCards([{ key: "g", ids: [], centre: { x: 0, y: 0 } }], card, gaps).size).toBe(0);
  });
});

describe("clusterBoxes", () => {
  it("frames each group's cards, skipping groups with none placed", () => {
    const at = new Map([
      ["a", { x: 0, y: 0 }],
      ["b", { x: 1.1, y: -0.6 }],
    ]);
    expect(clusterBoxes([{ key: "g", ids: ["a", "b"] }, { key: "empty", ids: ["zz"] }], at, card)).toEqual([
      { key: "g", x: expect.closeTo(0.55), y: expect.closeTo(-0.3), width: expect.closeTo(2.1), height: expect.closeTo(1.8) },
    ]);
  });
});

describe("cardPosition", () => {
  const layout = { positions: new Map([["a", { x: 1, y: 2 }]]), boxes: [] };

  it("uses where the viewer dragged the card", () => {
    expect(cardPosition("a", layout, new Map([["a", { x: 5, y: 6 }]]))).toEqual({ x: 5, y: 6 });
  });

  it("else the card's place in its cluster", () => {
    expect(cardPosition("a", layout, new Map())).toEqual({ x: 1, y: 2 });
  });

  it("is undefined for a document with no card", () => {
    expect(cardPosition("z", layout, new Map())).toBeUndefined();
  });
});

describe("groupFrame", () => {
  const dots = [{ key: "g", x: 0, y: 0, width: 2, height: 2 }];
  const cards = [{ key: "g", x: 10, y: 4, width: 6, height: 3 }];

  it("frames the card cluster while cards show", () => {
    expect(groupFrame("g", dots, cards)).toEqual(cards[0]);
  });

  it("frames the dots otherwise", () => {
    expect(groupFrame("g", dots, null)).toEqual(dots[0]);
  });

  it("is undefined for an unknown group", () => {
    expect(groupFrame("x", dots, cards)).toBeUndefined();
  });
});
