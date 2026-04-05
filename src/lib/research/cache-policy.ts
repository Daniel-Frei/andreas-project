export type RefreshDecision = "skip-missing-key" | "use-fresh" | "wait-running" | "refresh";

export function getRefreshDecision(input: {
  force?: boolean;
  hasOpenAiKey: boolean;
  latestSuccessAt: Date | null;
  runningStartedAt: Date | null;
  leadCount: number;
  ttlMs: number;
  activeRunTtlMs: number;
  now?: Date;
}): RefreshDecision {
  const now = input.now ?? new Date();

  if (!input.hasOpenAiKey) {
    return "skip-missing-key";
  }

  if (!input.force && input.runningStartedAt) {
    const runningAge = now.getTime() - input.runningStartedAt.getTime();
    if (runningAge < input.activeRunTtlMs) {
      return "wait-running";
    }
  }

  if (!input.force && input.latestSuccessAt && input.leadCount > 0) {
    const age = now.getTime() - input.latestSuccessAt.getTime();
    if (age < input.ttlMs) {
      return "use-fresh";
    }
  }

  return "refresh";
}
