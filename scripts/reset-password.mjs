// Sets a new password for an account in the local account file (for a forgotten owner password).
// Usage (stop the server first, start it again afterwards):  node scripts/reset-password.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { createInterface } from "node:readline";

const dataFile = process.env.LOCAL_DATA_FILE || "data/local-store.json";
const accountFile = `${dataFile}.admin-account.json`;
const state = JSON.parse(readFileSync(accountFile, "utf8"));

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text);
        else rl.output.write("*");
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

console.log("\nAccounts:");
state.accounts.forEach((account, index) => console.log(`  ${index + 1}. ${account.username} (${account.role}, ${account.status})`));
const choice = state.accounts.length === 1 ? 1 : Number(await ask("Account number: "));
const account = state.accounts[choice - 1];
if (!account) { console.error("No such account."); process.exit(1); }

const password = await ask("New password (12+ characters): ", true);
if (password.length < 12) { console.error("Password must be at least 12 characters. Nothing changed."); process.exit(1); }
const again = await ask("Repeat the new password: ", true);
if (password !== again) { console.error("Passwords do not match. Nothing changed."); process.exit(1); }

copyFileSync(accountFile, `${accountFile}.bak`);
account.salt = randomBytes(32).toString("hex");
account.passwordHash = scryptSync(password, account.salt, 32).toString("hex");
writeFileSync(accountFile, `${JSON.stringify(state, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(`\nPassword updated for "${account.username}". Start the server again, then sign in.`);
