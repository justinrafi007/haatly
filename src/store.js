import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

export const categories = [
  "Electronics",
  "Fashion",
  "Home & Living",
  "Accessories",
  "Beauty",
  "Sports",
];
export const stages = ["Placed", "Processing", "Shipped", "Delivered"];
const shops = [
  "SoundSpace",
  "Stride Studio",
  "Clay & Co.",
  "Fieldwork",
  "Dew Botanics",
  "Active Life",
];
const catalog = [
  [
    "Studio Pro Headphones",
    0,
    0,
    3990,
    4990,
    4.9,
    128,
    "Soft padded ear cups, a fold-flat design and 40 hours of wireless listening in matte black.",
  ],
  [
    "Retro Suede Sneakers",
    1,
    1,
    3200,
    4000,
    4.8,
    96,
    "Burnt orange suede, cream laces and a gum sole. Limited sample size EU 41.",
  ],
  [
    "Milo Mushroom Lamp",
    2,
    2,
    1850,
    0,
    4.7,
    64,
    "A soft pool of warm light for a bedside table or desk, with a sage metal shade and inline switch.",
  ],
  [
    "Canvas Daypack",
    3,
    3,
    2450,
    3500,
    4.9,
    212,
    "Olive canvas with leather trim, a front pocket and a padded sleeve for a 14-inch laptop.",
  ],
  [
    "Pulse Smart Watch",
    0,
    0,
    2890,
    0,
    4.6,
    75,
    "Track daily steps, heart rate and workouts on a bright color display. Includes a charging cable.",
  ],
  [
    "Botanical Face Oil",
    4,
    4,
    1190,
    1400,
    4.8,
    42,
    "A 30 ml amber dropper bottle of lightweight botanical oil with a subtle herbal scent.",
  ],
  [
    "Tortoise Sunglasses",
    3,
    1,
    1500,
    0,
    4.7,
    93,
    "Chunky acetate frames in caramel tortoise with warm brown lenses. Soft travel pouch included.",
  ],
  [
    "Flow Yoga Mat",
    5,
    5,
    1800,
    2250,
    4.8,
    32,
    "A cushioned 6 mm lavender exercise mat with textured grip and a matching shoulder strap.",
  ],
  [
    "Cloud Wireless Headphones",
    0,
    0,
    4200,
    5000,
    4.9,
    83,
    "A lightweight ivory headband, memory foam cushions and wireless audio for your commute.",
  ],
  [
    "Sienna Leather Handbag",
    1,
    3,
    3800,
    0,
    4.8,
    29,
    "A structured cinnamon leather handbag with twin handles, zip closure and a lined interior.",
  ],
  [
    "Speckled Stoneware Mug",
    2,
    2,
    680,
    850,
    4.9,
    115,
    "A gently rounded 350 ml ceramic mug with a natural speckled glaze. Each finish is unique.",
  ],
  [
    "Trail Insulated Bottle",
    5,
    5,
    1350,
    0,
    4.6,
    40,
    "A 650 ml terracotta steel bottle with double-wall insulation and an easy-carry loop.",
  ],
];

export function check(condition, message = "Invalid request", status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function field(value, label, max = 80, min = 2) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
    `${label} must be ${min}–${max} characters.`,
  );
  return value.trim();
}
function integer(value, min, max, label) {
  check(
    Number.isSafeInteger(value) && value >= min && value <= max,
    `Invalid ${label}.`,
  );
  return value;
}
const derive = promisify(scrypt);
export async function hashPassword(
  password,
  salt = randomBytes(16).toString("hex"),
) {
  const key = await derive(password, salt, 64);
  return salt + ":" + key.toString("hex");
}
export async function verify(password, hash) {
  const candidate = await hashPassword(password, hash.split(":")[0]);
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(hash));
}

