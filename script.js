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

function openOrder(service = "Общий запрос") {
  if (!dialog || !serviceInput) return;
  serviceInput.value = service;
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

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const clean = (value) => String(value || "").trim();
  const telegram = clean(data.get("telegram")).replace(/^@/, "");
  const message = [
    "Привет! Хочу оставить заявку на KANWORKS.",
    "",
    `Направление: ${clean(data.get("service"))}`,
    `Имя: ${clean(data.get("name"))}`,
    `Telegram: @${telegram}`,
    "",
    "Описание проекта:",
    clean(data.get("details")),
    data.get("references") ? `\nПримеры и ссылки: ${clean(data.get("references"))}` : "",
    data.get("deadline") ? `\nЖелаемые сроки: ${clean(data.get("deadline"))}` : ""
  ].filter(Boolean).join("\n");
  const telegramUrl = `https://t.me/KANEKANKAN?text=${encodeURIComponent(message)}`;
  window.open(telegramUrl, "_blank", "noopener,noreferrer");
});