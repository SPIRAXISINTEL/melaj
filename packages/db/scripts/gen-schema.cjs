/* Regenerates src/schema.js from the .sql files (source of truth for wrangler). */
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const sqlite = fs.readFileSync(path.join(root, "schema.sql"), "utf8");
const pg = fs.readFileSync(path.join(root, "schema.postgres.sql"), "utf8");
const out = `/* AUTO-GENERATED from schema.sql + schema.postgres.sql — run: node scripts/gen-schema.js */
export const SCHEMA_SQLITE = ${JSON.stringify(sqlite)};
export const SCHEMA_POSTGRES = ${JSON.stringify(pg)};
`;
fs.writeFileSync(path.join(root, "src/schema.js"), out);
console.log("✓ src/schema.js regenerated");
