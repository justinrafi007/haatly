const $ = (id) => document.getElementById(id);
const panel = $("panel");
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (n) => "৳" + n.toLocaleString("en-US");
const icon = (name, size = 20) =>
  `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
const btn = (action, content, css = "", label = "", id = "") =>
  `<button type="button" data-do="${action}" data-id="${id}" class="${css}" ${label ? 'aria-label="' + esc(label) + '" title="' + esc(label) + '"' : ""}>${content}</button>`;
const product = (id) => store.products.find((p) => p.id === id);
const categoryIcons = [
  "layout-grid",
  "headphones",
  "shirt",
  "armchair",
  "watch",
  "sparkles",
  "dumbbell",
];
let store,
  cart,
  saved,
  category = 0,
  filters = {},
  afterLogin = "",
  timer;
const key = () => "haatly-" + (store.user?.id || "guest");
function save() {
  localStorage.setItem(key(), JSON.stringify({ cart, saved }));
  header();
}
function notify(text) {
  clearTimeout(timer);
  $("toast").hidden = true;
  const target = panel.open ? $("message") : $("toast");
  target.textContent = text;
  target.hidden = false;
  timer = setTimeout(() => (target.hidden = true), 3600);
}
function modal(title, body, wide = false) {
  $("toast").hidden = true;
  panel.className = wide ? "wide" : "";
  panel.innerHTML = `<div class="panel-head"><h2 id="panel-title">${esc(title)}</h2>${btn("close", icon("x"), "round", "Close")}</div><div class="body">${body}</div><div hidden role="alert" id="message"></div>`;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
async function api(path, data, method = data ? "POST" : "GET") {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.error), { status: res.status });
  return result;
}
async function load(merge = false) {
  store = await api("store");
  const state = JSON.parse(localStorage.getItem(key()) || "{}");
  const guest = merge
    ? JSON.parse(localStorage.getItem("haatly-guest") || "{}")
    : {};
  cart = { ...state.cart, ...guest.cart };
  saved = [...new Set([...(state.saved || []), ...(guest.saved || [])])].filter(
    (id) => product(id),
  );
  for (const id in cart) if (!product(+id)) delete cart[id];
  if (merge) localStorage.removeItem("haatly-guest");
  save();
  render();
}
function header() {
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  $("actions").innerHTML =
    btn(
      "seller",
      icon("store") + "<span>Seller center</span>",
      "seller",
      "Seller center",
    ) +
    btn(
      "wishlist",
      icon("heart", 23) + (saved.length ? "<i></i>" : ""),
      "nav-icon",
      "Wishlist",
    ) +
    btn(
      "cart",
      icon("shopping-cart", 23) + (count ? " <b>" + count + "</b>" : ""),
      "nav-icon",
      "Shopping cart",
    ) +
    btn(
      "account",
      icon("user-round", 18) +
        "<span>" +
        esc(store.user?.name.split(" ")[0] || "Sign in") +
        "</span>",
      "primary account",
      store.user ? "My account" : "Sign in",
    );
}
function heart(p) {
  return btn(
    "heart",
    icon("heart", 18),
    "round heart " + (saved.includes(p.id) ? "liked" : ""),
    saved.includes(p.id) ? "Remove from wishlist" : "Save to wishlist",
    p.id,
  );
}
const price = (p) =>
  `<strong>${money(p.price)}</strong> ${p.original ? "<del>" + money(p.original) + "</del>" : ""}`;
const rating = (p) =>
  p.rating
    ? `<span class="rating">${icon("star", 14)} ${p.rating} <small>(${p.reviews})</small></span>`
    : "<small>New</small>";
const shop = (p) =>
  btn(
    "shop",
    esc(p.shop) + (p.demo ? icon("badge-check", 15) : ""),
    "shop",
    "View " + p.shop,
    p.seller,
  );
function card(p) {
  const discount = p.original
    ? Math.round((1 - p.price / p.original) * 100)
    : 0;
  return `<article>
 <div class="photo">
 <button class="image" data-do="detail" data-id="${p.id}"><img src="${p.image}" alt="${esc(p.name)}"></button>
 ${!p.stock ? "<b>Sold out</b>" : discount ? "<b>−" + discount + "%</b>" : ""}${heart(p)}
 </div>
 <div class="row meta">${shop(p)}${rating(p)}</div>
 ${btn("detail", esc(p.name), "name", "", p.id)}
 <div class="row price"><div>${price(p)}</div>
 ${p.stock ? btn("add", icon("plus", 19), "round add", "Add " + p.name + " to cart", p.id) : ""}</div>
 </article>`;
}
function empty(text, symbol = "package-open") {
  return `<div class="empty">${icon(symbol, 38)}<p>${text}</p>${btn("reset", "Browse all products", "secondary")}</div>`;
}
function render() {
  $("categories").innerHTML = ["All products", ...store.categories]
    .map((name, i) =>
      btn(
        "category",
        icon(categoryIcons[i], 19) + name,
        i === category ? "active" : "",
        "",
        i,
      ),
    )
    .join("");
  const query = $("search").value.trim().toLowerCase();
  const f = filters;
  const list = store.products.filter(
    (p) =>
      (!category || p.category === store.categories[category - 1]) &&
      (!f.shop || p.shop === f.shop) &&
      (!f.deals || p.original > p.price) &&
      (!f.stock || p.stock) &&
      (!f.min || p.price >= +f.min) &&
      (!f.max || p.price <= +f.max) &&
      [p.name, p.category, p.shop].join(" ").toLowerCase().includes(query),
  );
  const sort = $("sort").value;
  const sorters = {
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    new: (a, b) => b.id - a.id,
    rating: (a, b) => b.rating - a.rating,
  };
  if (sorters[sort]) list.sort(sorters[sort]);
  $("sort").style.width =
    sort === "default"
      ? "84px"
      : sort === "high" || sort === "low"
        ? "128px"
        : "90px";
  const active = Object.values(f).some(Boolean);
  $("filters").innerHTML = icon("sliders-horizontal", 17) + "Filters";
  $("filters").classList.toggle("selected", active);
  $("hero").hidden = !!(query || active || category);
  $("chips").innerHTML =
    active || query || category
      ? `<span>${list.length} product${list.length === 1 ? "" : "s"} ${f.shop ? "from " + esc(f.shop) : ""} ${f.min || f.max ? " · " + money(+f.min || 0) + " – " + (f.max ? money(+f.max) : "Any") : ""} ${f.stock ? " · In stock" : ""} ${f.deals ? " · On sale" : ""}</span>${btn("reset", "Clear all " + icon("x", 14), "link")}`
      : "";
  $("heading").innerHTML = query
    ? "Search results"
    : category
      ? esc(store.categories[category - 1])
      : f.deals
        ? "Today’s deals"
        : active
          ? "Products"
          : "Trending now " + icon("trending-up", 26);
  $("grid").innerHTML =
    list.map(card).join("") ||
    empty("No matching products. Try a different search.", "search");
}
function reset() {
  category = 0;
  filters = {};
  $("search").value = "";
  $("sort").value = "default";
  panel.close();
  render();
}
function options(names, current) {
  return names
    .map(
      (name) =>
        `<option ${name === current ? "selected" : ""}>${esc(name)}</option>`,
    )
    .join("");
}
const submit = (label) =>
  `<button class="primary full" type="submit">${label}</button>`;
function filterPanel() {
  const f = filters;
  modal(
    "Filters",
    `<form id="filter">
 <label>Store<select name="shop"><option value="">All stores</option>${options([...new Set(store.products.map((p) => p.shop))], f.shop)}</select></label>
 <div class="columns">${input("min", "Minimum price (৳)", "number", f.min, 'min="0"')}${input("max", "Maximum price (৳)", "number", f.max, 'min="1"')}</div>
 <label class="check"><input type="checkbox" name="deals" ${f.deals ? "checked" : ""}>On sale</label>
 <label class="check"><input type="checkbox" name="stock" ${f.stock ? "checked" : ""}>In stock only</label>
 ${submit("Apply filters")}${btn("reset", "Clear all", "link")}</form>`,
  );
}
function details(p) {
  modal(
    "Product details",
    `<img class="preview" src="${p.image}" alt="${esc(p.name)}"><div class="row">${shop(p)}${rating(p)}</div>
 <h2>${esc(p.name)}</h2><div class="price">${price(p)}</div><p>${esc(p.description)}</p>
 <div class="info">${icon("truck")} Free delivery · Cash on delivery</div>
 <p>${p.stock ? p.stock + " in stock" : "Sold out"}</p><div class="row detail">${p.stock ? btn("add", icon("shopping-cart") + "Add to cart", "primary full", "", p.id) : ""}${heart(p)}</div>`,
  );
}
function add(id) {
  const p = product(id);
  if (p.seller === store.user?.id)
    return notify("Sign in as a buyer to purchase your own listing.");
  if ((cart[id] || 0) >= Math.min(p.stock, 99))
    return notify("Maximum available quantity reached.");
  cart[id] = (cart[id] || 0) + 1;
  save();
  if (panel.open) bag();
  else notify("Added to cart · " + p.name);
}
function line(p, quantity, actions = "") {
  return `<div class="line"><img alt="" src="${p.image}"><div><b>${esc(p.name)}</b><small>${money(p.price)}${quantity ? " × " + quantity : ""}</small></div>${actions}</div>`;
}
function wishlist() {
  modal(
    "Wishlist",
    saved
      .map(product)
      .map((p) =>
        line(p, null, heart(p) + btn("detail", "View", "secondary", "", p.id)),
      )
      .join("") || empty("Save products with the heart button.", "heart"),
  );
}
const cartItems = () =>
  Object.entries(cart).map(([id, quantity]) => ({ ...product(+id), quantity }));
const total = (items) =>
  items.reduce((sum, p) => sum + p.price * p.quantity, 0);
function bag() {
  const items = cartItems();
  modal(
    "Shopping cart",
    items.length
      ? Object.entries(Object.groupBy(items, (p) => p.shop))
          .map(
            ([name, group]) =>
              `<h3>${icon("store", 17)} ${esc(name)}</h3>` +
              group
                .map(
                  (p) =>
                    line(
                      p,
                      null,
                      `<div class="counter">${btn("minus", icon("minus", 15), "", "Decrease quantity", p.id)}${p.quantity}${btn("plus", icon("plus", 15), "", "Increase quantity", p.id)}</div>` +
                        btn("remove", icon("trash-2", 17), "", "Remove", p.id),
                    ) +
                    (p.stock < p.quantity
                      ? "<small>Only " +
                        p.stock +
                        " left. Adjust quantity.</small>"
                      : ""),
                )
                .join(""),
          )
          .join("") +
          `<div class="row sum">Total <strong>${money(total(items))}</strong></div>${btn("checkout", "Checkout " + icon("arrow-right"), "primary full")}`
      : empty("Your cart is empty.", "shopping-cart"),
  );
}
function input(name, label, type = "text", value = "", attrs = "required") {
  return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
}
function checkout() {
  if (!store.user) return auth("checkout");
  const items = cartItems();
  if (!items.length || items.some((p) => p.stock < p.quantity))
    return notify("Check your quantities before checkout.");
  modal(
    "Checkout",
    `<form id="checkout">
 ${store.accounts.length ? "<small>Local demo · Use sample delivery details only. Demo sellers can view these details.</small>" : ""}
 ${input("recipient", "Recipient", "text", store.user.name)}
 ${input("phone", "Mobile number", "tel", "", 'required placeholder="01XXXXXXXXX"')}
 <label>Delivery address<textarea required name="address" minlength="8" maxlength="350" placeholder="Street, area and city"></textarea></label>
 <div class="info">${icon("truck")} Free delivery · Cash on delivery</div>
 <div class="row sum">Total <strong>${money(total(items))}</strong></div>
 ${submit("Place order")}${btn("cart", "Back to cart", "link")}</form>`,
  );
}

function auth(next = "", register = false, seller = false) {
  afterLogin = next;
  const demos = store.accounts;
  modal(
    register ? (seller ? "Open a store" : "Create account") : "Sign in",
    `<form id="${register ? "register" : "login"}">
 ${register ? input("name", "Full name") + (seller ? input("shop", "Store name") : "") : ""}
 ${input("email", "Email", "email")}
 ${input("password", "Password", "password", "", 'required minlength="8" maxlength="128" placeholder="At least 8 characters"')}
 ${submit(register ? "Create account" : "Sign in")}
 ${register ? btn("signin", "Already registered? Sign in", "link") : btn("register", "Create a buyer account", "link") + btn("registerSeller", "Open a store", "link")}
 </form>
 ${
   demos.length
     ? `<div class="demo"><h3>Explore the demo</h3><small>Shared local accounts. Use sample data only.</small>
 ${btn("demo", "Continue as buyer", "secondary full", "", demos[0].id)}
 <form id="demoSeller"><label>Demo store<select name="seller">${demos
   .filter((a) => a.shop)
   .map((a) => `<option value="${a.id}">${esc(a.shop)}</option>`)
   .join("")}</select></label>${submit("Continue as seller")}</form></div>`
     : ""
 }`,
  );
}
async function signedIn() {
  const next = afterLogin;
  await load(true);
  panel.close();
  if (next === "checkout" && cartItems().length) return checkout();
  if (next === "orders") return showOrders();
  if (store.user.shop) return dashboard();
  notify("Signed in as " + store.user.name);
}
function account() {
  const u = store.user;
  if (!u) return auth();
  modal(
    "My account",
    `<h3>${esc(u.name)}</h3><p>${esc(u.shop || u.email)}</p>
 <div class="stack">${btn("orders", "My orders", "secondary")}${u.shop ? btn("seller", "Seller center", "secondary") : ""}${btn("logout", "Sign out", "link")}</div>`,
  );
}
function shipments(rows, selling) {
  return (
    rows
      .map((order) => {
        const next = store.stages[store.stages.indexOf(order.status) + 1];
        return `<section class="shipment"><div class="row"><b>Order #${order.purchase} · ${esc(order.shop)}</b><small class="tag">${order.status}</small></div>
 <small>${new Date(order.created).toLocaleString("en-GB")}</small>
 ${order.items.map((p) => line(p, p.quantity)).join("")}
 <p>${esc(order.recipient)} · ${esc(order.phone)}<br>${esc(order.address)}</p>
 <div class="row"><strong>${money(total(order.items))}</strong>${selling && next ? btn("advance", "Mark " + next, "secondary", "", order.id) : "Cash on delivery"}</div></section>`;
      })
      .join("") || empty("No orders yet.", "package")
  );
}
async function showOrders() {
  if (!store.user) return auth("orders");
  modal("My orders", shipments(await api("orders"), false));
}
let sales = [];
async function dashboard(tab = "products") {
  if (!store.user) return auth("seller");
  if (!store.user.shop)
    return modal(
      "Seller center",
      `<p>Open a separate seller account to list products and manage orders.</p>${btn("registerSeller", "Open a store", "primary full")}`,
    );
  sales = await api("sales");
  const own = store.products.filter((p) => p.seller === store.user.id);
  const revenue = sales
    .filter((s) => s.status === "Delivered")
    .reduce((sum, s) => sum + total(s.items), 0);
  modal(
    store.user.shop,
    `<div class="stats"><div>Products<b>${own.length}</b></div><div>Orders<b>${sales.length}</b></div><div>Delivered sales<b>${money(revenue)}</b></div></div>
 <div class="tabs">${btn("seller", "Products", tab === "products" ? "active" : "")}${btn("sales", "Orders", tab === "sales" ? "active" : "")}</div>
 ${tab === "sales" ? shipments(sales, true) : btn("edit", icon("plus", 17) + " Add product", "primary") + own.map((p) => line(p, null, `<small>${p.stock} left</small>` + btn("edit", icon("pencil", 17), "", "Edit " + p.name, p.id) + btn("delete", icon("trash-2", 17), "", "Delete " + p.name, p.id))).join("")}`,
    true,
  );
}
function editor(p = {}) {
  modal(
    p.id ? "Edit product" : "New product",
    `<form id="editor" data-id="${p.id || ""}">
 ${input("name", "Product name", "text", p.name, 'required maxlength="80"')}
 <label>Category<select name="category">${options(store.categories, p.category)}</select></label>
 <div class="columns">${input("price", "Price (৳)", "number", p.price, 'required min="1"')}${input("original", "Original price (optional)", "number", p.original || "", 'min="0"')}</div>
 ${input("stock", "Units in stock", "number", p.stock, 'required min="0"')}
 <label>Description<textarea required maxlength="800" name="description">${esc(p.description)}</textarea></label>
 ${p.image ? `<img width="68" alt="Current product" src="${p.image}">` : ""}
 <label>Product photo ${p.id ? "(leave blank to keep)" : ""}<input type="file" accept="image/jpeg,image/png,image/webp" name="photo" ${p.id ? "" : "required"}></label>
 ${submit("Save product")}${btn("seller", "Cancel", "link")}</form>`,
  );
}
async function photo(file) {
  if (!file.size) return null;
  if (file.size > 8000000)
    throw new Error("Choose an image smaller than 8 MB.");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const size = Math.min(1, 900 / Math.max(image.width, image.height));
  canvas.width = image.width * size;
  canvas.height = image.height * size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.84);
}

async function action(name, id, button) {
  switch (name) {
    case "close":
      return panel.close();
    case "reset":
      return reset();
    case "deals":
      reset();
      filters.deals = "on";
      return render();
    case "category":
      category = id;
      return render();
    case "filters":
      return filterPanel();
    case "shop":
      reset();
      filters.shop = store.products.find((p) => p.seller === id).shop;
      render();
      return window.scrollTo(0, 0);
    case "detail":
      return details(product(id));
    case "heart":
      if (saved.includes(id)) saved = saved.filter((i) => i !== id);
      else saved.push(id);
      save();
      render();
      if (panel.open) {
        if ($("panel-title").textContent === "Wishlist") return wishlist();
        button.outerHTML = heart(product(id));
      }
      return;
    case "wishlist":
      return wishlist();
    case "add":
      return add(id);
    case "cart":
      return bag();
    case "plus":
      if (cart[id] < Math.min(product(id).stock, 99)) cart[id]++;
      else return notify("Maximum quantity reached.");
      break;
    case "minus":
      if (--cart[id] <= 0) delete cart[id];
      break;
    case "remove":
      delete cart[id];
      break;
    case "checkout":
      return checkout();
    case "seller":
      return dashboard();
    case "account":
      return account();
    case "register":
      return auth(afterLogin, true);
    case "registerSeller":
      return auth(afterLogin, true, true);
    case "signin":
      return auth(afterLogin);
    case "logout":
      await api("logout", {});
      await load();
      reset();
      return notify("Signed out");
    case "demo":
      await api("demo", { id });
      return signedIn();
    case "orders":
      return showOrders();
    case "sales":
      return dashboard("sales");
    case "advance": {
      const status = sales.find((s) => s.id === id).status;
      await api(
        "sales/" + id,
        { status: store.stages[store.stages.indexOf(status) + 1] },
        "PATCH",
      );
      return dashboard("sales");
    }
    case "edit":
      return editor(product(id));
    case "delete":
      return modal(
        "Remove listing?",
        `<p>${esc(product(id).name)} will be removed from the store. Existing orders are kept.</p><div class="stack">${btn("confirmDelete", "Remove listing", "primary", "", id)}${btn("seller", "Cancel", "link")}</div>`,
      );
    case "confirmDelete":
      await api("products/" + id, {}, "DELETE");
      await load();
      return dashboard();
    default:
      return;
  }
  save();
  bag();
}
async function submitForm(form) {
  const data = Object.fromEntries(new FormData(form));
  switch (form.id) {
    case "filter":
      if (data.max && +data.min > +data.max)
        return notify("Maximum must be at least the minimum price.");
      filters = data;
      panel.close();
      return render();
    case "register":
    case "login":
      await api(form.id, data);
      return signedIn();
    case "demoSeller":
      await api("demo", { id: +data.seller });
      return signedIn();
    case "editor": {
      const id = form.dataset.id;
      for (const k of ["price", "original", "stock"]) data[k] = Number(data[k]);
      data.photo = await photo(data.photo);
      await api(
        id ? "products/" + id : "products",
        data,
        id ? "PATCH" : "POST",
      );
      await load();
      return dashboard();
    }
    case "checkout": {
      data.items = cartItems().map(({ id, quantity, price }) => ({
        id,
        quantity,
        price,
      }));
      const result = await api("orders", data);
      cart = {};
      save();
      await load();
      modal(
        "Order placed",
        `<div class="empty">${icon("circle-check", 48)}<h3>Thank you for your order!</h3><p>Order #${result.purchase} · ${result.shipments} shipment${result.shipments === 1 ? "" : "s"}<br>Pay ${money(result.total)} on delivery.</p>${btn("orders", "View orders", "primary")}</div>`,
      );
    }
  }
}
async function handle(error) {
  if (error.status === 409 && $("checkout")) {
    await load();
    bag();
  }
  if (error.status === 401 && store.user) {
    await load();
    auth();
  }
  notify(error.message);
}
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-do]");
  if (!button) return;
  button.disabled = true;
  try {
    await action(button.dataset.do, +button.dataset.id, button);
  } catch (err) {
    await handle(err);
  } finally {
    button.disabled = false;
  }
});
panel.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  if (button) button.disabled = true;
  try {
    await submitForm(event.target);
  } catch (err) {
    await handle(err);
  } finally {
    if (button) button.disabled = false;
  }
});
$("search").addEventListener("input", render);
$("sort").addEventListener("change", render);
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !panel.open && document.activeElement !== $("search")) {
    e.preventDefault();
    $("search").focus();
  }
});
panel.addEventListener("click", (e) => {
  if (e.target !== panel) return;
  const r = panel.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    panel.close();
});
load().catch((err) => ($("grid").textContent = err.message));
