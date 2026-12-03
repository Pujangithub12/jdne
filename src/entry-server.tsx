import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import App from "./App";
import { projects } from "./data/projects";

export const routes = [
  "/",
  "/services",
  "/solar",
  "/biomass",
  "/projects",
  ...projects.map((p) => `/projects/${p.id}`),
  "/about",
  "/pricing",
  "/contact",
];

export function render(url: string) {
  const html = renderToString(
    <StaticRouter location={url}>
      <App />
    </StaticRouter>,
  );
  const seo = (globalThis as { __SEO__?: { title: string; description: string; path?: string } }).__SEO__;
  return { html, seo };
}