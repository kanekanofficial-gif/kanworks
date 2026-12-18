const API_BASE = "https://kanworks-api.onrender.com";
const loginForm = document.querySelector("#admin-login");
const passwordInput = document.querySelector("#admin-password");
const message = document.querySelector("#admin-message");
const list = document.querySelector("#admin-orders");
let adminPassword = sessionStorage.getItem("kanworks_admin_password") || "";
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const statuses = ["Новая","В работе","Ожидает ответа","Завершена","Отменена"];
async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { "Content-Type":"application/json", "x-admin-password":adminPassword, ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Ошибка запроса");
  return data;
}
function renderOrders(orders) {
  if (!orders.length) { list.innerHTML = "<p>Заявок пока нет.</p>"; return; }
  list.innerHTML = orders.map((o) => `
    <article class="admin-order" data-code="${esc(o.code)}">
      <div class="admin-order-top"><span>${esc(o.service)}</span><strong>${esc(o.code)}</strong></div>
      <h2>${esc(o.customer_name)}</h2><p class="admin-muted">${esc(o.telegram)} · ${new Date(o.created_at).toLocaleString("ru-RU")}</p>
      <div class="detail-block"><span>Описание</span><p>${esc(o.details)}</p></div>
      ${o.references_text ? `<div class="detail-block"><span>Ссылки</span><p>${esc(o.references_text)}</p></div>` : ""}
      ${o.deadline ? `<div class="detail-row"><span>Сроки</span><strong>${esc(o.deadline)}</strong></div>` : ""}
      ${o.service === "3D-модель на сайте" ? `<div class="detail-block"><span>3D-модель</span><p>Готовность: ${esc(o.model_ready)}<br>Форматы: ${esc((o.model_formats || []).join(", "))}<br>Файл: ${esc(o.model_url)}<br>Поведение: ${esc(o.model_behavior)}</p></div>` : ""}
      <label>Стоимость<input class="admin-price" value="${esc(o.price_label)}" maxlength="160"></label>
      <label>Статус<select class="admin-status">${statuses.map((s)=>`<option ${s===o.status?"selected":""}>${s}</option>`).join("")}</select></label>
      <button class="button button-light admin-save" type="button">Сохранить</button>
      <a class="admin-order-link" href="/order/${encodeURIComponent(o.code)}" target="_blank" rel="noreferrer">Открыть страницу заявки ↗</a>
    </article>`).join("");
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
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  adminPassword = passwordInput.value;
  message.textContent = "Проверяем пароль…";
  try {
    sessionStorage.setItem("kanworks_admin_password", adminPassword);
    await loadOrders();
    passwordInput.value = "";
    message.textContent = "Доступ открыт.";
  } catch (error) {
    sessionStorage.removeItem("kanworks_admin_password");
    adminPassword = "";
    message.textContent = error.message;
  }
});
if (adminPassword) loadOrders().catch((error) => { sessionStorage.removeItem("kanworks_admin_password"); adminPassword=""; message.textContent=error.message; });
