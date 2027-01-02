'use strict';
const el = (id) => document.getElementById(id);
const put = (id, s) => (el(id).textContent = s);
const initial = ['kicker', 'product'].map((id) => el(id).innerHTML);
const cases = [...document.querySelectorAll('[data-case]')];
let current,
  snapshots,
  result,
  expanded,
  aliases,
  imported = false;
function lira(amount) {
  const digits = amount % 100 === 0 ? 0 : 2;
  return (
    '₺' +
    (Math.abs(amount) / 100).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}
const diff = (amount) => (amount > 0 ? '+' : amount < 0 ? '−' : '') + lira(amount);
const label = (id) => 'Seller ' + aliases.get(id);
function names(before, after) {
  const m = new Map();
  // Reserve X for the first new entrant. A seller keeps the same alias in both views.
  const newSeller = after.sorted.find((o) => !before.sellers.has(o.id));
  if (newSeller) m.set(newSeller.id, 'X');
  let rank = 0;
  for (const o of [...before.sorted, ...after.sorted]) {
    if (m.has(o.id)) continue;
    if (rank === 23 && (newSeller || before.aliases)) rank++;
    let n = ++rank,
      letters = '';
    while (n) {
      n--;
      letters = String.fromCharCode(65 + (n % 26)) + letters;
      n = Math.floor(n / 26);
    }
    m.set(o.id, letters);
  }
  return m;
}
function tag(id) {
  return `<span class="tag"><span class="avatar a${aliases.get(id)}" aria-hidden="true">${aliases.get(id)}</span>${label(id)}</span>`;
}
function verdict(r) {
  const { before, after, delta, status, sellerDelta } = r;
  const was = before.leaders[0],
    now = after.leaders[0];
  const first = label(was),
    next = label(now);
  const move =
    sellerDelta === 0
      ? `${first} stayed at ${lira(before.low)}.`
      : sellerDelta < 0
        ? `${first} cut its price by ${lira(sellerDelta)}.`
        : `${first} raised its price by ${lira(sellerDelta)}.`;
  const why = before.sellers.has(now)
    ? `${next} now leads at ${lira(after.low)}.`
    : `${next} appeared at ${lira(after.low)} with the lowest offer.`;
  switch (status) {
    case 'switch':
      return ['Seller changed', 'A different seller leads.', move + ' ' + why];
    case 'cut':
      return [
        'Same seller',
        'The same seller cut the price.',
        `${first} went from ${lira(before.low)} to ${lira(after.low)}. The whole ${lira(delta)} drop came from the same seller.`,
      ];
    case 'both':
      return [
        'Two changes',
        'Both happened.',
        `${move} ${next} still undercut it by ${lira(after.sellers.get(was).price - after.low)} and took the lead.`,
      ];
    case 'out':
      return [
        'Stock changed',
        'That offer is unavailable.',
        `${first}’s ${lira(after.sellers.get(was).price)} listing is unavailable. ${next} has the lowest in-stock price at ${lira(after.low)}.`,
      ];
    case 'missing':
      return [
        'Incomplete history',
        'The original seller is missing.',
        `${why} There is no second price for ${first}, so we can’t verify a cut.`,
      ];
    case 'tie': {
      const prior = after.sellers.get(was);
      const detail =
        before.leaders.length === 1 && prior?.stock
          ? `${after.leaders.length} sellers share the low. ${first} now lists at ${lira(prior.price)}. The seller rule pauses on any tie.`
          : 'Multiple sellers share the low in at least one snapshot. The market price is measurable. The seller rule needs a single leader at each check.';
      return ['Shared low', 'No unique leader.', detail];
    }
    case 'up':
      return ['Same seller', 'The price went up.', move + ' It still has the lowest offer.'];
    case 'flat':
      return ['Same seller', 'No price change.', move + ' It still has the lowest offer.'];
  }
}
function priceBox(snapshot, caption) {
  const amount = lira(snapshot.low),
    ids = snapshot.leaders;
  return `<div class="price"><div class="overline">${caption}</div><strong class="${amount.length > 8 ? 'long' : ''}">${amount}</strong>${ids.length > 1 ? `<span class="tag">${ids.length} sellers tied</span>` : tag(ids[0])}</div>`;
}
// A decision preview only. No subscription, notifications API or network requests.
const scopeButtons = [...document.querySelectorAll('input[name="watch"]')];
const presets = [...document.querySelectorAll('[data-min]')];
const scope = () => scopeButtons.find((button) => button.checked).value;
const amountField = el('amount');
const sourceLabel = { observed_example: 'Observed', simulated: 'Simulated', unverified: 'Unverified' };
const sourceText = (s) => sourceLabel[s.source];
function priceLabel(s, first) {
  if (!imported) return sourceText(s);
  return (first ? 'Earlier' : 'Later') + ' · ' + sourceText(s);
}

function notification(r, watch, limit, rule) {
  const market = watch === 'market';
  const { before, after, status, delta, sellerDelta } = r;
  const previous = before.leaders[0];
  const seller = label(previous);
  const change = market ? delta : sellerDelta;
  if (change === null) {
    if (status === 'tie')
      return [
        'Seller alert on hold',
        'The lowest price is tied in a snapshot. This rule requires one leader at each check.',
      ];
    if (status === 'out')
      return [
        'Seller alert on hold',
        `${seller} is out of stock. Its listed price cannot trigger an alert.`,
      ];
    return [
      'Seller alert on hold',
      `${seller} is missing from the later offers. There’s no new price to compare.`,
    ];
  }
  const target = market ? 'The lowest price' : seller + '’s price';
  const value = lira(before.low + change);
  if (rule.would_alert) {
    const who = after.leaders.length > 1 ? 'a shared low' : 'from ' + label(after.leaders[0]);
    return market
      ? [
          `Price down ${lira(change)} to ${value}`,
          `Lowest in-stock offer ${who}. Previously ${lira(before.low)}.`,
        ]
      : [
          `${seller} cut ${lira(change)}`,
          `Now ${value}, down from ${lira(before.low)}. This is the original seller’s offer.`,
        ];
  }
  if (change < 0)
    return [
      `${lira(-change)} below the old price`,
      `${target} dropped to ${value}. That’s ${lira(limit + change)} short of your ${lira(limit)} rule.`,
    ];
  return change === 0
    ? [`${target} stayed at ${value}`, `Your alert needs a drop of at least ${lira(limit)}.`]
    : [
        `${target} rose ${lira(change)}`,
        `Now ${value}, up from ${lira(before.low)}. Your rule only watches for drops.`,
      ];
}
function previewRule() {
  const watch = scope();
  let minimum;
  try {
    minimum = Trace.threshold(amountField.value);
  } catch {
    minimum = null;
  }
  amountField.setAttribute('aria-invalid', String(!minimum));
  el('amountHint').hidden = Boolean(minimum);
  const preview = el('preview');
  for (const preset of presets)
    preset.setAttribute('aria-pressed', String(Trace.threshold(preset.dataset.min) === minimum));
  let title, text, state, other;
  if (!minimum) {
    put('amountHint', 'Use a positive TRY amount, up to 9 digits and 2 decimals.');
    state = 'Paused';
    title = 'Check the minimum drop';
    text = 'Enter an amount like 100 or 60,50.';
    other = 'No alert decision until the rule is valid.';
  } else {
    const rules = Trace.alerts(result, minimum, watch);
    const selected = rules[watch];
    const alternate = watch === 'market' ? 'seller' : 'market';
    const secondary = rules[alternate];
    [title, text] = notification(result, watch, minimum, selected);
    const unknown = result.sellerDelta === null;
    state = selected.would_alert ? 'Would alert' : watch === 'seller' && unknown ? 'On hold' : 'No alert';
    const altLabel = alternate === 'market' ? 'Any seller' : 'Original seller';
    const altChange = alternate === 'market' ? result.delta : result.sellerDelta;
    const altValue =
      altChange === null
        ? { tie: 'tied low', out: 'out of stock', missing: 'missing offer' }[result.status]
        : altChange === 0
          ? 'unchanged'
          : diff(altChange);
    other = `${altLabel} · ${altValue} · ${secondary.would_alert ? 'Would alert' : altChange === null ? 'On hold' : 'No alert'}`;
  }
  preview.dataset.tone = state === 'Would alert' ? 'yes' : state === 'No alert' ? 'no' : 'wait';
  put('notice-state', state);
  put('notice-title', title);
  put('notice-text', text);
  put('alternate', other);
}
for (const button of scopeButtons) button.onchange = previewRule;
for (const button of presets)
  button.onclick = () => {
    amountField.value = button.dataset.min;
    previewRule();
  };
amountField.oninput = previewRule;
el('resetRule').onclick = () => {
  scopeButtons[0].checked = true;
  amountField.value = '100';
  previewRule();
};

function update(pricePair, key) {
  const r = Trace.compare(...pricePair, Example.base); // Validate both before changing anything on screen.
  const { before, after, delta } = r;
  result = r;
  current = key;
  snapshots = pricePair;
  imported = key === 'import';
  expanded = false;
  aliases = names(before, after);
  const [flag, title, detail] = verdict(r);
  for (const b of cases) b.setAttribute('aria-pressed', String(b.dataset.case === key));
  el('import').classList.toggle('active', imported);
  document.querySelector('.art').hidden = imported;
  document.querySelector('.art').style.display = imported ? 'none' : '';
  if (imported) {
    put('kicker', 'LOCAL JSON  /  PRODUCT ' + before.product);
    put(
      'product',
      `${before.sellers.size} → ${after.sellers.size} offers · Same color · TRY · Files stay in this tab`,
    );
  } else ['kicker', 'product'].forEach((id, i) => (el(id).innerHTML = initial[i]));
  put('mode', imported ? 'Local files · Select a scenario to reset' : 'Simulate the next snapshot');
  const percent = Math.abs((delta * 100) / before.low);
  const movement =
    delta === 0
      ? 'No change'
      : (percent < 0.1 ? '<0.1' : percent.toFixed(1)) + '% ' + (delta < 0 ? 'lower' : 'higher');
  const when = imported
    ? [before, after]
        .map((t) => new Date(t.time).toISOString().slice(0, 19).replace('T', ' '))
        .join(' → ') + ' UTC'
    : '30 Dec 2026 · 03:21 Istanbul. Only the first snapshot was observed.';
  el('stage').innerHTML = `<div class="prices"><div class="priceLine">
    ${priceBox(before, priceLabel(before, true))}
    <div class="delta">${diff(delta)}<svg viewBox="0 0 116 18" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9h114M106 2l8 7-8 7" fill="none" stroke="currentColor" stroke-width="1.7"/></svg><small>${movement}</small></div>
    ${priceBox(after, priceLabel(after, false))}</div><div class="priceNote">${when}</div></div>
    <div class="verdict"><div class="flag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h13l-4-4m4 4-4 4M21 17H8l4-4m-4 4 4 4"/></svg>${flag}</div><h2>${title}</h2><p>${detail}</p></div>`;
  el('stage').classList.remove('change');
  if (!window.recordingDemo) requestAnimationFrame(() => el('stage').classList.add('change'));
  put(
    'req',
    JSON.stringify(
      { script_name: 'trendyol_product_detail', params: { product: before.product } },
      null,
      2,
    ),
  );
  previewRule();
  showRows();
}
function select(which) {
  update(Example.scenario(which), which);
}
function showRows() {
  const { before, after } = result;
  const ids = [
    ...new Set([
      ...before.leaders,
      ...after.leaders,
      ...after.sorted.map((o) => o.id),
      ...before.sorted.map((o) => o.id),
    ]),
  ];
  const preview = expanded ? ids : ids.slice(0, 3);
  const lines = preview
    .map((id) => {
      const a = before.sellers.get(id),
        b = after.sellers.get(id);
      const amount = (row) => (!row ? '—' : row.stock ? lira(row.price) : `<s>${lira(row.price)}</s>`);
      const change = !b
        ? 'Missing'
        : !b.stock
          ? 'Sold out'
          : !a
            ? 'New'
            : !a.stock
              ? 'Restocked'
              : b.price === a.price
                ? 'Same'
                : diff(b.price - a.price);
      const lead = after.leaders.includes(id);
      const note = lead
        ? after.leaders.length > 1
          ? 'Tied for lowest'
          : 'Lowest in stock'
        : !b
          ? 'No later offer'
          : !b.stock
            ? 'Excluded from lowest price'
            : before.leaders.includes(id)
              ? 'Previous lowest'
              : 'In stock';
      return `<tr class="${lead ? 'lead' : ''}"><td>${tag(id)}</td><td>${amount(a)}</td><td>${amount(b)}</td><td>${change}</td><td>${lead ? '<strong>' + note + '</strong>' : note}</td></tr>`;
    })
    .join('');
  el('rows').innerHTML =
    `<table aria-label="Prices by seller in Turkish lira"><thead><tr>${['Seller', imported ? 'Earlier' : sourceText(before), imported ? 'Later' : sourceText(after), 'Change', 'Availability'].map((t) => '<th class="th" scope="col">' + t + '</th>').join('')}</tr></thead><tbody>${lines}</tbody></table>`;
  put('all', expanded ? 'Show fewer ↑' : 'All ' + ids.length + ' sellers ↓');
  el('all').hidden = ids.length <= 3;
  el('all').setAttribute('aria-expanded', String(expanded));
  put(
    'note',
    `${before.sellers.size} offers before · ${after.sellers.size} after · Seller letters are aliases. ${imported ? 'Local files. Only a match to the original example is marked observed.' : 'Source: Datafor.dev Playground. The second snapshot is fictional.'}`,
  );
}
function modal(title, html, kind = '') {
  const panel = el('panel');
  panel.className = kind;
  put('panelTitle', title);
  el('inside').innerHTML = html;
  if (!panel.open) panel.showModal();
  else panel.scrollTop = 0;
}
el('close').onclick = () => el('panel').close();
el('panel').addEventListener('close', () => {
  el('inside').replaceChildren();
});
for (const b of cases) b.onclick = () => select(b.dataset.case);
el('all').onclick = () => {
  expanded = !expanded;
  showRows();
};
function jsonView() {
  const { before, after } = result;
  const minimum =
    amountField.getAttribute('aria-invalid') === 'true' ? null : Trace.threshold(amountField.value);
  const cmd = imported
    ? ''
    : 'node compare.cjs ' + current + ' --watch ' + scope() + ' --drop ' + minimum / 100;
  modal(
    'Inspect the evidence',
    `<p>${imported ? 'Local comparison. Observed means the ID, variant, time, prices and stock match the bundled example. Other files are simulated or unverified.' : 'These are reduced snapshots. Merchant IDs are aliases, and the second snapshot is a simulation.'} The comparison uses <code>price</code>, <code>in_stock</code> and <code>merchant_id</code>.</p>
  <div class="options"><button class="button light" id="decision">Decision</button><button class="button light" id="earlier">1 · ${sourceText(before)}</button><button class="button light" id="later">2 · ${sourceText(after)}</button><button class="button light" id="saveJSON">Save JSON ↓</button></div>
  ${cmd && minimum ? '<pre class="command">' + cmd + '</pre>' : ''}
  <pre id="raw" tabindex="0"></pre>`,
  );
  let side;
  function inspect(i) {
    side = i;
    ['earlier', 'later', 'decision'].forEach((key, j) =>
      el(key).setAttribute('aria-pressed', String(j === i)),
    );
    el('saveJSON').disabled = i === 2 && !minimum;
    if (i === 2) {
      put(
        'raw',
        minimum
          ? JSON.stringify(Trace.report(result, minimum, scope()), null, 2)
          : 'Enter a valid minimum drop to see the decision.',
      );
      return;
    }
    const s = i ? result.after : result.before;
    const display = imported
      ? {
          source: s.source,
          id_scheme: s.aliases || 'merchant_id',
          product_id: s.product,
          at: new Date(s.time).toISOString(),
          currency: 'TRY',
          offers: s.sorted.map((o) => ({
            seller: label(o.id),
            merchant_id: o.id,
            price: o.price / 100,
            in_stock: o.stock,
          })),
        }
      : snapshots[i];
    put('raw', JSON.stringify(display, null, 2));
  }
  el('saveJSON').hidden = imported;
  el('decision').onclick = () => inspect(2);
  el('earlier').onclick = () => inspect(0);
  el('later').onclick = () => inspect(1);
  el('saveJSON').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([el('raw').textContent], { type: 'application/json' }));
    a.download =
      side === 2
        ? 'decision-' + current + '.json'
        : side
          ? 'simulated-' + current + '.json'
          : 'observed-aliased.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  inspect(2);
}
el('json').onclick = jsonView;
function importView() {
  modal(
    'Compare your own snapshots',
    `<p>Choose two JSON responses from <code>trendyol_product_detail</code> for the same product and color, with no size options. Files are processed locally in this tab. No API key needed here.</p>
    <label for="first">Earlier snapshot</label><input id="first" type="file" accept=".json,application/json">
    <label for="last">Later snapshot</label><input id="last" type="file" accept=".json,application/json">
    <p role="alert" id="error"></p><div class="options"><button id="compare" class="button ink">Compare offers →</button><button class="button light" id="how">How to capture</button></div>
    <p>Use two original captures or two example files. Keep the same ID system in both. Anonymized sample IDs do not match live IDs.</p>`,
  );
  el('how').onclick = runView;
  el('compare').onclick = async () => {
    const btn = el('compare'),
      err = el('error');
    btn.disabled = true;
    try {
      const pair = await Promise.all(
        ['first', 'last'].map(async (id) => {
          const f = el(id).files[0];
          if (!f || f.size > 2000000) throw new Error('Select two JSON files under 2 MB each.');
          try {
            return JSON.parse(await f.text());
          } catch {
            throw new Error('Could not read the JSON. Select original API response files.');
          }
        }),
      );
      if (!btn.isConnected) return;
      update(pair, 'import');
      el('panel').close();
    } catch (e) {
      err.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  };
}
el('import').onclick = importView;
function runView() {
  modal(
    'Run it locally',
    `<p>Download the <a href="https://github.com/maydalabs/offertrace" target="_blank" rel="noreferrer">source</a> and open <code>docs/index.html</code>. Run the commands below from the repository root. All six scenarios work offline. For the developer example, use Node 22.20 or newer. No packages to install.</p>
    <div class="modalLabel">1 · Test and preview for free</div><pre>node --test trace.test.js capture.test.ts alerts.test.js
node compare.cjs both --watch seller --drop 100
node capture.ts 415310</pre>
    <div class="modalLabel">2 · Optional live snapshots</div><p>Keep <code>DATAFOR_API_KEY</code> in your terminal environment. Each live request can consume credit. Run the second command later, when a price might have changed.</p>
    <pre>node capture.ts 415310 --live &gt; ../earlier.json
node capture.ts 415310 --live &gt; ../later.json
node compare.cjs ../earlier.json ../later.json</pre>
    <div class="modalLabel">3 · Compare</div><p>Choose the files in order. Use one product, one color, no size variants. Keep the key and raw files outside your public repository.</p>
    <div class="options"><button id="uploadLocal" class="button ink">Compare your JSON</button><a href="https://datafor.dev/docs/api#trendyol_product_detail" target="_blank" rel="noreferrer">Read the docs ↗</a></div>`,
  );
  el('uploadLocal').onclick = importView;
}
el('run').onclick = el('run2').onclick = runView;
el('copyReq').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('req').textContent);
    put('copyReq', 'Copied ✓');
  } catch {
    const r = document.createRange();
    r.selectNodeContents(el('req'));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    put('copyReq', 'Text selected');
  }
  setTimeout(() => put('copyReq', 'Copy body'), 1800);
};
const film = el('film');
const chapters = [...document.querySelectorAll('[data-time]')];
const chapterMenu = el('chapterMenu');
for (const chapter of chapters)
  chapterMenu.add(new Option(chapter.textContent.trim(), chapter.dataset.time));
