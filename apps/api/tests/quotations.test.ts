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

const at = (day: number, hour = 0) => new Date(Date.UTC(2030, 0, day, hour)).toISOString();

describe("quotations and rental orders", () => {
  let owner: Client;
  let other: Client;
  let branchId: string;
  let customerId: string;
  let speakerId: string;

  const quote = (quantity: number, day: number, extra: object = {}) => ({
    customerId,
    branchId,
    quotationDate: "2029-12-01",
    validUntil: "2029-12-31",
    startAt: at(day),
    endAt: at(day + 2),
    items: [
      { equipmentId: speakerId, quantity, rate: "100.50", ratePeriod: "DAILY", discount: "1.00" },
    ],
    charges: [{ label: "Transport", amount: "250" }],
    discount: "50",
    securityDeposit: "5000",
    ...extra,
  });
  const available = async (day: number) => {
    const query = new URLSearchParams({ branchId, startAt: at(day), endAt: at(day + 2) });
    return (await owner.get(`/availability?${query}`)).body.data[0].available;
  };
  const act = async (id: string, action: string, status = 200) => {
    const reply = await owner.post(`/quotations/${id}/${action}`);
    assert.equal(reply.status, status, `${action}: ${JSON.stringify(reply.body)}`);
    return reply.body.data;
  };
  const accepted = async (body: object) => {
    const row = await created(owner, "/quotations", body);
    await act(row.id, "send");
    await act(row.id, "accept");
    return row.id as string;
  };
  const patch = (path: string, body: unknown) => owner.request("PATCH", path, body);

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
        rentalRate: "100",
        ratePeriod: "DAILY",
        initialStock: [{ branchId, quantity: 10 }],
      })
    ).id;
    customerId = (await created(owner, "/customers", { type: "INDIVIDUAL", name: "Asha" })).id;
    const settings = await patch("/document-settings", {
      taxName: "GST",
      taxRate: "18",
      taxRegistrationNumber: "32ABCDE1234F1Z5",
      quotationValidityDays: "15",
      quotationTerms: "Payment before delivery.",
      rentalTerms: "The hirer is responsible for the equipment.",
      logo: "",
    });
    assert.equal(settings.status, 200, JSON.stringify(settings.body));
  });

  it("prices with line and overall discounts, charges, tax and a separate deposit", async () => {
    const row = await created(owner, "/quotations", quote(3, 1));
    // 100.50 x 2 days x 3 = 603; less 1 and 50, plus 250 = 802; 18% = 144.36
    assert.deepEqual(
      [row.number, row.status, row.subtotal, row.taxAmount, row.total, row.grandTotal],
      ["QT-0001", "DRAFT", "603", "144.36", "946.36", "5946.36"],
    );
    assert.equal(row.terms, "Payment before delivery.");
    assert.equal(await available(1), 10);
    const tooMuch = await owner.post("/quotations", quote(1, 1, { discount: "9999" }));
    assert.equal(tooMuch.status, 409);
  });

  it("enforces the status order and converts once, reserving once", async () => {
    const row = await created(owner, "/quotations", quote(4, 10));
    await act(row.id, "accept", 409);
    await act(row.id, "convert", 409);
    await act(row.id, "send");
    assert.equal((await patch(`/quotations/${row.id}`, quote(5, 10))).status, 409);
    await act(row.id, "accept");
    const replies = await Promise.all(
      [0, 1].map(() => owner.post(`/quotations/${row.id}/convert`)),
    );
    assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409]);
    const order = replies.find((r) => r.status === 201)!.body.data;
    assert.deepEqual(
      [order.number, order.status, order.grandTotal, order.quotation.number],
      ["RO-0001", "CONFIRMED", row.grandTotal, row.number],
    );
    assert.equal(await available(10), 6);
    assert.equal((await owner.get(`/quotations/${row.id}`)).body.data.status, "CONVERTED");
    // The booking is now the order's reservation.
    assert.equal((await owner.post(`/bookings/${order.booking.id}/cancel`)).status, 409);
    assert.equal((await owner.post(`/rental-orders/${order.id}/cancel`)).status, 200);
    assert.equal(await available(10), 10);
  });

  it("quotes a booking and converts it without counting its stock twice", async () => {
    const booking = await created(owner, "/bookings", {
      customerId,
      branchId,
      startAt: at(20),
      endAt: at(22),
      items: [{ equipmentId: speakerId, quantity: 8 }],
      intent: "CONFIRM",
    });
    // Both ask for all eight again: only its own reservation may be reused.
    const id = await accepted(quote(10, 20, { bookingId: booking.id }));
    const order = await act(id, "convert", 201);
    assert.equal(order.booking.id, booking.id);
    assert.equal(await available(20), 0);
    assert.equal((await owner.get("/bookings?pageSize=100")).body.data.total, 2);
    const again = await owner.post("/rental-orders", { bookingId: booking.id });
    assert.equal(again.status, 409);
  });

  it("rechecks availability and rolls everything back", async () => {
    const id = await accepted(quote(6, 30));
    await created(owner, "/bookings", {
      customerId,
      branchId,
      startAt: at(30),
      endAt: at(31),
      items: [{ equipmentId: speakerId, quantity: 5 }],
      intent: "CONFIRM",
    });
    const before = (await owner.get("/bookings")).body.data.total;
    const failed = await owner.post(`/quotations/${id}/convert`);
    assert.equal(failed.status, 409);
    assert.match(failed.body.error!.message, /Only 5 of Speaker/);
    assert.equal((await owner.get("/bookings")).body.data.total, before);
    assert.equal((await owner.get(`/quotations/${id}`)).body.data.status, "ACCEPTED");
  });

  it("orders a booking directly, expires old quotations and keeps companies apart", async () => {
    const booking = await created(owner, "/bookings", {
      customerId,
      branchId,
      startAt: at(40),
      endAt: at(41),
      items: [{ equipmentId: speakerId, quantity: 2 }],
      intent: "DRAFT",
    });
    const order = await created(owner, "/rental-orders", {
      bookingId: booking.id,
      securityDeposit: "100",
    });
    assert.deepEqual([order.total, order.grandTotal], ["236", "336"]);
    assert.equal(await available(40), 8);

    const old = await created(
      owner,
      "/quotations",
      quote(1, 50, { quotationDate: "2020-01-01", validUntil: "2020-01-02" }),
    );
    await act(old.id, "send", 409);

    assert.equal((await other.get(`/quotations/${old.id}`)).status, 404);
    assert.equal((await other.get(`/rental-orders/${order.id}`)).status, 404);
    assert.equal((await other.post(`/quotations/${old.id}/send`)).status, 404);
    assert.equal((await other.post("/rental-orders", { bookingId: booking.id })).status, 404);
    assert.equal((await other.post("/quotations", quote(1, 60))).status, 404);
    assert.equal((await other.get("/quotations")).body.data.total, 0);

    const pdf = async (path: string, client = owner) =>
      fetch(`${base}/api/v1${path}/pdf?tz=Asia%2FKolkata`, {
        headers: { cookie: [...client.jar].map(([k, v]) => `${k}=${v.value}`).join("; ") },
      });
    const file = await pdf(`/quotations/${old.id}`);
    assert.equal(file.headers.get("content-type"), "application/pdf");
    const bytes = Buffer.from(await file.arrayBuffer());
    assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
    if (process.env.PDF_SAMPLE) writeFileSync(process.env.PDF_SAMPLE, bytes);
    assert.equal((await pdf(`/rental-orders/${order.id}`)).status, 200);
    assert.equal((await pdf(`/quotations/${old.id}`, other)).status, 404);
  });
});
