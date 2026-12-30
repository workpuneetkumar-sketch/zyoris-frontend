const fs = require("fs");
const raw = fs.readFileSync("zyoris-frontend/scratch/swagger_init.js", "utf8");
const startMarker = "var options = ";
const start = raw.indexOf(startMarker) + startMarker.length;
const end = raw.indexOf(";\n  url =", start);
const endAlt = end === -1 ? raw.indexOf(";\r\n  url =", start) : end;
const opts = JSON.parse(raw.slice(start, endAlt));
const paths = Object.keys(opts.swaggerDoc.paths || {});
const filtered = paths.filter((p) =>
  /finance|gl|vendor|bill|payable|bank|reconcil|payroll|salary|payslip|report|trial|balance|profit|ledger|aging|procurement\/vendors/i.test(p)
);
for (const p of filtered.sort()) {
  const methods = Object.keys(opts.swaggerDoc.paths[p])
    .filter((k) => ["get", "post", "put", "patch", "delete"].includes(k))
    .map((k) => k.toUpperCase())
    .join(",");
  console.log(methods.padEnd(20) + p);
}
console.log("TOTAL PATHS IN SWAGGER:", paths.length, "MATCHED:", filtered.length);
