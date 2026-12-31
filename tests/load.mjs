// The files in js/ are plain browser scripts. This runs one and hands back what it defines.
import { readFileSync } from "node:fs";
import vm from "node:vm";

export function load(file, name) {
  const code = readFileSync(new URL(`../js/${file}`, import.meta.url), "utf8");
  return vm.runInThisContext(`(() => { ${code}\nreturn ${name}; })()`, { filename: file });
}
