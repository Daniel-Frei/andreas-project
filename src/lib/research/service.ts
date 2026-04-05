import {
  LeadStage as PrismaLeadStage,
  Prisma,
  ResearchRunStatus,
} from "@prisma/client";
import type {
  ConstructionManagementStatus,
  DashboardPayload,
  LeadFilters,
  LeadRecord,
  LeadStage,
} from "@/lib/contracts";
import { prisma } from "@/lib/prisma";
import {
  ACTIVE_RUN_TTL_MS,
  CACHE_TTL_MS,
  LOOKBACK_DAYS,
  MAX_PROJECTS,
  RESEARCH_MODEL,
  RESEARCH_PROMPT_VERSION,
  RESEARCH_SCOPE,
} from "@/lib/research/config";
import { getRefreshDecision } from "@/lib/research/cache-policy";
import { hasOpenAiKey, runStructuredWebSearch } from "@/lib/research/openai";
import {
  computeLeadScore,
  isConstructionManagementRole,
  normalizeDedupeKey,
  normalizeLeadStage,
  normalizeRole,
} from "@/lib/research/normalize";
import { buildDiscoveryPrompt, buildEnrichmentPrompt } from "@/lib/research/prompts";
import {
  discoveryResponseSchema,
  enrichmentResponseSchema,
  type DiscoveryResponse,
  type EnrichmentResponse,
} from "@/lib/research/schemas";
import {
  canonicalizeUrl,
  extractDomain,
  joinPipe,
  normalizeWhitespace,
  parseLooseDate,
  splitPipe,
} from "@/lib/utils";

type LeadWithRelations = Prisma.LeadGetPayload<{
  include: {
    citations: true;
    stakeholders: {
      include: {
        stakeholderCitations: true;
      };
    };
  };
}>;

type DiscoveryCandidate = {
  dedupeKey: string;
  title: string;
  municipality: string;
  canton: string;
  address: string | null;
  stage: LeadStage;
  summary: string;
  discoveredAt: Date | null;
  sourceUrls: string[];
};

type PreparedCitation = {
  url: string;
  canonicalUrl: string;
  title: string;
  domain: string;
  publishedAt: Date | null;
  supportedFields: string[];
};

type PreparedStakeholder = {
  kind: "company" | "person";
  name: string;
  organization: string | null;
  normalizedRole: string;
  originalRole: string;
  isConstructionManagement: boolean;
  confidence: number;
  citationCanonicalUrls: string[];
};

type PreparedLead = {
  dedupeKey: string;
  title: string;
  municipality: string;
  canton: string;
  address: string | null;
  stage: LeadStage;
  summary: string;
  leadScore: number;
  constructionManagementStatus: ConstructionManagementStatus;
  discoveredAt: Date | null;
  citations: PreparedCitation[];
  stakeholders: PreparedStakeholder[];
};

const leadInclude = {
  citations: {
    orderBy: [{ publishedAt: "desc" }, { accessedAt: "desc" }],
  },
  stakeholders: {
    include: {
      stakeholderCitations: true,
    },
    orderBy: [{ isConstructionManagement: "desc" }, { confidence: "desc" }, { name: "asc" }],
  },
} satisfies Prisma.LeadInclude;

function toPrismaStage(stage: LeadStage): PrismaLeadStage {
  const map: Record<LeadStage, PrismaLeadStage> = {
    planning: PrismaLeadStage.PLANNING,
    permit: PrismaLeadStage.PERMIT,
    tender: PrismaLeadStage.TENDER,
    announced: PrismaLeadStage.ANNOUNCED,
    active: PrismaLeadStage.ACTIVE,
    other: PrismaLeadStage.OTHER,
  };

  return map[stage];
}

function fromPrismaStage(stage: PrismaLeadStage): LeadStage {
  const map: Record<PrismaLeadStage, LeadStage> = {
    PLANNING: "planning",
    PERMIT: "permit",
    TENDER: "tender",
    ANNOUNCED: "announced",
    ACTIVE: "active",
    OTHER: "other",
  };

  return map[stage];
}

function isCacheStale(lastSuccessfulRunAt: Date | null) {
  if (!lastSuccessfulRunAt) {
    return true;
  }

  return Date.now() - lastSuccessfulRunAt.getTime() >= CACHE_TTL_MS;
}

