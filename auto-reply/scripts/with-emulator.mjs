// Starts the Firestore and Auth emulators, runs a command against them, and stops them.
// The Firestore emulator needs Java 21: set JAVA21_HOME if `java` on PATH is older.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

// EMU_SLOT=1,2… moves every port, so that groups of tests can run side by side.
const slot = Number(process.env.EMU_SLOT ?? 0) * 10;
const dir = resolve(slot ? `.emulator/slot${slot}` : ".emulator");
mkdirSync(dir, { recursive: true });
// The website's real rules file, so the tests check what the project has.
copyFileSync(resolve("../firestore.rules"), join(dir, "firestore.rules"));
writeFileSync(join(dir, "firebase.json"), JSON.stringify({
  firestore: { rules: "firestore.rules" },
  emulators: { firestore: { port: 8181 + slot, websocketPort: 9150 + slot, host: "127.0.0.1" }, auth: { port: 9199 + slot, host: "127.0.0.1" }, hub: { port: 4501 + slot }, logging: { port: 4601 + slot }, ui: { enabled: false }, singleProjectMode: true },
}));
const env = { ...process.env, FIREBASE_PROJECT_ID: "demo-auto-reply" };
const java = process.env.JAVA21_HOME;
if (java && existsSync(java)) { env.JAVA_HOME = java; const k = Object.keys(env).find((x) => x.toLowerCase() === "path") ?? "PATH"; env[k] = join(java, "bin") + delimiter + env[k]; }
const cmd = process.argv.slice(2).join(" ");
const p = spawn("firebase", ["emulators:exec", "--project", "demo-auto-reply", "--config", `"${join(dir, "firebase.json")}"`, "--only", "firestore,auth", `"${cmd}"`], { stdio: "inherit", shell: true, env });
p.on("exit", (code) => process.exit(code ?? 1));
