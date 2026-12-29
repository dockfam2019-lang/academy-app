// Expo's type checking needs apps/mobile/expo-env.d.ts, which git ignores.
// A fresh clone does not have it yet, so create it when it is missing.
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../apps/mobile/expo-env.d.ts", import.meta.url));
if (!existsSync(file)) {
  writeFileSync(file, '/// <reference types="expo/types" />\n');
}
