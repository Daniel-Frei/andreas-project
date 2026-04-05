import { NextResponse } from "next/server";
import { getLeadRecordById } from "@/lib/research/service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: {
    params: Promise<{
      id: string;
    }>;
  },
) {
  const { id } = await context.params;
  const lead = await getLeadRecordById(id);

  if (!lead) {
    return NextResponse.json(
      {
        message: "Lead nicht gefunden.",
      },
      {
        status: 404,
      },
    );
  }

  return NextResponse.json(lead);
}