function mapLeadRecord(lead: LeadWithRelations): LeadRecord {
  return {
    id: lead.id,
    title: lead.title,
    municipality: lead.municipality,
    canton: lead.canton,
    address: lead.address,
    stage: fromPrismaStage(lead.stage),
    summary: lead.summary,
    leadScore: lead.leadScore,
    firstSeenAt: lead.firstSeenAt.toISOString(),
    lastRefreshedAt: lead.lastRefreshedAt.toISOString(),
    discoveredAt: lead.discoveredAt?.toISOString() ?? null,
    primarySourceCount: lead.primarySourceCount,
    constructionManagementStatus:
      lead.constructionManagementStatus === "identified" ? "identified" : "unknown",
    citations: lead.citations.map((citation) => ({
      id: citation.id,
      url: citation.url,
      domain: citation.domain,
      title: citation.title,
      accessedAt: citation.accessedAt.toISOString(),
      publishedAt: citation.publishedAt?.toISOString() ?? null,
      supportedFields: splitPipe(citation.supportedFields),
    })),
    stakeholders: lead.stakeholders.map((stakeholder) => ({
      id: stakeholder.id,
      kind: stakeholder.kind === "person" ? "person" : "company",
      name: stakeholder.name,
      organization: stakeholder.organization,
      normalizedRole: stakeholder.normalizedRole,
      originalRole: stakeholder.originalRole,
      isConstructionManagement: stakeholder.isConstructionManagement,
      confidence: stakeholder.confidence,
      citationIds: stakeholder.stakeholderCitations.map((entry) => entry.citationId),
    })),
  };
}

