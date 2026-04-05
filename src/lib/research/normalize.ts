import type { ConstructionManagementStatus, LeadStage } from "@/lib/contracts";
import { slugifyKey } from "@/lib/utils";

const roleMatchers: Array<[RegExp, string]> = [
  [/(bauleitung|construction management|site management)/i, "Bauleitung"],
  [/(baumanagement|construction manager)/i, "Baumanagement"],
  [/(projektsteuerung|projektmanagement|owner'?s rep)/i, "Projektsteuerung"],
  [/(architekt|architektur|architect)/i, "Architektur"],
  [/(bauherr|investor|developer|entwickler)/i, "Bauherrschaft"],
  [/(totalunternehmer|(^| )tu($| ))/i, "Totalunternehmer"],
  [/(generalunternehmer|(^| )gu($| )|(^| )gc($| )|general contractor)/i, "Generalunternehmer"],
  [/(fachplan|engineering|ingenieur|hlks|elektroplanung|bauphysik)/i, "Fachplanung"],
];

export function normalizeRole(input: string) {
  const trimmed = input.trim();

  for (const [matcher, label] of roleMatchers) {
    if (matcher.test(trimmed)) {
      return label;
    }
  }

  if (!trimmed) {
    return "Unbekannt";
  }

  return trimmed[0].toUpperCase() + trimmed.slice(1);
}

export function isConstructionManagementRole(role: string) {
  const normalized = normalizeRole(role);
  return ["Bauleitung", "Baumanagement", "Projektsteuerung"].includes(normalized);
}

export function normalizeLeadStage(stage: string): LeadStage {
  const normalized = stage.trim().toLowerCase();

  if (/(planung|vorprojekt|projektierung)/.test(normalized)) {
    return "planning";
  }
  if (/(bewilligung|baugesuch|genehmigung|permit)/.test(normalized)) {
    return "permit";
  }
  if (/(ausschreibung|submission|tender|vergabe)/.test(normalized)) {
    return "tender";
  }
  if (/(ankuend|announc|neu|publiziert)/.test(normalized)) {
    return "announced";
  }
  if (/(bau|realisierung|construction|ausfuehrung)/.test(normalized)) {
    return "active";
  }

  return "other";
}

export function normalizeDedupeKey(title: string, municipality: string) {
  return slugifyKey(`${municipality} ${title}`);
}

export function computeLeadScore(input: {
  stage: LeadStage;
  discoveredAt: Date | null;
  stakeholderRoles: string[];
  constructionManagementStatus: ConstructionManagementStatus;
  citationCount: number;
  domainCount: number;
}) {
  const stageScore: Record<LeadStage, number> = {
    planning: 28,
    permit: 26,
    tender: 24,
    announced: 20,
    active: 12,
    other: 8,
  };

  const now = Date.now();
  const discoveredAgeDays = input.discoveredAt
    ? Math.max(0, Math.round((now - input.discoveredAt.getTime()) / (1000 * 60 * 60 * 24)))
    : 90;
  const recencyScore = Math.max(0, 20 - Math.floor(discoveredAgeDays / 9));
  const roleSet = new Set(input.stakeholderRoles);
  const stakeholderScore =
    (input.constructionManagementStatus === "identified" ? 18 : 0) +
    (roleSet.has("Architektur") ? 10 : 0) +
    (roleSet.has("Bauherrschaft") ? 8 : 0) +
    (roleSet.has("Generalunternehmer") || roleSet.has("Totalunternehmer") ? 8 : 0) +
    (roleSet.has("Fachplanung") ? 4 : 0);
  const citationScore = Math.min(16, input.citationCount * 3) + Math.min(8, input.domainCount * 2);

  return Math.min(100, stageScore[input.stage] + recencyScore + stakeholderScore + citationScore);
}
