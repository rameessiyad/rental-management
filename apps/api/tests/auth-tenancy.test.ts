import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { AUTH_COOKIES, Permission, SYSTEM_ROLES, type RoleKey } from "@rental/shared";
import { SignJWT } from "jose";
import type { PrismaClient } from "../src/generated/prisma/client";
import { Client } from "./helpers/client";
import { prismaCli, startPostgres } from "./helpers/postgres";

const SECRET = "test-only-secret-that-is-long-enough-0123456789";
const PASSWORD = "Correct-horse-42";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let server: Server;
let base: string;
let db: PrismaClient;
const outbox: { to: string; text: string }[] = [];

before(async () => {
  postgres = await startPostgres();
  prismaCli(postgres.url, ["migrate", "deploy"]);

  // Set before the app is imported; dotenv never overrides variables that already exist.
  Object.assign(process.env, {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: postgres.url,
    DIRECT_URL: postgres.url,
    JWT_ACCESS_SECRET: SECRET,
    AUTH_RATE_LIMIT: "200",
    CORS_ORIGINS: "http://localhost:3000",
    APP_URL: "http://localhost:3000",
    SMTP_URL: "",
  });
  const { createApp } = await import("../src/app");
  const { setMailTransport } = await import("../src/lib/mailer");
  db = (await import("../src/lib/prisma")).db();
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
  await db?.$disconnect();
  await postgres?.stop();
});

const workspace = (name: string, businessTypes = ["sound_lighting", "construction"]) => ({
  name,
  country: "IN",
  currency: "INR",
  businessTypes,
});

let counter = 0;
const nextEmail = () => `user${++counter}@example.com`;

async function signUp(company: string | null = `Company ${counter}`) {
  const client = new Client(base);
  const email = nextEmail();
  const reply = await client.post("/auth/register", {
    fullName: "Test Person",
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    ...(company ? { workspace: workspace(company) } : {}),
  });
  assert.equal(reply.status, 201, JSON.stringify(reply.body));
  return { client, email, session: reply.body.data, reply };
}

async function signIn(email: string, password = PASSWORD, remember = false) {
  const client = new Client(base);
  const reply = await client.post("/auth/login", { email, password, remember });
  return { client, reply };
}

/** There is no invite flow yet, so tests add members directly. */
async function addMember(tenantId: string, userId: string, roleKey: RoleKey) {
  const role = await db.role.findUniqueOrThrow({
    where: { tenantId_key: { tenantId, key: roleKey } },
  });
  const membership = await db.tenantMembership.create({ data: { tenantId, userId } });
  await db.userRole.create({ data: { tenantId, userId, roleId: role.id } });
  return membership.id;
}

/** A person who works (only) in `tenantId` with the given role. */
async function colleague(tenantId: string, role: RoleKey) {
  const person = await signUp(null);
  const membershipId = await addMember(tenantId, person.session.user.id, role);
  const switched = await person.client.post("/tenants/switch", { tenantId });
  assert.equal(switched.status, 200);
  return { ...person, membershipId };
}

describe("catalogues", () => {
  it("seeds exactly the permissions the code knows about", async () => {
    const keys = (await db.permission.findMany()).map((p) => p.key).sort();
    assert.deepEqual(keys, Object.values(Permission).sort());
  });

  it("serves business types publicly, in order", async () => {
    const reply = await new Client(base).get("/business-types");
    assert.equal(reply.status, 200);
    assert.equal(reply.body.data.length, 7);
    assert.equal(reply.body.data.at(-1).key, "other");
  });
});

