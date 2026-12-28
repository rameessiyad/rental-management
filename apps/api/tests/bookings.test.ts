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

const at = (day: number, hour = 0) => new Date(Date.UTC(2030, 0, day, hour)).toISOString();

describe("bookings and availability", () => {
  let owner: Client;
  let other: Client;
  let branchId: string;
  let secondBranchId: string;
  let customerId: string;
  let speakerId: string;
  let cameraId: string;
  let unitIds: string[];

  const booking = (items: object[], startAt: string, endAt: string, intent = "CONFIRM") => ({
    customerId,
    branchId,
    startAt,
    endAt,
    items,
    intent,
  });
  const speakers = (quantity: number) => [{ equipmentId: speakerId, quantity }];
  const available = async (equipmentId: string, startAt: string, endAt: string, at = branchId) => {
    const query = new URLSearchParams({ branchId: at, startAt, endAt });
    const reply = await owner.get(`/availability?${query}`);
    assert.equal(reply.status, 200, JSON.stringify(reply.body));
    return reply.body.data.find((row: any) => row.equipmentId === equipmentId).available;
  };

  before(async () => {
    owner = await signUp("owner@example.com");
    other = await signUp("other@example.com");
    branchId = (await owner.get("/branches")).body.data[0].id;
    secondBranchId = (await created(owner, "/branches", { name: "Second", code: "two" })).id;
    const categoryId = (await created(owner, "/equipment-categories", { name: "AV", code: "av" }))
      .id;
    speakerId = (
      await created(owner, "/equipment", {
        name: "Speaker",
        code: "spk",
        categoryId,
        trackingType: "BULK",
        unitOfMeasure: "piece",
        rentalRate: "100",
        ratePeriod: "DAILY",
        initialStock: [{ branchId, quantity: 20 }],
      })
    ).id;
    cameraId = (
      await created(owner, "/equipment", {
        name: "Camera",
        code: "cam",
        categoryId,
        trackingType: "SERIALIZED",
        unitOfMeasure: "piece",
        units: ["c-1", "c-2"].map((assetNumber) => ({ assetNumber, branchId })),
      })
    ).id;
    unitIds = (await owner.get(`/equipment/${cameraId}/units`)).body.data.map((u: any) => u.id);
    customerId = (await created(owner, "/customers", { type: "INDIVIDUAL", name: "Asha" })).id;
  });

  it("counts maintenance and overlapping bookings, with end-exclusive periods", async () => {
    await created(owner, "/maintenance", {
      equipmentId: speakerId,
      branchId,
      quantity: 3,
      type: "REPAIR",
      reportedDate: "2026-01-01",
      description: "Cones",
    });
    const first = await created(owner, "/bookings", booking(speakers(8), at(1), at(3)));
    assert.deepEqual(
      [first.number, first.status, first.totalAmount],
      ["BK-0001", "CONFIRMED", "1600"],
    );
    assert.equal(await available(speakerId, at(2), at(4)), 9);
    // Starts exactly when the first one ends.
    assert.equal(await available(speakerId, at(3), at(4)), 17);
    assert.equal(await available(speakerId, at(1), at(2), secondBranchId), 0);

    const refused = await owner.post("/bookings", booking(speakers(10), at(2), at(4)));
    assert.equal(refused.status, 409);
    assert.match(refused.body.error!.message, /Only 9 of Speaker/);
    // Nothing of the refused booking was kept.
    assert.equal((await owner.get("/bookings")).body.data.total, 1);

    // Two bookings that do not overlap each other cost their peak, not their sum.
    await created(owner, "/bookings", booking(speakers(5), at(10), at(11)));
    await created(owner, "/bookings", booking(speakers(5), at(11), at(12)));
    assert.equal(await available(speakerId, at(10), at(12)), 12);
  });

  it("does not hold stock for drafts, checks on confirm, and releases on cancel", async () => {
    const draft = await created(owner, "/bookings", booking(speakers(17), at(20), at(21), "DRAFT"));
    assert.equal(await available(speakerId, at(20), at(21)), 17);
    const held = await created(owner, "/bookings", booking(speakers(1), at(20), at(21), "HOLD"));
    assert.ok(held.status === "PENDING" && held.holdExpiresAt);
    assert.equal(await available(speakerId, at(20), at(21)), 16);
    assert.equal((await owner.post(`/bookings/${draft.id}/confirm`)).status, 409);

    assert.equal((await owner.post(`/bookings/${held.id}/cancel`)).status, 200);
    assert.equal((await owner.post(`/bookings/${draft.id}/confirm`)).status, 200);
    assert.equal((await owner.post(`/bookings/${held.id}/confirm`)).status, 409);
    assert.equal((await owner.post(`/bookings/${draft.id}/complete`)).status, 409);

    // An edit that no longer fits changes nothing.
    const { intent, ...edit } = booking(speakers(18), at(20), at(21));
    const reply = await owner.request("PATCH", `/bookings/${draft.id}`, edit);
    assert.equal(reply.status, 409, intent);
    assert.equal((await owner.get(`/bookings/${draft.id}`)).body.data.totalItems, 17);
    const smaller = { ...edit, items: speakers(4) };
    assert.equal((await owner.request("PATCH", `/bookings/${draft.id}`, smaller)).status, 200);
    assert.equal(await available(speakerId, at(20), at(21)), 13);
  });

  it("never puts one unit on two overlapping bookings", async () => {
    const camera = (extra: object = {}) => [{ equipmentId: cameraId, quantity: 1, ...extra }];
    const chosen = camera({ unitIds: [unitIds[1]] });
    const one = await created(owner, "/bookings", booking(chosen, at(1), at(3)));
    assert.equal(one.items[0].units[0].id, unitIds[1]);
    assert.equal((await owner.post("/bookings", booking(chosen, at(2), at(4)))).status, 409);
    const two = await created(owner, "/bookings", booking(camera(), at(2), at(4)));
    assert.equal(two.items[0].units[0].id, unitIds[0]);
    assert.equal(await available(cameraId, at(2), at(3)), 0);
    assert.equal((await owner.post("/bookings", booking(camera(), at(2), at(3)))).status, 409);
  });

  it("lets only one of two simultaneous confirmations take the last stock", async () => {
    for (const day of [40, 42, 44]) {
      const drafts = [];
      for (let i = 0; i < 2; i += 1) {
        const items = [...speakers(10), { equipmentId: cameraId, quantity: 2 }];
        drafts.push(
          await created(owner, "/bookings", booking(items, at(day), at(day + 1), "DRAFT")),
        );
      }
      const replies = await Promise.all(
        drafts.map((draft) => owner.post(`/bookings/${draft.id}/confirm`)),
      );
      assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
      assert.equal(await available(speakerId, at(day), at(day + 1)), 7);
    }
    const direct = await Promise.all(
      [0, 1].map(() => owner.post("/bookings", booking(speakers(10), at(50), at(51)))),
    );
    assert.deepEqual(direct.map((r) => r.status).sort(), [201, 409]);
  });

  it("keeps companies and branches apart", async () => {
    const mine = (await owner.get("/bookings?search=asha&sort=start")).body.data.items[0];
    assert.equal((await other.get(`/bookings/${mine.id}`)).status, 404);
    assert.equal((await other.post(`/bookings/${mine.id}/cancel`)).status, 404);
    assert.equal((await other.get("/bookings")).body.data.total, 0);
    const query = new URLSearchParams({ branchId, startAt: at(1), endAt: at(2) });
    assert.equal((await other.get(`/availability?${query}`)).status, 404);
    // Another company's customer, branch and equipment cannot be booked.
    const theirs = (await other.get("/branches")).body.data[0].id;
    const forged = { ...booking(speakers(1), at(60), at(61)), branchId: theirs };
    assert.equal((await owner.post("/bookings", forged)).status, 404);
    assert.equal((await other.post("/bookings", booking(speakers(1), at(60), at(61)))).status, 404);

    const calendar = new URLSearchParams({
      branchId,
      equipmentId: speakerId,
      from: at(1),
      to: at(4),
    });
    const view = (await owner.get(`/availability/calendar?${calendar}`)).body.data;
    assert.deepEqual(
      view.periods.map((p: any) => p.available),
      [9, 9, 17],
    );
    assert.equal(view.maintenance.length, 1);
  });
});
