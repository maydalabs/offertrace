// Offline only. The same rules drive the browser preview and this report.
const fs = require('node:fs');
const Trace = require('./docs/trace.js');
const Example = require('./docs/example.js');

try {
  const args = process.argv.slice(2);
  const names = [];
  const options = new Map();
  const usage =
    'Usage: node compare.cjs (before.json after.json | switch | cut | both | out | tie | missing) [--watch market|seller] [--drop 100]';
  while (args.length) {
    const arg = args.shift();
    if (!arg.startsWith('--')) names.push(arg);
    else {
      if (!['--watch', '--drop'].includes(arg) || !args.length || options.has(arg))
        throw new Error(usage);
      options.set(arg, args.shift());
    }
  }
  if (names.length !== 2 && names.length !== 1) throw new Error(usage);
  const minimum = Trace.threshold(options.get('--drop') ?? '100');
  const pair =
    names.length === 1
      ? Example.scenario(names[0])
      : names.map((file) => {
          if (fs.statSync(file).size > 2_000_000) throw new Error('Snapshot too large.');
          return JSON.parse(fs.readFileSync(file, 'utf8'));
        });
  const result = Trace.compare(...pair, Example.base);
  console.log(JSON.stringify(Trace.report(result, minimum, options.get('--watch')), null, 2));
} catch (e) {
  console.error(e instanceof SyntaxError || e.code ? 'Check the paths and JSON format.' : e.message);
  process.exitCode = 1;
}
