import { prisma } from "../lib/prisma";

const BACKFILL_DAYS = 10;
const SAMPLE_INTERVAL_HOURS = 4;
const SAMPLES_PER_POINT = (BACKFILL_DAYS * 24) / SAMPLE_INTERVAL_HOURS; // 60

/**
 * Seeds ~10 days of plausible trend history for every analog (non-boolean)
 * point, so the dashboard's trend charts have something to show on first
 * load instead of a flat line starting "now". Runs once: skipped if the
 * fleet already has a non-trivial amount of history (e.g. from a previous
 * boot, or from live polling having been running a while).
 */
export async function backfillPointHistory() {
  const existingCount = await prisma.pointHistory.count({ take: 1000 });
  if (existingCount >= 1000) return;

  const points = await prisma.point.findMany({
    where: { unit: { not: "bool" } },
    select: { id: true, minValue: true, maxValue: true, presentValue: true },
  });

  const now = Date.now();
  const intervalMs = SAMPLE_INTERVAL_HOURS * 60 * 60 * 1000;

  for (let batchStart = 0; batchStart < points.length; batchStart += 40) {
    const batch = points.slice(batchStart, batchStart + 40);
    const rows: { pointId: string; value: number; recordedAt: Date }[] = [];

    for (const point of batch) {
      const min = point.minValue ?? 0;
      const max = point.maxValue ?? 100;
      const mid = point.presentValue ?? (min + max) / 2;
      const amplitude = (max - min) * 0.08;
      let value = mid;

      for (let i = SAMPLES_PER_POINT; i >= 0; i--) {
        const recordedAt = new Date(now - i * intervalMs);
        // gentle day/night cycle plus a slow random walk, clamped to range
        const hourOfDay = recordedAt.getHours();
        const cycle = Math.sin((hourOfDay / 24) * Math.PI * 2) * amplitude * 0.5;
        const drift = (Math.random() - 0.5) * amplitude * 0.4;
        value = Math.min(max, Math.max(min, value + drift));
        rows.push({ pointId: point.id, value: Number((value + cycle).toFixed(2)), recordedAt });
      }
    }

    if (rows.length > 0) {
      await prisma.pointHistory.createMany({ data: rows });
    }
  }
}
