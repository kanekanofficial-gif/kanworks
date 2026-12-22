const API_BASE = "https://kanworks-api.onrender.com";
const root = document.querySelector("#order-content");
const code = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const row = (label, value) => value ? `<div class="detail-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>` : "";

function legacyItems(data) {
  if (Array.isArray(data.items) && data.items.length) return data.items;
  return [{ service: data.service, details: data.details, references: data.references_text }];
}

function renderOrder(data) {
  const items = legacyItems(data);
  root.innerHTML = `
    <div class="order-meta"><span>КОД ЗАЯВКИ</span><strong>${esc(data.code)}</strong><span>СТАТУС</span><strong class="status-value">${esc(data.status)}</strong></div>
    <div class="order-items">${items.map((item, index) => `
      <article class="order-item">
        <div class="order-item-heading"><span>НАПРАВЛЕНИЕ 0${index + 1}</span><h2>${esc(item.service)}</h2></div>
        <div class="detail-block"><span>Описание задачи</span><p>${esc(item.details)}</p></div>
        ${row("Ссылки и примеры", item.references)}
        ${item.service === "3D-модель на сайте" ? `
          <div class="detail-block"><span>Параметры 3D-модели</span>
            ${row("Готовность", item.modelReady || data.model_ready)}
            ${row("Форматы", Array.isArray(item.modelFormats) ? item.modelFormats.join(", ") : (data.model_formats || []).join(", "))}
            ${row("Ссылка на модель", item.modelUrl || data.model_url)}
            ${row("Поведение модели", item.modelBehavior || data.model_behavior)}
          </div>` : ""}
      </article>`).join("")}</div>
    ${row("Желаемые сроки", data.deadline)}
    <div class="price-note"><strong>Стоимость:</strong> ${esc(data.price_label)}<br><strong>Оплата:</strong> ${esc(data.payment_label)}</div>
    <div class="detail-row"><span>Создана</span><strong>${new Date(data.created_at).toLocaleString("ru-RU")}</strong></div>
  `;
}

const accessForm = document.querySelector("#order-access-form");
const passwordInput = document.querySelector("#order-access-password");
const message = document.querySelector("#order-access-message");
let adminToken = localStorage.getItem("kanworks_admin_token") || "";

async function loadOrder() {
  const response = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(code)}`, {
    headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {}
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Не удалось открыть заявку.");
  accessForm.hidden = true;
  renderOrder(data);
}

accessForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!/^[A-Za-z0-9_-]{20,24}$/.test(code)) {
    message.textContent = "Некорректная ссылка на заявку.";
    return;
  }
  const button = accessForm.querySelector("button");
  button.disabled = true;
  button.textContent = "Проверяем пароль…";
  message.textContent = "";
  try {
    const loginResponse = await fetch(`${API_BASE}/api/admin/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: passwordInput.value })
    });
    const loginData = await loginResponse.json();
    if (!loginResponse.ok) throw new Error(loginData.error || "Не удалось войти.");
    adminToken = loginData.token;
    localStorage.setItem("kanworks_admin_token", adminToken);
    passwordInput.value = "";
    await loadOrder();
  } catch (error) {
    message.textContent = error.message || "Ошибка подключения. Попробуйте ещё раз.";
    button.disabled = false;
    button.innerHTML = 'Открыть заявку <span>↗</span>';
  }
});
if (adminToken && /^[A-Za-z0-9_-]{20,24}$/.test(code)) {
  loadOrder().catch((error) => {
    localStorage.removeItem("kanworks_admin_token");
    adminToken = "";
    message.textContent = error.message;
    accessForm.hidden = false;
  });
}
