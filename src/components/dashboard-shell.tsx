"use client";

import {
  startTransition,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { format, formatDistanceToNowStrict } from "date-fns";
import { de } from "date-fns/locale";
import {
  ArrowUpRight,
  Building2,
  Factory,
  FileSearch,
  HardHat,
  MapPinned,
  RefreshCcw,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import type { DashboardPayload, LeadRecord, LeadStage, Stakeholder } from "@/lib/contracts";
import { stageLabels } from "@/lib/contracts";
import { cn } from "@/lib/utils";

function formatRelative(date: string | null) {
  if (!date) {
    return "ohne Datum";
  }

  return formatDistanceToNowStrict(new Date(date), {
    addSuffix: true,
    locale: de,
  });
}

function formatShortDate(date: string | null) {
  if (!date) {
    return "unbekannt";
  }

  return format(new Date(date), "dd.MM.yyyy");
}

function rolePreview(stakeholders: Stakeholder[]) {
  return Array.from(new Set(stakeholders.map((stakeholder) => stakeholder.normalizedRole))).slice(0, 4);
}

function splitStakeholders(stakeholders: Stakeholder[]) {
  return {
    constructionManagement: stakeholders.filter((stakeholder) => stakeholder.isConstructionManagement),
    decisionMakers: stakeholders.filter((stakeholder) =>
      ["Architektur", "Bauherrschaft", "Generalunternehmer", "Totalunternehmer"].includes(
        stakeholder.normalizedRole,
      ),
    ),
    others: stakeholders.filter(
      (stakeholder) =>
        !stakeholder.isConstructionManagement &&
        !["Architektur", "Bauherrschaft", "Generalunternehmer", "Totalunternehmer"].includes(
          stakeholder.normalizedRole,
        ),
    ),
  };
}

export function DashboardShell({ initialData }: { initialData: DashboardPayload }) {
  const router = useRouter();
  const [municipality, setMunicipality] = useState("all");
  const [stage, setStage] = useState<LeadStage | "all">("all");
  const [search, setSearch] = useState("");
  const [constructionManagementOnly, setConstructionManagementOnly] = useState(false);
  const [recencyDays, setRecencyDays] = useState("180");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(
    initialData.leads[0]?.id ?? null,
  );
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(initialData.leads[0] ?? null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search);

  const filteredLeads = initialData.leads.filter((lead) => {
    if (municipality !== "all" && lead.municipality !== municipality) {
      return false;
    }

    if (stage !== "all" && lead.stage !== stage) {
      return false;
    }

    if (constructionManagementOnly && lead.constructionManagementStatus !== "identified") {
      return false;
    }

    if (recencyDays !== "all") {
      const days = Number(recencyDays);
      const reference = lead.discoveredAt ? new Date(lead.discoveredAt) : new Date(lead.firstSeenAt);
      const ageMs = Date.now() - reference.getTime();
      if (ageMs > days * 24 * 60 * 60 * 1000) {
        return false;
      }
    }

    if (deferredSearch.trim()) {
      const haystack = [
        lead.title,
        lead.municipality,
        lead.summary,
        lead.address ?? "",
        ...lead.stakeholders.map((stakeholder) =>
          [stakeholder.name, stakeholder.organization ?? "", stakeholder.normalizedRole].join(" "),
        ),
      ]
        .join(" ")
        .toLowerCase();

      if (!haystack.includes(deferredSearch.trim().toLowerCase())) {
        return false;
      }
    }

    return true;
  });

  useEffect(() => {
    if (filteredLeads.length === 0) {
      setSelectedLeadId(null);
      setSelectedLead(null);
      return;
    }

    if (!filteredLeads.some((lead) => lead.id === selectedLeadId)) {
      setSelectedLeadId(filteredLeads[0].id);
      setSelectedLead(filteredLeads[0]);
    }
  }, [filteredLeads, selectedLeadId]);

  const loadLeadDetail = useEffectEvent(async (leadId: string) => {
    setDetailLoading(true);

    try {
      const response = await fetch(`/api/leads/${leadId}`, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Lead-Details konnten nicht geladen werden.");
      }

      const lead = (await response.json()) as LeadRecord;
      setSelectedLead(lead);
    } catch (error) {
      setRefreshMessage(error instanceof Error ? error.message : "Lead-Details konnten nicht geladen werden.");
    } finally {
      setDetailLoading(false);
    }
  });

  useEffect(() => {
    if (!selectedLeadId) {
      return;
    }

    if (selectedLead?.id === selectedLeadId) {
      return;
    }

    void loadLeadDetail(selectedLeadId);
  }, [selectedLeadId, selectedLead?.id]);

  async function handleRefresh() {
    setRefreshBusy(true);
    setRefreshMessage(null);

    try {
      const response = await fetch("/api/research/refresh", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          force: true,
        }),
      });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        throw new Error(payload.message || "Recherche fehlgeschlagen.");
      }

      setRefreshMessage(payload.message || "Recherche aktualisiert.");
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      setRefreshMessage(error instanceof Error ? error.message : "Recherche fehlgeschlagen.");
    } finally {
      setRefreshBusy(false);
    }
  }

  const selectedLeadGroups = splitStakeholders(selectedLead?.stakeholders ?? []);

  return (
    <main className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <section className="glass-panel overflow-hidden rounded-[2rem]">
        <div className="grid gap-6 px-6 py-8 lg:grid-cols-[minmax(0,1.3fr)_320px] lg:px-8">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium uppercase tracking-[0.24em] text-muted">
              <span className="rounded-full bg-accent-soft px-3 py-1 text-accent-strong">
                OpenAI Web Research
              </span>
              <span>Kanton Zuerich</span>
              <span>Fruehphasen-Leads</span>
            </div>
            <div className="space-y-3">
              <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                Bauprojekte mit belegten Ansprechpartnern fuer Architektur und Bauleitung.
              </h1>
              <p className="max-w-3xl text-base leading-7 text-muted sm:text-lg">
                Die Pipeline durchsucht das Web mit OpenAI, verdichtet aktuelle Projekte im
                Kanton Zuerich und hebt Firmen und Personen hervor, die fuer die
                Vertriebsansprache von Bau- und Handwerksleistungen relevant sind.
              </p>
            </div>
          </div>
          <div className="rounded-[1.75rem] border border-line bg-[rgba(16,32,43,0.92)] p-5 text-white shadow-[0_24px_60px_rgba(16,32,43,0.25)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-white/60">Recherche</p>
                <p className="mt-2 text-2xl font-semibold">
                  {initialData.lastSuccessfulRunAt
                    ? formatRelative(initialData.lastSuccessfulRunAt)
                    : "noch nicht gelaufen"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshBusy || !initialData.hasOpenAiKey}
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-foreground transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCcw className={cn("size-4", refreshBusy && "animate-spin")} />
                {initialData.lastSuccessfulRunAt ? "Aktualisieren" : "Recherche starten"}
              </button>
            </div>
            <div className="mt-5 space-y-3 text-sm text-white/75">
              <p>
                {!initialData.lastSuccessfulRunAt
                  ? "Es wurde noch keine Recherche ausgefuehrt. Starte sie manuell ueber den Button."
                  : initialData.activeRun
                  ? "Eine Recherche laeuft bereits."
                  : initialData.stale
                    ? "Der Cache ist aelter als 24 Stunden."
                    : "Der Cache ist innerhalb des 24h-Fensters."}
              </p>
              {!initialData.hasOpenAiKey ? (
                <p className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-white/80">
                  `OPENAI_API_KEY` fehlt. Ohne Key werden nur vorhandene lokale Daten angezeigt.
                </p>
              ) : null}
              {refreshMessage ? (
                <p className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-white/90">
                  {refreshMessage}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        <article className="glass-panel rounded-[1.5rem] p-5">
          <p className="text-sm text-muted">Gesamtleads</p>
          <p className="mt-3 text-3xl font-semibold">{initialData.leads.length}</p>
        </article>
        <article className="glass-panel rounded-[1.5rem] p-5">
          <p className="text-sm text-muted">Mit Bauleitung</p>
          <p className="mt-3 text-3xl font-semibold">
            {initialData.leads.filter((lead) => lead.constructionManagementStatus === "identified").length}
          </p>
        </article>
        <article className="glass-panel rounded-[1.5rem] p-5">
          <p className="text-sm text-muted">Gemeinden</p>
          <p className="mt-3 text-3xl font-semibold">{initialData.availableMunicipalities.length}</p>
        </article>
        <article className="glass-panel rounded-[1.5rem] p-5">
          <p className="text-sm text-muted">Top-Stage</p>
          <p className="mt-3 text-3xl font-semibold">
            {Object.entries(initialData.stageCounts).sort((left, right) => right[1] - left[1])[0]?.[0]
              ? stageLabels[
                  Object.entries(initialData.stageCounts).sort((left, right) => right[1] - left[1])[0][0] as LeadStage
                ]
              : "Keine"}
          </p>
        </article>
      </section>

      <section className="glass-panel rounded-[1.75rem] p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,0.8fr))]">
          <label className="flex items-center gap-3 rounded-[1.2rem] border border-line bg-white/70 px-4 py-3">
            <Search className="size-4 text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Projekt, Firma, Person oder Rolle suchen"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
            />
          </label>
          <select
            value={municipality}
            onChange={(event) => setMunicipality(event.target.value)}
            className="rounded-[1.2rem] border border-line bg-white/70 px-4 py-3 text-sm outline-none"
          >
            <option value="all">Alle Gemeinden</option>
            {initialData.availableMunicipalities.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
          <select
            value={stage}
            onChange={(event) => setStage(event.target.value as LeadStage | "all")}
            className="rounded-[1.2rem] border border-line bg-white/70 px-4 py-3 text-sm outline-none"
          >
            <option value="all">Alle Phasen</option>
            {Object.entries(stageLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={recencyDays}
            onChange={(event) => setRecencyDays(event.target.value)}
            className="rounded-[1.2rem] border border-line bg-white/70 px-4 py-3 text-sm outline-none"
          >
            <option value="30">30 Tage</option>
            <option value="90">90 Tage</option>
            <option value="180">180 Tage</option>
            <option value="all">Alles</option>
          </select>
        </div>
        <label className="mt-3 inline-flex items-center gap-3 rounded-full border border-line bg-white/70 px-4 py-2 text-sm">
          <input
            type="checkbox"
            checked={constructionManagementOnly}
            onChange={(event) => setConstructionManagementOnly(event.target.checked)}
            className="size-4 accent-accent"
          />
          Nur Leads mit expliziter Bauleitung/Baumanagement anzeigen
        </label>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)]">
        <div className="space-y-4">
          {filteredLeads.length === 0 ? (
            <div className="glass-panel rounded-[1.75rem] p-8 text-center text-muted">
              {initialData.lastSuccessfulRunAt
                ? "Keine Leads fuer die aktuelle Filterkombination gefunden."
                : "Noch keine Leads vorhanden. Starte die Recherche ueber den Button oben rechts."}
            </div>
          ) : null}
          {filteredLeads.map((lead) => (
            <button
              key={lead.id}
              type="button"
              onClick={() => {
                setSelectedLeadId(lead.id);
                setSelectedLead(lead);
              }}
              className={cn(
                "glass-panel w-full rounded-[1.75rem] p-5 text-left transition hover:-translate-y-0.5",
                selectedLeadId === lead.id && "ring-2 ring-accent/60",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                    <span className="stage-pill rounded-full px-3 py-1">{stageLabels[lead.stage]}</span>
                    <span className="stage-pill rounded-full px-3 py-1">
                      Score {lead.leadScore}
                    </span>
                    {lead.constructionManagementStatus === "identified" ? (
                      <span className="rounded-full bg-[rgba(28,107,82,0.12)] px-3 py-1 text-success">
                        Bauleitung vorhanden
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <h2 className="text-2xl font-semibold tracking-tight">{lead.title}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted">
                      <span className="inline-flex items-center gap-2">
                        <MapPinned className="size-4" />
                        {lead.municipality}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <FileSearch className="size-4" />
                        {formatRelative(lead.discoveredAt ?? lead.firstSeenAt)}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="size-4" />
                        {lead.primarySourceCount} Quellen
                      </span>
                    </div>
                  </div>
                </div>
                <div className="rounded-3xl border border-line bg-white/70 px-4 py-3 text-right">
                  <p className="text-xs uppercase tracking-[0.2em] text-muted">First seen</p>
                  <p className="mt-2 text-sm font-medium">{formatShortDate(lead.firstSeenAt)}</p>
                </div>
              </div>

              <p className="mt-4 line-clamp-3 text-sm leading-7 text-muted">{lead.summary}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {rolePreview(lead.stakeholders).map((role) => (
                  <span key={role} className="rounded-full border border-line bg-white/70 px-3 py-1 text-xs">
                    {role}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>

        <aside className="glass-panel rounded-[1.75rem] p-6 xl:sticky xl:top-6 xl:h-fit">
          {!selectedLead ? (
            <div className="text-sm text-muted">Waehle links ein Projekt aus.</div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="stage-pill rounded-full px-3 py-1 text-xs font-medium">
                    {stageLabels[selectedLead.stage]}
                  </span>
                  {detailLoading ? (
                    <span className="text-xs uppercase tracking-[0.2em] text-muted">laedt</span>
                  ) : null}
                </div>
                <div>
                  <h2 className="text-3xl font-semibold tracking-tight">{selectedLead.title}</h2>
                  <p className="mt-2 text-sm leading-7 text-muted">{selectedLead.summary}</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-[1.25rem] border border-line bg-white/70 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-muted">Standort</p>
                  <p className="mt-3 text-base font-medium">
                    {selectedLead.municipality}
                    {selectedLead.address ? `, ${selectedLead.address}` : ""}
                  </p>
                </div>
                <div className="rounded-[1.25rem] border border-line bg-white/70 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-muted">Zuletzt aktualisiert</p>
                  <p className="mt-3 text-base font-medium">{formatShortDate(selectedLead.lastRefreshedAt)}</p>
                </div>
              </div>

              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <HardHat className="size-4 text-accent-strong" />
                  <h3 className="text-lg font-semibold">Bauleitung und Steuerung</h3>
                </div>
                {selectedLeadGroups.constructionManagement.length === 0 ? (
                  <p className="rounded-[1.25rem] border border-dashed border-line bg-white/50 px-4 py-4 text-sm text-muted">
                    Keine explizite Bauleitungsrolle belegt.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedLeadGroups.constructionManagement.map((stakeholder) => (
                      <div
                        key={stakeholder.id}
                        className="rounded-[1.25rem] border border-line bg-white/70 px-4 py-4"
                      >
                        <p className="text-sm font-semibold">{stakeholder.name}</p>
                        <p className="mt-1 text-sm text-muted">
                          {stakeholder.normalizedRole}
                          {stakeholder.organization ? ` · ${stakeholder.organization}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-accent-strong" />
                  <h3 className="text-lg font-semibold">Schluesselakteure</h3>
                </div>
                <div className="space-y-3">
                  {selectedLeadGroups.decisionMakers.map((stakeholder) => (
                    <div
                      key={stakeholder.id}
                      className="rounded-[1.25rem] border border-line bg-white/70 px-4 py-4"
                    >
                      <p className="text-sm font-semibold">{stakeholder.name}</p>
                      <p className="mt-1 text-sm text-muted">
                        {stakeholder.normalizedRole}
                        {stakeholder.organization ? ` · ${stakeholder.organization}` : ""}
                      </p>
                    </div>
                  ))}
                  {selectedLeadGroups.decisionMakers.length === 0 ? (
                    <p className="rounded-[1.25rem] border border-dashed border-line bg-white/50 px-4 py-4 text-sm text-muted">
                      Noch keine klaren Entscheidungsrollen mit Quelle gefunden.
                    </p>
                  ) : null}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Factory className="size-4 text-accent-strong" />
                  <h3 className="text-lg font-semibold">Weitere Firmen und Personen</h3>
                </div>
                <div className="space-y-3">
                  {selectedLeadGroups.others.map((stakeholder) => (
                    <div
                      key={stakeholder.id}
                      className="rounded-[1.25rem] border border-line bg-white/70 px-4 py-4"
                    >
                      <div className="flex items-center gap-2">
                        {stakeholder.kind === "person" ? (
                          <UserRound className="size-4 text-muted" />
                        ) : (
                          <Building2 className="size-4 text-muted" />
                        )}
                        <p className="text-sm font-semibold">{stakeholder.name}</p>
                      </div>
                      <p className="mt-2 text-sm text-muted">
                        {stakeholder.normalizedRole}
                        {stakeholder.organization ? ` · ${stakeholder.organization}` : ""}
                      </p>
                    </div>
                  ))}
                  {selectedLeadGroups.others.length === 0 ? (
                    <p className="rounded-[1.25rem] border border-dashed border-line bg-white/50 px-4 py-4 text-sm text-muted">
                      Keine weiteren belegten Rollen gespeichert.
                    </p>
                  ) : null}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-accent-strong" />
                  <h3 className="text-lg font-semibold">Quellen</h3>
                </div>
                <div className="space-y-3">
                  {selectedLead.citations.map((citation) => (
                    <a
                      key={citation.id}
                      href={citation.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-[1.25rem] border border-line bg-white/70 px-4 py-4 transition hover:bg-white"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{citation.title}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-muted">
                            {citation.domain}
                          </p>
                        </div>
                        <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted" />
                      </div>
                      <p className="mt-2 text-sm text-muted">
                        Nachgewiesen fuer: {citation.supportedFields.join(", ")}
                      </p>
                    </a>
                  ))}
                </div>
              </section>
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}
