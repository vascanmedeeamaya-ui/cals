// Applies database changes (supabase/migrations/*.sql) to the real Supabase project,
// through Supabase's Management API. Each file runs once, inside a transaction, and is
// recorded in karori_meta.migrations so it's never applied twice.
//
//   SUPABASE_PROJECT_REF=abcdefghijkl SUPABASE_ACCESS_TOKEN=... npm run db:migrate
//   (add --status to only list what's applied / pending)
//
// The access token is a Supabase personal access token (Account → Access Tokens).
import { readdirSync, readFileSync } from "node:fs";

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) {
  console.error("Set SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN first.");
  process.exit(1);
}

export async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase answered ${res.status}: ${text}`);
  return text ? JSON.parse(text) : [];
}

await query(`
  create schema if not exists karori_meta;
  revoke all on schema karori_meta from public, anon, authenticated;
  create table if not exists karori_meta.migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  );
`);

const applied = new Set((await query("select version from karori_meta.migrations")).map((r) => r.version));
const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
const statusOnly = process.argv.includes("--status");

for (const file of files) {
  const version = file.replace(/\.sql$/, "");
  if (applied.has(version)) {
    console.log(`✓ ${version} (already applied)`);
    continue;
  }
  if (statusOnly) {
    console.log(`… ${version} (pending)`);
    continue;
  }
  const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
  await query(`begin;\n${sql}\ninsert into karori_meta.migrations (version) values ('${version.replace(/'/g, "''")}');\ncommit;`);
  console.log(`✓ ${version} (applied now)`);
}