describe("registration", () => {
  it("creates account, company, main branch, roles and owner together", async () => {
    const { session, client, reply } = await signUp("Acme Rentals");
    assert.equal(session.tenant.name, "Acme Rentals");
    assert.equal(session.tenant.role, "owner");
    assert.deepEqual(session.tenant.permissions.sort(), Object.values(Permission).sort());
    assert.doesNotMatch(JSON.stringify(reply.body), /password|hash|argon/i);

    const profile = (await client.get("/tenants/current")).body.data;
    assert.deepEqual(
      profile.branches.map((b: any) => [b.name, b.code]),
      [["Acme Rentals", "MAIN"]],
    );
    assert.deepEqual(profile.businessTypes.sort(), ["construction", "sound_lighting"]);
    assert.equal(await db.role.count({ where: { tenantId: session.tenant.id } }), 4);
  });

  it("stores only an Argon2id hash", async () => {
    const { email } = await signUp(null);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    assert.match(user.passwordHash!, /^\$argon2id\$/);
    assert.ok(!user.passwordHash!.includes(PASSWORD));
  });

  it("sets hardened cookies and returns no token in the body", async () => {
    const { reply, client } = await signUp(null);
    const cookie = (name: string) => reply.setCookies.find((c) => c.startsWith(`${name}=`))!;
    for (const name of Object.values(AUTH_COOKIES)) assert.match(cookie(name), /HttpOnly/);
    assert.match(cookie(AUTH_COOKIES.refresh), /SameSite=Strict/);
    assert.match(cookie(AUTH_COOKIES.refresh), /Path=\/api\/v1\/auth/);
    assert.match(cookie(AUTH_COOKIES.access), /SameSite=Lax/);
    const body = JSON.stringify(reply.body);
    assert.ok(!body.includes(client.cookie(AUTH_COOKIES.access)));
    assert.ok(!body.includes(client.cookie(AUTH_COOKIES.refresh)));
  });

  it("rejects a duplicate email, whatever its case", async () => {
    const { email } = await signUp(null);
    const reply = await new Client(base).post("/auth/register", {
      fullName: "Someone Else",
      email: `  ${email.toUpperCase()} `,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      workspace: workspace("Duplicate Co"),
    });
    assert.equal(reply.status, 409);
    assert.equal(await db.tenant.count({ where: { name: "Duplicate Co" } }), 0);
  });

  it("leaves nothing behind when workspace creation fails part-way", async () => {
    const email = nextEmail();
    const reply = await new Client(base).post("/auth/register", {
      fullName: "Half Done",
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      workspace: workspace("Ghost Co", ["not_a_type"]),
    });
    assert.equal(reply.status, 400);
    assert.equal(await db.user.count({ where: { email } }), 0);
    assert.equal(await db.tenant.count({ where: { name: "Ghost Co" } }), 0);
  });

  it("enforces password strength and confirmation", async () => {
    const attempt = (password: string, confirmPassword = password) =>
      new Client(base).post("/auth/register", {
        fullName: "Weak Person",
        email: nextEmail(),
        password,
        confirmPassword,
      });
    assert.equal((await attempt("short1")).status, 400);
    assert.equal((await attempt("onlyletterslong")).status, 400);
    assert.equal((await attempt(PASSWORD, `${PASSWORD}x`)).status, 400);
  });
});

