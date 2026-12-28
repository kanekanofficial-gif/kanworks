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

function money(value) { return new Intl.NumberFormat("ru-RU").format(Number(value) || 0) + " ₽"; }
function estimateText(estimate) {
  if (!estimate || typeof estimate !== "object") return "";
  const lines = [
    "КАК ИИ ПОНЯЛ ЗАДАЧУ: " + (estimate.scopeSummary || estimate.explanation || "Не указано"),
    "", "ИТОГОВАЯ ОЦЕНКА ИИ: " + money(estimate.totalRub),
    "МИНИМУМ KANWORKS: " + money(estimate.minimumTotalRub),
    "ПРЕДОПЛАТА 30%: " + money(estimate.prepaymentRub),
    "ОСТАТОК 70%: " + money(estimate.remainingRub),
    "", "ВКЛЮЧЕНО В СТОИМОСТЬ:"
  ];
  (estimate.includedFeatures || []).forEach(x => lines.push("• " + x));
  lines.push("", "НЕ ВКЛЮЧЕНО (НЕ ЗАПРАШИВАЛОСЬ):");
  (estimate.excludedFeatures || []).forEach(x => lines.push("• " + x));
  lines.push("", "РАСЧЁТ ПО УСЛУГАМ:");
  (estimate.breakdown || []).forEach(x => lines.push(x.service + ": " + money(x.priceRub) + " — " + x.reason));
  lines.push("", "ДОПУЩЕНИЯ:");
  (estimate.assumptions || []).forEach(x => lines.push("• " + x));
  lines.push("", "РИСКИ:");
  (estimate.risks || []).forEach(x => lines.push("• " + x));
  lines.push("", "ВОПРОСЫ К КЛИЕНТУ:");
  (estimate.questions || []).forEach(x => lines.push("• " + x));
  lines.push("", "ОБОСНОВАНИЕ: " + (estimate.explanation || "Не указано"));
  return lines.join("\n");
}
function renderOrders(orders) {
  if (!orders.length) { list.innerHTML = "<p>Заявок пока нет.</p>"; return; }
  list.innerHTML = orders.map((order) => {
    const items = orderItems(order);
    const estimate = order.ai_estimate && typeof order.ai_estimate === "object" ? order.ai_estimate : null;
    const finalPrice = Number(order.final_price_rub) || Number(estimate?.totalRub) || 0;
    return `
      <article class="admin-order" data-code="${esc(order.code)}">
        <div class="admin-order-top"><span>${items.length > 1 ? `${items.length} направления` : esc(items[0].service)}</span><strong>${esc(order.code)}</strong></div>
        <h2>${esc(order.customer_name)}</h2><p class="admin-muted">${esc(order.telegram)} · ${new Date(order.created_at).toLocaleString("ru-RU")}</p>
        <div class="admin-order-summary">
          <div class="admin-order-total"><span>ИТОГОВАЯ ОЦЕНКА ИИ</span><strong>${estimate ? money(estimate.totalRub) : "Ещё не рассчитана"}</strong></div>
          <div class="admin-order-total"><span>УТВЕРЖДЁННАЯ ЦЕНА</span><strong>${Number(order.final_price_rub) ? money(order.final_price_rub) : "Не утверждена"}</strong></div>
          <div class="admin-order-total"><span>ПРЕДОПЛАТА · 30%</span><strong>${estimate ? money(estimate.prepaymentRub) : "—"}</strong></div>
          <div class="admin-order-total"><span>ОСТАТОК · 70%</span><strong>${estimate ? money(estimate.remainingRub) : "—"}</strong></div>
        </div>
        <div class="admin-order-items">${items.map((item) => `
          <section class="admin-order-item"><h3>${esc(item.service)}</h3>
            <div class="detail-block"><span>ТЗ КЛИЕНТА</span><p>${esc(item.details)}</p></div>
            ${item.references ? `<div class="detail-block"><span>ССЫЛКИ И РЕФЕРЕНСЫ</span><p>${esc(item.references)}</p></div>` : ""}
          </section>`).join("")}</div>
        ${order.deadline ? `<div class="detail-row"><span>Желаемые сроки клиента</span><strong>${esc(order.deadline)}</strong></div>` : ""}
        ${estimate ? `<section class="admin-ai-analysis"><h3>КАК ИИ ПОНЯЛ ТЗ</h3><p>${esc(estimate.scopeSummary || estimate.explanation || "Нет описания.")}</p><h4>Включено в оценку</h4><ul>${(estimate.includedFeatures||[]).map(x=>`<li>${esc(x)}</li>`).join("") || "<li>Не указано</li>"}</ul><h4>Не включено</h4><ul>${(estimate.excludedFeatures||[]).map(x=>`<li>${esc(x)}</li>`).join("") || "<li>Не указано</li>"}</ul><h4>Обоснование цены</h4><p>${esc(estimate.explanation||"Не указано")}</p></section>` : `<section class="admin-ai-analysis"><h3>АНАЛИЗ ИИ</h3><p>${esc(order.ai_analysis || "Сохранённый анализ отсутствует. Запусти оценку ТЗ.")}</p></section>`}
        <button class="button button-light admin-ai-estimate" type="button">${estimate ? "Повторно оценить ТЗ с помощью ИИ ↗" : "Оценить ТЗ с помощью ИИ ↗"}</button>
        <pre class="admin-ai-result" aria-live="polite"></pre>
        <label>Итоговая цена, ₽<input class="admin-final-price" type="number" min="0" step="1" value="${finalPrice || ""}" placeholder="Укажи утверждённую сумму"></label>
        <label>Предоплата и остаток<input class="admin-payment" value="${esc(order.payment_label || (finalPrice ? "Предоплата 30%: " + money(Math.round(finalPrice*.3)) + "; остаток: " + money(finalPrice-Math.round(finalPrice*.3)) : ""))}" maxlength="240"></label>
        <label>Статус<select class="admin-status">${statuses.map((status)=>`<option ${status===order.status?"selected":""}>${status}</option>`).join("")}</select></label>
        <button class="button button-light admin-save" type="button">Сохранить итоговую цену и статус</button>
        <a class="admin-order-link" href="/order/${encodeURIComponent(order.code)}" target="_blank" rel="noreferrer">Открыть страницу заявки ↗</a>
      </article>`;
  }).join("");
  list.querySelectorAll(".admin-ai-estimate").forEach((button) => button.addEventListener("click", async () => {
    const card = button.closest(".admin-order");
    const resultBox = card.querySelector(".admin-ai-result");
    button.disabled = true;
    button.textContent = "ИИ анализирует ТЗ…";
    resultBox.textContent = "ИИ получает только описание проекта и сроки, без имени и Telegram заказчика.";
    try {
      const path = "/api/admin/orders/" + encodeURIComponent(card.dataset.code) + "/estimate";
      const data = await request(path, { method:"POST", body:"{}" });
      const e = data.estimate;
      const rub = (value) => new Intl.NumberFormat("ru-RU").format(Number(value) || 0) + " ₽";
      card.querySelector(".admin-price").value = "Полная стоимость: " + rub(e.totalRub);
      card.querySelector(".admin-payment").value = "Предоплата 30%: " + rub(e.prepaymentRub) + "; остаток к доплате: " + rub(e.remainingRub);
      card.querySelector(".admin-final-price").value = String(e.totalRub || "");
      const upfront = Math.round((Number(e.totalRub) || 0) * 0.30);
      card.querySelector(".admin-payment").value = "Предоплата 30%: " + rub(upfront) + "; остаток: " + rub((Number(e.totalRub)||0)-upfront);
      resultBox.textContent = estimateText(e) + "\n\n" + (e.disclaimer || "Предварительная оценка ИИ.");
      message.textContent = "Оценка готова и сохранена в карточке заявки. Проверь объём работ и утверди итоговую цену.";
    } catch (error) { resultBox.textContent = error.message || "Не удалось получить оценку."; }
    finally { button.disabled = false; button.textContent = "Повторить оценку ИИ ↗"; }
  }));
  list.querySelectorAll(".admin-final-price").forEach((input) => input.addEventListener("input", () => {
    const total = Math.max(0, Math.round(Number(input.value) || 0));
    const upfront = Math.round(total * 0.30);
    const fmt = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";
    input.closest(".admin-order").querySelector(".admin-payment").value = total ? "Предоплата 30%: " + fmt(upfront) + "; остаток: " + fmt(total-upfront) : "";
  }));
  list.querySelectorAll(".admin-save").forEach((button) => button.addEventListener("click", async () => {
    const card = button.closest(".admin-order");
    button.disabled = true;
    try {
      const finalPriceRub = Math.max(0, Math.round(Number(card.querySelector(".admin-final-price").value) || 0));
      if (!finalPriceRub) throw new Error("Укажи итоговую цену больше нуля.");
      const upfront = Math.round(finalPriceRub * 0.30);
      const fmt = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";
      const paymentLabel = "Предоплата 30%: " + fmt(upfront) + "; остаток: " + fmt(finalPriceRub-upfront);
      card.querySelector(".admin-payment").value = paymentLabel;
      await request(`/api/admin/orders/${encodeURIComponent(card.dataset.code)}`, { method:"PATCH", body:JSON.stringify({ status:card.querySelector(".admin-status").value, finalPriceRub, priceLabel:"Полная стоимость: " + fmt(finalPriceRub), paymentLabel }) });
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
