const API_BASE = "https://kanworks-api.onrender.com";
const loginForm = document.querySelector("#admin-login");
const passwordInput = document.querySelector("#admin-password");
const message = document.querySelector("#admin-message");
const list = document.querySelector("#admin-orders");
let adminToken = localStorage.getItem("kanworks_admin_token") || "";
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const statuses = ["Новая","В работе","Ожидает ответа","Завершена","Отменена"];

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { "Content-Type":"application/json", ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}), ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Ошибка запроса");
  return data;
}

function orderItems(order) {
  if (Array.isArray(order.items) && order.items.length) return order.items;
  return [{ service: order.service, details: order.details, references: order.references_text }];
}

function renderOrders(orders) {
  if (!orders.length) { list.innerHTML = "<p>Заявок пока нет.</p>"; return; }
  list.innerHTML = orders.map((order) => {
    const items = orderItems(order);
    return `
      <article class="admin-order" data-code="${esc(order.code)}">
        <div class="admin-order-top"><span>${items.length > 1 ? `${items.length} направления` : esc(items[0].service)}</span><strong>${esc(order.code)}</strong></div>
        <h2>${esc(order.customer_name)}</h2><p class="admin-muted">${esc(order.telegram)} · ${new Date(order.created_at).toLocaleString("ru-RU")}</p>
        <div class="admin-order-items">${items.map((item) => `
          <section class="admin-order-item"><h3>${esc(item.service)}</h3>
            <div class="detail-block"><span>Описание</span><p>${esc(item.details)}</p></div>
            ${item.references ? `<div class="detail-block"><span>Ссылки</span><p>${esc(item.references)}</p></div>` : ""}
          </section>`).join("")}</div>
        ${order.deadline ? `<div class="detail-row"><span>Сроки</span><strong>${esc(order.deadline)}</strong></div>` : ""}
        <button class="button button-light admin-ai-estimate" type="button">Оценить ТЗ с помощью ИИ ↗</button>
        <pre class="admin-ai-result" aria-live="polite"></pre>
        <label>Полная стоимость проекта<input class="admin-price" value="${esc(order.price_label)}" maxlength="160"></label>
        <label>Предоплата и остаток<input class="admin-payment" value="${esc(order.payment_label)}" maxlength="240"></label>
        <label>Статус<select class="admin-status">${statuses.map((status)=>`<option ${status===order.status?"selected":""}>${status}</option>`).join("")}</select></label>
        <button class="button button-light admin-save" type="button">Сохранить условия</button>
        <a class="admin-order-link" href="/order/${encodeURIComponent(order.code)}" target="_blank" rel="noreferrer">Открыть страницу заявки ↗</a>
      </article>`;
  }).join("");

  list.querySelectorAll(".admin-save").forEach((button) => button.addEventListener("click", async () => {
    const card = button.closest(".admin-order");
    button.disabled = true;
    try {
      await request(`/api/admin/orders/${encodeURIComponent(card.dataset.code)}`, { method:"PATCH", body:JSON.stringify({ status:card.querySelector(".admin-status").value, priceLabel:card.querySelector(".admin-price").value }) });
      message.textContent = "Изменения сохранены.";
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  }));
}

async function loadOrders() {
  const orders = await request("/api/admin/orders");
  renderOrders(orders);
}

async function signIn(password) {
  const response = await fetch(`${API_BASE}/api/admin/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Не удалось войти.");
  adminToken = data.token;
  localStorage.setItem("kanworks_admin_token", adminToken);
}
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "Проверяем пароль…";
  try {
    await signIn(passwordInput.value);
    await loadOrders();
    passwordInput.value = "";
    message.textContent = "Доступ открыт. Авторизация сохранена на этом устройстве.";
  } catch (error) {
    localStorage.removeItem("kanworks_admin_token");
    adminToken = "";
    message.textContent = error.message;
  }
});
if (adminToken) loadOrders().catch((error) => {
  localStorage.removeItem("kanworks_admin_token");
  adminToken = "";
  message.textContent = error.message;
});
