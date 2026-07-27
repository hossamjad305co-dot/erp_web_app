// scripts/generate_phase12_manifest.js
// Phase 12 Machine-Produced Artifact Evidence Manifest Generator

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const artifactsDir = path.join(__dirname, '../tests/phase12_artifacts');
const jsonManifestPath = path.join(__dirname, '../tests/phase12_artifacts_manifest.json');
const mdManifestPath = path.join(__dirname, '../tests/phase12_artifacts_manifest.md');

function computeSha256(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(fileBuffer).digest('hex');
}

function generateManifest() {
  console.log('==================================================');
  console.log('GENERATING PHASE 12 MACHINE-PRODUCED ARTIFACT MANIFEST');
  console.log('==================================================\n');

  if (!fs.existsSync(artifactsDir)) {
    throw new Error(`Artifacts directory not found at ${artifactsDir}`);
  }

  const files = fs.readdirSync(artifactsDir).sort();
  const manifest = [];
  const reportMap = {};

  for (const file of files) {
    const filePath = path.join(artifactsDir, file);
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) continue;

    const ext = path.extname(file).toLowerCase().replace('.', '');
    const reportId = path.basename(file, path.extname(file));
    const sha256 = computeSha256(filePath);
    const sizeBytes = stat.size;

    if (!reportMap[reportId]) {
      reportMap[reportId] = {};
    }
    reportMap[reportId][ext] = { file, sha256, sizeBytes };

    manifest.push({
      report_id: reportId,
      format: ext,
      filename: file,
      size_bytes: sizeBytes,
      sha256: sha256,
      created_at: stat.birthtime.toISOString()
    });
  }

  // Save JSON Manifest
  fs.writeFileSync(jsonManifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`✓ Saved JSON manifest to ${jsonManifestPath}`);

  // Build Markdown Table
  let md = `# Phase 12 Machine-Generated 65-Artifact Evidence Manifest\n\n`;
  md += `**Total Artifacts**: ${manifest.length}\n`;
  md += `**Report Count**: ${Object.keys(reportMap).length}\n`;
  md += `**Generated At**: ${new Date().toISOString()}\n\n`;
  md += `| # | Report ID | Format | Filename | Size (Bytes) | Full SHA-256 Digest |\n`;
  md += `|---|---|---|---|---|---|\n`;

  manifest.forEach((item, index) => {
    md += `| ${index + 1} | \`${item.report_id}\` | \`${item.format.toUpperCase()}\` | \`${item.filename}\` | ${item.size_bytes} | \`${item.sha256}\` |\n`;
  });

  fs.writeFileSync(mdManifestPath, md, 'utf8');
  console.log(`✓ Saved Markdown manifest to ${mdManifestPath}`);

  console.log(`\n==================================================`);
  console.log(`MANIFEST GENERATION COMPLETE: ${manifest.length} ARTIFACTS RECORDED`);
  console.log(`==================================================\n`);
}

generateManifest();
