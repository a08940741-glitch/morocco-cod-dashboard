// Writes capacitor.config.json from app-url.json (or the COD_APP_URL environment variable).
import { readFileSync, writeFileSync } from "node:fs";

const fromFile = JSON.parse(readFileSync(new URL("./app-url.json", import.meta.url), "utf8")).url;
const url = new URL((process.env.COD_APP_URL || fromFile).trim());
const cleartext = url.protocol === "http:";

const config = {
  appId: "ma.moroccocod.app",
  appName: "Morocco COD",
  webDir: "www",
  server: {
    url: url.origin,
    cleartext,
    androidScheme: "https",
    errorPath: "error.html",
    allowNavigation: [url.hostname],
  },
  android: {
    backgroundColor: "#132544",
    allowMixedContent: false,
  },
};
writeFileSync(new URL("./capacitor.config.json", import.meta.url), `${JSON.stringify(config, null, 2)}\n`);
console.log(`Android app will open ${url.origin}${cleartext ? " (http, testing only)" : ""}`);
