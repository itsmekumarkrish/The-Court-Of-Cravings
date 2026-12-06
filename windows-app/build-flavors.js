const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const flavors = require('./app-flavors.json');
const pkg = require('./package.json');

const requested = (process.argv[2] || 'all').toLowerCase();
const targets = requested === 'all' ? ['cashier', 'owner'] : [requested];

for (const key of targets) {
  if (!flavors[key]) {
    console.error(`Unknown Windows flavor "${key}". Expected one of: ${Object.keys(flavors).join(', ')}, all`);
    process.exit(1);
  }
}

const flavorFilePath = path.join(__dirname, 'flavor.json');
const electronBuilderBin = path.join(
  __dirname,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder'
);

for (const key of targets) {
  const cfg = flavors[key];
  const tempBuilderPath = path.join(__dirname, `.builder-${key}.json`);
  console.log(`\n==> Building Windows EXE for "${cfg.productName}" (${key})...`);

  fs.writeFileSync(flavorFilePath, JSON.stringify(cfg, null, 2));
  const builderConfig = {
    ...pkg.build,
    appId: cfg.appId,
    productName: cfg.productName,
    directories: {
      buildResources: 'build',
      output: `dist/${key}`
    },
    nsis: {
      ...pkg.build.nsis,
      shortcutName: cfg.shortcutName,
      artifactName: cfg.setupArtifact
    },
    portable: {
      ...pkg.build.portable,
      artifactName: cfg.portableArtifact
    }
  };
  fs.writeFileSync(tempBuilderPath, JSON.stringify(builderConfig, null, 2));

  try {
    execFileSync(electronBuilderBin, ['--win', '--config', tempBuilderPath], {
      cwd: __dirname,
      stdio: 'inherit',
      shell: process.platform === 'win32'
    });
  } finally {
    if (fs.existsSync(tempBuilderPath)) {
      fs.unlinkSync(tempBuilderPath);
    }
  }
}
