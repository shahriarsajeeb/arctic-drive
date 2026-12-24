// Let the intro buffer before executing the preloaded game module and fetching scene assets.
import { title } from "./title.js";
import { theme } from "./theme.js";

theme.load(title.shown);
await title.shown;
title.progress(.16, 1.3);
await title.ahead(12);
import("./main.js").catch(e => { console.error(e); title.fail(`Could not start: ${e.message}`); });

// On a slow line most of the wait is the download, so the light on the name follows the bytes that have arrived.
const ALL = 15.7e6, FROM = title.at, HERE = .46; // size of the game's files, and how far the light goes for them
const arrived = () => performance.getEntriesByType("resource").reduce((n, e) => n + (/assets\/(film|fonts)/.test(e.name) ? 0 : e.encodedBodySize), 0);
const watch = setInterval(() => {
  const p = Math.min(1, arrived() / ALL);
  title.progress(FROM + (HERE - FROM) * p, .6);
  if (p > .99 || title.at > HERE) clearInterval(watch);
}, 300);
