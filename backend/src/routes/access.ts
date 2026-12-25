import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const accessRouter = Router();

accessRouter.use(requireAuth);

const logEventSchema = z.object({
  buildingId: z.string().min(1),
  userId: z.string().min(1).optional(),
  doorOrGate: z.string().min(1),
  result: z.enum(["GRANTED", "DENIED"]),
});

// Called by access-control devices/integrations, so staff/admin only.
accessRouter.post("/events", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const parsed = logEventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const event = await prisma.accessEvent.create({ data: parsed.data });
  res.status(201).json(event);
});

accessRouter.get("/events", requireRole("ADMIN", "STAFF"), async (req, res) => {
  const { buildingId, userId } = req.query;
  const events = await prisma.accessEvent.findMany({
    where: {
      buildingId: typeof buildingId === "string" ? buildingId : undefined,
      userId: typeof userId === "string" ? userId : undefined,
    },
    orderBy: { occurredAt: "desc" },
    take: 200,
  });
  res.json(events);
});

// A tenant can see their own access history only.
accessRouter.get("/events/me", async (req, res) => {
  const events = await prisma.accessEvent.findMany({
    where: { userId: req.user!.sub },
    orderBy: { occurredAt: "desc" },
    take: 200,
  });
  res.json(events);
});
