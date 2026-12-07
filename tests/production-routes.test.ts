import { describe, expect, it } from "vitest";

const baseUrl = process.env.TEST_BASE_URL;

if (!baseUrl) {
  throw new Error("TEST_BASE_URL must be set by the production test runner.");
}

describe("production routes", () => {
  it("serves the construction home page with HTTP 200", async () => {
    const response = await fetch(baseUrl);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('<h1 id="construction-title">Em Construção</h1>');
  }, 30_000);

  it("returns HTTP 404 for an unknown route", async () => {
    const response = await fetch(`${baseUrl}/rota-que-nao-existe`);

    expect(response.status).toBe(404);
  }, 30_000);
});
