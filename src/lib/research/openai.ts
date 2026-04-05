import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ZodType } from "zod";
import { RESEARCH_MODEL, RESEARCH_USER_LOCATION } from "@/lib/research/config";
import { canonicalizeUrl } from "@/lib/utils";

export function hasOpenAiKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY fehlt.");
  }

  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
}

function extractSourceUrls(output: ReadonlyArray<unknown>) {
  const sourceUrls = new Set<string>();

  for (const item of output) {
    if (!item || typeof item !== "object" || !("type" in item) || item.type !== "web_search_call") {
      continue;
    }

    const action =
      "action" in item && item.action && typeof item.action === "object" ? item.action : null;
    const sources =
      action && "sources" in action && Array.isArray(action.sources) ? action.sources : [];

    for (const source of sources) {
      if (source && typeof source === "object" && "url" in source && typeof source.url === "string") {
        sourceUrls.add(canonicalizeUrl(source.url));
      }
    }
  }

  return sourceUrls;
}

export async function runStructuredWebSearch<TSchema extends ZodType>(args: {
  schema: TSchema;
  schemaName: string;
  instructions: string;
  input: string;
  searchContextSize?: "low" | "medium" | "high";
}) {
  const client = getClient();
  const response = await client.responses.parse({
    model: RESEARCH_MODEL,
    reasoning: {
      effort: "low",
    },
    include: ["web_search_call.action.sources"],
    tools: [
      {
        type: "web_search",
        search_context_size: args.searchContextSize ?? "medium",
        user_location: RESEARCH_USER_LOCATION,
      },
    ],
    input: [
      {
        role: "developer",
        content: args.instructions,
      },
      {
        role: "user",
        content: args.input,
      },
    ],
    text: {
      format: zodTextFormat(args.schema, args.schemaName),
    },
  });

  if (!response.output_parsed) {
    throw new Error("Keine strukturierte Antwort von OpenAI erhalten.");
  }

  return {
    parsed: response.output_parsed,
    responseId: response.id,
    sourceUrls: extractSourceUrls(response.output),
  };
}
