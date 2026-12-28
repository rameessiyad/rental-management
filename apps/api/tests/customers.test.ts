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

const address = (line: string, extra = {}) => ({
  type: "BILLING",
  addressLine1: line,
  city: "Kochi",
  country: "IN",
  ...extra,
});

describe("customers", () => {
  let owner: Client;
  let other: Client;
  let id: string;

  before(async () => {
    owner = await signUp("owner@example.com");
    other = await signUp("other@example.com");
  });

  it("assigns unique codes, also when saved at the same moment", async () => {
    const create = (body: object) => owner.post("/customers", { type: "INDIVIDUAL", ...body });
    assert.equal((await create({ name: "Typed Code", code: "cus-0002" })).status, 201);
    const replies = await Promise.all(["A", "B", "C"].map((n) => create({ name: `Person ${n}` })));
    assert.deepEqual(replies.map((r) => r.body.data?.code).sort(), [
      "CUS-0001",
      "CUS-0003",
      "CUS-0004",
    ]);
    assert.equal((await create({ name: "Clash", code: "CUS-0001" })).status, 409);
    assert.equal((await owner.get("/customers/next-code")).body.data.code, "CUS-0005");
  });

  it("creates and edits a business, keeping one default address of each kind", async () => {
    const created = await owner.post("/customers", {
      type: "BUSINESS",
      name: "Acme Events",
      email: "Hello@Acme.example",
      phone: "+91 98765-43210",
      addresses: [address("1 First Road")],
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    id = created.body.data.id;
    assert.equal(created.body.data.city, "Kochi");
    assert.ok(created.body.data.addresses[0].isDefaultDelivery);

    const added = await owner.post(
      `/customers/${id}/addresses`,
      address("2 Second Road", { type: "DELIVERY", isDefaultDelivery: true }),
    );
    const defaults = (list: any[]) =>
      list.map((a) => [a.addressLine1, a.isDefaultBilling, a.isDefaultDelivery]);
    assert.deepEqual(defaults(added.body.data), [
      ["1 First Road", true, false],
      ["2 Second Road", false, true],
    ]);
    const removed = await owner.request(
      "DELETE",
      `/customers/${id}/addresses/${added.body.data[0].id}`,
    );
    assert.deepEqual(defaults(removed.body.data), [["2 Second Road", true, true]]);

    const edited = await owner.request("PATCH", `/customers/${id}`, { type: "INDIVIDUAL" });
    assert.equal(edited.body.data.email, "hello@acme.example");
    assert.equal((await owner.get("/customers?search=9876543210")).body.data.total, 1);
  });

  it("warns about shared contact details without refusing them", async () => {
    const found = await owner.post("/customers/duplicates", { phone: "91234 56780" });
    assert.deepEqual(found.body.data, []);
    const same = await owner.post("/customers/duplicates", {
      phone: "9876543210",
      email: "hello@acme.example",
    });
    assert.deepEqual(same.body.data[0].matched, ["email", "phone"]);
    const allowed = await owner.post("/customers", {
      type: "INDIVIDUAL",
      name: "Shares A Phone",
      phone: "9876543210",
    });
    assert.equal(allowed.status, 201);
  });

  it("hides inactive customers from lookup by default", async () => {
    await owner.request("PATCH", `/customers/${id}/status`, { isActive: false });
    assert.equal((await owner.get("/customers/lookup?search=acme")).body.data.length, 0);
    const all = await owner.get("/customers/lookup?search=acme&includeInactive=true");
    assert.equal(all.body.data.length, 1);
  });

  it("keeps each company's customers to itself", async () => {
    assert.equal((await other.get("/customers")).body.data.total, 0);
    assert.equal((await other.get("/customers/lookup?search=acme")).body.data.length, 0);
    assert.equal((await other.get(`/customers/${id}`)).status, 404);
    assert.equal((await other.post(`/customers/${id}/addresses`, address("x"))).status, 404);
    assert.equal((await other.request("DELETE", `/customers/${id}`)).status, 404);
    const dupes = await other.post("/customers/duplicates", { email: "hello@acme.example" });
    assert.deepEqual(dupes.body.data, []);
    assert.equal((await owner.request("DELETE", `/customers/${id}`)).status, 200);
  });
});
