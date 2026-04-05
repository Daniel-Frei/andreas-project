import { NextResponse } from "next/server";
import { ensureLeadCache } from "@/lib/research/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    force?: boolean;
  };
  const result = await ensureLeadCache({
    force: body.force ?? true,
  });

  const status =
    result.status === "failed"
      ? 500
      : result.status === "skipped"
        ? 400
        : 200;

  return NextResponse.json(result, {
    status,
  });
}