function applyLeadFilters(leads: LeadRecord[], filters: LeadFilters) {
  return leads.filter((lead) => {
    if (filters.municipality && filters.municipality !== lead.municipality) {
      return false;
    }

    if (filters.stage && filters.stage !== "all" && filters.stage !== lead.stage) {
      return false;
    }

    if (filters.constructionManagementKnown && lead.constructionManagementStatus !== "identified") {
      return false;
    }

    if (filters.recencyDays) {
      const reference = lead.discoveredAt ? new Date(lead.discoveredAt) : new Date(lead.firstSeenAt);
      const ageMs = Date.now() - reference.getTime();
      const limitMs = filters.recencyDays * 24 * 60 * 60 * 1000;
      if (ageMs > limitMs) {
        return false;
      }
    }

    if (filters.q) {
      const query = filters.q.toLowerCase();
      const haystack = [
        lead.title,
        lead.summary,
        lead.municipality,
        lead.address ?? "",
        ...lead.stakeholders.map((stakeholder) =>
          [stakeholder.name, stakeholder.organization ?? "", stakeholder.normalizedRole].join(" "),
        ),
      ]
        .join(" ")
        .toLowerCase();

      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

function countStages(leads: LeadRecord[]) {
  return leads.reduce<DashboardPayload["stageCounts"]>(
    (accumulator, lead) => {
      accumulator[lead.stage] += 1;
      return accumulator;
    },
    {
      planning: 0,
      permit: 0,
      tender: 0,
      announced: 0,
      active: 0,
      other: 0,
    },
  );
}

function normalizeDiscoveryCandidates(
  discovery: DiscoveryResponse,
  sourceUrls: Set<string>,
) {
  const candidates = new Map<string, DiscoveryCandidate>();

  for (const project of discovery.projects) {
    const projectSourceUrls = Array.from(
      new Set(
        project.sourceUrls
          .map((sourceUrl) => canonicalizeUrl(sourceUrl))
          .filter((sourceUrl) => sourceUrls.has(sourceUrl)),
      ),
    );

    if (projectSourceUrls.length === 0) {
      continue;
    }

    const stage = normalizeLeadStage(project.stage);
    if (!["planning", "permit", "tender", "announced", "active"].includes(stage)) {
      continue;
    }

    const dedupeKey = normalizeDedupeKey(project.title, project.municipality);
    if (candidates.has(dedupeKey)) {
      continue;
    }

    candidates.set(dedupeKey, {
      dedupeKey,
      title: normalizeWhitespace(project.title),
      municipality: normalizeWhitespace(project.municipality),
      canton: normalizeWhitespace(project.canton || "Zurich"),
      address: project.address ? normalizeWhitespace(project.address) : null,
      stage,
      summary: normalizeWhitespace(project.summary),
      discoveredAt: parseLooseDate(project.publishedAt),
      sourceUrls: projectSourceUrls,
    });
  }

  return Array.from(candidates.values()).slice(0, MAX_PROJECTS);
}

function prepareLead(
  candidate: DiscoveryCandidate,
  enrichment: EnrichmentResponse,
  sourceUrls: Set<string>,
) {
  const citationMap = new Map<string, PreparedCitation>();

  for (const citation of enrichment.citations) {
    const canonicalUrl = canonicalizeUrl(citation.url);

    if (!sourceUrls.has(canonicalUrl)) {
      continue;
    }

    citationMap.set(canonicalUrl, {
      url: citation.url,
      canonicalUrl,
      title: normalizeWhitespace(citation.title),
      domain: extractDomain(citation.url),
      publishedAt: parseLooseDate(citation.publishedAt),
      supportedFields: Array.from(new Set(citation.supportedFields.map(normalizeWhitespace))),
    });
  }

  const stakeholders = enrichment.stakeholders
    .map<PreparedStakeholder | null>((stakeholder) => {
      const citationCanonicalUrls = Array.from(
        new Set(
          stakeholder.sourceUrls
            .map((sourceUrl) => canonicalizeUrl(sourceUrl))
            .filter((sourceUrl) => citationMap.has(sourceUrl)),
        ),
      );

      if (citationCanonicalUrls.length === 0) {
        return null;
      }

      const normalizedRole = normalizeRole(stakeholder.role);

      return {
        kind: stakeholder.kind,
        name: normalizeWhitespace(stakeholder.name),
        organization: stakeholder.organization ? normalizeWhitespace(stakeholder.organization) : null,
        normalizedRole,
        originalRole: normalizeWhitespace(stakeholder.role),
        isConstructionManagement: isConstructionManagementRole(normalizedRole),
        confidence: stakeholder.confidence,
        citationCanonicalUrls,
      };
    })
    .filter((stakeholder): stakeholder is PreparedStakeholder => stakeholder !== null);

  if (citationMap.size === 0) {
    return null;
  }

  const citations = Array.from(citationMap.values());
  const discoveredAt =
    citations
      .map((citation) => citation.publishedAt)
      .filter((value): value is Date => Boolean(value))
      .sort((left, right) => right.getTime() - left.getTime())[0] ?? candidate.discoveredAt;
  const constructionManagementStatus: ConstructionManagementStatus = stakeholders.some(
    (stakeholder) => stakeholder.isConstructionManagement,
  )
    ? "identified"
    : "unknown";
  const stage = normalizeLeadStage(enrichment.stage || candidate.stage);
  const leadScore = computeLeadScore({
    stage,
    discoveredAt,
    stakeholderRoles: stakeholders.map((stakeholder) => stakeholder.normalizedRole),
    constructionManagementStatus,
    citationCount: citations.length,
    domainCount: new Set(citations.map((citation) => citation.domain)).size,
  });

  return {
    dedupeKey: candidate.dedupeKey,
    title: normalizeWhitespace(enrichment.title || candidate.title),
    municipality: normalizeWhitespace(enrichment.municipality || candidate.municipality),
    canton: candidate.canton,
    address: enrichment.address ? normalizeWhitespace(enrichment.address) : candidate.address,
    stage,
    summary: normalizeWhitespace(enrichment.summary || candidate.summary),
    leadScore,
    constructionManagementStatus,
    discoveredAt,
    citations,
    stakeholders,
  } satisfies PreparedLead;
}

async function discoverProjects() {
  const result = await runStructuredWebSearch({
    schema: discoveryResponseSchema,
    schemaName: "zurich_construction_discovery",
    instructions: buildDiscoveryPrompt(),
    input: [
      "Finde aktuelle Bauprojekte im Kanton Zuerich.",
      `Zeitraum: letzte ${LOOKBACK_DAYS} Tage.`,
      `Maximal ${MAX_PROJECTS} Projekte.`,
      "Fokus: Planung, Baugesuch, Ausschreibung, frische Ankuendigung.",
    ].join(" "),
    searchContextSize: "high",
  });

  return normalizeDiscoveryCandidates(result.parsed, result.sourceUrls);
}

async function enrichProject(candidate: DiscoveryCandidate) {
  const result = await runStructuredWebSearch({
    schema: enrichmentResponseSchema,
    schemaName: "zurich_construction_enrichment",
    instructions: buildEnrichmentPrompt(candidate),
    input: [
      `Projekt: ${candidate.title}`,
      `Gemeinde: ${candidate.municipality}`,
      `Aktueller Hinweis: ${candidate.summary}`,
      `Primarquellen aus Discovery: ${candidate.sourceUrls.join(", ")}`,
    ].join(" "),
    searchContextSize: "medium",
  });

  return prepareLead(candidate, result.parsed, result.sourceUrls);
}

async function persistLead(runId: string, preparedLead: PreparedLead) {
  return prisma.$transaction(async (transaction) => {
    const existingLead = await transaction.lead.findUnique({
      where: {
        dedupeKey: preparedLead.dedupeKey,
      },
      select: {
        id: true,
      },
    });

    const lead = await transaction.lead.upsert({
      where: {
        dedupeKey: preparedLead.dedupeKey,
      },
      create: {
        dedupeKey: preparedLead.dedupeKey,
        title: preparedLead.title,
        municipality: preparedLead.municipality,
        canton: preparedLead.canton,
        address: preparedLead.address,
        stage: toPrismaStage(preparedLead.stage),
        summary: preparedLead.summary,
        leadScore: preparedLead.leadScore,
        primarySourceCount: preparedLead.citations.length,
        constructionManagementStatus: preparedLead.constructionManagementStatus,
        discoveredAt: preparedLead.discoveredAt,
        lastRefreshedAt: new Date(),
      },
      update: {
        title: preparedLead.title,
        municipality: preparedLead.municipality,
        canton: preparedLead.canton,
        address: preparedLead.address,
        stage: toPrismaStage(preparedLead.stage),
        summary: preparedLead.summary,
        leadScore: preparedLead.leadScore,
        primarySourceCount: preparedLead.citations.length,
        constructionManagementStatus: preparedLead.constructionManagementStatus,
        discoveredAt: preparedLead.discoveredAt,
        lastRefreshedAt: new Date(),
      },
    });

    if (existingLead) {
      const stakeholderIds = (
        await transaction.stakeholder.findMany({
          where: {
            leadId: lead.id,
          },
          select: {
            id: true,
          },
        })
      ).map((stakeholder) => stakeholder.id);

      if (stakeholderIds.length > 0) {
        await transaction.stakeholderCitation.deleteMany({
          where: {
            stakeholderId: {
              in: stakeholderIds,
            },
          },
        });
      }

      await transaction.stakeholder.deleteMany({
        where: {
          leadId: lead.id,
        },
      });

      await transaction.citation.deleteMany({
        where: {
          leadId: lead.id,
        },
      });

      await transaction.researchRunLead.deleteMany({
        where: {
          leadId: lead.id,
        },
      });
    }

    const citationIdByCanonicalUrl = new Map<string, string>();

    for (const citation of preparedLead.citations) {
      const createdCitation = await transaction.citation.create({
        data: {
          leadId: lead.id,
          url: citation.url,
          canonicalUrl: citation.canonicalUrl,
          domain: citation.domain,
          title: citation.title,
          accessedAt: new Date(),
          publishedAt: citation.publishedAt,
          supportedFields: joinPipe(citation.supportedFields),
        },
      });

      citationIdByCanonicalUrl.set(citation.canonicalUrl, createdCitation.id);
    }

    for (const stakeholder of preparedLead.stakeholders) {
      const createdStakeholder = await transaction.stakeholder.create({
        data: {
          leadId: lead.id,
          kind: stakeholder.kind,
          name: stakeholder.name,
          organization: stakeholder.organization,
          normalizedRole: stakeholder.normalizedRole,
          originalRole: stakeholder.originalRole,
          isConstructionManagement: stakeholder.isConstructionManagement,
          confidence: stakeholder.confidence,
        },
      });

      const stakeholderCitationRows = stakeholder.citationCanonicalUrls
        .map((canonicalUrl) => citationIdByCanonicalUrl.get(canonicalUrl))
        .filter((citationId): citationId is string => Boolean(citationId))
        .map((citationId) => ({
          stakeholderId: createdStakeholder.id,
          citationId,
        }));

      if (stakeholderCitationRows.length > 0) {
        await transaction.stakeholderCitation.createMany({
          data: stakeholderCitationRows,
        });
      }
    }

    await transaction.researchRunLead.create({
      data: {
        runId,
        leadId: lead.id,
      },
    });

    return lead.id;
  });
}

export async function ensureLeadCache(options: { force?: boolean } = {}) {
  const [latestSuccess, latestRunning, leadCount] = await Promise.all([
    prisma.researchRun.findFirst({
      where: {
        status: ResearchRunStatus.SUCCESS,
      },
      orderBy: {
        completedAt: "desc",
      },
    }),
    prisma.researchRun.findFirst({
      where: {
        status: ResearchRunStatus.RUNNING,
      },
      orderBy: {
        startedAt: "desc",
      },
    }),
    prisma.lead.count(),
  ]);

  const decision = getRefreshDecision({
    force: options.force,
    hasOpenAiKey: hasOpenAiKey(),
    latestSuccessAt: latestSuccess?.completedAt ?? null,
    runningStartedAt: latestRunning?.startedAt ?? null,
    leadCount,
    ttlMs: CACHE_TTL_MS,
    activeRunTtlMs: ACTIVE_RUN_TTL_MS,
  });

  if (decision === "skip-missing-key") {
    return {
      status: "skipped",
      message: "OPENAI_API_KEY fehlt. Es werden nur bereits gecachte Leads angezeigt.",
    } as const;
  }

  if (decision === "wait-running") {
    return {
      status: "running",
      message: "Recherche laeuft bereits.",
      runId: latestRunning?.id ?? null,
    } as const;
  }

  if (decision === "use-fresh") {
    return {
      status: "fresh",
      message: "Cache ist aktuell.",
      runId: latestSuccess?.id ?? null,
    } as const;
  }

  const run = await prisma.researchRun.create({
    data: {
      scope: RESEARCH_SCOPE,
      promptVersion: RESEARCH_PROMPT_VERSION,
      model: RESEARCH_MODEL,
      status: ResearchRunStatus.RUNNING,
    },
  });

  try {
    const candidates = await discoverProjects();
    const preparedLeads: PreparedLead[] = [];

    for (const candidate of candidates) {
      const preparedLead = await enrichProject(candidate);
      if (preparedLead) {
        preparedLeads.push(preparedLead);
      }
    }

    for (const preparedLead of preparedLeads) {
      await persistLead(run.id, preparedLead);
    }

    await prisma.researchRun.update({
      where: {
        id: run.id,
      },
      data: {
        status: ResearchRunStatus.SUCCESS,
        completedAt: new Date(),
      },
    });

    return {
      status: "refreshed",
      message: "Recherche abgeschlossen.",
      runId: run.id,
      leadCount: preparedLeads.length,
    } as const;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unbekannter Fehler";

    await prisma.researchRun.update({
      where: {
        id: run.id,
      },
      data: {
        status: ResearchRunStatus.FAILED,
        errorMessage,
        completedAt: new Date(),
      },
    });

    console.error(error);

    return {
      status: "failed",
      message: errorMessage,
      runId: run.id,
    } as const;
  }
}

export async function getLeadRecordById(id: string) {
  const lead = await prisma.lead.findUnique({
    where: {
      id,
    },
    include: leadInclude,
  });

  return lead ? mapLeadRecord(lead) : null;
}

export async function getDashboardPayload(filters: LeadFilters = {}): Promise<DashboardPayload> {
  const [leads, latestSuccess, latestRunning] = await Promise.all([
    prisma.lead.findMany({
      include: leadInclude,
      orderBy: [{ leadScore: "desc" }, { lastRefreshedAt: "desc" }],
    }),
    prisma.researchRun.findFirst({
      where: {
        status: ResearchRunStatus.SUCCESS,
      },
      orderBy: {
        completedAt: "desc",
      },
    }),
    prisma.researchRun.findFirst({
      where: {
        status: ResearchRunStatus.RUNNING,
      },
      orderBy: {
        startedAt: "desc",
      },
    }),
  ]);

  const serializedLeads = leads.map(mapLeadRecord);
  const filteredLeads = applyLeadFilters(serializedLeads, filters);

  return {
    leads: filteredLeads,
    availableMunicipalities: Array.from(
      new Set(serializedLeads.map((lead) => lead.municipality)),
    ).sort((left, right) => left.localeCompare(right)),
    stageCounts: countStages(filteredLeads),
    lastSuccessfulRunAt: latestSuccess?.completedAt?.toISOString() ?? null,
    stale: isCacheStale(latestSuccess?.completedAt ?? null),
    hasOpenAiKey: hasOpenAiKey(),
    activeRun: Boolean(
      latestRunning &&
        Date.now() - latestRunning.startedAt.getTime() < ACTIVE_RUN_TTL_MS,
    ),
  };
}
