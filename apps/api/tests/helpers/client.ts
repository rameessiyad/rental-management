import assert from "node:assert/strict";

interface Cookie {
  value: string;
  path: string;
  raw: string;
}

export interface Reply<T = any> {
  status: number;
  body: { success: boolean; data: T; error?: { code: string; message: string } };
  setCookies: string[];
}

/** A minimal browser: keeps cookies and honours their Path. */
export class Client {
  readonly jar = new Map<string, Cookie>();

  constructor(private readonly base: string) {}

  async request<T = any>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply<T>> {
    const url = new URL(`/api/v1${path}`, this.base);
    const cookie = [...this.jar]
      .filter(([, item]) => url.pathname.startsWith(item.path))
      .map(([name, item]) => `${name}=${item.value}`)
      .join("; ");
    const response = await fetch(url, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const setCookies = response.headers.getSetCookie();
    for (const raw of setCookies) {
      const [pair = "", ...attributes] = raw.split("; ");
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(pair.indexOf("=") + 1);
      const cookiePath = attributes.find((a) => a.startsWith("Path="))?.slice(5) ?? "/";
      if (value) this.jar.set(name, { value, path: cookiePath, raw });
      else this.jar.delete(name);
    }

    return { status: response.status, body: (await response.json()) as any, setCookies };
  }

  get = <T = any>(path: string) => this.request<T>("GET", path);
  post = <T = any>(path: string, body?: unknown) => this.request<T>("POST", path, body);

  cookie(name: string): string {
    const item = this.jar.get(name);
    assert.ok(item, `expected cookie ${name}`);
    return item.value;
  }
}
