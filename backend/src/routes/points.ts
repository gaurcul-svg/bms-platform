import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import type { BacnetGateway } from "../bacnet/gateway";

export function createPointsRouter(gateway: BacnetGateway) {
  const router = Router();
  router.use(requireAuth);

  router.get("/floors", async (req, res) => {
    const { buildingId } = req.query;
    const floors = await prisma.floor.findMany({
      where: { buildingId: typeof buildingId === "string" ? buildingId : undefined },
      include: { tenants: { orderBy: { name: "asc" } } },
      orderBy: { sortOrder: "asc" },
    });
    res.json(floors);
  });

  router.get("/devices", async (req, res) => {
    const { buildingId, floorId, tenantId } = req.query;
    const devices = await prisma.device.findMany({
      where: {
        buildingId: typeof buildingId === "string" ? buildingId : undefined,
        floorId: typeof floorId === "string" ? floorId : undefined,
        points: typeof tenantId === "string" ? { some: { zone: { tenantId } } } : undefined,
      },
      include: {
        floor: true,
        points: {
          orderBy: { name: "asc" },
          where: typeof tenantId === "string" ? { OR: [{ zone: { tenantId } }, { zoneId: null }] } : undefined,
          include: { zone: { include: { tenant: true } } },
        },
      },
      orderBy: { name: "asc" },
    });
    res.json(devices);
  });

  router.get("/points/:id/history", async (req, res) => {
    const take = Math.min(Number(req.query.take) || 300, 500);
    const history = await prisma.pointHistory.findMany({
      where: { pointId: req.params.id },
      orderBy: { recordedAt: "desc" },
      take,
    });
    res.json(history.reverse());
  });

  router.get("/points/history/bulk", async (req, res) => {
    const idsParam = req.query.ids;
    const ids = typeof idsParam === "string" ? idsParam.split(",").filter(Boolean) : [];
    const take = Math.min(Number(req.query.take) || 60, 120);
    if (ids.length === 0 || ids.length > 100) {
      return res.status(400).json({ error: "Provide 1-100 point ids via ?ids=a,b,c" });
    }
    const result: Record<string, { value: number; recordedAt: string }[]> = {};
    await Promise.all(
      ids.map(async (pointId) => {
        const rows = await prisma.pointHistory.findMany({
          where: { pointId },
          orderBy: { recordedAt: "desc" },
          take,
          select: { value: true, recordedAt: true },
        });
        result[pointId] = rows.reverse().map((r) => ({ value: r.value, recordedAt: r.recordedAt.toISOString() }));
      }),
    );
    res.json(result);
  });

  router.get("/alarms", async (req, res) => {
    const { buildingId, activeOnly } = req.query;
    const alarms = await prisma.alarm.findMany({
      where: {
        active: activeOnly === "false" ? undefined : true,
        point: buildingId ? { device: { buildingId: String(buildingId) } } : undefined,
      },
      include: {
        point: { include: { device: { include: { floor: true } }, zone: { include: { tenant: true } } } },
        acknowledgedBy: { select: { name: true } },
      },
      orderBy: [{ acknowledged: "asc" }, { raisedAt: "desc" }],
    });
    res.json(alarms);
  });

  router.post("/alarms/:id/acknowledge", requireRole("ADMIN", "STAFF"), async (req, res) => {
    const alarm = await prisma.alarm.update({
      where: { id: req.params.id },
      data: { acknowledged: true, acknowledgedById: req.user!.sub, acknowledgedAt: new Date() },
    });
    res.json(alarm);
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
