import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app";
import { prisma } from "../lib/prisma";

// Runs against a real Postgres (see docker-compose.yml / CI's postgres
// service). Skipped automatically if no DATABASE_URL is configured, so this
// doesn't fail local `npm test` runs that haven't set up a DB.
const describeIfDb = process.env.DATABASE_URL ? describe : describe.skip;

describeIfDb("API integration", () => {
  const app = createApp();
  let staffToken: string;
  let tenantToken: string;
  let tenantId: string;
  let buildingId: string;

  beforeAll(async () => {
    const staffEmail = `staff_${Date.now()}@example.com`;
    const tenantEmail = `tenant_${Date.now()}@example.com`;

    const staffSignup = await request(app)
      .post("/auth/signup")
      .send({ email: staffEmail, password: "password123", name: "Staff One", role: "STAFF" });
    staffToken = staffSignup.body.token;

    const tenantSignup = await request(app)
      .post("/auth/signup")
      .send({ email: tenantEmail, password: "password123", name: "Tenant One", role: "TENANT" });
    tenantToken = tenantSignup.body.token;
    tenantId = tenantSignup.body.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("health check responds ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("lets staff create a building and a tenant report a ticket against it", async () => {
    const buildingRes = await request(app)
      .post("/buildings")
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ name: "Test Tower", address: "1 Test St" });
    expect(buildingRes.status).toBe(201);
    buildingId = buildingRes.body.id;

    const ticketRes = await request(app)
      .post("/maintenance-tickets")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({ buildingId, title: "Leaky faucet", description: "Kitchen sink" });
    expect(ticketRes.status).toBe(201);
    expect(ticketRes.body.status).toBe("OPEN");

    const tenantView = await request(app)
      .get("/maintenance-tickets")
      .set("Authorization", `Bearer ${tenantToken}`);
    expect(tenantView.body).toHaveLength(1);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/buildings");
    expect(res.status).toBe(401);
  });

  it("blocks tenants from creating buildings", async () => {
    const res = await request(app)
      .post("/buildings")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({ name: "Nope Tower", address: "1 Nope St" });
    expect(res.status).toBe(403);
  });

  it("runs an invoice through to paid via the mock payment provider", async () => {
    const invoiceRes = await request(app)
      .post("/billing/invoices")
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ tenantId, amountCents: 10000, dueDate: "2027-01-01" });
    expect(invoiceRes.status).toBe(201);
    expect(invoiceRes.body.status).toBe("DRAFT");

    const paymentRes = await request(app)
      .post(`/billing/invoices/${invoiceRes.body.id}/payments`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ amountCents: 10000, method: "card" });
    expect(paymentRes.status).toBe(201);

    const invoiceAfter = await request(app)
      .get(`/billing/invoices/${invoiceRes.body.id}`)
      .set("Authorization", `Bearer ${tenantToken}`);
    expect(invoiceAfter.body.status).toBe("PAID");
  });
});
