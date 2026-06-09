import { describe, expect, it } from "vitest";
import { cn, matchesQuery, normalize, tauriError } from "./utils";

describe("normalize", () => {
  it("lowercases ASCII", () => {
    expect(normalize("Hello WORLD")).toBe("hello world");
  });
  it("strips diacritics", () => {
    expect(normalize("café")).toBe("cafe");
  });
  it("handles empty string", () => {
    expect(normalize("")).toBe("");
  });
  it("returns already-normalized string unchanged", () => {
    expect(normalize("hello")).toBe("hello");
  });
  it("strips multiple diacritic types in one pass", () => {
    expect(normalize("naïve résumé")).toBe("naive resume");
  });
});

describe("matchesQuery", () => {
  it("returns true for empty query", () => {
    expect(matchesQuery("anything", "")).toBe(true);
  });
  it("returns true for whitespace-only query", () => {
    expect(matchesQuery("anything", "   ")).toBe(true);
  });
  it("matches single token case-insensitively", () => {
    expect(matchesQuery("Hello World", "hello")).toBe(true);
    expect(matchesQuery("Hello World", "WORLD")).toBe(true);
  });
  it("returns false when token is not present", () => {
    expect(matchesQuery("Hello World", "goodbye")).toBe(false);
  });
  it("requires all tokens to match (AND logic)", () => {
    expect(matchesQuery("Hello World", "hello world")).toBe(true);
    expect(matchesQuery("Hello World", "hello goodbye")).toBe(false);
  });
  it("matches accent-insensitively", () => {
    expect(matchesQuery("café au lait", "cafe")).toBe(true);
  });
  it("matches partial tokens", () => {
    expect(matchesQuery("Hello World", "ell")).toBe(true);
  });
});

describe("tauriError", () => {
  it("returns the string directly when error is a string", () => {
    expect(tauriError("invoke failed", "fallback")).toBe("invoke failed");
  });
  it("returns fallback for Error objects", () => {
    expect(tauriError(new Error("boom"), "fallback")).toBe("fallback");
  });
  it("returns fallback for null", () => {
    expect(tauriError(null, "fallback")).toBe("fallback");
  });
  it("returns fallback for undefined", () => {
    expect(tauriError(undefined, "fallback")).toBe("fallback");
  });
  it("returns fallback for plain objects", () => {
    expect(tauriError({ message: "boom" }, "fallback")).toBe("fallback");
  });
});

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("a", "b")).toBe("a b");
  });
  it("skips falsy conditional classes", () => {
    expect(cn("a", false && "b", "c")).toBe("a c");
  });
  it("resolves Tailwind conflicts (last value wins)", () => {
    expect(cn("text-sm", "text-lg")).toBe("text-lg");
  });
  it("handles undefined gracefully", () => {
    expect(cn("a", undefined, "b")).toBe("a b");
  });
});
