// The film has to be on the screen before the game's own code is read, because that blocks the page for about a second.
// It also gets the line to itself at first, so that it does not stop later while the game's files come in.
import { title } from "./title.js";
import { theme } from "./theme.js";

await title.shown;
title.progress(.16, 1.3);
theme.load();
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
