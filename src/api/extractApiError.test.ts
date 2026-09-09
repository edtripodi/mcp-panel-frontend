import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AxiosError } from "axios";
import { extractApiError } from "./extractApiError.ts";

/** Arma un `AxiosError` con response, que es la forma en que llegan los
 *  errores del MCP al FE. */
function httpError(status: number, data: unknown): AxiosError {
  const err = new AxiosError("Request failed");
  // @ts-expect-error — construimos la response mínima que lee el parser.
  err.response = { status, data };
  return err;
}

describe("extractApiError — hint del backend", () => {
  it("propaga el `hint` del payload en un 403 con code pelado", () => {
    // Éste es el payload real de `/pipeline/runs/{plan_id}` cuando el caller
    // no puede ver el ticket. El hint enumera las TRES vías de acceso; sin
    // él, el usuario sólo veía "forbidden".
    const err = httpError(403, {
      error: "forbidden",
      plan_id: 2398,
      hint: "necesitás ser author/assignee del ticket, read_full del backend, o admin",
    });
    const out = extractApiError(err);
    assert.equal(
      out.hint,
      "necesitás ser author/assignee del ticket, read_full del backend, o admin",
    );
    assert.equal(out.code, "forbidden");
    assert.equal(out.status, 403);
  });

  it("no deja `forbidden` como mensaje visible", () => {
    const out = extractApiError(httpError(403, { error: "forbidden" }));
    assert.equal(out.message, "No tenés permiso para ver esto.");
    // El code sigue disponible: hay consumers que ramifican por él.
    assert.equal(out.code, "forbidden");
  });

  it("el hint del payload le gana al copy genérico de missing_capability", () => {
    const out = extractApiError(httpError(403, {
      error: "missing_capability",
      capability: "read_plans",
      hint: "pedíselo al tech_lead de gotita",
    }));
    assert.equal(out.hint, "pedíselo al tech_lead de gotita");
  });

  it("sin hint, missing_capability conserva su copy accionable", () => {
    const out = extractApiError(httpError(403, {
      error: "missing_capability",
      capability: "read_plans",
    }));
    assert.match(out.hint ?? "", /admin/);
  });

  it("propaga el hint también en payloads DRF `{detail}`", () => {
    const out = extractApiError(httpError(400, {
      detail: "Rango inválido",
      hint: "el `until` es exclusivo",
    }));
    assert.equal(out.message, "Rango inválido");
    assert.equal(out.hint, "el `until` es exclusivo");
  });

  it("ignora un hint vacío o en blanco en vez de renderizar una línea muda", () => {
    assert.equal(extractApiError(httpError(403, { error: "x", hint: "" })).hint, undefined);
    assert.equal(extractApiError(httpError(403, { error: "x", hint: "   " })).hint, undefined);
    assert.equal(extractApiError(httpError(403, { error: "x", hint: 42 })).hint, undefined);
  });
});

describe("extractApiError — códigos de dominio", () => {
  it("NO traduce codes con información propia", () => {
    // `executor_disabled` y `run_not_found` dicen algo que el status no dice.
    // Traducirlos a un mensaje genérico perdería el dato, y hay consumers que
    // muestran `message` crudo.
    assert.equal(
      extractApiError(httpError(503, { error: "executor_disabled" })).message,
      "executor_disabled",
    );
    assert.equal(
      extractApiError(httpError(404, { error: "run_not_found" })).message,
      "run_not_found",
    );
  });

  it("mantiene la convención `code: detail` cuando viene detail", () => {
    const out = extractApiError(httpError(400, {
      error: "invalid_sprint_id",
      detail: "no numérico",
    }));
    assert.equal(out.message, "invalid_sprint_id: no numérico");
  });

  it("detail le gana a la traducción de un code pelado", () => {
    const out = extractApiError(httpError(403, {
      error: "forbidden",
      detail: "el ticket es de otro team",
    }));
    assert.equal(out.message, "forbidden: el ticket es de otro team");
  });
});

describe("extractApiError — fallbacks", () => {
  it("scope_not_accessible sigue con su mensaje compuesto", () => {
    const out = extractApiError(httpError(403, {
      error: "scope_not_accessible",
      scope_type: "service",
      scope_id: "gotita",
      required_role: "read_full",
    }));
    assert.match(out.message, /service:gotita/);
    assert.match(out.message, /read_full/);
  });

  it("un 403 sin payload cae al copy genérico por status", () => {
    const out = extractApiError(httpError(403, null));
    assert.equal(out.message, "No tenés permiso para esta acción.");
  });

  it("Error común y valores sueltos no explotan", () => {
    assert.equal(extractApiError(new Error("boom")).message, "boom");
    assert.equal(extractApiError("boom").message, "boom");
  });
});
