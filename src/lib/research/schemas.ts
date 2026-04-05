import { z } from "zod";

const citationFieldSchema = z.string().trim().min(1).max(120);
const optionalDateString = z.string().trim().optional().nullable();
const webUrlSchema = z
  .string()
  .trim()
  .min(8)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Expected a valid http/https URL");

export const discoveryResponseSchema = z.object({
  projects: z.array(
    z.object({
      title: z.string().trim().min(4),
      municipality: z.string().trim().min(2),
      canton: z.string().trim().min(2).default("Zurich"),
      address: z.string().trim().min(3).optional().nullable(),
      stage: z.string().trim().min(2),
      summary: z.string().trim().min(20),
      publishedAt: optionalDateString,
      sourceUrls: z.array(webUrlSchema).min(1),
      discoveryReason: z.string().trim().min(12),
    }),
  ),
});

export const enrichmentResponseSchema = z.object({
  title: z.string().trim().min(4),
  municipality: z.string().trim().min(2),
  stage: z.string().trim().min(2),
  address: z.string().trim().min(3).optional().nullable(),
  summary: z.string().trim().min(20),
  citations: z.array(
    z.object({
      url: webUrlSchema,
      title: z.string().trim().min(3),
      publishedAt: optionalDateString,
      supportedFields: z.array(citationFieldSchema).min(1),
    }),
  ),
  stakeholders: z.array(
    z.object({
      kind: z.enum(["company", "person"]),
      name: z.string().trim().min(2),
      organization: z.string().trim().min(2).optional().nullable(),
      role: z.string().trim().min(2),
      confidence: z.number().min(0).max(1),
      sourceUrls: z.array(webUrlSchema).min(1),
    }),
  ),
});

export type DiscoveryResponse = z.infer<typeof discoveryResponseSchema>;
export type EnrichmentResponse = z.infer<typeof enrichmentResponseSchema>;
