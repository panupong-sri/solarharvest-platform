import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WIKI_ARTICLES } from "./articles";

const html = WIKI_ARTICLES.map((a) => renderToStaticMarkup(<>{a.content}</>)).join("");
const ids = WIKI_ARTICLES.map((a) => a.id);
const ATLAS_CHAPTERS = ["atlas", "world", "thailand", "sun-lab", "arrangements", "types", "sources"];

describe("wiki articles", () => {
  it("have unique ids", () => {
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keep each section together, so the page follows the menu", () => {
    const order = WIKI_ARTICLES.map((a) => a.section).filter((s, i, all) => s !== all[i - 1]);
    expect(new Set(order).size).toBe(order.length);
  });

  it("link only to articles and Atlas chapters that exist", () => {
    const links = [...html.matchAll(/href="#(w-[^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(5);
    expect(links.filter((l) => !ids.includes(l))).toEqual([]);
    const chapters = [...html.matchAll(/href="\/#([^"]+)"/g)].map((m) => m[1]);
    expect(chapters.filter((c) => !ATLAS_CHAPTERS.includes(c))).toEqual([]);
  });
});
