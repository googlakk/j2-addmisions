import { describe, expect, it } from "vitest";
import { leadSchema } from "@/lib/leads";

const base = { kind: "student", name: "Айбек", phone: "", email: "", organisation: "", message: "" };
const issues = (v: object) => {
  const r = leadSchema.safeParse({ ...base, ...v });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
};

describe("site request form", () => {
  it("needs a name and a phone or an email", () => {
    expect(issues({ name: "" })).toMatchObject({ name: "errName", phone: "errContact" });
    expect(issues({ phone: "+996 700 123 456" })).toEqual({});
    expect(issues({ email: "a@b.kg" })).toEqual({});
  });
  it("checks the email and phone format", () => {
    expect(issues({ email: "not-an-email" })).toMatchObject({ email: "errEmail" });
    expect(issues({ phone: "abc" })).toMatchObject({ phone: "errContact" });
  });
  it("asks partners for the institution name", () => {
    expect(issues({ kind: "partner", email: "office@uni.de" })).toEqual({ organisation: "errOrg" });
    expect(issues({ kind: "partner", email: "office@uni.de", organisation: "University" })).toEqual({});
  });
});
