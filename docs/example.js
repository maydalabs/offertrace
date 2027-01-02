// Datafor.dev public Playground, Trendyol #415310. Prices in response order.
// Re-keyed with local aliases. The only observation is the FIRST snapshot.
// No merchant names, product images, account metadata or request IDs.
const Example = (() => {
  const prices = [
    1769, 1784, 1784.4, 1870, 1899, 1990, 1999, 2099, 2099.9, 2199, 2199, 2199, 2299.9, 2349, 2399, 2435,
    2475, 2500, 2499, 2503.9, 2499, 2500, 2499, 2555, 2589, 2699, 2745, 2779, 2890, 2899, 2899, 2899,
    3070.2, 3218.85, 3800, 3889.12, 4409.2, 4409.2, 4999,
  ];
  const base = {
    ok: true,
    script: 'trendyol_product_detail',
    metadata: {
      example_aliases: 'offertrace-v1',
      product_id: '415310',
      marketplace: 'trendyol.com',
      scraped_at: '2026-12-30T00:21:02.664Z',
    },
    product: {
      id: '415310',
      title: 'OK004 Okka Minio',
      brand: 'Arzum',
      currency: 'TRY',
      color: 'Krom',
      sizes: [],
      in_stock: true,
    },
    summary: { total_offers: 39, lowest_price: 1769, winner_price: 1769 },
    offers: prices.map((price, i) => ({
      merchant_id: i + 1,
      price,
      in_stock: true,
      free_cargo: i !== 2,
      is_winner: i === 0,
    })),
  };
  function scenario(which) {
    const b = structuredClone(base);
    b.metadata.simulated = true;
    b.metadata.scraped_at = '2026-12-30T01:21:02.664Z'; // simulated next check
    const [a, second] = b.offers;
    switch (which) {
      case 'switch':
        b.offers.push({
          merchant_id: 40,
          price: 1649,
          in_stock: true,
          free_cargo: true,
          is_winner: false,
        });
        break;
      case 'cut':
        a.price = 1649;
        break;
      case 'both':
        a.price = 1709;
        second.price = 1649;
        break;
      case 'out':
        a.price = 1549;
        a.in_stock = false;
        break;
      case 'tie':
        second.price = b.offers[2].price = 1649;
        break;
      case 'missing':
        b.offers.shift();
        second.price = 1649;
        second.is_winner = true;
        break;
      default:
        throw new Error('Unknown example.');
    }
    // Keep the simulated featured offer independent of the computed minimum.
    if (!a.in_stock) {
      a.is_winner = false;
      second.is_winner = true;
    }
    b.summary = {
      total_offers: b.offers.length,
      lowest_price: Math.min(...b.offers.filter((o) => o.in_stock).map((o) => o.price)),
      winner_price: b.offers.find((o) => o.is_winner).price,
    };
    return [base, b];
  }
  return { base, scenario };
})();
if (typeof module !== 'undefined') module.exports = Example;
