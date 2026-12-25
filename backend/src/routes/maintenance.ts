import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const maintenanceRouter = Router();

maintenanceRouter.use(requireAuth);

const createTicketSchema = z.object({
  buildingId: z.string().min(1),
  unitId: z.string().min(1).optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
});

maintenanceRouter.post("/", async (req, res) => {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const ticket = await prisma.maintenanceTicket.create({
    data: { ...parsed.data, reportedById: req.user!.sub },
  });
  res.status(201).json(ticket);
});

maintenanceRouter.get("/", async (req, res) => {
  const { status, buildingId } = req.query;
  const tickets = await prisma.maintenanceTicket.findMany({
    where: {
      status: typeof status === "string" ? (status as any) : undefined,
      buildingId: typeof buildingId === "string" ? buildingId : undefined,
      // tenants only see tickets they reported
      reportedById: req.user!.role === "TENANT" ? req.user!.sub : undefined,
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(tickets);
});

maintenanceRouter.get("/:id", async (req, res) => {
  const ticket = await prisma.maintenanceTicket.findUnique({ where: { id: req.params.id } });
  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found" });
  }
  if (req.user!.role === "TENANT" && ticket.reportedById !== req.user!.sub) {
    return res.status(403).json({ error: "Not your ticket" });
  }
  res.json(ticket);
});

const updateTicketSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  assignedToId: z.string().min(1).nullable().optional(),
});

maintenanceRouter.patch("/:id", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = updateTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const ticket = await prisma.maintenanceTicket.update({
    where: { id: req.params.id },
    data: parsed.data,
  });
  res.json(ticket);
});
