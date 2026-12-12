import { readFile, writeFile } from "node:fs/promises";
import wasmLoader from "@matbee/libreoffice-converter/wasm/loader";
import { createConverter } from "@matbee/libreoffice-converter";
import { fileURLToPath } from "node:url";

// Emscripten copies argv[1] into an ASCII-only environment variable.
process.argv[1] = "office.mjs";
const [, , input, output] = process.argv;
const wasmPath = fileURLToPath(new URL("./wasm", import.meta.resolve("@matbee/libreoffice-converter/package.json")));
try {
  const converter = await createConverter({ wasmLoader, wasmPath });
  const result = await converter.convert(await readFile(input), { outputFormat: "pdf" }, input);
  await writeFile(output, result.data);
  process.exit(0); // Exit the isolated converter and its WASM worker threads.
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
