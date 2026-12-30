#!/usr/bin/env node
// Rebuilds all manifest.json files from the markdown content folders.
// Run automatically by .github/workflows/rebuild-manifests.yml on every
// push that touches a content folder. Can also be run locally:
//   node .github/scripts/rebuild-manifests.js

const fs   = require('fs');
const path = require('path');

function parseFrontmatter(content) {
  const lines = content.trim().split('\n');
  const meta  = {};
  let i = 0;
  if (lines[0] && lines[0].trim() === '---') i++;
  while (i < lines.length && lines[i].trim() !== '---') {
    const colon = lines[i].indexOf(':');
    if (colon !== -1) {
      meta[lines[i].slice(0, colon).trim()] = lines[i].slice(colon + 1).trim();
    }
    i++;
  }
  return meta;
}

function mdFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort();
}

function write(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n');
  console.log(`  wrote ${filePath}`);
}

// ── Dogs ────────────────────────────────────────────────────────────────────
function rebuildDogs() {
  const dir   = 'public/dogs/content';
  const files = mdFiles(dir);
  const sorted = files
    .map(f => {
      const meta = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
      return { f, order: parseInt(meta.order || '999', 10), name: (meta.name || f).toLowerCase(),
               label: (meta.name || 'Dog').replace(meta.nameEmoji || '', '').trim() };
    })
    .sort((a, b) => a.order !== b.order ? a.order - b.order : a.name.localeCompare(b.name));

  // names: shown on the homepage without loading every profile
  write('public/dogs/manifest.json', { dogs: sorted.map(d => d.f), names: sorted.map(d => d.label) });
  console.log(`  dogs: ${sorted.length} entries`);
}

// ── Memorial ─────────────────────────────────────────────────────────────────
function rebuildMemorial() {
  const dir   = 'public/memorial/content';
  const files = mdFiles(dir);
  const sorted = files
    .map(f => {
      const meta = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
      return { f, order: parseInt(meta.order || '999', 10), name: (meta.name || f).toLowerCase() };
    })
    .sort((a, b) => a.order !== b.order ? a.order - b.order : a.name.localeCompare(b.name));

  write('public/memorial/manifest.json', { dogs: sorted.map(d => d.f) });
  console.log(`  memorial: ${sorted.length} entries`);
}

// ── Team (year-based) ────────────────────────────────────────────────────────
function rebuildTeamYear(yearDir) {
  const leadershipDir = path.join(yearDir, 'leadership', 'content');
  const coreDir       = path.join(yearDir, 'core', 'content');

  // Rebuild leadership manifest if content dir exists
  if (fs.existsSync(leadershipDir)) {
    const files    = mdFiles(leadershipDir);
    const SECTIONS = ['presidents & secretaries', 'department heads'];
    const buckets  = Object.fromEntries(SECTIONS.map(s => [s, []]));

    files.forEach(f => {
      const meta    = parseFrontmatter(fs.readFileSync(path.join(leadershipDir, f), 'utf8'));
      const section = (meta.section || '').toLowerCase().trim();
      const order   = parseInt(meta.order || '999', 10);
      const bucket  = buckets[section] ?? buckets['department heads'];
      bucket.push({ f, order });
    });

    const sections = SECTIONS
      .map(label => ({
        label,
        members: buckets[label].sort((a, b) => a.order - b.order).map(m => m.f)
      }))
      .filter(s => s.members.length > 0);

    write(path.join(yearDir, 'leadership', 'manifest.json'), { sections });
    console.log(`  leadership: ${sections.flatMap(s => s.members).length} entries`);
  }

  // Rebuild core manifest if content dir exists
  if (fs.existsSync(coreDir)) {
    const files = mdFiles(coreDir);
    const sorted = files
      .map(f => {
        const meta = parseFrontmatter(fs.readFileSync(path.join(coreDir, f), 'utf8'));
        return { f, order: parseInt(meta.order || '999', 10) };
      })
      .sort((a, b) => a.order - b.order);

    write(path.join(yearDir, 'core', 'manifest.json'), { members: sorted.map(m => m.f) });
    console.log(`  core team: ${sorted.length} entries`);
  }
}

