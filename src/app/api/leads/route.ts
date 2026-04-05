import { NextRequest, NextResponse } from "next/server";
import { leadStageValues, type LeadFilters } from "@/lib/contracts";
import { ensureLeadCache, getDashboardPayload } from "@/lib/research/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  if (params.get("refreshIfStale") === "1") {
    await ensureLeadCache();
  }

  const filters: LeadFilters = {
    municipality: params.get("municipality") || undefined,
    q: params.get("q") || undefined,
    constructionManagementKnown: ["1", "true"].includes(
      (params.get("constructionManagementKnown") || "").toLowerCase(),
    ),
    recencyDays: params.get("recencyDays")
      ? Number(params.get("recencyDays"))
      : undefined,
  };

  const stage = params.get("stage");
  if (stage && leadStageValues.includes(stage as (typeof leadStageValues)[number])) {
    filters.stage = stage as (typeof leadStageValues)[number];
  }

  const payload = await getDashboardPayload(filters);
  return NextResponse.json(payload);
}
