import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AxiosError } from "axios";
import { parseRetryAfter } from "./retryAfter.ts";

function httpError(
  status: number,
  data: unknown,
  headers: Record<string, string> = {},
): AxiosError {
  const err = new AxiosError("Request failed");
  // @ts-expect-error — response mínima que lee el parser.
  err.response = { status, data, headers };
  return err;
}

describe("parseRetryAfter", () => {
  it("prioriza body.retry_after_s sobre header", () => {
    const err = httpError(
      429,
      { retry_after_s: 87 },
      { "retry-after": "120" },
    );
    assert.equal(parseRetryAfter(err), 87);
  });

  it("acepta Retry-After como segundos", () => {
    assert.equal(
      parseRetryAfter(httpError(429, null, { "retry-after": "42" })),
      42,
    );
  });

  it("acepta Retry-After como HTTP date (calcula delta contra now)", () => {
    const future = new Date(Date.now() + 30_000).toUTCString();
    const s = parseRetryAfter(httpError(429, null, { "retry-after": future }));
    assert.ok(s !== null && s >= 29 && s <= 31, `esperaba ~30, vino ${s}`);
  });

  it("devuelve null si la HTTP date ya pasó", () => {
    const past = new Date(Date.now() - 10_000).toUTCString();
    assert.equal(
      parseRetryAfter(httpError(429, null, { "retry-after": past })),
      null,
    );
  });

  it("devuelve null si no es 429 (aunque el body traiga retry_after_s)", () => {
    assert.equal(
      parseRetryAfter(httpError(403, { retry_after_s: 87 })),
      null,
    );
  });

  it("devuelve null sin datos parseables", () => {
    assert.equal(parseRetryAfter(httpError(429, null)), null);
    assert.equal(parseRetryAfter(httpError(429, {})), null);
    assert.equal(
      parseRetryAfter(httpError(429, null, { "retry-after": "" })),
      null,
    );
  });

  it("ignora retry_after_s no numérico o ≤ 0", () => {
    assert.equal(parseRetryAfter(httpError(429, { retry_after_s: 0 })), null);
    assert.equal(parseRetryAfter(httpError(429, { retry_after_s: -5 })), null);
    assert.equal(parseRetryAfter(httpError(429, { retry_after_s: "87" })), null);
  });

  it("redondea hacia arriba fracciones de segundo", () => {
    assert.equal(parseRetryAfter(httpError(429, { retry_after_s: 12.1 })), 13);
  });
});
