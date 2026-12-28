import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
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

const HOUR = 60 * 60 * 1000;
const from = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const now = () => new Date().toISOString();

describe("dispatch and returns", () => {
  let owner: Client;
  let other: Client;
  let branchId: string;
  let customerId: string;
  let speakerId: string;
  let cameraId: string;
  let cameras: string[];
  let orderId: string;

  const available = async (equipmentId: string, start: number, end: number) => {
    const query = new URLSearchParams({ branchId, startAt: from(start), endAt: from(end) });
    const rows = (await owner.get(`/availability?${query}`)).body.data;
    return rows.find((row: any) => row.equipmentId === equipmentId).available;
  };
  const stock = async (id: string) => {
    const row = (await owner.get(`/equipment/${id}`)).body.data;
    return [row.total, row.available, row.rented, row.maintenance];
  };
  const order = async () => (await owner.get(`/rental-orders/${orderId}`)).body.data;
  const line = (equipmentId: string, quantity: number, unitIds?: string[]) => ({
    equipmentId,
    quantity,
    unitIds,
    condition: "Good",
    verified: true,
  });
  const dispatch = (items: object[], client = owner) =>
    client.post("/dispatches", { orderId, dispatchedAt: now(), dispatchedBy: "Ravi", items });
  const giveBack = (items: object[], client = owner) =>
    client.post("/returns", { orderId, returnedAt: now(), items });
  const newOrder = async (items: object[], startsIn = 0) => {
    const booking = await created(owner, "/bookings", {
      customerId,
      branchId,
      startAt: from(startsIn),
      endAt: from(startsIn + 48),
      items,
      intent: "CONFIRM",
    });
    return (await created(owner, "/rental-orders", { bookingId: booking.id })).id as string;
  };

  before(async () => {
    owner = await signUp("owner@example.com");
    other = await signUp("other@example.com");
    branchId = (await owner.get("/branches")).body.data[0].id;
    const categoryId = (await created(owner, "/equipment-categories", { name: "AV", code: "av" }))
      .id;
    speakerId = (
      await created(owner, "/equipment", {
        name: "Speaker",
        code: "spk",
        categoryId,
        trackingType: "BULK",
        unitOfMeasure: "piece",
        initialStock: [{ branchId, quantity: 12 }],
      })
    ).id;
    cameraId = (
      await created(owner, "/equipment", {
        name: "Camera",
        code: "cam",
        categoryId,
        trackingType: "SERIALIZED",
        unitOfMeasure: "piece",
        units: ["c-1", "c-2", "c-3"].map((assetNumber) => ({ assetNumber, branchId })),
      })
    ).id;
    cameras = (await owner.get(`/equipment/${cameraId}/units`)).body.data.map((u: any) => u.id);
    customerId = (await created(owner, "/customers", { type: "INDIVIDUAL", name: "Asha" })).id;
    orderId = await newOrder([
      { equipmentId: speakerId, quantity: 10 },
      { equipmentId: cameraId, quantity: 2 },
    ]);
  });

  it("dispatches in parts without over-dispatching or counting stock twice", async () => {
    assert.equal((await dispatch([line(speakerId, 11)])).status, 409);
    assert.equal((await dispatch([line(cameraId, 1)])).status, 409);
    const first = await dispatch([line(speakerId, 6), line(cameraId, 1, [cameras[2]!])]);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.equal(first.body.data.number, "DN-0001");
    assert.equal((await order()).status, "PARTIALLY_DISPATCHED");
    assert.deepEqual(await stock(speakerId), [12, 6, 6, 0]);
    assert.deepEqual(await stock(cameraId), [3, 2, 1, 0]);
    // The reservation is unchanged: 6 out plus 4 to go, not 16.
    assert.equal(await available(speakerId, 1, 10), 2);
    assert.equal(await available(cameraId, 1, 10), 1);
    assert.equal((await dispatch([line(speakerId, 5)])).status, 409);
    assert.equal((await dispatch([line(cameraId, 1, [cameras[2]!])])).status, 409);

    const rest = () => dispatch([line(speakerId, 4), line(cameraId, 1, [cameras[0]!])]);
    const replies = await Promise.all([rest(), rest()]);
    assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409]);
    assert.equal((await order()).status, "DISPATCHED");
    assert.equal((await owner.post(`/rental-orders/${orderId}/cancel`)).status, 409);
    assert.equal((await owner.post(`/rental-orders/${orderId}/complete`)).status, 409);
  });

  it("frees stock only after inspection, and only what is fit to use", async () => {
    const units = [cameras[2]!, cameras[0]!];
    assert.equal((await giveBack([{ equipmentId: speakerId, quantity: 11 }])).status, 409);
    const received = await giveBack([
      { equipmentId: speakerId, quantity: 10 },
      { equipmentId: cameraId, quantity: 2, unitIds: units },
    ]);
    assert.equal(received.status, 201, JSON.stringify(received.body));
    assert.equal((await order()).status, "PARTIALLY_RETURNED");
    assert.deepEqual(await stock(speakerId), [12, 2, 10, 0]);
    assert.equal(await available(speakerId, 1, 10), 2);
    assert.equal((await giveBack([{ equipmentId: speakerId, quantity: 1 }])).status, 409);

    const items = received.body.data.items;
    const id = (equipmentId: string) => items.find((i: any) => i.equipmentId === equipmentId).id;
    const inspect = () =>
      owner.post(`/returns/${received.body.data.id}/inspect`, {
        items: [
          {
            returnItemId: id(speakerId),
            results: [
              { condition: "GOOD", quantity: 7 },
              { condition: "DAMAGED", quantity: 2, repairCost: "500" },
              { condition: "MISSING", quantity: 1 },
            ],
          },
          {
            returnItemId: id(cameraId),
            results: [
              { condition: "GOOD", quantity: 1, unitId: units[0] },
              { condition: "DAMAGED", quantity: 1, unitId: units[1] },
            ],
          },
        ],
      });
    const replies = await Promise.all([inspect(), inspect()]);
    assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
    assert.deepEqual(await stock(speakerId), [12, 9, 1, 2]);
    assert.deepEqual(await stock(cameraId), [3, 2, 0, 1]);
    // 10 usable in total, 1 of them still with the customer.
    assert.equal(await available(speakerId, 1, 10), 9);
    assert.equal(await available(cameraId, 1, 10), 2);
    assert.equal((await order()).status, "PARTIALLY_RETURNED");
    assert.equal((await owner.get("/equipment-damage")).body.data.total, 2);
  });

  it("completes once missing goods are written off", async () => {
    const [record] = (await owner.get("/missing-equipment")).body.data.items;
    assert.deepEqual([record.openQuantity, record.resolution], [1, "OPEN"]);
    assert.equal((await other.post(`/missing-equipment/${record.id}/write-off`)).status, 404);
    assert.equal((await owner.post(`/missing-equipment/${record.id}/write-off`)).status, 200);
    assert.equal((await owner.post(`/missing-equipment/${record.id}/write-off`)).status, 409);
    assert.deepEqual(await stock(speakerId), [11, 9, 0, 2]);
    const done = await order();
    assert.equal(done.status, "COMPLETED");
    assert.equal((await owner.get(`/bookings/${done.booking.id}`)).body.data.status, "COMPLETED");
    assert.equal((await dispatch([line(speakerId, 1)])).status, 409);
  });

  it("keeps overdue goods claimed, produces both notes and isolates companies", async () => {
    // Booked for later, handed over early.
    orderId = await newOrder([{ equipmentId: speakerId, quantity: 4 }], 200);
    assert.equal((await dispatch([line(speakerId, 4)], other)).status, 404);
    const sent = await dispatch([line(speakerId, 4)]);
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.equal(await available(speakerId, 1, 10), 5);
    // Past its return time and still out: claimed for every later period.
    const { db } = await import("../src/lib/prisma");
    const { booking } = await order();
    await db().booking.update({
      where: { id: booking.id },
      data: { startAt: new Date(from(-48)), endAt: new Date(from(-1)) },
    });
    assert.equal(await available(speakerId, 500, 510), 5);
    assert.equal((await giveBack([{ equipmentId: speakerId, quantity: 1 }], other)).status, 404);
    const back = await giveBack([{ equipmentId: speakerId, quantity: 4 }]);

    for (const path of [`/dispatches/${sent.body.data.id}`, `/returns/${back.body.data.id}`]) {
      assert.equal((await other.get(path)).status, 404);
      const pdf = await fetch(`${base}/api/v1${path}/pdf`, {
        headers: { cookie: [...owner.jar].map(([k, v]) => `${k}=${v.value}`).join("; ") },
      });
      assert.equal(pdf.status, 200);
      const bytes = Buffer.from(await pdf.arrayBuffer());
      assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
      if (process.env.PDF_SAMPLE && path.startsWith("/returns")) {
        writeFileSync(process.env.PDF_SAMPLE, bytes);
      }
    }
    assert.equal((await other.get("/dispatches")).body.data.total, 0);
    assert.equal((await other.get("/returns")).body.data.total, 0);
  });
});
