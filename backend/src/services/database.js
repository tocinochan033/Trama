import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const projectRef = "abovuzgrbbxhzuclpjyb";
const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));

export let pool = null;

if (databaseUrl) {
  const parsedUrl = new URL(databaseUrl);
  const isProjectDirectConnection =
    parsedUrl.hostname === `db.${projectRef}.supabase.co`;
  const isProjectPoolerConnection =
    parsedUrl.hostname.endsWith(".pooler.supabase.com") &&
    decodeURIComponent(parsedUrl.username).includes(projectRef);

  if (!isProjectDirectConnection && !isProjectPoolerConnection) {
    throw new Error("DATABASE_URL must point to the Supabase IMC project.");
  }

  const connectionUrl = new URL(databaseUrl);
  for (const parameter of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
    connectionUrl.searchParams.delete(parameter);
  }

  const ssl = { rejectUnauthorized: true };
  const configuredCaPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const caCertificatePath = resolve(projectRoot, configuredCaPath || "prod-ca-2021.crt");
  if (existsSync(caCertificatePath)) {
    ssl.ca = readFileSync(caCertificatePath, "utf8");
  } else if (configuredCaPath) {
    throw new Error(`DATABASE_CA_CERT_PATH does not exist: ${configuredCaPath}`);
  }

  pool = new Pool({
    connectionString: connectionUrl.toString(),
    ssl,
  });
}
