import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const distAssetsDir = path.join(distDir, 'assets');
const indexPath = path.join(distDir, 'index.html');

let html = fs.readFileSync(indexPath, 'utf8');
html = html.replace(/<script data-source-preview>[\s\S]*?<\/script>\s*/, '');

html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi, (match, href) => {
  if (/^https?:\/\//i.test(href)) return match;
  const fullPath = path.join(distDir, href.replace(/^\.\//, '').replace(/^\//, ''));
  if (!fs.existsSync(fullPath)) return match;
  const css = fs.readFileSync(fullPath, 'utf8');
  fs.unlinkSync(fullPath);
  return `<style>${css}</style>`;
});

html = html.replace(/<script\b([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi, (match, pre, src, post) => {
  if (/^https?:\/\//i.test(src)) return match;
  const fullPath = path.join(distDir, src.replace(/^\.\//, '').replace(/^\//, ''));
  if (!fs.existsSync(fullPath)) return match;
  const js = fs.readFileSync(fullPath, 'utf8').replace(/<\/script/gi, '<\\/script');
  fs.unlinkSync(fullPath);
  return /\btype=["']module["']/i.test(pre + post)
    ? `<script type="module">${js}</script>`
    : `<script>${js}</script>`;
});

fs.writeFileSync(indexPath, html, 'utf8');

// Clean up any leftover hashed js/css files in dist/assets while keeping dist/assets/covers
if (fs.existsSync(distAssetsDir)) {
  for (const entry of fs.readdirSync(distAssetsDir)) {
    const full = path.join(distAssetsDir, entry);
    if (fs.statSync(full).isFile() && /\.(js|css|map)$/i.test(entry)) {
      fs.unlinkSync(full);
    }
  }
}

const bytes = fs.statSync(indexPath).size;
console.log(`[inline-build] dream-showcase/dist/index.html: ${(bytes / 1024).toFixed(1)} KB (${bytes} B)`);
