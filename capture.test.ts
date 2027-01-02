import test from "node:test";
import assert from "node:assert/strict";
import { capture } from "./capture.ts";
import Trace from "./docs/trace.js";

const id = "415310", key = "dummy-for-tests", script = "trendyol_product_detail";
const url = "https://api.datafor.dev/v1/run";
const body = { script_name: script, params: { product: id } };
const result = {
  ok: true, script,
  metadata: { product_id: id, marketplace: "trendyol.com", scraped_at: "2026-12-30T00:00:00Z" },
  product: { id, title: "Fixture", brand: "Example", currency: "TRY", color: "Krom", sizes: [], in_stock: true },
  summary: { total_offers: 1, lowest_price: 1769, winner_price: 1769 },
  offers: [{ merchant_id: 101, price: 1769, in_stock: true, free_cargo: true, is_winner: true }]
};
const neverSend: typeof fetch = async () => assert.fail("Network not allowed");

test("preview never sends, even with a key", async () => {
  assert.deepEqual(await capture([id], key, neverSend), { method: "POST", url, body });
});

test("reject malformed IDs, flags and missing key before sending", async () => {
  for (const args of [[], ["-1"], ["0"], ["1.2"], ["1".repeat(26), "--live"], [id, "--lve"], [id, "--live", "extra"]]) {
    await assert.rejects(capture(args, key, neverSend), /Usage/);
  }
  await assert.rejects(capture([id, "--live"], undefined, neverSend), /DATAFOR_API_KEY/);
});

test("only return snapshots the offline viewer can compare, with no automatic retries", async () => {
  const offer = result.offers[0];
  for (const changed of [
    { metadata: { ...result.metadata, scraped_at: "2026-12-30T00:00:00" } },
    { metadata: { ...result.metadata, simulated: true } },
    { metadata: { ...result.metadata, example_aliases: "offertrace-v1" } },
    { product: { ...result.product, sizes: ["M", "L"] } },
    { product: { ...result.product, color: " " } },
    { product: { ...result.product, in_stock: false } },
    { offers: [{ ...offer, in_stock: false }] },
    { offers: [{ ...offer, price: 100.001 }] },
    { offers: [offer, { ...offer, merchant_id: "101" }], summary: { ...result.summary, total_offers: 2 } }
  ]) {
    let calls = 0;
    await assert.rejects(capture([id, "--live"], key, async () => {
      calls++;
      return Response.json({ result: { ...result, ...changed } });
    }), { message: "Unexpected product response. No snapshot saved." });
    assert.equal(calls, 1);
  }
  await assert.rejects(capture([id, "--live"], key, async () =>
    Response.json({ ok: false, error: key, result })), /Unexpected product response/);
});

test("captured JSON survives a viewer round trip with a long seller ID and a one-kuruş drop", async () => {
  const merchant_id = "9007199254740993";
  async function fixture(scraped_at: string, price: number) {
    const data = await capture([id, "--live"], key, async () => Response.json({
      result: {
        ...result,
        metadata: { ...result.metadata, scraped_at },
        offers: [{ ...result.offers[0], merchant_id, price }],
        summary: { total_offers: 1, lowest_price: price, winner_price: price }
      }
    }));
    return JSON.parse(JSON.stringify(data));
  }
  const before = await fixture("2026-12-30T00:00:00Z", 1769);
  const after = await fixture("2026-12-30T03:01:00+03:00", 1768.99);
  const comparison = Trace.compare(before, after);
  assert.deepEqual(comparison.after.leaders, [merchant_id]);
  assert.equal(comparison.status, "cut");
  assert.equal(comparison.sellerDelta, -1);
});

test("one POST, no redirects, no headers or account details in the output", async () => {
  let calls = 0;
  const data = await capture([id, "--live"], key, async (endpoint, init) => {
    calls++;
    assert.equal(endpoint, url);
    assert.equal(init?.method, "POST");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("x-api-key"), key);
    assert.equal(new Headers(init?.headers).get("content-type"), "application/json");
    assert.deepEqual(JSON.parse(String(init?.body)), body);
    return Response.json({
      correlation_id: "omit", balance_after: 92,
      result: { ...result, usage: {}, metadata: { ...result.metadata, request_id: "omit" },
        offers: [{ ...result.offers[0], merchant_name: "omit" }] }
    });
  });
  assert.equal(calls, 1);
  assert.deepEqual(data, result);
});

test("do not leak errors or retry failed requests", async () => {
  let calls = 0;
  for (const status of [202, 401, 402, 429, 500]) {
    await assert.rejects(capture([id, "--live"], key, async () => {
      calls++;
      return new Response(key, { status });
    }), { message: `Datafor.dev returned HTTP ${status}. No retry.` });
  }
  assert.equal(calls, 5);
  await assert.rejects(capture([id, "--live"], key, async () => { throw new Error(key); }),
    { message: "Request failed. Check run status before retrying to avoid duplicate charges." });
});

test("reject unexpected payloads, partial offers, product mismatches and echoed secrets", async () => {
  for (const changed of [{ ok: false }, { script: "wrong" }, { offers: [] }, { offers: [{}] },
    { product: { ...result.product, id: "5" } }, { product: { ...result.product, title: key } }]) {
    await assert.rejects(capture([id, "--live"], key, async () =>
      Response.json({ result: { ...result, ...changed } })), /Unexpected product response/);
  }
  await assert.rejects(capture([id, "--live"], key, async () => new Response("not json")), /Unexpected/);
});