describe("sign in and sessions", () => {
  it("accepts correct credentials and restores the company", async () => {
    const { email, session } = await signUp("Login Co");
    const { reply } = await signIn(email.toUpperCase());
    assert.equal(reply.status, 200);
    assert.equal(reply.body.data.tenant.id, session.tenant.id);
  });

  it("answers a wrong password and an unknown email identically", async () => {
    const { email } = await signUp(null);
    const wrong = (await signIn(email, "Wrong-password-1")).reply;
    const unknown = (await signIn("nobody@example.com")).reply;
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.error!.message, unknown.body.error!.message);
    assert.equal(wrong.setCookies.length, 0);
  });

  it("refuses a disabled account", async () => {
    const { email, client } = await signUp(null);
    await db.user.update({ where: { email }, data: { status: "DISABLED" } });
    assert.equal((await signIn(email)).reply.status, 401);
    assert.equal((await client.get("/auth/me")).status, 401);
    assert.equal((await client.post("/auth/refresh")).status, 401);
  });

  it("persists the refresh cookie only with 'remember me'", async () => {
    const { email } = await signUp(null);
    const refreshCookie = async (remember: boolean) =>
      (await signIn(email, PASSWORD, remember)).reply.setCookies.find((c) =>
        c.startsWith(AUTH_COOKIES.refresh),
      )!;
    assert.match(await refreshCookie(true), /Expires=/);
    assert.doesNotMatch(await refreshCookie(false), /Expires=/);
  });

  it("protects backend routes from missing, forged and expired tokens", async () => {
    const { session, client } = await signUp("Guarded Co");
    const sid = (await db.session.findFirstOrThrow({ where: { userId: session.user.id } })).id;
    const forge = (secret: string, expires: string | number) =>
      new SignJWT({ sid })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(session.user.id)
        .setIssuer("rental-api")
        .setAudience("rental-web")
        .setExpirationTime(expires)
        .sign(new TextEncoder().encode(secret));
    const withToken = (token: string) =>
      new Client(base).request("GET", "/tenants/current", undefined, {
        cookie: `${AUTH_COOKIES.access}=${token}`,
      });

    assert.equal((await new Client(base).get("/auth/me")).status, 401);
    assert.equal((await new Client(base).get("/tenants/current")).status, 401);
    assert.equal((await withToken(await forge("x".repeat(48), "5m"))).status, 401);
    assert.equal((await withToken(await forge(SECRET, 1))).status, 401);
    assert.equal((await withToken(await forge(SECRET, "5m"))).status, 200);
    assert.equal((await client.get("/auth/me")).status, 200);
  });

  it("rotates refresh tokens and revokes the session when one is replayed", async () => {
    const { client } = await signUp(null);
    const first = client.cookie(AUTH_COOKIES.refresh);
    assert.equal((await client.post("/auth/refresh")).status, 200);
    const second = client.cookie(AUTH_COOKIES.refresh);
    assert.notEqual(first, second);

    const thief = await new Client(base).request("POST", "/auth/refresh", undefined, {
      cookie: `${AUTH_COOKIES.refresh}=${first}`,
    });
    assert.equal(thief.status, 401);
    assert.equal((await client.get("/auth/me")).status, 401);
    assert.equal((await client.post("/auth/refresh")).status, 401);
    assert.equal(client.jar.size, 0, "cookies are cleared");
  });

  it("lets at most one of two simultaneous refreshes succeed", async () => {
    const { client } = await signUp(null);
    const cookie = `${AUTH_COOKIES.refresh}=${client.cookie(AUTH_COOKIES.refresh)}`;
    const attempt = () => new Client(base).request("POST", "/auth/refresh", undefined, { cookie });
    const statuses = (await Promise.all([attempt(), attempt()])).map((r) => r.status);
    assert.ok(statuses.filter((status) => status === 200).length <= 1, String(statuses));
  });

  it("expires sessions", async () => {
    const { client, session } = await signUp(null);
    await db.session.updateMany({
      where: { userId: session.user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await client.get("/auth/me")).status, 401);
    assert.equal((await client.post("/auth/refresh")).status, 401);
  });

  it("invalidates both tokens immediately on logout", async () => {
    const { client } = await signUp(null);
    const stolen = [
      `${AUTH_COOKIES.access}=${client.cookie(AUTH_COOKIES.access)}`,
      `${AUTH_COOKIES.refresh}=${client.cookie(AUTH_COOKIES.refresh)}`,
    ].join("; ");
    assert.equal((await client.post("/auth/logout")).status, 200);
    assert.equal(client.jar.size, 0);
    const replay = (method: string, path: string) =>
      new Client(base).request(method, path, undefined, { cookie: stolen });
    assert.equal((await replay("GET", "/auth/me")).status, 401);
    assert.equal((await replay("POST", "/auth/refresh")).status, 401);
  });

  it("refuses writes from a foreign origin", async () => {
    const { client } = await signUp(null);
    const reply = await client.request("POST", "/auth/logout", undefined, {
      origin: "https://evil.example",
    });
    assert.equal(reply.status, 403);
    assert.equal((await client.get("/auth/me")).status, 200);
  });

  it("rate limits repeated failures against one account", async () => {
    const { email } = await signUp(null);
    for (let i = 0; i < 10; i++) {
      assert.equal((await signIn(email, "Wrong-password-1")).reply.status, 401);
    }
    assert.equal((await signIn(email, "Wrong-password-1")).reply.status, 429);
  });

  it("rate limits one address across accounts", async () => {
    const attempt = () =>
      new Client(base).request(
        "POST",
        "/auth/check-email",
        { email: "probe@example.com" },
        { "x-forwarded-for": "203.0.113.9" },
      );
    let status = 200;
    for (let i = 0; i <= 200; i++) status = (await attempt()).status;
    assert.equal(status, 429);
  });
});

