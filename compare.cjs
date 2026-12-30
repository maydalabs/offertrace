// Compare local captures, or pass one of the four example names. No network.
const fs = require('node:fs');
const {compare,report} = require('./docs/trace.js');
const {scenario} = require('./docs/example.js');
try {
  const args = process.argv.slice(2);
  if(args.length !== 2 && args.length !== 1)
    throw new Error('Usage: node compare.cjs before.json after.json OR node compare.cjs switch|cut|both|out');
  const files = args.length === 1 ? scenario(args[0]) : args.map(file=>{
    if (fs.statSync(file).size > 2_000_000) throw new Error('Snapshot too large.');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  });
  console.log(JSON.stringify(report(compare(...files)),null,2));
} catch (e) {
  console.error(e instanceof SyntaxError || e.code ? 'Check the paths and JSON format.' : e.message);
  process.exitCode = 1;
}
