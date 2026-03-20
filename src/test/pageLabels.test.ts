import { describe, it, expect } from "vitest";
import { getPageLabel } from "@/lib/pageLabels";

describe("getPageLabel", () => {
  it("returns correct labels for known routes", () => {
    expect(getPageLabel("/")).toBe("Dashboard");
    expect(getPageLabel("/characters")).toBe("Characters");
    expect(getPageLabel("/characters/new")).toBe("New Character");
    expect(getPageLabel("/create")).toBe("Create Video");
    expect(getPageLabel("/test-suite")).toBe("Test Suite");
    expect(getPageLabel("/feedback")).toBe("Feedback");
    expect(getPageLabel("/app-updates")).toBe("App Updates");
  });

  it("returns correct labels for parameterized routes", () => {
    expect(getPageLabel("/characters/abc-123")).toBe("Character Detail");
    expect(getPageLabel("/jobs/xyz-456")).toBe("Job Detail");
  });

  it("returns pathname for unknown routes", () => {
    expect(getPageLabel("/unknown-page")).toBe("/unknown-page");
  });
});