describe("password reset", () => {
  const forgot = async (email: string) => {
    const before = outbox.length;
    const reply = await new Client(base).post("/auth/forgot-password", { email });
    const mail = outbox.length > before ? outbox.at(-1) : undefined;
    return { reply, token: mail?.text.match(/#token=([\w-]+)/)?.[1] };
  };
  const reset = (token: string, password = "Brand-new-secret-7") =>
    new Client(base).post("/auth/reset-password", { token, password, confirmPassword: password });

  it("does not reveal whether an account exists", async () => {
    const { email } = await signUp(null);
    const known = await forgot(email);
    const unknown = await forgot("nobody@example.com");
    assert.deepEqual(known.reply.body, unknown.reply.body);
    assert.ok(known.token);
    assert.equal(unknown.token, undefined);
  });

  it("works once, changes the password and ends every session", async () => {
    const { email, client } = await signUp(null);
    const { token } = await forgot(email);
    assert.equal(await db.passwordResetToken.count({ where: { tokenHash: token! } }), 0);

    assert.equal((await reset(token!, "weak")).status, 400);
    assert.equal((await reset(token!)).status, 200);
    assert.equal((await reset(token!)).status, 400);

    assert.equal((await client.get("/auth/me")).status, 401);
    assert.equal((await client.post("/auth/refresh")).status, 401);
    assert.equal((await signIn(email)).reply.status, 401);
    assert.equal((await signIn(email, "Brand-new-secret-7")).reply.status, 200);
  });

  it("rejects expired and superseded links", async () => {
    const { email, session } = await signUp(null);
    const older = (await forgot(email)).token!;
    const newer = (await forgot(email)).token!;
    assert.equal((await reset(older)).status, 400);

    await db.passwordResetToken.updateMany({
      where: { userId: session.user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const reply = await reset(newer);
    assert.equal(reply.status, 400);
    assert.equal(reply.body.error!.code, "INVALID_TOKEN");
  });
});

describe("tenancy", () => {
  it("creates a company for an account that has none", async () => {
    const { client } = await signUp(null);
    assert.equal((await client.get("/tenants/current")).status, 403);
    const reply = await client.post("/tenants", workspace("Later Co"));
    assert.equal(reply.status, 201);
    assert.equal(reply.body.data.tenant.name, "Later Co");
    assert.equal(reply.body.data.tenant.role, "owner");
  });

  it("switches only between companies the user belongs to", async () => {
    const owner = await signUp("First Co");
    const stranger = await signUp("Stranger Co");
    const second = (await owner.client.post("/tenants", workspace("Second Co"))).body.data;
    assert.equal(second.tenant.name, "Second Co");
    assert.equal(second.tenants.length, 2);

    const back = await owner.client.post("/tenants/switch", { tenantId: owner.session.tenant.id });
    assert.equal(back.body.data.tenant.name, "First Co");

    for (const tenantId of [stranger.session.tenant.id, crypto.randomUUID()]) {
      const reply = await owner.client.post("/tenants/switch", { tenantId });
      assert.equal(reply.status, 403);
    }
    assert.equal((await owner.client.get("/tenants/current")).body.data.name, "First Co");

    // Signing in again returns to the company used last.
    await owner.client.post("/tenants/switch", { tenantId: second.tenant.id });
    assert.equal((await signIn(owner.email)).reply.body.data.tenant.name, "Second Co");
  });

  it("isolates one company's data from another", async () => {
    const a = await signUp("Alpha Co");
    const b = await signUp("Bravo Co");
    const bId = b.session.tenant.id;
    const bMember = await colleague(bId, "staff");

    // IDs in the query string, headers and body are ignored.
    const read = await a.client.request("GET", `/tenants/current?tenantId=${bId}`, undefined, {
      "x-tenant-id": bId,
    });
    assert.equal(read.body.data.name, "Alpha Co");
    const patched = await a.client.request("PATCH", "/tenants/current", {
      name: "Alpha Renamed",
      id: bId,
      tenantId: bId,
    });
    assert.equal(patched.body.data.id, a.session.tenant.id);
    assert.equal((await db.tenant.findUniqueOrThrow({ where: { id: bId } })).name, "Bravo Co");

    const members = (await a.client.get("/tenants/current/members")).body.data;
    assert.deepEqual(
      members.map((m: any) => m.email),
      [a.email],
    );

    const attack = await a.client.request(
      "PUT",
      `/tenants/current/members/${bMember.membershipId}/role`,
      { role: "admin" },
    );
    assert.equal(attack.status, 404);
    assert.equal((await bMember.client.get("/auth/me")).body.data.tenant.role, "staff");
  });

  it("rejects cross-tenant links in the database itself", async () => {
    const a = await signUp("Link A");
    const b = await signUp("Link B");
    const foreignRole = await db.role.findFirstOrThrow({
      where: { tenantId: b.session.tenant.id },
    });
    const tenantId = a.session.tenant.id;
    const userId = a.session.user.id;

    await assert.rejects(
      db.userRole.create({ data: { tenantId, userId, roleId: foreignRole.id } }),
    );
    // No membership, no role and no active company.
    await assert.rejects(
      db.userRole.create({
        data: { tenantId: b.session.tenant.id, userId, roleId: foreignRole.id },
      }),
    );
    await assert.rejects(
      db.session.updateMany({
        where: { userId },
        data: { activeTenantId: b.session.tenant.id },
      }),
    );
  });

  it("cuts access as soon as a membership or company is suspended", async () => {
    const owner = await signUp("Suspend Co");
    const tenantId = owner.session.tenant.id;
    const staff = await colleague(tenantId, "staff");

    await db.tenantMembership.update({
      where: { id: staff.membershipId },
      data: { status: "SUSPENDED" },
    });
    assert.equal((await staff.client.get("/tenants/current")).status, 403);
    assert.equal((await staff.client.post("/tenants/switch", { tenantId })).status, 403);

    await db.tenant.update({ where: { id: tenantId }, data: { status: "SUSPENDED" } });
    assert.equal((await owner.client.get("/tenants/current")).status, 403);
    assert.equal((await owner.client.get("/auth/me")).body.data.tenant, null);
  });
});

describe("roles and permissions", () => {
  const setRole = (client: Client, membershipId: string, role: RoleKey) =>
    client.request("PUT", `/tenants/current/members/${membershipId}/role`, { role });

  it("enforces each role's permissions on the server", async () => {
    const owner = await signUp("Roles Co");
    const tenantId = owner.session.tenant.id;
    for (const role of ["manager", "staff"] as const) {
      const person = await colleague(tenantId, role);
      const me = (await person.client.get("/auth/me")).body.data;
      assert.deepEqual(me.tenant.permissions.sort(), [...SYSTEM_ROLES[role].permissions].sort());

      const status = async (path: string) => (await person.client.get(path)).status;
      assert.equal(await status("/tenants/current"), 200);
      assert.equal(await status("/tenants/current/members"), role === "staff" ? 403 : 200);
      const patch = await person.client.request("PATCH", "/tenants/current", { name: "Hijack" });
      assert.equal(patch.status, 403);
      assert.equal((await setRole(person.client, person.membershipId, "owner")).status, 403);
    }
  });

  it("prevents escalation", async () => {
    const owner = await signUp("Escalation Co");
    const tenantId = owner.session.tenant.id;
    const ownerMembership = (await db.tenantMembership.findFirstOrThrow({ where: { tenantId } }))
      .id;
    const admin = await colleague(tenantId, "admin");
    const otherAdmin = await colleague(tenantId, "admin");
    const staff = await colleague(tenantId, "staff");

    assert.equal((await setRole(admin.client, admin.membershipId, "owner")).status, 403);
    assert.equal((await setRole(admin.client, staff.membershipId, "owner")).status, 403);
    assert.equal((await setRole(admin.client, ownerMembership, "staff")).status, 403);
    assert.equal((await setRole(admin.client, otherAdmin.membershipId, "staff")).status, 403);
    assert.equal((await setRole(owner.client, ownerMembership, "staff")).status, 403);

    assert.equal((await setRole(admin.client, staff.membershipId, "manager")).status, 200);
    assert.equal((await setRole(owner.client, otherAdmin.membershipId, "owner")).status, 200);
    // The change applies to the existing session at once.
    assert.equal((await otherAdmin.client.get("/auth/me")).body.data.tenant.role, "owner");
  });
});
