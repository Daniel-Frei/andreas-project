import { getRefreshDecision } from "@/lib/research/cache-policy";

describe("cache policy", () => {
  const now = new Date("2026-04-05T12:00:00.000Z");

  it("uses fresh cache when within ttl", () => {
    expect(
      getRefreshDecision({
        hasOpenAiKey: true,
        latestSuccessAt: new Date("2026-04-05T03:00:00.000Z"),
        runningStartedAt: null,
        leadCount: 5,
        ttlMs: 24 * 60 * 60 * 1000,
        activeRunTtlMs: 15 * 60 * 1000,
        now,
      }),
    ).toBe("use-fresh");
  });

  it("waits for a running refresh", () => {
    expect(
      getRefreshDecision({
        hasOpenAiKey: true,
        latestSuccessAt: null,
        runningStartedAt: new Date("2026-04-05T11:55:00.000Z"),
        leadCount: 0,
        ttlMs: 24 * 60 * 60 * 1000,
        activeRunTtlMs: 15 * 60 * 1000,
        now,
      }),
    ).toBe("wait-running");
  });

  it("skips when api key is missing", () => {
    expect(
      getRefreshDecision({
        hasOpenAiKey: false,
        latestSuccessAt: null,
        runningStartedAt: null,
        leadCount: 0,
        ttlMs: 24 * 60 * 60 * 1000,
        activeRunTtlMs: 15 * 60 * 1000,
        now,
      }),
    ).toBe("skip-missing-key");
  });
});
