# Offertrace

**Did the price drop, or did the seller change?**

A coffee maker was ₺1,769. Now it’s ₺1,649. A shopper asked for an alert when **their seller** drops the price by ₺100. Should the app send it?

[Try the alert rules](https://maydalabs.github.io/offertrace/#work) · [Watch the 80-second walkthrough](https://maydalabs.github.io/offertrace/#walkthrough) · [Read the transcript](docs/transcript.txt) · [Check the tests](.github/workflows/ci.yml)

[![Offertrace compares a ₺120 market drop with a ₺60 cut by the original seller. Only the market alert fires at ₺100.](docs/offertrace.png)](https://maydalabs.github.io/offertrace/#work)

## Try the one-kuruş test

1. Choose **Both**. Seller A drops to ₺1,709. Seller B offers ₺1,649. The market has fallen ₺120, but A has cut only ₺60.
2. Switch from **Any seller** to **Original seller**. At ₺100, the first rule would alert and the second would stay quiet.
3. Set the minimum to **60**. Both rules now qualify. Enter **60.01** and the original seller misses by one kuruş.
4. Open **Inspect JSON** to see both decisions, their reasons and the command that reproduces the result.

The demo runs in your browser. It previews notifications without subscribing you or sending anything. Open [docs/index.html](docs/index.html) from a local copy to run it offline.

## Six ways the next check could go

These are simulations at a ₺100 threshold. The starting price is the lowest available offer in one recorded snapshot.

| Next snapshot | New low | Original seller A | Any seller | Original seller |
| --- | ---: | ---: | --- | --- |
| New seller | ₺1,649 | ₺1,769 | Alert | No alert |
| Price cut | ₺1,649 | ₺1,649 | Alert | Alert |
| Both | ₺1,649 | ₺1,709 | Alert | No alert |
| Out of stock | ₺1,784 | Unavailable at ₺1,549 | No alert | On hold |
| Tied low | ₺1,649 | ₺1,769 | Alert | On hold |
| Missing seller | ₺1,649 | Absent | Alert | On hold |

**No alert** means a known price missed the threshold. **On hold** means the seller rule declines to attribute a change. It requires a unique lowest offer at each check and an in-stock price from the original seller at both times. In the tied example, A’s price is known but B and C share the low. A missing row alone cannot establish that an item sold out.

## Reproduce a decision

Use Node.js 22.20+ or 24.x. No dependencies or API key are needed for the examples or tests.

```sh
node compare.cjs both --watch seller --drop 60.01
node compare.cjs tie
node compare.cjs missing
node --test trace.test.js capture.test.ts alerts.test.js
```

[The CLI](compare.cjs) takes `switch`, `cut`, `both`, `out`, `tie`, `missing` or two JSON paths in time order. It defaults to `--watch market --drop 100`. Enter the minimum in TRY without a thousands separator. The browser and CLI accept a decimal point or comma.

[The comparison engine](docs/trace.js) uses integer kuruş. It checks the product, variant, times, available stock, offer count and seller IDs. It calculates the in-stock minimum independently of the featured offer, then follows the previous leader’s `merchant_id`. Changes in the report are signed TRY amounts. A negative value means a drop. `alerts.watch` selects the preview. Both rules return `would_alert` and a reason, so a consumer can distinguish `below_threshold` from `tie`, `out` or `missing`.

[Comparison tests](trace.test.js) cover identity and stock. [Alert tests](alerts.test.js) check both rules, exact thresholds, example round trips and CLI parity. [Capture tests](capture.test.ts) use mock responses. The [workflow](.github/workflows/ci.yml) repeats the suite and all six examples on Node 22 and 24.

## Which prices were observed?

On 30 December 2026 at 00:21 UTC, a [Datafor.dev Playground](https://datafor.dev/playground) lookup returned 39 distinct sellers for [Trendyol product 415310](https://www.trendyol.com/arzum/ok004-okka-minio-turk-kahvesi-makinesi-tasma-onleyici-sistem-4-fincan-kapasiteli-krom-p-415310). The lowest and featured prices were both ₺1,769. The highest returned price was ₺4,999.

[The example data](docs/example.js) keeps those prices and stock flags with local seller aliases. Every follow-up is simulated. The report includes timestamps, the ID scheme and a source label for each snapshot. `observed_example` means the comparison fields match the bundled observation. `simulated` records a declared simulation. Other files are `unverified`. These labels describe evidence available to the demo. They cannot authenticate a marketplace response.

## Bring two files

Use **Compare your JSON** with two [Trendyol product detail](https://datafor.dev/docs/api#trendyol_product_detail) responses. The result alone and the `/v1/run` wrapper both work. Choose the same product and color without sizes, use a timestamp with a timezone, and keep each file under 2 MB. Compare original IDs with original IDs or use two exported examples. The browser processes files in memory.

```sh
node compare.cjs ../earlier.json ../later.json --watch market --drop 120
node capture.ts 415310
```

The second command only previews the request. For a paid lookup, [the capture client](capture.ts) requires an explicit `--live` flag and `DATAFOR_API_KEY` in the terminal environment. Review [provider pricing](https://datafor.dev/products/trendyol-api) first. Each live lookup can consume credit. The client never retries automatically. Keep credentials and captures outside the repository.

This exercise compares returned listings only. It excludes shipping and coupons and cannot tell how long an offer lasted or why a merchant changed a price.

Independent work by Mehmet Emin Mayda · MaydaLabs. Built with AI assistance. [Editable cover](artwork/cover.svg).
