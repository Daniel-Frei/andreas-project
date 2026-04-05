import {
  computeLeadScore,
  isConstructionManagementRole,
  normalizeDedupeKey,
  normalizeLeadStage,
  normalizeRole,
} from "@/lib/research/normalize";

describe("normalize helpers", () => {
  it("normalizes Bauleitungs-Synonyme", () => {
    expect(normalizeRole("Construction management")).toBe("Bauleitung");
    expect(normalizeRole("Projektsteuerung extern")).toBe("Projektsteuerung");
    expect(isConstructionManagementRole("Baumanagement")).toBe(true);
  });

  it("normalizes project stages", () => {
    expect(normalizeLeadStage("Baugesuch publiziert")).toBe("permit");
    expect(normalizeLeadStage("Ausschreibung HLKS")).toBe("tender");
    expect(normalizeLeadStage("Vorprojekt")).toBe("planning");
  });

  it("creates stable dedupe keys", () => {
    expect(normalizeDedupeKey("Wohnueberbauung Seeblick", "Winterthur")).toBe(
      "winterthur-wohnueberbauung-seeblick",
    );
  });

  it("scores stronger leads higher", () => {
    const strongScore = computeLeadScore({
      stage: "permit",
      discoveredAt: new Date(),
      stakeholderRoles: ["Bauleitung", "Architektur", "Bauherrschaft"],
      constructionManagementStatus: "identified",
      citationCount: 4,
      domainCount: 3,
    });
    const weakScore = computeLeadScore({
      stage: "active",
      discoveredAt: new Date("2025-01-01"),
      stakeholderRoles: ["Fachplanung"],
      constructionManagementStatus: "unknown",
      citationCount: 1,
      domainCount: 1,
    });

    expect(strongScore).toBeGreaterThan(weakScore);
  });
});
