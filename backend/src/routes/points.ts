import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import type { BacnetGateway } from "../bacnet/gateway";

export function createPointsRouter(gateway: BacnetGateway) {
  const router = Router();
  router.use(requireAuth);

  router.get("/devices", async (req, res) => {
    const { buildingId } = req.query;
    const devices = await prisma.device.findMany({
      where: { buildingId: typeof buildingId === "string" ? buildingId : undefined },
      include: { points: { orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    });
    res.json(devices);
  });

  router.get("/points/:id/history", async (req, res) => {
    const history = await prisma.pointHistory.findMany({
      where: { pointId: req.params.id },
      orderBy: { recordedAt: "desc" },
      take: 200,
    });
    res.json(history);
  });

  router.get("/alarms", async (req, res) => {
    const { buildingId, activeOnly } = req.query;
    const alarms = await prisma.alarm.findMany({
      where: {
        active: activeOnly === "false" ? undefined : true,
        point: buildingId ? { device: { buildingId: String(buildingId) } } : undefined,
      },
      include: { point: { include: { device: true } } },
      orderBy: { raisedAt: "desc" },
    });
    res.json(alarms);
  });

  const commandSchema = z.object({ value: z.number() });

  router.post("/points/:id/command", requireRole("ADMIN", "STAFF"), async (req, res) => {
    const parsed = commandSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    try {
      const result = await gateway.writePoint(req.params.id, parsed.data.value, req.user!.sub);
      if (result.status === "REJECTED") {
        return res.status(422).json(result);
      }
      res.json(result);
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  router.get("/points/:id/commands", async (req, res) => {
    const commands = await prisma.controlCommand.findMany({
      where: { pointId: req.params.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { issuedBy: { select: { name: true, email: true } } },
    });
    res.json(commands);
  });

  return router;
}
