import { canonicalizeUrl } from "@/lib/utils";

function evidenceBackedStakeholders(input: {
  citations: Array<{ url: string }>;
  stakeholders: Array<{ name: string; sourceUrls: string[] }>;
}) {
  const allowed = new Set(input.citations.map((citation) => canonicalizeUrl(citation.url)));

  return input.stakeholders.filter((stakeholder) =>
    stakeholder.sourceUrls.some((sourceUrl) => allowed.has(canonicalizeUrl(sourceUrl))),
  );
}

describe("evidence filter", () => {
  it("drops stakeholders without supporting citation urls", () => {
    const stakeholders = evidenceBackedStakeholders({
      citations: [{ url: "https://example.com/project" }],
      stakeholders: [
        {
          name: "Bauleitung AG",
          sourceUrls: ["https://example.com/project"],
        },
        {
          name: "Erfunden GmbH",
          sourceUrls: ["https://othersite.example/project"],
        },
      ],
    });

    expect(stakeholders).toHaveLength(1);
    expect(stakeholders[0]?.name).toBe("Bauleitung AG");
  });
});
