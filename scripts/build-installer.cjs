const { execSync } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { editWindowsResources } = require('app-builder-lib/out/util/resEdit');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const UNPACKED_DIR = path.join(DIST_DIR, 'win-unpacked');
const EXE_PATH = path.join(UNPACKED_DIR, 'LINA AI.exe');
const ICON_PATH = path.join(ROOT, 'build', 'icon.ico');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex');
}

async function applyResourcesWithRetry(pkg, attempts = 15) {
  const opts = {
    file: EXE_PATH,
    fileVersion: pkg.version,
    productVersion: `${pkg.version}.0`,
    iconPath: ICON_PATH,
    versionStrings: {
      FileDescription: 'LINA AI — 360° 3D Holographic Cyber Assistant (BYOK)',
      ProductName: 'LINA AI',
      CompanyName: 'AHMIX',
      InternalName: 'LINA AI',
      OriginalFilename: 'LINA AI.exe',
      LegalCopyright: 'Copyright © 2026 Ahmed Abdel Fattah (AHMIX)',
    },
  };

  for (let i = 1; i <= attempts; i++) {
    try {
      await editWindowsResources(opts);
      console.log(`Applied icon & version metadata to LINA AI.exe (attempt ${i}).`);
      return;
    } catch (err) {
      if ((err.code === 'EBUSY' || err.code === 'EPERM') && i < attempts) {
        console.log(`LINA AI.exe locked (${err.code}), waiting 800ms before retry ${i + 1}/${attempts}...`);
        await sleep(800);
      } else {
        throw err;
      }
    }
  }
}

function buildPortableZip(pkg) {
  const zipName = `LINA-AI-Portable-${pkg.version}-win-x64.zip`;
  const zipPath = path.join(DIST_DIR, zipName);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

  console.log(`4/5 Packaging Portable ZIP (${zipName})...`);
  const psCmd = `Compress-Archive -Path '${UNPACKED_DIR.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -CompressionLevel Optimal -Force`;
  execSync(`powershell -NoProfile -NonInteractive -Command "${psCmd}"`, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  return zipPath;
}

function writeChecksums(pkg) {
  console.log('5/5 Generating cryptographic SHA256SUMS.txt...');
  const candidates = [
    `LINA-AI-Setup-${pkg.version}.exe`,
    `LINA-AI-Portable-${pkg.version}-win-x64.zip`,
  ];
  const lines = [];
  for (const name of candidates) {
    const full = path.join(DIST_DIR, name);
    if (fs.existsSync(full)) {
      const digest = sha256File(full);
      lines.push(`${digest}  ${name}`);
      console.log(`  SHA256 ${name}: ${digest}`);
    }
  }
  const sumsPath = path.join(DIST_DIR, 'SHA256SUMS.txt');
  fs.writeFileSync(sumsPath, lines.join('\n') + '\n', 'utf8');
  return sumsPath;
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const env = { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' };

  if (fs.existsSync(DIST_DIR)) {
    fs.rmSync(DIST_DIR, { recursive: true, force: true });
  }

  console.log('1/5 Packing Electron application (signAndEditExecutable skipped during unpack)...');
  execSync('npx electron-builder --win dir -c.win.signAndEditExecutable=false', {
    cwd: ROOT,
    stdio: 'inherit',
    env,
  });

  console.log('2/5 Applying desktop icon and executable metadata safely...');
  await applyResourcesWithRetry(pkg);

  console.log('3/5 Building Windows NSIS Setup.exe installer...');
  execSync('npx electron-builder --prepackaged dist/win-unpacked --win nsis', {
    cwd: ROOT,
    stdio: 'inherit',
    env,
  });

  buildPortableZip(pkg);
  writeChecksums(pkg);
  console.log(`\nRelease build complete for LINA AI v${pkg.version}! Artifacts ready in dist/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
