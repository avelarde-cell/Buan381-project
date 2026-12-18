// Read a cleaned CSV into columns (numbers where every value is numeric).
const fs = require('fs'), path = require('path');
module.exports = function load(name) {
  const lines = fs.readFileSync(path.join(__dirname, '..', 'data', 'clean', name), 'utf8').trim().split('\n');
  const head = lines[0].split(','), cols = {};
  head.forEach(h => { cols[h] = []; });
  lines.slice(1).forEach(l => l.split(',').forEach((v, j) => cols[head[j]].push(v)));
  head.forEach(h => { if (cols[h].every(v => v !== '' && !isNaN(v))) cols[h] = cols[h].map(Number); });
  return cols;
};
