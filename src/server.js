import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, extname } from "node:path";
import {
  check,
  field,
  hashPassword,
  verify,
  openStore,
  categories,
  stages,
  saveProduct,
  orders,
  checkout,
} from "./store.js";

const files = new Map([
  ["/", "public/index.html"],
  ["/app.js", "public/app.js"],
  ["/style.css", "public/style.css"],
  ["/logo.svg", "public/logo.svg"],
  ["/icons.svg", "node_modules/lucide-static/sprite.svg"],
  [
    "/font.woff2",
    "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  ],
]);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
};
const lifetime = 7 * 86400;

async function readBody(req) {
  check(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    "Expected JSON.",
    415,
  );
  check(
    !req.headers["sec-fetch-site"] ||
      req.headers["sec-fetch-site"] === "same-origin",
    "Forbidden.",
    403,
  );
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    check(size < 1100000, "Choose a smaller photo.", 413);
    chunks.push(chunk);
  }
  let parsed;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    check(false, "Invalid JSON.");
  }
  check(parsed && typeof parsed === "object" && !Array.isArray(parsed));
  return parsed;
}

export function createApp({ file = ":memory:", demo = true } = {}) {
  const db = openStore(file, demo);
  const server = createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    res.setHeader("Cache-Control", "no-store");
    const send = (value, mime = "application/json") => {
      res.setHeader("Content-Type", mime);
      res.end(mime === "application/json" ? JSON.stringify(value) : value);
    };
    try {
      const path = req.url.split("?")[0],
        method = req.method;
      const asset =
        files.get(path) ||
        (/^\/images\/(?:edit|[1-9]|1[0-2])\.jpg$/.test(path)
          ? "public" + path
          : null);
      if (method === "GET" && asset) {
        const bytes = readFileSync(new URL("../" + asset, import.meta.url));
        if (!asset.endsWith(".html"))
          res.setHeader("Cache-Control", "public, max-age=600");
        return send(bytes, types[extname(asset)]);
      }
      if (method === "GET" && /^\/photos\/\d+$/.test(path)) {
        const photo = db
          .prepare("SELECT bytes FROM photos WHERE id=?")
          .get(Number(path.split("/")[2]));
        check(photo, "Photo missing.", 404);
        return send(photo.bytes, "image/jpeg");
      }
      const token =
        req.headers.cookie?.match(
          /(?:^|; *)session=([a-f0-9]{64})(?:;|$)/,
        )?.[1] || "";
      const user = db
        .prepare(
          "SELECT u.id,u.name,u.shop,u.email,u.demo FROM sessions s JOIN users u ON s.user=u.id WHERE token=? AND expires>? AND (u.demo=0 OR ?=1)",
        )
        .get(token, Date.now(), Number(demo));
      const route = method + " " + path;
      if (route === "GET /api/store") {
        const products = db
          .prepare(
            "SELECT p.*,u.shop,u.demo FROM products p JOIN users u ON u.id=p.seller WHERE p.active=1 ORDER BY p.id",
          )
          .all();
        const accounts = demo
          ? db.prepare("SELECT id,shop FROM users WHERE demo=1").all()
          : [];
        return send({
          user: user || null,
          products,
          categories,
          stages,
          accounts,
        });
      }
      const data = method === "GET" ? null : await readBody(req);
      const cookie = (value, age) =>
        res.setHeader(
          "Set-Cookie",
          `session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.SECURE_COOKIE === "1" ? "; Secure" : ""}`,
        );
      if (route === "POST /api/logout") {
        db.prepare("DELETE FROM sessions WHERE token=?").run(token);
        cookie("", 0);
        return send({ ok: true });
      }
      if (
        ["POST /api/login", "POST /api/register", "POST /api/demo"].includes(
          route,
        )
      ) {
        let id;
        if (path === "/api/demo") {
          check(
            demo && Number.isSafeInteger(data.id),
            "Demo unavailable.",
            403,
          );
          id = db
            .prepare("SELECT id FROM users WHERE demo=1 AND id=?")
            .get(data.id)?.id;
          check(id, "Unknown demo account.", 403);
        } else {
          const email = field(data.email, "Email", 200).toLowerCase();
          check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Invalid email.");
          check(
            typeof data.password === "string" &&
              data.password.length >= 8 &&
              data.password.length <= 128,
            "Use 8–128 characters for your password.",
          );
          if (path === "/api/register") {
            const name = field(data.name, "Name", 60),
              shop = data.shop ? field(data.shop, "Shop", 40) : null;
            const hash = await hashPassword(data.password);
            const result = db
              .prepare(
                "INSERT OR IGNORE INTO users(name,email,hash,shop) VALUES(?,?,?,?)",
              )
              .run(name, email, hash, shop);
            check(result.changes, "Email or shop already registered.", 409);
            id = result.lastInsertRowid;
          } else {
            const account = db
              .prepare("SELECT * FROM users WHERE email=? AND demo=0")
              .get(email);
            check(
              account && (await verify(data.password, account.hash)),
              "Incorrect email or password.",
              401,
            );
            id = account.id;
          }
        }
        const next = randomBytes(32).toString("hex");
        db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
          token,
          Date.now(),
        );
        db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
          next,
          id,
          Date.now() + lifetime * 1000,
        );
        cookie(next, lifetime);
        return send({ id });
      }
      check(user, "Please sign in.", 401);
      if (route === "GET /api/orders") return send(orders(db, user, false));
      if (route === "POST /api/orders") return send(checkout(db, user, data));
      check(user.shop, "Seller account required.", 403);
      if (route === "GET /api/sales") return send(orders(db, user, true));
      const shipment = path.match(/^\/api\/sales\/(\d+)$/);
      if (shipment && method === "PATCH") {
        const index = stages.indexOf(data.status);
        check(index > 0, "Invalid status.");
        const changed = db
          .prepare(
            "UPDATE shipments SET status=? WHERE id=? AND seller=? AND status=?",
          )
          .run(data.status, Number(shipment[1]), user.id, stages[index - 1]);
        check(
          changed.changes,
          "Shipment unavailable or status already changed.",
          409,
        );
        return send({ ok: true });
      }
      const product = path.match(/^\/api\/products\/(\d+)$/);
      if (route === "POST /api/products")
        return send(saveProduct(db, user, null, data));
      if (product && method === "PATCH") {
        check(Number(product[1]) > 0);
        return send(saveProduct(db, user, Number(product[1]), data));
      }
      if (product && method === "DELETE") {
        const deleted = db
          .prepare(
            "UPDATE products SET active=0 WHERE id=? AND seller=? AND active=1",
          )
          .run(Number(product[1]), user.id);
        check(deleted.changes, "Product not found.", 404);
        return send({ ok: true });
      }
      check(false, "Page not found.", 404);
    } catch (error) {
      if (!error.status) console.error(error);
      res.statusCode = error.status || 500;
      send({
        error: error.status ? error.message : "Unexpected server error.",
      });
    }
  });
  server.on("close", () => db.close());
  return server;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  mkdirSync("data", { recursive: true });
  const host = process.env.HOST || "127.0.0.1",
    port = Number(process.env.PORT || 3000);
  createApp({
    file: process.env.DB_PATH || "data/haatly.sqlite",
    demo: process.env.DEMO !== "0",
  }).listen(port, host, () =>
    console.log(`Haatly running at http://${host}:${port}`),
  );
}
