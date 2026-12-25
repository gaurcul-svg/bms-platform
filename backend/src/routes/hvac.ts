import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const hvacRouter = Router();

hvacRouter.use(requireAuth);

const createZoneSchema = z.object({
  buildingId: z.string().min(1),
  name: z.string().min(1),
  setpointC: z.number().optional(),
});

hvacRouter.post("/zones", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = createZoneSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const zone = await prisma.hvacZone.create({ data: parsed.data });
  res.status(201).json(zone);
});

hvacRouter.get("/zones", async (req, res) => {
  const { buildingId } = req.query;
  const zones = await prisma.hvacZone.findMany({
    where: { buildingId: typeof buildingId === "string" ? buildingId : undefined },
  });
  res.json(zones);
});

const updateZoneSchema = z.object({
  mode: z.enum(["OFF", "HEAT", "COOL", "AUTO"]).optional(),
  setpointC: z.number().optional(),
  currentTempC: z.number().optional(),
});

// Setpoint/mode changes: staff/admin only. currentTempC is also set here so a
// telemetry integration can report readings before a dedicated ingestion path exists.
hvacRouter.patch("/zones/:id", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = updateZoneSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const zone = await prisma.hvacZone.update({
    where: { id: req.params.id },
    data: parsed.data,
  });
  res.json(zone);
});
