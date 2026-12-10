import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const raw = execSync("npx supabase status -o json", { encoding: "utf8" });
const status = JSON.parse(raw.slice(raw.indexOf("{")));
const lines = [
  `SUPABASE_URL=${status.API_URL}`,
  `SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
  `SUPABASE_SECRET_KEY=${status.SECRET_KEY}`,
  `DATABASE_URL=${status.DB_URL}`,
];
// next dev reads apps/web/.env.local; wrangler dev reads apps/api/.dev.vars. Hand-added keys (ZALO_SECRET_KEY) are kept.
for (const file of ["apps/web/.env.local", "apps/api/.dev.vars"]) {
  const ours = new Set(lines.map((l) => l.split("=")[0]));
  const kept = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l.trim() && !ours.has(l.split("=")[0])) : [];
  writeFileSync(file, [...lines, ...kept].join("\n") + "\n");
}
console.log("wrote apps/web/.env.local and apps/api/.dev.vars");
