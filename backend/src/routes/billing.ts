import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { paymentProvider } from "../integrations/payments";

export const billingRouter = Router();

billingRouter.use(requireAuth);

const createInvoiceSchema = z.object({
  tenantId: z.string().min(1),
  leaseId: z.string().min(1).optional(),
  amountCents: z.number().int().positive(),
  dueDate: z.coerce.date(),
});

billingRouter.post("/invoices", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = createInvoiceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const invoice = await prisma.invoice.create({ data: parsed.data });
  res.status(201).json(invoice);
});

billingRouter.get("/invoices", async (req, res) => {
  const { status } = req.query;
  const invoices = await prisma.invoice.findMany({
    where: {
      status: typeof status === "string" ? (status as any) : undefined,
      // tenants only see their own invoices
      tenantId: req.user!.role === "TENANT" ? req.user!.sub : undefined,
    },
    orderBy: { dueDate: "desc" },
    include: { payments: true },
  });
  res.json(invoices);
});

billingRouter.get("/invoices/:id", async (req, res) => {
  const invoice = await prisma.invoice.findUnique({
    where: { id: req.params.id },
    include: { payments: true },
  });
  if (!invoice) {
    return res.status(404).json({ error: "Invoice not found" });
  }
  if (req.user!.role === "TENANT" && invoice.tenantId !== req.user!.sub) {
    return res.status(403).json({ error: "Not your invoice" });
  }
  res.json(invoice);
});

const recordPaymentSchema = z.object({
  amountCents: z.number().int().positive(),
  method: z.string().min(1),
  reference: z.string().optional(),
});

billingRouter.post("/invoices/:id/payments", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = recordPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) {
    return res.status(404).json({ error: "Invoice not found" });
  }

  const intent = await paymentProvider.createPaymentIntent(parsed.data.amountCents, "usd");
  if (intent.status !== "succeeded") {
    return res.status(402).json({ error: "Payment was not completed", intent });
  }

  const payment = await prisma.payment.create({
    data: { ...parsed.data, reference: parsed.data.reference ?? intent.id, invoiceId: invoice.id },
  });

  const paidTotal = await prisma.payment.aggregate({
    where: { invoiceId: invoice.id },
    _sum: { amountCents: true },
  });
  if ((paidTotal._sum.amountCents ?? 0) >= invoice.amountCents) {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: "PAID", paidAt: new Date() },
    });
  }

  res.status(201).json(payment);
});
