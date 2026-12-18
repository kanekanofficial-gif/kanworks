const API_BASE = "https://kanworks-api.onrender.com";
const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".nav");

if (menuButton && navigation) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isOpen));
    navigation.classList.toggle("is-open", !isOpen);
  });
  navigation.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menuButton.setAttribute("aria-expanded", "false");
      navigation.classList.remove("is-open");
    });
  });
}

const year = document.querySelector("#year");
if (year) year.textContent = new Date().getFullYear();

const revealItems = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealItems.forEach((item, index) => {
    item.style.setProperty("--reveal-delay", `${Math.min(index % 4, 3) * 75}ms`);
    observer.observe(item);
  });
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

const dialog = document.querySelector("#order-dialog");
const form = document.querySelector("#order-form");
const serviceInput = document.querySelector("#order-service");
const closeButton = document.querySelector(".dialog-close");
const modelFields = document.querySelector("#model-fields");
function toggleModelFields() {
  if (!modelFields || !serviceInput) return;
  const show = serviceInput.value === "3D-модель на сайте";
  modelFields.hidden = !show;
  modelFields.querySelectorAll("input,select,textarea").forEach((field) => { field.disabled = !show; });
}

function openOrder(service = "Общий запрос") {
  if (!dialog || !serviceInput) return;
  serviceInput.value = service;
  toggleModelFields();
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  document.body.classList.add("dialog-open");
  const firstField = form?.querySelector('input[name="name"]');
  window.setTimeout(() => firstField?.focus(), 80);
}
function closeOrder() {
  if (!dialog) return;
  dialog.close();
  document.body.classList.remove("dialog-open");
}

document.querySelectorAll(".service-card").forEach((card) => {
  const activate = () => openOrder(card.dataset.service || card.querySelector("h3")?.textContent.trim());
  card.addEventListener("click", activate);
  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate();
    }
  });
});
closeButton?.addEventListener("click", closeOrder);
dialog?.addEventListener("click", (event) => {
  if (event.target === dialog) closeOrder();
});
dialog?.addEventListener("close", () => document.body.classList.remove("dialog-open"));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && dialog?.open) closeOrder();
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const clean = (value) => String(value || "").trim();
  const telegram = clean(data.get("telegram")).replace(/^@/, "");
  const formats = Array.from(form.querySelector('[name="model_formats"]')?.selectedOptions || []).map((option) => option.value);
  const payload = {
    service: clean(data.get("service")),
    name: clean(data.get("name")),
    telegram: telegram ? `@${telegram}` : "",
    details: clean(data.get("details")),
    references: clean(data.get("references")),
    deadline: clean(data.get("deadline")),
    modelReady: clean(data.get("model_ready")),
    modelFormats: formats,
    modelUrl: clean(data.get("model_url")),
    modelBehavior: clean(data.get("model_behavior"))
  };
  const telegramWindow = window.open("about:blank", "_blank");
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton) { submitButton.disabled = true; submitButton.textContent = "Сохраняем заявку…"; }
  try {
    const response = await fetch(`${API_BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Не удалось сохранить заявку");
    const orderUrl = result.url;
    const message = `Привет! Хочу оставить заявку на KANWORKS.\\n${orderUrl}`;
    const telegramUrl = `https://t.me/KANEKANKAN?text=${encodeURIComponent(message)}`;
    if (telegramWindow) telegramWindow.location.href = telegramUrl;
    else window.location.href = telegramUrl;
    closeOrder();
    form.reset();
  } catch (error) {
    if (telegramWindow) telegramWindow.close();
    alert(error.message || "Не удалось отправить заявку. Попробуйте ещё раз.");
  } finally {
    if (submitButton) { submitButton.disabled = false; submitButton.innerHTML = 'Продолжить в Telegram <span>↗</span>'; }
  }
});
