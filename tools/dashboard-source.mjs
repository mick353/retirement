import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import ts from "typescript";

// Source-level design and accessibility assertions must only see modules
// reached from this entry point. An orphaned component cannot satisfy them.
export async function readDashboardSource() {
  const app = new URL("../app/", import.meta.url);
  const modules = new Map();
  async function visit(file) {
    if (modules.has(file.href)) return;
    const text = (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
    modules.set(file.href, text);
    for (const { fileName } of ts.preProcessFile(text).importedFiles) {
      if (!fileName.startsWith(".")) continue;
      const dependency = new URL(fileName, file);
      if (dependency.href !== app.href + "retirement-core" && !["engine/", "ui/", "data/"].some(dir => dependency.href.startsWith(app.href + dir))) continue;
      const source = [".ts", ".tsx"].map(ext => new URL(dependency.href + ext)).find(existsSync);
      if (!source) throw new Error("Unresolved dashboard import " + dependency.href);
      await visit(source);
    }
  }
  await visit(new URL("retirement-dashboard.tsx", app));
  return [...modules.values()].join("\n");
}
