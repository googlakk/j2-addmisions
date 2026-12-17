import { z } from "zod";
import { normalizeKgPhone } from "./phone";
import { REGIONS, SOURCES } from "./regions";

export function ageOn(birth: Date, on: Date) {
  let age = on.getUTCFullYear() - birth.getUTCFullYear();
  const m = on.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

export const profileSchema = z
  .object({
    fullName: z.string().trim().min(5, "required").max(120),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "required"),
    email: z.union([z.literal(""), z.email()]).optional(),
    grade: z.enum(["9", "11"], { message: "required" }),
    school: z.string().trim().min(2, "required").max(160),
    region: z.enum(REGIONS.map((r) => r.id) as [string, ...string[]], { message: "required" }),
    district: z.string().trim().min(2, "required").max(80),
    testLang: z.enum(["ky", "ru"], { message: "required" }),
    parentPhone: z.string().transform((v, ctx) => {
      const p = normalizeKgPhone(v);
      if (!p) ctx.addIssue({ code: "custom", message: "phone" });
      return p ?? "";
    }),
    source: z.enum(SOURCES, { message: "required" }),
    consent: z.literal("on", { message: "consent" }),
    parentConsent: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const birth = new Date(`${v.birthDate}T00:00:00Z`);
    const age = ageOn(birth, new Date());
    if (!(age >= 12 && age <= 30)) ctx.addIssue({ code: "custom", path: ["birthDate"], message: "age" });
    else if (age < 18 && v.parentConsent !== "on")
      ctx.addIssue({ code: "custom", path: ["parentConsent"], message: "parentConsent" });
  });

export type ProfileInput = z.input<typeof profileSchema>;
