import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const securityRouter = Router();

securityRouter.use(requireAuth);

const createIncidentSchema = z.object({
  buildingId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
});

// Any authenticated user (staff or tenant) can report a security incident.
securityRouter.post("/incidents", async (req, res) => {
  const parsed = createIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const incident = await prisma.securityIncident.create({
    data: { ...parsed.data, reportedById: req.user!.sub },
  });
  res.status(201).json(incident);
});

// Viewing and managing the incident log is staff/admin only.
securityRouter.get("/incidents", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const { status, buildingId } = req.query;
  const incidents = await prisma.securityIncident.findMany({
    where: {
      status: typeof status === "string" ? (status as any) : undefined,
      buildingId: typeof buildingId === "string" ? buildingId : undefined,
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(incidents);
});

const updateIncidentSchema = z.object({
  status: z.enum(["OPEN", "INVESTIGATING", "RESOLVED"]).optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
});

securityRouter.patch("/incidents/:id", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = updateIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const incident = await prisma.securityIncident.update({
    where: { id: req.params.id },
    data: parsed.data,
  });
  res.json(incident);
});
