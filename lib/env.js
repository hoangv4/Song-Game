// Tiny .env loader (no dependencies). Lines look like KEY=value. Real environment variables win.
const fs = require("fs");
const path = require("path");
module.exports = function loadEnv() {
  let txt = "";
  try { txt = fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8"); } catch { return; }
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    const v = m[2].replace(/^(["'])(.*)\1$/, "$2");
    if (v && !process.env[m[1]]) process.env[m[1]] = v;
  }
};