function rebuildTeam() {
  const teamDir = 'public/team';
  const years = fs.readdirSync(teamDir)
    .filter(f => /^\d{4}-\d{2}$/.test(f) && fs.statSync(path.join(teamDir, f)).isDirectory());

  years.sort().reverse(); // newest first
  years.forEach(y => {
    const yearDir = path.join(teamDir, y);
    console.log(`  year ${y}:`);
    rebuildTeamYear(yearDir);
  });
}

// ── Gallery ──────────────────────────────────────────────────────────────────
const CLOUDINARY = 'https://res.cloudinary.com/duij1lw6u';

// [width, height] of a JPEG as it is displayed, or null if it can't be read.
// Phones store portrait photos sideways with a rotation tag, so that tag counts.
function jpegSize(buf) {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xFFD8) return null;
  let turned = false;
  let at = 2;
  while (at + 9 < buf.length && buf[at] === 0xFF) {
    const marker = buf[at + 1];
    if (marker === 0xFF) { at++; continue; }                       // padding
    const isFrame = marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker);
    if (isFrame) {
      const height = buf.readUInt16BE(at + 5), width = buf.readUInt16BE(at + 7);
      return turned ? [height, width] : [width, height];
    }
    const next = at + 2 + buf.readUInt16BE(at + 2);
    if (marker === 0xE1 && buf.toString('latin1', at + 4, at + 8) === 'Exif') {
      turned = exifOrientation(buf.subarray(at + 10, next)) >= 5;  // 5 to 8 are quarter turns
    }
    at = next;
  }
  return null;
}

function exifOrientation(tiff) {
  try {
    const little = tiff.toString('latin1', 0, 2) === 'II';
    const u16 = o => little ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o);
    const u32 = o => little ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o);
    const dir = u32(4);
    for (let i = 0; i < u16(dir); i++) {
      const entry = dir + 2 + i * 12;
      if (u16(entry) === 0x0112) return u16(entry + 8);
    }
  } catch { /* damaged tag: treat the photo as upright */ }
  return 1;
}

// Videos aren't checked out at deploy (Git LFS), and PNG, GIF and WebP aren't read here:
// for those, measure the small JPEG that Cloudinary makes of them.
async function remoteSize(kind, file) {
  const name = encodeURIComponent(file.replace(/\.[^.]+$/, ''));
  const url  = `${CLOUDINARY}/${kind}/upload/${kind === 'video' ? 'so_0,' : ''}c_limit,w_480,q_auto/gallery/${name}.jpg`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    return res.ok ? jpegSize(Buffer.from(await res.arrayBuffer())) : null;
  } catch {
    return null;
  }
}

async function rebuildGallery() {
  const dir = 'public/gallery';
  if (!fs.existsSync(dir)) return;
  const IMAGE_EXT = /\.(jpg|jpeg|png|gif|webp)$/i;
  const VIDEO_EXT = /\.(mp4|mov|webm)$/i;
  const files = fs.readdirSync(dir).filter(f => !f.startsWith('.') && !f.endsWith('.json'));
  const images = files.filter(f => IMAGE_EXT.test(f)).sort();
  const videos = files.filter(f => VIDEO_EXT.test(f)).sort();

  // sizes: lets the page keep the right space for each photo before it loads.
  // A file that can't be measured is left out; the page copes without it.
  const sizes = {};
  await Promise.all([...images, ...videos].map(async f => {
    const isVideo = VIDEO_EXT.test(f);
    const size = (!isVideo && jpegSize(fs.readFileSync(path.join(dir, f)))) || await remoteSize(isVideo ? 'video' : 'image', f);
    if (size) sizes[f] = size;
    else console.warn(`  gallery: no size for ${f}`);
  }));

  write('public/gallery/manifest.json', { images, videos, sizes });
  console.log(`  gallery: ${images.length} images, ${videos.length} videos, ${Object.keys(sizes).length} sizes`);
}

console.log('Rebuilding manifests…');
rebuildDogs();
rebuildMemorial();
rebuildTeam();
rebuildGallery().then(() => console.log('Done.'));
