const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const root = __dirname;
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");
const dataUri = (mime, ...parts) => "data:" + mime + ";base64," + readFileSync(join(root, ...parts)).toString("base64");
const script = (code) => "<script>\n" + code + "\n</script>";
const library = "/*\n" + read("vendor", "sheetjs-LICENSE.txt") + "\n*/\n"
  + read("vendor", "xlsx.full.min.js");

const page = read("page.html")
  .replace("<!-- LOGO_GN -->", () => dataUri("image/png", "assets", "logos", "logo-gn.png"))
  .replace("<!-- LOGO_SNP -->", () => dataUri("image/png", "assets", "logos", "logo-snp.png"))
  .replace("<!-- LOGO_SITC -->", () => dataUri("image/png", "assets", "logos", "logo-sitc.png"))
  .replace("<!-- LOGO_TINNGHIA -->", () => dataUri("image/jpeg", "assets", "logos", "logo-tinnghia.jpg"))
  .replace("<!-- XLSX_LIBRARY -->", () => script(library))
  .replace("<!-- APP_SCRIPT -->", () => script(read("app.js")));

writeFileSync(join(root, "Vong-quay-may-man.html"), page, "utf8");
mkdirSync(join(root, "dist"), { recursive: true });
writeFileSync(
  join(root, "dist", "index.html"),
  page.replace('href="./Vong-quay-may-man.html"', 'href="./"'),
  "utf8"
);
