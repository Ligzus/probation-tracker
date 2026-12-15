import { it, expect } from "vitest";
import {
  blank,
  summary,
  dayWord,
  timeline,
  safeUrl,
  report,
  type Plan,
} from "../src/model";
const base = { rev: 1, at: 0, by: "x", created: 0, author: "x" };
const plan: Plan = {
  period: { ...base, start: "2026-12-09", end: "2027-02-09" },
  tasks: {
    a: { ...base, ...blank },
    b: { ...base, ...blank, status: "done" },
    c: { ...base, ...blank, status: "review" },
    d: { ...base, ...blank, status: "doing" },
    e: { ...base, ...blank, status: "done", archived: true },
  },
  details: {
    a: {
      checks: {
        x: { ...base, text: "x", done: true, position: 0, deleted: false },
      },
    },
  },
};
it("separates approved and operational progress", () =>
  expect(summary(plan)).toMatchObject({
    progress: 25,
    approved: 1,
    total: 4,
    review: 1,
    active: 1,
    sub: 1,
    completed: 1,
  }));
it("handles an empty plan", () =>
  expect(summary({ period: plan.period }).progress).toBe(0));
it("uses calendar days", () => {
  expect(timeline(plan.period, new Date(2026, 11, 15))).toMatchObject({
    left: 56,
    progress: 10,
  });
  expect(timeline(plan.period, new Date(2027, 5, 1)).progress).toBe(100);
  expect([1, 2, 5, 11, 21].map(dayWord)).toEqual([
    "день",
    "дня",
    "дней",
    "дней",
    "день",
  ]);
});
it("restricts external links", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:,foo",
    "//example.org",
    "https://test@example.org",
  ])
    expect(safeUrl(url)).toBe("");
  expect(safeUrl("https://example.org")).toBe("https://example.org/");
});
it("exports checklist", () =>
  expect(report(plan, { employee: "A", manager: "B" })).toContain("[x] x"));
