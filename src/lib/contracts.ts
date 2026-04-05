export const leadStageValues = [
  "planning",
  "permit",
  "tender",
  "announced",
  "active",
  "other",
] as const;

export type LeadStage = (typeof leadStageValues)[number];
export type ConstructionManagementStatus = "identified" | "unknown";

export const stageLabels: Record<LeadStage, string> = {
  planning: "Planung",
  permit: "Bewilligung",
  tender: "Ausschreibung",
  announced: "Neu angekuendigt",
  active: "Im Bau",
  other: "Sonstiges",
};

export interface SourceCitation {
  id: string;
  url: string;
  domain: string;
  title: string;
  accessedAt: string;
  publishedAt: string | null;
  supportedFields: string[];
}

export interface Stakeholder {
  id: string;
  kind: "company" | "person";
  name: string;
  organization: string | null;
  normalizedRole: string;
  originalRole: string | null;
  isConstructionManagement: boolean;
  confidence: number;
  citationIds: string[];
}

export interface LeadRecord {
  id: string;
  title: string;
  municipality: string;
  canton: string;
  address: string | null;
  stage: LeadStage;
  summary: string;
  leadScore: number;
  firstSeenAt: string;
  lastRefreshedAt: string;
  discoveredAt: string | null;
  primarySourceCount: number;
  constructionManagementStatus: ConstructionManagementStatus;
  stakeholders: Stakeholder[];
  citations: SourceCitation[];
}

export interface DashboardPayload {
  leads: LeadRecord[];
  availableMunicipalities: string[];
  stageCounts: Record<LeadStage, number>;
  lastSuccessfulRunAt: string | null;
  stale: boolean;
  hasOpenAiKey: boolean;
  activeRun: boolean;
}

export interface LeadFilters {
  municipality?: string;
  stage?: LeadStage | "all";
  q?: string;
  constructionManagementKnown?: boolean;
  recencyDays?: number | null;
}
