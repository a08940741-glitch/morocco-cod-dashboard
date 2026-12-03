// Builds a debug APK with Gradle and copies it to release/MoroccoCOD.apk.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const androidDir = join(here, "android");
const windows = process.platform === "win32";
const env = { ...process.env };
if (!env.ANDROID_HOME && windows) env.ANDROID_HOME = join(env.LOCALAPPDATA ?? "", "Android", "Sdk");

execFileSync(windows ? join(androidDir, "gradlew.bat") : "./gradlew",["assembleDebug", "--no-daemon"], {
  cwd: androidDir,
  env,
  stdio: "inherit",
  shell: windows,
});

const apk = join(androidDir, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
if (!existsSync(apk)) throw new Error(`APK not found at ${apk}`);
mkdirSync(join(here, "release"), { recursive: true });
copyFileSync(apk, join(here, "release", "MoroccoCOD.apk"));
console.log("APK ready: apps/android/release/MoroccoCOD.apk");
