import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { Client } from "./helpers/client";
import { prismaCli, startPostgres } from "./helpers/postgres";

const PASSWORD = "Correct-horse-42";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let server: Server;
let base: string;
const outbox: { to: string; text: string }[] = [];

before(async () => {
  postgres = await startPostgres();
  prismaCli(postgres.url, ["migrate", "deploy"]);
  Object.assign(process.env, {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: postgres.url,
    DIRECT_URL: postgres.url,
    JWT_ACCESS_SECRET: "test-only-secret-that-is-long-enough-0123456789",
    AUTH_RATE_LIMIT: "200",
    CORS_ORIGINS: "http://localhost:3000",
    APP_URL: "http://localhost:3000",
    SMTP_URL: "",
  });
  const { createApp } = await import("../src/app");
  const { setMailTransport } = await import("../src/lib/mailer");
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  setMailTransport(async (mail) => void outbox.push(mail));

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

async function signUp(email: string, company: string) {
  const client = new Client(base);
  const reply = await client.post("/auth/register", {
    fullName: "Owner Person",
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    workspace: { name: company, country: "IN", currency: "INR", businessTypes: ["construction"] },
  });
  assert.equal(reply.status, 201, JSON.stringify(reply.body));
  return client;
}

const tokenIn = () => /#token=([\w-]+)/.exec(outbox.at(-1)!.text)![1]!;

describe("phase 3", () => {
  let owner: Client;
  let other: Client;
  let mainId: string;
  let secondId: string;

  before(async () => {
    owner = await signUp("owner@example.com", "First Co");
    other = await signUp("other@example.com", "Other Co");
    mainId = (await owner.get("/branches")).body.data[0].id;
  });

  it("updates the company profile, clearing emptied fields", async () => {
    const reply = await patch(owner, "/tenants/current", {
      businessEmail: "Hello@First.example",
      website: "first.example",
      city: "Kochi",
    });
    assert.equal(reply.status, 200, JSON.stringify(reply.body));
    assert.equal(reply.body.data.businessEmail, "hello@first.example");
    assert.equal(reply.body.data.website, "https://first.example");
    const cleared = await patch(owner, "/tenants/current", { city: "" });
    assert.equal(cleared.body.data.city, null);
    assert.equal(cleared.body.data.businessEmail, "hello@first.example");
  });

  it("keeps exactly one active default branch and at least one active branch", async () => {
    assert.equal(
      (await patch(owner, `/branches/${mainId}/status`, { isActive: false })).status,
      409,
    );

    const created = await owner.post("/branches", { name: "Second", code: "two" });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.code, "TWO");
    secondId = created.body.data.id;
    assert.equal((await owner.post("/branches", { name: "Again", code: "Two" })).status, 409);

    assert.equal((await patch(owner, `/branches/${secondId}/default`)).status, 200);
    const list = (await owner.get("/branches")).body.data;
    assert.deepEqual(
      list.filter((b: any) => b.isDefault).map((b: any) => b.id),
      [secondId],
    );
    assert.equal(
      (await patch(owner, `/branches/${secondId}/status`, { isActive: false })).status,
      409,
    );
    assert.equal(
      (await patch(owner, `/branches/${mainId}/status`, { isActive: false })).status,
      200,
    );
    assert.equal((await patch(owner, `/branches/${mainId}/default`)).status, 409);
    // A partial update must not blank what it does not mention.
    assert.equal((await patch(owner, `/branches/${secondId}`, { city: "Kochi" })).status, 200);
    const renamed = await patch(owner, `/branches/${secondId}`, { name: "Renamed" });
    assert.equal(renamed.body.data.city, "Kochi");
    assert.equal(renamed.body.data.isDefault, true);
  });

  it("never exposes or accepts another company's branch", async () => {
    assert.equal((await other.get(`/branches/${secondId}`)).status, 404);
    assert.equal((await patch(other, `/branches/${secondId}`, { name: "Hijack" })).status, 404);
    const invite = await other.post("/tenants/current/invitations", {
      fullName: "Nobody",
      email: "nobody@example.com",
      role: "staff",
      branchId: secondId,
    });
    assert.equal(invite.status, 400);
  });

  it("invites a new person once, with the chosen role and branch", async () => {
    const created = await owner.post("/tenants/current/invitations", {
      fullName: "Ada Admin",
      email: "admin@example.com",
      role: "admin",
      branchId: secondId,
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const token = tokenIn();
    assert.ok(!JSON.stringify(created.body).includes(token));
    assert.doesNotMatch(JSON.stringify(created.body), /tokenHash/);

    const weak = await new Client(base).post("/invitations/accept", { token, password: "short" });
    assert.equal(weak.status, 400);

    const admin = new Client(base);
    const accepted = await admin.post("/invitations/accept", { token, password: PASSWORD });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    assert.equal(accepted.body.data.tenant.role, "admin");
    const again = await new Client(base).post("/invitations/accept", { token, password: PASSWORD });
    assert.equal(again.status, 400);

    const members = (await owner.get("/tenants/current/members")).body.data;
    const self = members.find((m: any) => m.email === "owner@example.com");
    const joined = members.find((m: any) => m.email === "admin@example.com");
    assert.equal(joined.branchId, secondId);

    // An admin can neither create owners nor touch one; nobody suspends themselves.
    const escalate = await admin.post("/tenants/current/invitations", {
      fullName: "Sneaky",
      email: "sneaky@example.com",
      role: "owner",
      branchId: "",
    });
    assert.equal(escalate.status, 403);
    for (const [client, id] of [
      [admin, self.membershipId],
      [admin, joined.membershipId],
      [owner, self.membershipId],
    ] as const) {
      const reply = await patch(client, `/tenants/current/members/${id}/status`, {
        status: "SUSPENDED",
      });
      assert.equal(reply.status, 403);
    }
    const foreign = await patch(other, `/tenants/current/members/${joined.membershipId}/status`, {
      status: "SUSPENDED",
    });
    assert.equal(foreign.status, 404);
  });

  it("requires an existing account to prove itself before joining", async () => {
    await owner.post("/tenants/current/invitations", {
      fullName: "Other Person",
      email: "other@example.com",
      role: "staff",
      branchId: "",
    });
    const token = tokenIn();
    const preview = await new Client(base).post("/invitations/lookup", { token });
    assert.equal(preview.body.data.accountExists, true);
    const wrong = await new Client(base).post("/invitations/accept", { token, password: "nope" });
    assert.equal(wrong.status, 400);
    const right = await new Client(base).post("/invitations/accept", { token, password: PASSWORD });
    assert.equal(right.status, 200, JSON.stringify(right.body));
    assert.equal(right.body.data.tenants.length, 2);
  });
});
