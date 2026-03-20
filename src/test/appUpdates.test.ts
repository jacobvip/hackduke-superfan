import { describe, it, expect } from "vitest";
import { appUpdates } from "@/lib/appUpdates";

describe("appUpdates data", () => {
  it("has at least one entry", () => {
    expect(appUpdates.length).toBeGreaterThan(0);
  });

  it("entries are in descending date order", () => {
    for (let i = 1; i < appUpdates.length; i++) {
      expect(appUpdates[i].date <= appUpdates[i - 1].date).toBe(true);
    }
  });

  it("every entry has a date, title, and at least one change", () => {
    for (const entry of appUpdates) {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.changes.length).toBeGreaterThan(0);
      for (const change of entry.changes) {
        expect(change.length).toBeGreaterThan(0);
      }
    }
  });

  it("no duplicate date+title combinations", () => {
    const keys = appUpdates.map((u) => `${u.date}|${u.title}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
