const API_BASE = "https://kanworks-api.onrender.com";
const root = document.querySelector("#order-content");
const code = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const row = (label, value) => value ? `<div class="detail-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>` : "";
async function loadOrder() {
  if (!/^[A-Za-z0-9_-]{10,24}$/.test(code)) throw new Error("Некорректная ссылка на заявку.");
  const response = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(code)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Заявка не найдена.");
  root.innerHTML = `
    <div class="order-meta"><span>КОД ЗАЯВКИ</span><strong>${esc(data.code)}</strong><span>СТАТУС</span><strong>${esc(data.status)}</strong></div>
    <h2>${esc(data.service)}</h2>
    ${row("Имя", data.customer_name)}
    ${row("Telegram", data.telegram)}
    <div class="detail-block"><span>Описание проекта</span><p>${esc(data.details)}</p></div>
    ${row("Ссылки и примеры", data.references_text)}
    ${row("Желаемые сроки", data.deadline)}
    ${data.service === "3D-модель на сайте" ? `
      <div class="detail-block"><span>3D-модель</span>
      ${row("Готовность", data.model_ready)}
      ${row("Форматы", Array.isArray(data.model_formats) ? data.model_formats.join(", ") : "")}
      ${row("Ссылка на модель", data.model_url)}
      ${row("Поведение модели", data.model_behavior)}</div>` : ""}
    <div class="price-note"><strong>Стоимость:</strong> ${esc(data.price_label)}<br><strong>Оплата:</strong> ${esc(data.payment_label)}</div>
    <div class="detail-row"><span>Создана</span><strong>${new Date(data.created_at).toLocaleString("ru-RU")}</strong></div>`;
}
loadOrder().catch((error) => { root.innerHTML = `<p class="error-message">${esc(error.message)}</p>`; });
