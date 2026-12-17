// Gives a phone number the admin role (creates the user if needed). Safe on production.
// Server: docker compose -p gpi -f compose.server.yaml exec app node scripts/create-admin.mjs +996XXXXXXXXX "Full Name"
import pg from "pg";

const [rawPhone, name = null] = process.argv.slice(2);
const digits = (rawPhone ?? "").replace(/\D/g, "");
const local = digits.length === 12 && digits.startsWith("996") ? digits.slice(3) : digits.length === 10 && digits.startsWith("0") ? digits.slice(1) : digits;
if (!/^[2579]\d{8}$/.test(local)) {
  console.error("Usage: node scripts/create-admin.mjs <Kyrgyz mobile, e.g. 0700123456> [\"Full Name\"]");
  process.exit(1);
}
const phone = `+996${local}`;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const { rows } = await pool.query(
  `insert into users (phone, role, full_name) values ($1, 'admin', $2)
   on conflict (phone) do update set role = 'admin', full_name = coalesce(excluded.full_name, users.full_name), updated_at = now()
   returning id`,
  [phone, name],
);
await pool.query(`insert into audit_log (action, entity, entity_id, meta) values ('staff.admin_granted_cli', 'user', $1, $2)`, [rows[0].id, JSON.stringify({ phone })]);
console.log(`admin role set for ${phone.replace(/^(\+996)(\d{3})\d{3}(\d{3})$/, "$1 $2 *** $3")}`);
await pool.end();
