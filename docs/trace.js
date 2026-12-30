// Node and the browser run this same comparison. All arithmetic is in kuruş.
const Trace = (() => {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  const id = n => {
    check((typeof n === 'string' && /^[1-9]\d{0,24}$/.test(n)) ||
          (Number.isSafeInteger(n) && n > 0), 'A product or seller ID is missing or invalid.');
    return String(n);
  };
  function money(n) {
    const value = Math.round(n * 100);
    check(typeof n === 'number' && Number.isSafeInteger(value) && value > 0 &&
          n === value / 100, 'Each offer needs a positive TRY price with at most two decimal places.');
    return value;
  }
  function read(raw) {
    // The public Playground displays the result directly. /v1/run wraps it.
    const r = raw?.result ?? raw;
    const m = r?.metadata, p = r?.product;
    check(raw?.ok !== false && r?.ok === true && r?.script === 'trendyol_product_detail'
       && m?.marketplace === 'trendyol.com', 'Expected a successful Trendyol product detail result.');
    check(id(m.product_id) === id(p?.id), 'The product IDs disagree.');
    const time = Date.parse(m.scraped_at);
    check(Number.isFinite(time) && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(m.scraped_at),
      'A timestamp with a timezone is required.');
    check(p.currency === 'TRY', 'Only Turkish lira (TRY) is supported.');
    check(Array.isArray(p.sizes) && p.sizes.length === 0 && typeof p.color === 'string' && p.color.trim(),
      'Choose one color with no size options. A product ID alone cannot establish the variant.');
    check(Array.isArray(r.offers) && r.offers.length > 0 && r.offers.length <= 2000 &&
      r.summary?.total_offers === r.offers.length, 'Offer count is missing, incomplete or out of range.');
    const sellers = new Map();
    for (const row of r.offers) {
      const seller = id(row?.merchant_id);
      check(!sellers.has(seller), 'Duplicate seller ID. Check the product variant before comparing.');
      check(typeof row.in_stock === 'boolean', 'Every offer needs a known stock status.');
      sellers.set(seller, {id:seller, price:money(row.price), stock:row.in_stock, winner:row.is_winner === true});
    }
    const sorted = [...sellers.values()].sort((a,b) => a.price - b.price || a.id.localeCompare(b.id));
    const eligible = sorted.filter(o => o.stock);
    check(eligible.length && p.in_stock === true, 'No confirmed in-stock product to compare.');
    const low = eligible[0].price;
    return {aliases:m.example_aliases ?? null, product:id(p.id), color:p.color.trim(), time, sellers, sorted, low,
      leaders:eligible.filter(s => s.price === low).map(s => s.id)};
  }
  function compare(a, b) {
    const before = read(a), after = read(b);
    check(before.aliases === after.aliases, 'Use two examples or two original files. Do not mix anonymized and live IDs.');
    check(before.product === after.product && before.color === after.color, 'Use the same product and color in both snapshots.');
    check(before.time < after.time, 'Select the earlier snapshot first and a later one second.');
    const delta = after.low - before.low;
    if (before.leaders.length > 1 || after.leaders.length > 1)
      return {before, after, delta, status:'tie', sellerDelta:null, switched:null};
    const was = before.leaders[0], now = after.leaders[0];
    const previous = after.sellers.get(was);
    const switched = was !== now;
    const sellerDelta = previous?.stock ? previous.price - before.low : null;
    // A new low and a price cut by the previous leader are separate facts.
    let status;
    if (switched && sellerDelta === null) status = previous ? 'out' : 'missing';
    else if (switched) status = sellerDelta < 0 ? 'both' : 'switch';
    else status = delta < 0 ? 'cut' : delta > 0 ? 'up' : 'flat';
    return {before, after, delta, status, switched, sellerDelta};
  }
  // Machine-readable trace for alert consumers. Negative amounts mean decreases.
  function report({before,after,status,delta,switched,sellerDelta}) {
    return {
      product_id:before.product, currency:'TRY', status,
      before:{lowest:before.low/100, merchant_ids:before.leaders},
      after:{lowest:after.low/100, merchant_ids:after.leaders},
      market_change:delta/100, seller_changed:switched,
      previous_seller_change:sellerDelta===null ? null : sellerDelta/100,
      previous_seller_cut:sellerDelta===null ? null : sellerDelta<0
    };
  }
  return {read, compare, report};
})();
if (typeof module !== 'undefined') module.exports = Trace;
