// Run the page's own calculations in Node at the default settings and save:
//   scripts/page_defaults.csv             every number the scripts must match
//   data/clean/partition_regression.csv   the partition and folds (same as the
//   data/clean/partition_classification.csv   page's download buttons)
// Usage: node tools/dump_defaults.js
const fs = require('fs'), path = require('path');
const Core = require('../src/core.js'), Setup = require('../src/setup.js'), load = require('./load.js');
const root = path.join(__dirname, '..'), D = Setup.DEFAULTS;
const rd = Setup.regData(load('nyc_home_sales.csv')), cd = Setup.clsData(load('sba_loans.csv'));
const rr = Core.regAnalysis(rd, D), rt = Core.regTuning(rd, rr);
const cr = Core.clsAnalysis(cd, D), ct = Core.clsTuning(cd, cr);
fs.writeFileSync(path.join(root, 'data/clean/partition_regression.csv'), Setup.partitionCSV(rr));
fs.writeFileSync(path.join(root, 'data/clean/partition_classification.csv'), Setup.partitionCSV(cr));
// Flatten the values to name,value lines (numbers only) so R and Python can read them.
const lines = ['name,value'];
(function walk(v, name) {
  if (typeof v === 'number') lines.push(name + ',' + v);
  else if (v && typeof v === 'object') Object.keys(v).forEach(k => walk(v[k], name ? name + '.' + k : k));
})({ regression: Setup.collect(rr, rt, cr, ct).regression, classification: Setup.collect(rr, rt, cr, ct).classification }, '');
fs.writeFileSync(path.join(root, 'scripts/page_defaults.csv'), lines.join('\n') + '\n');
console.log('Wrote scripts/page_defaults.csv (' + (lines.length - 1) + ' values) and the two partition files.');
