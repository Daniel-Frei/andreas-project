import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardShell } from "@/components/dashboard-shell";
import type { DashboardPayload } from "@/lib/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

const payload: DashboardPayload = {
  leads: [
    {
      id: "lead-1",
      title: "Wohnueberbauung Seeblick",
      municipality: "Winterthur",
      canton: "Zurich",
      address: "Musterstrasse 1",
      stage: "permit",
      summary: "Baugesuch fuer eine neue Wohnueberbauung mit Gewerbeanteil.",
      leadScore: 82,
      firstSeenAt: "2026-04-01T10:00:00.000Z",
      lastRefreshedAt: "2026-04-05T10:00:00.000Z",
      discoveredAt: "2026-04-02T10:00:00.000Z",
      primarySourceCount: 3,
      constructionManagementStatus: "identified",
      stakeholders: [
        {
          id: "stake-1",
          kind: "company",
          name: "Bauleitung AG",
          organization: null,
          normalizedRole: "Bauleitung",
          originalRole: "Bauleitung",
          isConstructionManagement: true,
          confidence: 0.9,
          citationIds: ["citation-1"],
        },
      ],
      citations: [
        {
          id: "citation-1",
          url: "https://example.com/lead-1",
          domain: "example.com",
          title: "Amtliche Publikation",
          accessedAt: "2026-04-05T10:00:00.000Z",
          publishedAt: "2026-04-02T10:00:00.000Z",
          supportedFields: ["summary", "stakeholder:Bauleitung"],
        },
      ],
    },
    {
      id: "lead-2",
      title: "Werkhof Nord",
      municipality: "Uster",
      canton: "Zurich",
      address: null,
      stage: "planning",
      summary: "Fruehphase fuer einen neuen Werkhof.",
      leadScore: 65,
      firstSeenAt: "2026-03-20T10:00:00.000Z",
      lastRefreshedAt: "2026-04-05T10:00:00.000Z",
      discoveredAt: "2026-03-20T10:00:00.000Z",
      primarySourceCount: 2,
      constructionManagementStatus: "unknown",
      stakeholders: [],
      citations: [],
    },
  ],
  availableMunicipalities: ["Uster", "Winterthur"],
  stageCounts: {
    planning: 1,
    permit: 1,
    tender: 0,
    announced: 0,
    active: 0,
    other: 0,
  },
  lastSuccessfulRunAt: "2026-04-05T10:00:00.000Z",
  stale: false,
  hasOpenAiKey: true,
  activeRun: false,
};

describe("DashboardShell", () => {
  it("filters leads by text", async () => {
    const user = userEvent.setup();
    render(<DashboardShell initialData={payload} />);

    await user.type(screen.getByPlaceholderText(/Projekt, Firma, Person/i), "Werkhof");

    expect(screen.getAllByText("Werkhof Nord").length).toBeGreaterThan(0);
    expect(screen.queryByText("Wohnueberbauung Seeblick")).not.toBeInTheDocument();
  });

  it("renders source links in detail panel", () => {
    render(<DashboardShell initialData={payload} />);

    expect(screen.getByRole("link", { name: /Amtliche Publikation/i })).toHaveAttribute(
      "href",
      "https://example.com/lead-1",
    );
  });
});
