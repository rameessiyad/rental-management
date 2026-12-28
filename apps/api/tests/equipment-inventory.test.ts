import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { Client } from "./helpers/client";
import { prismaCli, startPostgres } from "./helpers/postgres";

const PASSWORD = "Correct-horse-42";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let server: Server;
let base: string;

before(async () => {
  postgres = await startPostgres();
  prismaCli(postgres.url, ["migrate", "deploy"]);
  Object.assign(process.env, {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: postgres.url,
    DIRECT_URL: postgres.url,
    JWT_ACCESS_SECRET: "test-only-secret-that-is-long-enough-0123456789",
    CORS_ORIGINS: "http://localhost:3000",
  });
  const { createApp } = await import("../src/app");
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  server?.closeAllConnections();
  server?.close();
  await (await import("../src/lib/prisma")).db().$disconnect();
  await postgres?.stop();
});

const patch = (client: Client, path: string, body?: unknown) => client.request("PATCH", path, body);

async function signUp(email: string) {
  const client = new Client(base);
  const reply = await client.post("/auth/register", {
    fullName: "Owner Person",
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    workspace: { name: email, country: "IN", currency: "INR", businessTypes: ["construction"] },
  });
  assert.equal(reply.status, 201, JSON.stringify(reply.body));
  return client;
}

async function created(client: Client, path: string, body: unknown) {
  const reply = await client.post(path, body);
  assert.equal(reply.status, 201, JSON.stringify(reply.body));
  return reply.body.data;
}

describe("equipment and inventory", () => {
  let owner: Client;
  let other: Client;
  let branchId: string;
  let categoryId: string;
  let cableId: string;
  let cameraId: string;

  before(async () => {
    owner = await signUp("owner@example.com");
    other = await signUp("other@example.com");
    branchId = (await owner.get("/branches")).body.data[0].id;
    categoryId = (await created(owner, "/equipment-categories", { name: "Audio", code: "aud" })).id;
  });

  it("refuses circular categories", async () => {
    const child = await created(owner, "/equipment-categories", {
      name: "Cables",
      code: "cab",
      parentId: categoryId,
    });
    const loop = await patch(owner, `/equipment-categories/${categoryId}`, { parentId: child.id });
    assert.equal(loop.status, 409);
    assert.equal(
      (await owner.request("DELETE", `/equipment-categories/${categoryId}`)).status,
      409,
    );
  });

  it("tracks bulk stock by branch, records movements and never goes negative", async () => {
    const cable = await created(owner, "/equipment", {
      name: "Speaker cable",
      code: "cbl",
      categoryId,
      trackingType: "BULK",
      unitOfMeasure: "piece",
      minStockLevel: "5",
      rentalRate: "12.50",
      initialStock: [{ branchId, quantity: 10 }],
    });
    cableId = cable.id;
    assert.deepEqual([cable.total, cable.available, cable.rentalRate], [10, 10, "12.5"]);

    const adjust = (type: string, quantity: number) =>
      owner.post("/inventory/adjustments", {
        equipmentId: cableId,
        branchId,
        type,
        quantity,
        reason: "Count",
      });
    assert.equal((await adjust("STOCK_OUT", 11)).status, 409);
    assert.equal((await adjust("CORRECTION", "" as never)).status, 400);
    // Two requests for the same stock: only one may win.
    const race = await Promise.all([adjust("STOCK_OUT", 8), adjust("STOCK_OUT", 8)]);
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);

    const after = (await owner.get(`/equipment/${cableId}`)).body.data;
    assert.deepEqual([after.total, after.lowStock], [2, true]);
    const movements = (await owner.get(`/inventory/movements?equipmentId=${cableId}`)).body.data;
    assert.deepEqual(
      movements.map((m: any) => [m.type, m.quantity, m.balanceAfter]),
      [
        ["STOCK_OUT", -8, 2],
        ["INITIAL", 10, 10],
      ],
    );

    // Maintenance holds stock, which then cannot be removed.
    const record = await created(owner, "/maintenance", {
      equipmentId: cableId,
      branchId,
      quantity: 2,
      type: "REPAIR",
      reportedDate: "2026-01-01",
      description: "Frayed ends",
    });
    assert.equal((await owner.get(`/equipment/${cableId}`)).body.data.available, 0);
    assert.equal((await adjust("STOCK_OUT", 1)).status, 409);
    assert.equal((await adjust("CORRECTION", 1)).status, 409);
    const done = await patch(owner, `/maintenance/${record.id}/status`, { status: "COMPLETED" });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal((await owner.get(`/equipment/${cableId}`)).body.data.available, 2);
    const again = await patch(owner, `/maintenance/${record.id}/status`, { status: "COMPLETED" });
    assert.equal(again.status, 409);
  });

  it("tracks serialized units through maintenance", async () => {
    const unit = { assetNumber: "cam-001", branchId };
    const camera = await created(owner, "/equipment", {
      name: "Camera",
      code: "cam",
      categoryId,
      trackingType: "SERIALIZED",
      unitOfMeasure: "unit",
      units: [unit, { assetNumber: "cam-002", branchId }],
    });
    cameraId = camera.id;
    assert.equal(camera.available, 2);
    assert.equal((await owner.post(`/equipment/${cameraId}/units`, unit)).status, 409);

    const [first] = (await owner.get(`/equipment/${cameraId}/units`)).body.data;
    const status = `/equipment-units/${first.id}/status`;
    assert.equal((await patch(owner, status, { status: "RENTED" })).status, 409);

    const body = {
      equipmentId: cameraId,
      unitId: first.id,
      type: "SERVICE",
      reportedDate: "2026-01-01",
      description: "Sensor clean",
    };
    const record = await created(owner, "/maintenance", body);
    assert.equal((await owner.post("/maintenance", body)).status, 409);
    assert.equal((await owner.get(`/equipment/${cameraId}`)).body.data.available, 1);
    assert.equal((await patch(owner, status, { status: "AVAILABLE" })).status, 409);
    await patch(owner, `/maintenance/${record.id}/status`, { status: "CANCELLED" });
    assert.equal((await owner.get(`/equipment/${cameraId}`)).body.data.available, 2);

    const overview = (await owner.get("/inventory/overview")).body.data.summary;
    assert.deepEqual([overview.types, overview.total, overview.available], [2, 4, 4]);
  });

  it("keeps each company's inventory to itself", async () => {
    assert.deepEqual((await other.get("/equipment")).body.data, []);
    assert.equal((await other.get(`/equipment/${cableId}`)).status, 404);
    assert.equal((await other.get(`/equipment/${cameraId}/units`)).status, 404);
    const adjust = await other.post("/inventory/adjustments", {
      equipmentId: cableId,
      branchId,
      type: "STOCK_IN",
      quantity: 1,
      reason: "Intrusion",
    });
    assert.equal(adjust.status, 404);

    // A foreign branch or category cannot be attached to one's own equipment.
    const theirs = (await created(other, "/equipment-categories", { name: "Audio", code: "aud" }))
      .id;
    const bulk = { name: "Chair", code: "chr", trackingType: "BULK", unitOfMeasure: "piece" };
    assert.equal((await other.post("/equipment", { ...bulk, categoryId })).status, 409);
    const foreignBranch = await other.post("/equipment", {
      ...bulk,
      categoryId: theirs,
      initialStock: [{ branchId, quantity: 1 }],
    });
    assert.equal(foreignBranch.status, 400);
  });
});
