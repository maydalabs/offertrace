# Offertrace

**Did the price drop, or did the seller change?**

A price alert says this coffee maker is ₺120 cheaper. Should it say “your seller cut the price”? Follow the merchant ID and the same ₺120 drop has two different explanations.

[Open the demo](https://maydalabs.github.io/offertrace/#work) · [Watch 60 seconds](https://maydalabs.github.io/offertrace/#walkthrough) · [Transcript](docs/transcript.txt) · [See the Datafor.dev endpoint](https://datafor.dev/docs/api#trendyol_product_detail)

## Try it in a minute

Open `docs/index.html` locally after cloning or extracting the repository. No build, sign-in, network request or API key is needed to compare the examples. Pick **New seller**, then **Price cut**. The amount stays the same. Watch who is offering it. Use **Inspect JSON** to see the decision and both inputs.

| Simulation | Lowest available price | Original seller | What an alert can say |
|---|---:|---:|---|
| New seller | ₺1,649 | ₺1,769 | A new lower offer appeared. |
| Price cut | ₺1,649 | ₺1,649 | The same seller cut ₺120. |
| Both | ₺1,649 | ₺1,709 | The first seller cut ₺60 and another undercut it by ₺60. |
| Out of stock | ₺1,784 | Unavailable | The ₺1,549 listing is unavailable. The cheapest purchasable offer rose ₺15. |

## Run it in a terminal

Node.js 22.20 or newer. No dependencies. Run these offline commands from the repository root.

```sh
node compare.cjs switch
node compare.cjs cut
node compare.cjs both
node compare.cjs out
node --test trace.test.js capture.test.ts
node capture.ts 415310
```

The last command previews the POST body. To fetch your own data, supply `DATAFOR_API_KEY` in your shell environment. Keep it and your captures outside this project. The browser never needs a key. Each successful live product lookup uses one credit under the [published terms](https://datafor.dev/products/trendyol-api). The CLI never retries automatically.

```sh
node capture.ts 415310 --live > ../earlier.json
# Run the second command later.
node capture.ts 415310 --live > ../later.json
node compare.cjs ../earlier.json ../later.json
```

Alternatively, save the raw product-detail JSON from the [public Playground](https://datafor.dev/playground) twice at different times. Use **Compare your JSON** to read those files locally. Both the direct result and the `/v1/run` wrapper are accepted. The viewer keeps the active comparison in memory only. Reselect a sample or close the tab to discard it. Do not mix a re-keyed example with a fresh response.

## How to interpret an alert

[`docs/trace.js`](docs/trace.js) powers both the browser and the CLI. It checks identity, color, timestamps, currency, offer counts and seller identifiers. It computes the minimum among in-stock offers, in integer kuruş, independently of the featured offer and list price. It then finds the original low seller in the later snapshot. Ties prevent attribution. A missing seller, a stockout and an unchanged price produce different results.

`market_change` and `previous_seller_change` are signed TRY amounts. A negative value means a price fell. `previous_seller_cut` is null when the original price cannot be compared confidently. For a seller-specific discount notification, require `previous_seller_cut === true`. For a cheaper available offer, test `market_change < 0`.

This example deliberately supports a single color with no size options. It ignores delivery fees and coupons. It compares returned listings only. A seller missing from the first observation may have sold the product before. The result cannot prove why an offer changed or how long it lasted.

## What was observed

On 30 December 2026 at 00:21 UTC, one public Datafor.dev Playground run of `trendyol_product_detail` returned 39 distinct sellers for [Trendyol product 415310](https://www.trendyol.com/arzum/ok004-okka-minio-turk-kahvesi-makinesi-tasma-onleyici-sistem-4-fincan-kapasiteli-krom-p-415310). The cheapest and featured offers were both ₺1,769. The highest returned price was ₺4,999.

[`docs/example.js`](docs/example.js) preserves those observed prices and stock flags. The title is shortened and merchant IDs have been replaced with local aliases. Names, images, session data and unused fields are omitted. All later offers, timestamps and changes are simulated. The artwork is illustrative.

Independent example by Mehmet Emin Mayda · MaydaLabs. Built with AI assistance.
