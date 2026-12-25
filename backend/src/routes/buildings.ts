import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const buildingsRouter = Router();

buildingsRouter.use(requireAuth);

buildingsRouter.get("/", async (_req, res) => {
  const buildings = await prisma.building.findMany({ orderBy: { createdAt: "desc" } });
  res.json(buildings);
});

const createBuildingSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
});

buildingsRouter.post("/", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = createBuildingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const building = await prisma.building.create({ data: parsed.data });
  res.status(201).json(building);
});

buildingsRouter.get("/:id", async (req, res) => {
  const building = await prisma.building.findUnique({ where: { id: req.params.id } });
  if (!building) {
    return res.status(404).json({ error: "Building not found" });
  }
  res.json(building);
});

const createUnitSchema = z.object({
  label: z.string().min(1),
  floor: z.number().int().optional(),
});

buildingsRouter.post("/:id/units", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = createUnitSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const building = await prisma.building.findUnique({ where: { id: req.params.id } });
  if (!building) {
    return res.status(404).json({ error: "Building not found" });
  }
  const unit = await prisma.unit.create({
    data: { ...parsed.data, buildingId: building.id },
  });
  res.status(201).json(unit);
});

buildingsRouter.get("/:id/units", async (req, res) => {
  const units = await prisma.unit.findMany({ where: { buildingId: req.params.id } });
  res.json(units);
});
