-- CreateEnum
CREATE TYPE "DeviceProtocol" AS ENUM ('BACNET_IP', 'MODBUS_TCP');

-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('ONLINE', 'OFFLINE', 'FAULT');

-- CreateEnum
CREATE TYPE "PointObjectType" AS ENUM ('ANALOG_INPUT', 'ANALOG_OUTPUT', 'ANALOG_VALUE', 'BINARY_INPUT', 'BINARY_OUTPUT', 'BINARY_VALUE');

-- CreateEnum
CREATE TYPE "PointKind" AS ENUM ('SENSOR', 'SETPOINT', 'COMMAND', 'STATUS');

-- CreateEnum
CREATE TYPE "CommandStatus" AS ENUM ('APPLIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AlarmType" AS ENUM ('HIGH_LIMIT', 'LOW_LIMIT', 'OFFLINE', 'COMM_FAILURE');

-- CreateEnum
CREATE TYPE "AlarmSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateTable
CREATE TABLE "Device" (
    "id" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "equipmentType" TEXT NOT NULL,
    "protocol" "DeviceProtocol" NOT NULL DEFAULT 'BACNET_IP',
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL DEFAULT 47808,
    "bacnetDeviceId" INTEGER NOT NULL,
    "status" "DeviceStatus" NOT NULL DEFAULT 'OFFLINE',
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Point" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "objectType" "PointObjectType" NOT NULL,
    "objectInstance" INTEGER NOT NULL,
    "kind" "PointKind" NOT NULL,
    "unit" TEXT NOT NULL,
    "writable" BOOLEAN NOT NULL DEFAULT false,
    "minValue" DOUBLE PRECISION,
    "maxValue" DOUBLE PRECISION,
    "presentValue" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Point_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PointHistory" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PointHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ControlCommand" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "requestedValue" DOUBLE PRECISION NOT NULL,
    "previousValue" DOUBLE PRECISION,
    "status" "CommandStatus" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ControlCommand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alarm" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "type" "AlarmType" NOT NULL,
    "severity" "AlarmSeverity" NOT NULL DEFAULT 'MEDIUM',
    "message" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "raisedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clearedAt" TIMESTAMP(3),

    CONSTRAINT "Alarm_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Device_bacnetDeviceId_key" ON "Device"("bacnetDeviceId");

-- CreateIndex
CREATE UNIQUE INDEX "Device_buildingId_name_key" ON "Device"("buildingId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Point_deviceId_objectType_objectInstance_key" ON "Point"("deviceId", "objectType", "objectInstance");

-- CreateIndex
CREATE INDEX "PointHistory_pointId_recordedAt_idx" ON "PointHistory"("pointId", "recordedAt");

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Point" ADD CONSTRAINT "Point_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointHistory" ADD CONSTRAINT "PointHistory_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "Point"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ControlCommand" ADD CONSTRAINT "ControlCommand_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "Point"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ControlCommand" ADD CONSTRAINT "ControlCommand_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alarm" ADD CONSTRAINT "Alarm_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "Point"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
