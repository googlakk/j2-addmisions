import { z } from "zod";

/** Shared by the site form (client) and the server action. Error values are keys of the site dictionary. */
export const leadSchema = z
  .object({
    kind: z.enum(["student", "partner"]),
    name: z.string().trim().min(2, "errName").max(120, "errName"),
    phone: z
      .string()
      .trim()
      .max(40)
      .refine((v) => v === "" || /^[+\d][\d\s()-]{6,}$/.test(v), "errContact"),
    email: z
      .string()
      .trim()
      .max(160)
      .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "errEmail"),
    organisation: z.string().trim().max(200),
    message: z.string().trim().max(2000),
  })
  .superRefine((v, ctx) => {
    if (!v.phone && !v.email) ctx.addIssue({ code: "custom", path: ["phone"], message: "errContact" });
    if (v.kind === "partner" && v.organisation.length < 2) ctx.addIssue({ code: "custom", path: ["organisation"], message: "errOrg" });
  });

export type LeadInput = z.infer<typeof leadSchema>;
