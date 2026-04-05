export const RESEARCH_MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";
export const RESEARCH_PROMPT_VERSION = "2026-04-05.v1";
export const CACHE_TTL_HOURS = Number(process.env.LEAD_CACHE_TTL_HOURS || 24);
export const LOOKBACK_DAYS = Number(process.env.LEAD_LOOKBACK_DAYS || 180);
export const MAX_PROJECTS = Number(process.env.RESEARCH_MAX_PROJECTS || 8);
export const ACTIVE_RUN_TTL_MS = 15 * 60 * 1000;
export const CACHE_TTL_MS = CACHE_TTL_HOURS * 60 * 60 * 1000;
export const RESEARCH_SCOPE = "canton-zurich-early-stage";

export const RESEARCH_USER_LOCATION = {
  type: "approximate" as const,
  country: "CH",
  city: "Zurich",
  region: "Zurich",
  timezone: "Europe/Zurich",
};
