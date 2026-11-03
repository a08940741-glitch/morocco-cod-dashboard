import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";

const accountDataSchema = z.object({
  username: z.string().min(3).max(100),
  fullName: z.string().max(100).default(""),
  email: z.string().max(254).default(""),
  phone: z.string().max(20).default(""),
  storeName: z.string().max(100).default(""),
  salt: z.string().regex(/^[a-f0-9]{64}$/),
  passwordHash: z.string().regex(/^[a-f0-9]{64}$/),
});
const accountSchema = accountDataSchema.extend({
  role: z.enum(["owner", "admin"]),
  status: z.enum(["pending", "approved"]),
});
const accountsFileSchema = z.object({
  version: z.literal(4),
  accounts: z.array(accountSchema),
});
const versionThreeAccountsFileSchema = z.object({
  version: z.literal(3),
  accounts: z.array(accountDataSchema.extend({ role: z.enum(["owner", "admin"]) })),
});
const versionTwoAccountsFileSchema = z.object({
  version: z.literal(2),
  accounts: z.array(accountDataSchema),
});
const legacyAccountFileSchema = accountDataSchema.extend({ version: z.literal(1) });

type AdminAccount = z.infer<typeof accountSchema>;
export type AdminAccountRole = AdminAccount["role"];

export interface PendingAdminRegistration {
  username: string;
  fullName: string;
  email: string;
  phone: string;
  storeName: string;
}

export class AdminAccountStore {
  private readonly filePath: string;
  private accounts: AdminAccount[] = [];

  constructor(filePath: string) {
    this.filePath = resolve(filePath);
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.filePath, "utf8"));
      const current = accountsFileSchema.safeParse(parsed);
      if (current.success) {
        this.accounts = current.data.accounts;
        return;
      }

      const versionThree = versionThreeAccountsFileSchema.safeParse(parsed);
      if (versionThree.success) {
        this.accounts = versionThree.data.accounts.map((account) => ({
          ...account,
          status: "approved",
        }));
        this.save();
        return;
      }

      const versionTwo = versionTwoAccountsFileSchema.safeParse(parsed);
      if (versionTwo.success) {
        this.accounts = versionTwo.data.accounts.map((account, index) => ({
          ...account,
          role: index === 0 ? "owner" : "admin",
          status: "approved",
        }));
        this.save();
        return;
      }

      const legacy = legacyAccountFileSchema.parse(parsed);
      const { version: _version, ...account } = legacy;
      this.accounts = [{ ...account, role: "owner", status: "approved" }];
      this.save();
    } catch (error) {
      if (isMissingFile(error)) return;
      throw new Error(`Unable to load admin account file "${this.filePath}".`, { cause: error });
    }
  }

  get isConfigured(): boolean {
    return this.accounts.length > 0;
  }

  get firstAccountUsername(): string | undefined {
    return this.accounts[0]?.username;
  }

  getRole(username: string): AdminAccountRole | undefined {
    const account = this.findAccount(username);
    return account?.status === "approved" ? account.role : undefined;
  }

  getUsername(username: string): string | undefined {
    const account = this.findAccount(username);
    return account?.status === "approved" ? account.username : undefined;
  }

  getStatus(username: string): AdminAccount["status"] | undefined {
    return this.findAccount(username)?.status;
  }

  listStores(): Array<{ username: string; storeName: string }> {
    return this.accounts
      .filter((account) => account.status === "approved")
      .map(({ username, storeName }) => ({ username, storeName }));
  }

  listPendingRegistrations(): PendingAdminRegistration[] {
    return this.accounts
      .filter((account) => account.status === "pending")
      .map(({ username, fullName, email, phone, storeName }) => ({ username, fullName, email, phone, storeName }));
  }

  isTaken(username: string, email: string): boolean {
    return this.accounts.some((account) =>
      account.username.toLocaleLowerCase() === username.toLocaleLowerCase()
      || account.email.toLocaleLowerCase() === email.toLocaleLowerCase()
    );
  }

  create(
    profile: Pick<AdminAccount, "username" | "fullName" | "email" | "phone" | "storeName">,
    password: string,
  ): "owner" | "pending" | undefined {
    if (this.isTaken(profile.username, profile.email)) return undefined;

    const salt = randomBytes(32).toString("hex");
    const isFirstAccount = this.accounts.length === 0;
    const account: AdminAccount = {
      ...profile,
      role: isFirstAccount ? "owner" : "admin",
      status: isFirstAccount ? "approved" : "pending",
      salt,
      passwordHash: scryptSync(password, salt, 32).toString("hex"),
    };
    this.accounts.push(account);
    try {
      this.save();
    } catch (error) {
      this.accounts.pop();
      throw error;
    }
    return isFirstAccount ? "owner" : "pending";
  }

  approve(username: string): boolean {
    const account = this.findAccount(username);
    if (!account || account.status !== "pending") return false;
    account.status = "approved";
    try {
      this.save();
    } catch (error) {
      account.status = "pending";
      throw error;
    }
    return true;
  }

  reject(username: string): boolean {
    const index = this.accounts.findIndex((account) =>
      account.username.toLocaleLowerCase() === username.toLocaleLowerCase()
      && account.status === "pending"
    );
    if (index === -1) return false;
    const [account] = this.accounts.splice(index, 1);
    if (!account) return false;
    try {
      this.save();
    } catch (error) {
      this.accounts.splice(index, 0, account);
      throw error;
    }
    return true;
  }

  verify(username: string, password: string): boolean {
    const account = this.findAccount(username);
    if (!account) return false;
    const supplied = scryptSync(password, account.salt, 32);
    const expected = Buffer.from(account.passwordHash, "hex");
    return timingSafeEqual(supplied, expected);
  }

  private save(): void {
    const directory = dirname(this.filePath);
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      temporaryPath,
      `${JSON.stringify({ version: 4, accounts: this.accounts }, null, 2)}\n`,
      { encoding: "utf8", mode: 0o600 },
    );
    renameSync(temporaryPath, this.filePath);
  }

  private findAccount(username: string): AdminAccount | undefined {
    const normalizedUsername = username.toLocaleLowerCase();
    return this.accounts.find((candidate) => candidate.username.toLocaleLowerCase() === normalizedUsername);
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
