// Prerenders every route to static HTML after `vite build` + `vite build --ssr`.
// Output: dist/<route>/index.html with the page's own <title>, meta tags, canonical and content.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const serverDir = path.join(root, "dist-server");
const SITE_URL = "https://www.jdne.com.np";
const SITE_NAME = "Janda Devi Nepal Energy";

const template = fs.readFileSync(path.join(dist, "index.html"), "utf-8");
const { render, routes } = await import(pathToFileURL(path.join(serverDir, "entry-server.js")).href);

// Identical files (e.g. burner.jpg and IMG-...WA0007.jpg) are merged into ONE file by the client build,
// while the server build keeps both names. Re-point any /assets/ URL that doesn't exist to the file that does (same hash).
const assetFiles = fs.readdirSync(path.join(dist, "assets"));
const byHash = new Map();
for (const f of assetFiles) {
  const m = f.match(/-([A-Za-z0-9_-]{8})(\.[A-Za-z0-9]+)$/);
  if (m) byHash.set(m[1] + m[2], f);
}
const fixAssetUrls = (html) =>
  html.replace(/\/assets\/[^"'\s<>&]+?\.(?:jpe?g|png|webp|jfif|gif|svg|mp4|css|js)(?=["'\s)<>&,]|$)/g, (url) => {
    const name = decodeURIComponent(url.slice("/assets/".length));
    if (assetFiles.includes(name)) return url;
    const m = name.match(/-([A-Za-z0-9_-]{8})(\.[A-Za-z0-9]+)$/);
    const actual = m && byHash.get(m[1] + m[2]);
    if (!actual) throw new Error(`Missing asset referenced in prerendered HTML: ${url}`);
    return "/assets/" + encodeURIComponent(actual).replace(/%2F/g, "/");
  });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Replace the content="" of an existing meta tag in the template.
const setMeta = (html, attr, key, value) =>
  html.replace(
    new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`, "s"),
    (_, a, b) => `${a}${esc(value)}${b}`,
  );

for (const url of routes) {
  globalThis.__SEO__ = undefined;
  const { html: rawHtml, seo } = render(url);
  // React 19 injects <link rel="preload" as="image"> hints into the body, which breaks hydration; drop them.
  const appHtml = rawHtml.replace(/<link rel="preload" as="image"[^>]*\/?>/g, "");
  if (!seo) throw new Error(`No <Seo> found while rendering ${url}`);

  const title = seo.title.includes(SITE_NAME) ? seo.title : `${seo.title} | ${SITE_NAME}`;
  const canonical = `${SITE_URL}${seo.path ?? url}`;

  let out = template.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);
  out = out.replace(/<title>.*?<\/title>/s, `<title>${esc(title)}</title>`);
  out = setMeta(out, "name", "description", seo.description);
  out = setMeta(out, "property", "og:title", title);
  out = setMeta(out, "property", "og:description", seo.description);
  out = setMeta(out, "property", "og:url", canonical);
  out = setMeta(out, "name", "twitter:title", title);
  out = setMeta(out, "name", "twitter:description", seo.description);
  out = out.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${canonical}$2`);

  out = fixAssetUrls(out);

  const file = url === "/" ? path.join(dist, "index.html") : path.join(dist, url, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  console.log("prerendered", url);
}

fs.rmSync(serverDir, { recursive: true, force: true });