import "dotenv/config";
import express from "express";
import cors from "cors";
import { healthRouter } from "./routes/health";
import { authRouter } from "./routes/auth";
import { usersRouter } from "./routes/users";
import { buildingsRouter } from "./routes/buildings";
import { maintenanceRouter } from "./routes/maintenance";
import { accessRouter } from "./routes/access";
import { hvacRouter } from "./routes/hvac";

const app = express();
app.use(cors());
app.use(express.json());

app.use(healthRouter);
app.use("/auth", authRouter);
app.use("/users", usersRouter);
app.use("/buildings", buildingsRouter);
app.use("/maintenance-tickets", maintenanceRouter);
app.use("/access", accessRouter);
app.use("/hvac", hvacRouter);

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`BMS backend listening on port ${port}`);
});