export function openStore(file, demo) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, hash TEXT NOT NULL,
 shop TEXT COLLATE NOCASE UNIQUE, demo INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, bytes BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS products(
 id INTEGER PRIMARY KEY, seller INTEGER NOT NULL REFERENCES users, name TEXT NOT NULL,
 category TEXT NOT NULL, description TEXT NOT NULL, image TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>0), original INTEGER NOT NULL DEFAULT 0,
 stock INTEGER NOT NULL CHECK(stock>=0), rating REAL, reviews INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
 CREATE TABLE IF NOT EXISTS purchases(
 id INTEGER PRIMARY KEY, buyer INTEGER NOT NULL REFERENCES users, created INTEGER NOT NULL,
 recipient TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS shipments(
 id INTEGER PRIMARY KEY, purchase INTEGER NOT NULL REFERENCES purchases,
 seller INTEGER NOT NULL REFERENCES users, status TEXT NOT NULL, UNIQUE(purchase,seller));
 CREATE TABLE IF NOT EXISTS lines(
 shipment INTEGER NOT NULL REFERENCES shipments, product INTEGER NOT NULL REFERENCES products,
 name TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL, image TEXT NOT NULL,
 PRIMARY KEY(shipment,product));
 CREATE INDEX IF NOT EXISTS buyer_orders ON purchases(buyer);
 CREATE INDEX IF NOT EXISTS shop_orders ON shipments(seller);`);
  if (demo && !db.prepare("SELECT id FROM users LIMIT 1").get()) {
    transact(db, () => {
      const add = db.prepare(
        "INSERT INTO users(name,email,hash,shop,demo) VALUES(?,?,?,?,1)",
      );
      add.run("Ari Hasan", "buyer@example.test", "", null);
      const sellers = shops.map(
        (name, i) =>
          add.run(name, `shop${i + 1}@example.test`, "", name).lastInsertRowid,
      );
      const insert = db.prepare(
        "INSERT INTO products(seller,name,category,price,original,rating,reviews,description,image,stock) VALUES(?,?,?,?,?,?,?,?,?,?)",
      );
      catalog.forEach(
        ([name, category, shop, price, original, rating, reviews, desc], i) =>
          insert.run(
            sellers[shop],
            name,
            categories[category],
            price,
            original,
            rating,
            reviews,
            desc,
            `/images/${i + 1}.jpg`,
            15 + i,
          ),
      );
    });
  }
  return db;
}

// All callbacks here are synchronous. No request can interleave between stock checks and writes.
function transact(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function saveProduct(db, user, id, data) {
  return transact(db, () => {
    const prior =
      id &&
      db
        .prepare("SELECT * FROM products WHERE id=? AND seller=? AND active=1")
        .get(id, user.id);
    if (id) check(prior, "Product not found.", 404);
    const name = field(data.name, "Product name");
    const description = field(data.description, "Description", 800);
    const price = integer(data.price, 1, 10000000, "price");
    const original = integer(data.original ?? 0, 0, 10000000, "original price");
    check(
      !original || original > price,
      "Original price must be higher than the selling price.",
    );
    const stock = integer(data.stock, 0, 100000, "stock");
    check(categories.includes(data.category), "Select a category.");
    let image = prior?.image;
    if (data.photo) {
      check(
        typeof data.photo === "string" &&
          data.photo.startsWith("data:image/jpeg;base64,"),
        "Choose a JPEG photo.",
      );
      const bytes = Buffer.from(data.photo.split(",")[1], "base64");
      check(
        bytes.length <= 750000 &&
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes[2] === 255,
        "Invalid or oversized photo.",
      );
      image =
        "/photos/" +
        db.prepare("INSERT INTO photos(bytes) VALUES(?)").run(bytes)
          .lastInsertRowid;
    }
    check(image, "Add a product photo.");
    const args = [
      name,
      description,
      data.category,
      price,
      original,
      stock,
      image,
    ];
    if (prior) {
      db.prepare(
        "UPDATE products SET name=?,description=?,category=?,price=?,original=?,stock=?,image=? WHERE id=? AND seller=?",
      ).run(...args, id, user.id);
      return { id };
    }
    return {
      id: db
        .prepare(
          "INSERT INTO products(name,description,category,price,original,stock,image,seller) VALUES(?,?,?,?,?,?,?,?)",
        )
        .run(...args, user.id).lastInsertRowid,
    };
  });
}

export function checkout(db, user, data) {
  const phone = field(data.phone, "Phone", 16, 11).replace(/[ -]/g, "");
  check(
    /^(?:\+88)?01[3-9]\d{8}$/.test(phone),
    "Enter a valid Bangladeshi mobile number.",
  );
  const recipient = field(data.recipient, "Recipient");
  const address = field(data.address, "Address", 350, 8);
  check(
    Array.isArray(data.items) && data.items.length && data.items.length <= 100,
    "Choose 1–100 different products.",
  );
  return transact(db, () => {
    const purchase = db
      .prepare(
        "INSERT INTO purchases(buyer,created,recipient,phone,address) VALUES(?,?,?,?,?)",
      )
      .run(user.id, Date.now(), recipient, phone, address).lastInsertRowid;
    const shipments = new Map(),
      seen = new Set();
    let total = 0;
    for (const item of data.items) {
      const id = integer(item?.id, 1, Number.MAX_SAFE_INTEGER, "product");
      check(!seen.has(id), "Duplicate product.");
      seen.add(id);
      const qty = integer(item.quantity, 1, 99, "quantity");
      const p = db
        .prepare("SELECT * FROM products WHERE id=? AND active=1")
        .get(id);
      check(p && p.stock >= qty, "Stock changed. Review your bag.", 409);
      check(p.price === item.price, "A price changed. Review your bag.", 409);
      check(p.seller !== user.id, "You cannot buy from your own shop.");
      if (!shipments.has(p.seller)) {
        const shipment = db
          .prepare(
            "INSERT INTO shipments(purchase,seller,status) VALUES(?,?,?)",
          )
          .run(purchase, p.seller, stages[0]);
        shipments.set(p.seller, shipment.lastInsertRowid);
      }
      db.prepare("UPDATE products SET stock=stock-? WHERE id=?").run(qty, id);
      db.prepare("INSERT INTO lines VALUES(?,?,?,?,?,?)").run(
        shipments.get(p.seller),
        id,
        p.name,
        p.price,
        qty,
        p.image,
      );
      total += p.price * qty;
    }
    return { purchase, total, shipments: shipments.size };
  });
}

export function orders(db, user, selling) {
  const rows = db
    .prepare(
      `SELECT s.id,s.status,u.shop,p.id purchase,p.created,p.recipient,p.phone,p.address
 FROM shipments s JOIN purchases p ON s.purchase=p.id JOIN users u ON u.id=s.seller
 WHERE ${selling ? "s.seller" : "p.buyer"}=? ORDER BY s.id DESC`,
    )
    .all(user.id);
  const lines = db.prepare(
    "SELECT name,price,image,quantity FROM lines WHERE shipment=?",
  );
  return rows.map((row) => ({ ...row, items: lines.all(row.id) }));
}
