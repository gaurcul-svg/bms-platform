import "dotenv/config";
import { createServer } from "http";
import { createApp } from "./app";
import { BacnetGateway } from "./bacnet/gateway";
import { startSimulatedFleet } from "./bacnet/simFleet";
import { seedDemoFleet } from "./bacnet/seedDemoFleet";
import { backfillPointHistory } from "./bacnet/backfillHistory";
import { createRealtimeServer } from "./realtime/socket";

// A transient DB hiccup (e.g. a momentary pool timeout) throwing inside an
// async route handler becomes an unhandled rejection in Express 4, which by
// default takes the whole process down. Log and keep running instead —
// the request that triggered it still fails, but one bad request shouldn't
// restart the server and drop every other in-flight connection.
process.on("unhandledRejection", (err) => {
  console.error("[unhandled-rejection]", err);
});

async function main() {
  const simulateHardware = process.env.BACNET_SIMULATE !== "false";
  if (simulateHardware) {
    // Stands in for the building's real DDC panels until they're commissioned.
    startSimulatedFleet();
    await seedDemoFleet();
    await backfillPointHistory();
  }

  const gateway = new BacnetGateway();
  const app = createApp(gateway);
  const httpServer = createServer(app);
  const realtime = createRealtimeServer(httpServer);

  gateway.on({
    onPointUpdate: (event) => realtime.emitPointUpdate(event),
    onAlarm: (event) => realtime.emitAlarm(event),
  });
  gateway.startPolling(Number(process.env.BACNET_POLL_INTERVAL_MS) || 3000);

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, () => {
    console.log(`BMS backend listening on port ${port}`);
  });
}

main().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
