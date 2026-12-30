// Node 22.20+. Preview by default. Each explicit --live run requests one product (1 credit).
const url = "https://api.datafor.dev/v1/run";
const script = "trendyol_product_detail";

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Unexpected product response. No snapshot saved.");
}
function record(value: unknown): Record<string, unknown> {
  check(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

// Only copy fields used in the comparison. Exclude usage, request IDs and seller names.
function snapshot(payload: unknown, id: string) {
  const r = record(record(payload).result);
  check(r.ok === true && r.script === script && Array.isArray(r.offers));
  const { product_id, marketplace, scraped_at } = record(r.metadata);
  check(String(product_id) === id && marketplace === "trendyol.com");
  check(typeof scraped_at === "string" && Number.isFinite(Date.parse(scraped_at)));
  const { title, brand, currency, color, sizes, in_stock } = record(r.product);
  check(String(record(r.product).id) === id && currency === "TRY" && typeof title === "string");
  check(typeof in_stock === "boolean" && (brand === null || typeof brand === "string"));
  check((color === null || typeof color === "string") && Array.isArray(sizes));
  check(sizes.every(size => typeof size === "string" || typeof size === "number"));
  const { total_offers, lowest_price, winner_price } = record(r.summary);
  check(total_offers === r.offers.length);
  check([lowest_price, winner_price].every(n => n === null || Number.isFinite(n)));
  const offers = r.offers.map((entry: unknown) => {
    const { merchant_id, price, in_stock, free_cargo, is_winner } = record(entry);
    check(typeof merchant_id === "number" && Number.isSafeInteger(merchant_id) && merchant_id > 0);
    check(typeof price === "number" && Number.isFinite(price) && price > 0);
    check([in_stock, free_cargo, is_winner].every(b => typeof b === "boolean"));
    return { merchant_id, price, in_stock, free_cargo, is_winner };
  });
  return {
    ok: true, script,
    metadata: { product_id: id, marketplace, scraped_at },
    product: { id, title, brand, currency, color, sizes, in_stock },
    summary: { total_offers, lowest_price, winner_price }, offers
  };
}

export async function capture(args: string[], key: string | undefined, send: typeof fetch) {
  const [id, flag] = args;
  if (!id || !/^[1-9]\d*$/.test(id) || args.length > 2 || (flag !== undefined && flag !== "--live")) {
    throw new Error("Usage: node capture.ts PRODUCT_ID [--live]");
  }
  const body = { script_name: script, params: { product: id } };
  if (!flag) return { method: "POST", url, body };
  if (!key?.trim()) throw new Error("Set DATAFOR_API_KEY in the environment before using --live.");
  let response: Response;
  try {
    response = await send(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(70_000),
      headers: { "content-type": "application/json", "x-api-key": key.trim() },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error("Request failed. Check run status before retrying to avoid duplicate charges.");
  }
  if (response.status !== 200) throw new Error(`Datafor.dev returned HTTP ${response.status}. No retry.`);
  const result = snapshot(await response.json().catch(() => null), id);
  check(!JSON.stringify(result).includes(key.trim()));
  return result;
}

if (import.meta.main) {
  try {
    const output = await capture(process.argv.slice(2), process.env.DATAFOR_API_KEY, fetch);
    console.log(JSON.stringify(output, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Capture failed.");
    process.exitCode = 1;
  }
}
