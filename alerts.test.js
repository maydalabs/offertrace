const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const Trace = require('./docs/trace.js');
const { scenario, base } = require('./docs/example.js');
const run = (name) => Trace.compare(...scenario(name), base);

for (const [name, market, seller, reason] of [
  ['switch', true, false, 'no_drop'],
  ['cut', true, true, 'threshold_met'],
  ['both', true, false, 'below_threshold'],
  ['out', false, false, 'out'],
  ['tie', true, false, 'tie'],
  ['missing', true, false, 'missing'],
]) {
  test(name + ' gives independent market and original seller decisions at ₺100', () => {
    const r = run(name);
    assert.equal(r.status, name);
    const a = Trace.alerts(r);
    assert.equal(a.market.would_alert, market);
    assert.equal(a.seller.would_alert, seller);
    assert.equal(a.seller.reason, reason);
    assert.equal(r.after.low, name === 'out' ? 178400 : 164900);
    if (name === 'tie') assert.deepEqual(r.after.leaders, ['2', '3']);
    if (['tie', 'out', 'missing'].includes(name)) assert.equal(r.sellerDelta, null);
  });
}
test('split case crosses the two thresholds independently to the kuruş', () => {
  const r = run('both');
  assert.equal(Trace.alerts(r, 6000).seller.would_alert, true);
  assert.equal(Trace.alerts(r, 6001).seller.would_alert, false);
  assert.equal(Trace.alerts(r, 12000).market.would_alert, true);
  assert.equal(Trace.alerts(r, 12001).market.would_alert, false);
  assert.equal(Trace.report(r, 6000, 'seller').alerts.watch, 'seller');
});
test('a tie on the first snapshot also blocks seller attribution', () => {
  const pair = structuredClone(scenario('cut'));
  pair[0].offers[1].price = 1769;
  const a = Trace.alerts(Trace.compare(...pair));
  assert.equal(a.seller.reason, 'tie');
  assert.equal(a.market.would_alert, true);
});
test('availability changes cannot pass off an unavailable price as a cut', () => {
  const r = run('out');
  assert.equal(r.delta, 1500);
  assert.equal(Trace.alerts(r, 1).market.reason, 'no_drop');
  assert.equal(Trace.report(r).previous_seller_cut, null);
});
test('positive TRY input accepts decimal comma and rejects ambiguous or invalid rules', () => {
  for (const [s, n] of [
    ['0.01', 1],
    ['10,1', 1010],
    ['100', 10000],
    ['15.99', 1599],
  ])
    assert.equal(Trace.threshold(s), n);
  for (const s of ['', '0', '0.00', '-50', '1.001', '1e2', '1,000', '1 000', '1.', 'NaN', '1000000000'])
    assert.throws(() => Trace.threshold(s));
  for (const n of [0, -1, 1.2, Infinity, NaN]) assert.throws(() => Trace.alerts(run('cut'), n));
  assert.throws(() => Trace.alerts(run('cut'), 100, 'typo'));
});
test('round-tripping aliased examples retains dates, simulation and both decisions', () => {
  const pair = scenario('missing');
  const reimported = JSON.parse(JSON.stringify(pair)).map((result) => ({ result }));
  const r = Trace.report(Trace.compare(...reimported, base));
  assert.deepEqual(r, Trace.report(run('missing')));
  assert.equal(r.before.source, 'observed_example');
  assert.equal(r.after.source, 'simulated');
  assert.equal(r.before.id_scheme, 'offertrace-v1');
  assert.equal(r.before.scraped_at, base.metadata.scraped_at);
  assert.equal(r.after.scraped_at, pair[1].metadata.scraped_at);
  assert.equal(r.seller_changed, true);
});
test('an arbitrary file cannot claim to be the observed example by copying metadata', () => {
  const [a, b] = structuredClone(scenario('cut'));
  a.offers[15].price = 2100;
  assert.equal(Trace.compare(a, b, base).before.source, 'unverified');
  delete b.metadata.simulated;
  b.metadata.source = 'observed_example';
  assert.equal(Trace.compare(a, b, base).after.source, 'unverified');
  delete a.metadata.example_aliases;
  delete b.metadata.example_aliases;
  assert.equal(Trace.compare(a, b, base).before.source, 'unverified');
  b.metadata.simulated = 'false';
  assert.throws(() => Trace.read(b));
});
test('reject calendar rollovers while allowing a leap day with a timezone', () => {
  const a = structuredClone(base);
  for (const date of ['2027-02-29', '2027-02-31', '2026-13-30', '2026-04-31']) {
    a.metadata.scraped_at = date + 'T12:23:00Z';
    assert.throws(() => Trace.read(a), /timestamp/);
  }
  a.metadata.scraped_at = '2028-02-29T12:00:00+03:00';
  assert.equal(Trace.read(a).time, Date.parse('2028-02-29T09:00:00Z'));
});
test('the CLI and browser share the same report for a custom rule', () => {
  const output = execFileSync(
    process.execPath,
    [join(__dirname, 'compare.cjs'), 'both', '--drop', '60,01', '--watch', 'seller'],
    { encoding: 'utf8' },
  );
  assert.deepEqual(JSON.parse(output), Trace.report(run('both'), 6001, 'seller'));
});
