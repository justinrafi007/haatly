import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";

async function client(t, demo = true) {
  const server = createApp({ demo });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  let cookie = "";
  return async function call(
    path,
    data,
    status = 200,
    method = data ? "POST" : "GET",
  ) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        method,
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: data ? JSON.stringify(data) : undefined,
      },
    );
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result).slice(0, 160));
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    return result;
  };
}
const cart = {
  recipient: "Demo Buyer",
  phone: "01700000000",
  address: "Sample road, Dhaka",
  items: [
    { id: 1, price: 3990, quantity: 1 },
    { id: 2, price: 3200, quantity: 2 },
    { id: 5, price: 2890, quantity: 1 },
  ],
};

test("One checkout creates one shipment per store. Sellers can only advance their own shipment.", async (t) => {
  const call = await client(t);
  await call("orders", cart, 401);
  await call("demo", { id: 1 });
  const placed = await call("orders", cart);
  assert.equal(placed.shipments, 2);
  assert.equal(placed.total, 13280);
  await call("sales", null, 403);
  await call("demo", { id: 2 });
  const sales = await call("sales");
  assert.equal(sales.length, 1);
  assert.equal(sales[0].items.length, 2);
  const path = "sales/" + sales[0].id;
  await call(path, { status: "Delivered" }, 409, "PATCH");
  await call(path, { status: "Processing" }, 200, "PATCH");
  await call("demo", { id: 3 });
  await call(path, { status: "Shipped" }, 409, "PATCH");
  assert.equal((await call("sales"))[0].items.length, 1);
  await call("demo", { id: 1 });
  const orders = await call("orders");
  assert.deepEqual(orders.map((o) => o.status).sort(), [
    "Placed",
    "Processing",
  ]);
});
test("A stale price, bad quantity, insufficient stock or duplicate item rolls back all writes", async (t) => {
  const call = await client(t);
  await call("demo", { id: 1 });
  for (const [item, status] of [
    [{ price: 1 }, 409],
    [{ quantity: 0 }, 400],
    [{ quantity: 99 }, 409],
    [{ id: 1 }, 400],
  ]) {
    await call(
      "orders",
      { ...cart, items: [cart.items[0], { ...cart.items[1], ...item }] },
      status,
    );
  }
  assert.equal((await call("store")).products[0].stock, 15);
  assert.deepEqual(await call("orders"), []);
});
test("Only one buyer can claim the last units", async (t) => {
  const call = await client(t);
  await call("demo", { id: 1 });
  const last = { ...cart, items: [{ ...cart.items[0], quantity: 15 }] };
  await call("orders", last);
  await call("demo", { id: 3 });
  await call("orders", last, 409);
  assert.equal((await call("store")).products[0].stock, 0);
  assert.deepEqual(await call("orders"), []);
});
test("Listing ownership is enforced and order history keeps original details", async (t) => {
  const call = await client(t);
  await call("demo", { id: 1 });
  await call("orders", cart);
  const first = (await call("store")).products[0];
  await call("demo", { id: 3 });
  await call("products/1", first, 404, "PATCH");
  await call("products/1", {}, 404, "DELETE");
  await call("demo", { id: 2 });
  await call("products/1", { ...first, price: 3500 }, 200, "PATCH");
  await call("products/1", {}, 200, "DELETE");
  assert.ok(!(await call("store")).products.some((p) => p.id === 1));
  assert.equal(
    (await call("sales"))[0].items.find((i) => i.name === first.name).price,
    3990,
  );
});
test("Account registration, login, logout and disabled demo mode", async (t) => {
  const call = await client(t, false);
  const account = {
    name: "Demo Owner",
    shop: "Test shop",
    email: "test@example.test",
    password: "sample password",
  };
  await call("demo", { id: 1 }, 403);
  await call("register", account);
  assert.equal((await call("store")).user.shop, account.shop);
  await call("logout", {});
  await call("sales", null, 401);
  await call("login", { ...account, password: "wrong password" }, 401);
  await call("register", account, 409);
  await call("login", account);
  assert.deepEqual(await call("sales"), []);
});
