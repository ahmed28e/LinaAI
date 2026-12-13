const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TARGET_DIRS = ['electron', 'renderer', 'scripts', 'tests'];
const SKIP_PATTERN = /[\\/](vendor|node_modules|dist)[\\/]/;

function collectJsFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (SKIP_PATTERN.test(full)) continue;
    if (entry.isDirectory()) {
      results.push(...collectJsFiles(full));
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.cjs'))) {
      results.push(full);
    }
  }
  return results;
}

const files = TARGET_DIRS.flatMap((d) => collectJsFiles(path.join(ROOT, d)));
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Syntax OK across ${files.length} JS/CJS files.`);
