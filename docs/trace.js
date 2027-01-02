// Node and the browser run this same comparison. All arithmetic is in kuruş.
const Trace = (() => {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  const id = (n) => {
    check(
      (typeof n === 'string' && /^[1-9]\d{0,24}$/.test(n)) || (Number.isSafeInteger(n) && n > 0),
      'A product or seller ID is missing or invalid.',
    );
    return String(n);
  };
  function money(n) {
    const value = Math.round(n * 100);
    check(
      typeof n === 'number' && Number.isSafeInteger(value) && value > 0 && n === value / 100,
      'Each offer needs a positive TRY price with at most two decimal places.',
    );
    return value;
  }
  function read(raw, reference) {
    // The public Playground displays the result directly. /v1/run wraps it.
    const r = raw?.result ?? raw;
    const m = r?.metadata,
      p = r?.product;
    check(
      raw?.ok !== false &&
        r?.ok === true &&
        r?.script === 'trendyol_product_detail' &&
        m?.marketplace === 'trendyol.com',
      'Expected a successful Trendyol product detail result.',
    );
    check(id(m.product_id) === id(p?.id), 'The product IDs disagree.');
    const timestamp = typeof m.scraped_at === 'string' && m.scraped_at;
    const iso =
      timestamp &&
      /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(
        timestamp,
      );
    const time = Date.parse(timestamp);
    // Date.parse silently rolls invalid dates such as 31 February into March.
    check(
      iso &&
        Number.isFinite(time) &&
        Number.isFinite(Date.parse(iso[1])) &&
        new Date(iso[1]).toISOString().slice(0, 10) === iso[1],
      'A valid timestamp with a timezone is required.',
    );
    check(m.simulated == null || typeof m.simulated === 'boolean', 'Invalid simulation marker.');
    check(
      m.example_aliases == null || m.example_aliases === 'offertrace-v1',
      'Unknown merchant ID scheme.',
    );
    check(p.currency === 'TRY', 'Only Turkish lira (TRY) is supported.');
    check(
      Array.isArray(p.sizes) && p.sizes.length === 0 && typeof p.color === 'string' && p.color.trim(),
      'Choose one color with no size options. A product ID alone cannot establish the variant.',
    );
    check(
      Array.isArray(r.offers) &&
        r.offers.length > 0 &&
        r.offers.length <= 2000 &&
        r.summary?.total_offers === r.offers.length,
      'Offer count is missing, incomplete or out of range.',
    );
    const sellers = new Map();
    for (const row of r.offers) {
      const seller = id(row?.merchant_id);
      check(!sellers.has(seller), 'Duplicate seller ID. Check the product variant before comparing.');
      check(typeof row.in_stock === 'boolean', 'Every offer needs a known stock status.');
      sellers.set(seller, {
        id: seller,
        price: money(row.price),
        stock: row.in_stock,
        winner: row.is_winner === true,
      });
    }
    const sorted = [...sellers.values()].sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
    const eligible = sorted.filter((o) => o.stock);
    check(eligible.length && p.in_stock === true, 'No confirmed in-stock product to compare.');
    const low = eligible[0].price;
    const snapshot = {
      aliases: m.example_aliases ?? null,
      product: id(p.id),
      color: p.color.trim(),
      time,
      sellers,
      sorted,
      low,
      source: m.simulated ? 'simulated' : 'unverified',
      leaders: eligible.filter((s) => s.price === low).map((s) => s.id),
    };
    // An imported label alone cannot establish that these were observed prices.
    if (!m.simulated && reference && snapshot.aliases) {
      const ref = read(reference);
      if (
        snapshot.aliases === ref.aliases &&
        time === ref.time &&
        snapshot.product === ref.product &&
        snapshot.color === ref.color &&
        sellers.size === ref.sellers.size &&
        sorted.every((o) => {
          const expected = ref.sellers.get(o.id);
          return expected && o.price === expected.price && o.stock === expected.stock;
        })
      )
        snapshot.source = 'observed_example';
    }
    return snapshot;
  }
  function compare(a, b, reference) {
    const before = read(a, reference),
      after = read(b, reference);
    check(
      before.aliases === after.aliases,
      'Use two examples or two original files. Do not mix anonymized and live IDs.',
    );
    check(
      before.product === after.product && before.color === after.color,
      'Use the same product and color in both snapshots.',
    );
    check(before.time < after.time, 'Select the earlier snapshot first and a later one second.');
    const delta = after.low - before.low;
    if (before.leaders.length > 1 || after.leaders.length > 1)
      return { before, after, delta, status: 'tie', sellerDelta: null, switched: null };
    const was = before.leaders[0],
      now = after.leaders[0];
    const previous = after.sellers.get(was);
    const switched = was !== now;
    const sellerDelta = previous?.stock ? previous.price - before.low : null;
    // A new low and a price cut by the previous leader are separate facts.
    let status;
    if (switched && sellerDelta === null) status = previous ? 'out' : 'missing';
    else if (switched) status = sellerDelta < 0 ? 'both' : 'switch';
    else status = delta < 0 ? 'cut' : delta > 0 ? 'up' : 'flat';
    return { before, after, delta, status, switched, sellerDelta };
  }
  // Parse one ungrouped TRY amount. Both separators work with a Turkish keyboard.
  function threshold(value) {
    const parts = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(String(value).trim());
    const amount = parts && Number(parts[1]) * 100 + Number((parts[2] || '').padEnd(2, '0'));
    check(amount > 0, 'Enter a positive amount with up to two decimal places, for example 60.50.');
    return amount;
  }
  // The market can be measured even when the previous seller cannot be identified.
  function alerts(r, minimum = 10000, scope = 'market') {
    check(Number.isSafeInteger(minimum) && minimum > 0, 'The threshold must be positive integer kuruş.');
    check(scope === 'market' || scope === 'seller', 'Choose market or seller.');
    function decide(change) {
      if (change === null) return { would_alert: false, reason: r.status };
      const hit = -change >= minimum;
      return {
        would_alert: hit,
        reason: hit ? 'threshold_met' : change >= 0 ? 'no_drop' : 'below_threshold',
      };
    }
    return {
      watch: scope,
      minimum_drop: minimum / 100,
      market: decide(r.delta),
      seller: decide(r.sellerDelta),
    };
  }
  function report(comparison, minimum, scope) {
    const { before, after, status, delta, switched, sellerDelta } = comparison;
    const snapshot = (s) => ({
      lowest: s.low / 100,
      merchant_ids: s.leaders,
      scraped_at: new Date(s.time).toISOString(),
      source: s.source,
      id_scheme: s.aliases || 'merchant_id',
    });
    return {
      product_id: before.product,
      currency: 'TRY',
      status,
      before: snapshot(before),
      after: snapshot(after),
      market_change: delta / 100,
      seller_changed: switched,
      previous_seller_change: sellerDelta === null ? null : sellerDelta / 100,
      previous_seller_cut: sellerDelta === null ? null : sellerDelta < 0,
      alerts: alerts(comparison, minimum, scope),
    };
  }
  return { read, compare, report, threshold, alerts };
})();
if (typeof module !== 'undefined') module.exports = Trace;