let bufferedFilm;
let playRequest = 0;
async function startAt(time) {
  const request = ++playRequest;
  film.scrollIntoView({ block: 'nearest' });
  // Simple static servers may return the full MP4 with no seekable range.
  // Use one in-memory copy of the same public video for chapter jumps.
  const noRange = !film.seekable.length || film.seekable.end(film.seekable.length - 1) === 0;
  if (time > 0 && noRange && /^https?:/.test(film.currentSrc)) {
    bufferedFilm ??= fetch(film.currentSrc, { mode: 'same-origin', cache: 'force-cache' })
      .then((response) => {
        if (!response.ok) throw new Error('Video unavailable');
        return response.blob();
      })
      .then((blob) => URL.createObjectURL(blob));
    try {
      const url = await bufferedFilm;
      if (request !== playRequest) return;
      if (film.src !== url) film.src = url;
    } catch {
      bufferedFilm = undefined;
      if (request !== playRequest) return;
    }
  }
  film.currentTime = time;
  film.play().catch(() => {
    if (request !== playRequest) return;
    film.controls = true;
    film.focus();
  });
}
chapterMenu.onchange = () => {
  if (chapterMenu.value !== '') startAt(Number(chapterMenu.value));
  chapterMenu.value = '';
};
el('play').onclick = () => startAt(0);
chapters.forEach((btn) => (btn.onclick = () => startAt(Number(btn.dataset.time))));
film.onplay = () => {
  el('play').hidden = true;
};
film.ontimeupdate = () => {
  const active = chapters.filter((btn) => Number(btn.dataset.time) <= film.currentTime).at(-1);
  chapters.forEach((btn) =>
    btn.setAttribute('aria-current', !film.ended && btn === active ? 'true' : 'false'),
  );
};
film.onended = () => {
  el('play').hidden = false;
};
film.onerror = () => {
  el('play').hidden = true;
};
for (const link of document.querySelectorAll('a[href="#work"]'))
  link.onclick = () => {
    playRequest++;
    film.pause();
  };
select('switch');
