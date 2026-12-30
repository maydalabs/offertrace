const { test } = require('node:test');
const assert = require('node:assert/strict');
const { base, scenario } = require('./docs/example.js');
const { read, compare, report } = require('./docs/trace.js');
function pair() { return structuredClone(scenario('cut')); }
test('the example retains 39 distinct offers with one low at 1769 TRY',()=>{
  const s=read(base);
  assert.equal(s.sellers.size,39);
  assert.equal(s.low,176900);
  assert.deepEqual(s.leaders,['1']);
  assert.equal(s.sorted.at(-1).price,499900);
});
for (const [name,market,seller,changed] of [
  ['switch',-120,0,true],['cut',-120,-120,false],['both',-120,-60,true],['out',15,null,true]
]) test(name+' separates the two prices',()=>{
  const [a,b]=scenario(name);
  const out=report(compare({result:a},b));
  assert.equal(out.status,name);
  assert.equal(out.market_change,market);
  assert.equal(out.previous_seller_change,seller);
  assert.equal(out.previous_seller_cut,seller===null ? null : seller<0);
  assert.equal(out.seller_changed,changed);
});
test('offer order, featured seller, original price and summary cannot override the in-stock low',()=>{
  const [a,b]=scenario('switch');
  b.offers[0].original_price=3000;
  b.summary.lowest_price=44;
  b.offers.reverse();
  const s=compare(a,b);
  assert.deepEqual(s.after.leaders,['40']);
  assert.equal(s.sellerDelta,0);
});
test('a tied low on either side prevents arbitrary attribution',()=>{
  for (const side of [0,1]) {
    const p=pair(); p[side].offers[1].price=p[side].offers[0].price;
    const r=report(compare(...p));
    assert.equal(r.status,'tie');
    assert.equal(r.seller_changed,null);
    assert.equal(r.previous_seller_cut,null);
    assert.equal(r.market_change,-120);
  }
});
test('absence is different from a recorded stockout',()=>{
  const [a,b]=pair();b.offers.shift();b.summary.total_offers--;
  assert.equal(compare(a,b).status,'missing');
  assert.equal(compare(a,b).sellerDelta,null);
});
test('price arithmetic handles one kuruş and integer IDs supplied as text',()=>{
  const [a,b]=pair();b.offers[0].price=1768.99;b.offers[0].merchant_id='1';
  assert.equal(report(compare(a,b)).previous_seller_change,-0.01);
  b.offers[0].price=1769;
  assert.equal(compare(a,b).status,'flat');
  b.offers[0].price=1770;
  assert.equal(compare(a,b).status,'up');
});
for (const [why, change] of [
  ['mismatched ID', b=>b.product.id='1'],
  ['another product', b=>b.product.id=b.metadata.product_id='987'],
  ['another color',b=>b.product.color='Siyah'],
  ['size options',b=>b.product.sizes=['S','L']],
  ['other currency',b=>b.product.currency='EUR'],
  ['seller repeated',b=>b.offers[1].merchant_id=1],
  ['incomplete result',b=>b.offers.pop()],
  ['all sellers unavailable',b=>b.offers.forEach(o=>o.in_stock=false)],
  ['invalid stock',b=>b.offers[0].in_stock='false'],
  ['wrong script',b=>b.script='trendyol_search'],
  ['negative price',b=>b.offers[0].price=-0.01],
  ['fractional kuruş',b=>b.offers[0].price=12.345],
  ['unknown time zone',b=>b.metadata.scraped_at='2026-12-30T01:00:00'],
  ['same timestamp',b=>b.metadata.scraped_at=base.metadata.scraped_at],
  ['aliased and original IDs',b=>delete b.metadata.example_aliases],
  ['failed response',b=>b.ok=false]
]) test('refuses '+why,()=>{const [a,b]=pair();change(b);assert.throws(()=>compare(a,b));});
test('comparison cannot run backwards',()=>assert.throws(()=>compare(...pair().reverse()),/earlier/));
