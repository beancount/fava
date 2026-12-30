import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

import { transformSync } from "esbuild";
import { JSDOM } from "jsdom";
import { compile, compileModule } from "svelte/compiler";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".svelte")) {
      const filename = fileURLToPath(url);
      const raw_source = readFileSync(filename, "utf8");
      const result = compile(raw_source, { filename });
      const source = `${result.js.code}\n//# sourceMappingURL=${result.js.map.toUrl()}`;
      return { format: "module", source, shortCircuit: true };
    }
    if (url.endsWith(".svelte.ts")) {
      const filename = fileURLToPath(url);
      const raw_source = readFileSync(filename, "utf8");
      const { code } = transformSync(raw_source, { loader: "ts" });
      const result = compileModule(code, { filename });
      return { format: "module", source: result.js.code, shortCircuit: true };
    }

    return nextLoad(url, context);
  },
});

// Svelte accesses `window` on import and the router needs the <article>
// element when it is imported, so set up jsdom before that.
const { window } = new JSDOM(
  '<article></article><script type="application/json" id="translations">{}</script>',
  { url: "http://localhost:3000" },
);
for (const key of Object.getOwnPropertyNames(window)) {
  if (!key.startsWith("_") && !(key in globalThis)) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    globalThis[key] = window[key];
  }
}
globalThis.window = window;
globalThis.StorageEvent = window.StorageEvent;
globalThis.localStorage = window.localStorage;
globalThis.sessionStorage = window.sessionStorage;
// jsdom does not implement scrolling.
window.Element.prototype.scroll = () => {
  // noop
};
// jsdom does not implement modal dialogs.
window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
window.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
