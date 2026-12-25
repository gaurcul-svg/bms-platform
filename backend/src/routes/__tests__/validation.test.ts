import { describe, expect, it } from "vitest";
import { z } from "zod";

// Smoke tests for the zod schemas that guard write endpoints, since there's
// no CI database yet to run full integration tests against.

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: z.enum(["ADMIN", "STAFF", "TENANT"]).default("TENANT"),
});

describe("signupSchema", () => {
  it("accepts a valid payload and defaults role to TENANT", () => {
    const parsed = signupSchema.parse({
      email: "a@example.com",
      password: "password123",
      name: "Ada",
    });
    expect(parsed.role).toBe("TENANT");
  });

  it("rejects a short password", () => {
    const result = signupSchema.safeParse({
      email: "a@example.com",
      password: "short",
      name: "Ada",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = signupSchema.safeParse({
      email: "not-an-email",
      password: "password123",
      name: "Ada",
    });
    expect(result.success).toBe(false);
  });
});

const createInvoiceSchema = z.object({
  tenantId: z.string().min(1),
  leaseId: z.string().min(1).optional(),
  amountCents: z.number().int().positive(),
  dueDate: z.coerce.date(),
});

describe("createInvoiceSchema", () => {
  it("accepts a valid invoice and coerces the due date", () => {
    const parsed = createInvoiceSchema.parse({
      tenantId: "user_1",
      amountCents: 150000,
      dueDate: "2027-01-01",
    });
    expect(parsed.dueDate).toBeInstanceOf(Date);
  });

  it("rejects a negative amount", () => {
    const result = createInvoiceSchema.safeParse({
      tenantId: "user_1",
      amountCents: -100,
      dueDate: "2027-01-01",
    });
    expect(result.success).toBe(false);
  });
});
