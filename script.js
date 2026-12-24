const API_BASE = "https://kanworks-api.onrender.com";
const ACCESS_RESTRICTION_KEY = "kanworks_access_restricted_v1";
function showAccessRestricted(reason) {
  try {
    localStorage.setItem(ACCESS_RESTRICTION_KEY, JSON.stringify({
      reason: String(reason || "Проект нарушает правила обслуживания KANWORKS."),
      at: Date.now()
    }));
  } catch {}
  if (document.querySelector("#kw-access-restricted")) return;
  document.documentElement.classList.add("kw-access-restricted");
  const screen = document.createElement("section");
  screen.id = "kw-access-restricted";
  screen.setAttribute("role", "alert");
  screen.innerHTML = '<div class="kw-restricted-panel"><span class="kw-restricted-kicker">KANWORKS / ACCESS CONTROL</span><h1>Доступ ограничен</h1><p>Мы не можем принимать проекты этой категории. Доступ к сайту на этом устройстве ограничен.</p><p class="kw-restricted-reason"></p></div>';
  screen.querySelector(".kw-restricted-reason").textContent = String(reason || "Нарушение правил обслуживания.");
  document.body.append(screen);
}
try {
  const restriction = JSON.parse(localStorage.getItem(ACCESS_RESTRICTION_KEY) || "null");
  if (restriction) showAccessRestricted(restriction.reason);
} catch {}

const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".nav");

if (menuButton && navigation) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isOpen));
    menuButton.classList.toggle("is-folded", !isOpen);
    const ring=menuButton.querySelector(".press-ring"); if(ring){ring.classList.remove("go");void ring.offsetWidth;ring.classList.add("go");}
    navigation.classList.toggle("is-open", !isOpen);
  });
  navigation.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.classList.remove("is-folded");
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
const closeButton = document.querySelector(".dialog-close");
const serviceGrid = document.querySelector("#checkout-service-grid");
const serviceDetails = document.querySelector("#service-details");
const counter = document.querySelector("#checkout-counter");
const statusLine = document.querySelector("#checkout-status");
const submitButton = form?.querySelector('[type="submit"]');
const transitionLayer = document.querySelector("#submit-transition");
const transitionCaption = transitionLayer?.querySelector(".transition-caption");
function showSubmitTransition(){if(transitionCaption)transitionCaption.textContent="СОХРАНЯЕМ ЗАЯВКУ";window.KanworksDrop?.start();transitionLayer?.classList.add("is-active");}
function finishSubmitTransition(onComplete){if(transitionCaption)transitionCaption.textContent="ЗАЯВКА СОХРАНЕНА";if(window.KanworksDrop?.success)window.KanworksDrop.success(onComplete);else{transitionLayer?.classList.add("is-success");window.setTimeout(()=>onComplete?.(),900);}}
function hideSubmitTransition(){window.KanworksDrop?.fail();transitionLayer?.classList.remove("is-active","is-success");}

const services = [
  { name: "Сайты", number: "01", icon: "↗", description: "Лендинг, сайт компании, портфолио или многостраничный проект." },
  { name: "Веб-приложения", number: "02", icon: "⌘", description: "Сервисы, личные кабинеты, панели управления и инструменты." },
  { name: "Telegram-боты", number: "03", icon: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5.5 20 12 4 18.5l3-6.5-3-6.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 12h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`, description: "Боты, автоматизация, интеграции и приём заявок." },
  { name: "Доработка проектов", number: "04", icon: "＋", description: "Новые функции, исправления, оптимизация и развитие." },
  { name: "3D-модель на сайте", number: "05", icon: "◈", description: "Встраивание и настройка интерактивной 3D-модели." }
];
const minimumPrices = new Map();
async function loadMinimumPrices() {
  try {
    const response = await fetch(API_BASE + "/api/pricing");
    if (!response.ok) throw new Error("Pricing unavailable");
    const data = await response.json();
    (data.services || []).forEach((item) => {
      const amount = Number(item.minimumPrice);
      if (item.name && Number.isFinite(amount) && amount > 0) minimumPrices.set(item.name, amount);
    });
  } catch { /* Pricing is optional; the order form remains usable. */ }
  document.querySelectorAll("[data-minimum-price]").forEach((element) => {
    const amount = minimumPrices.get(element.dataset.minimumPrice);
    element.textContent = amount ? "Минимальная цена — от " + new Intl.NumberFormat("ru-RU").format(amount) + " ₽" : "Минимальная цена уточняется";
  });
  if (serviceGrid) renderServiceChoices();
}

loadMinimumPrices();
const selectedServices = new Set();
const drafts = new Map();

function renderServiceChoices() {
  serviceGrid.innerHTML = services.map((service) => {
    const active = selectedServices.has(service.name);
    return `<button class="checkout-service${active ? " is-selected" : ""}" type="button" data-service-choice="${service.name}" aria-pressed="${active}">
      <span class="checkout-service-top"><span>${service.number}</span><span class="checkout-service-icon">${service.icon}</span></span>
      <strong>${service.name}</strong><span class="checkout-service-description">${service.description}</span>
      <span class="checkout-service-minimum">${minimumPrices.has(service.name) ? "От " + new Intl.NumberFormat("ru-RU").format(minimumPrices.get(service.name)) + " ₽" : "Минимальная цена уточняется"}</span>
      <span class="checkout-check" aria-hidden="true">${active ? "✓" : "+"}</span>
    </button>`;
  }).join("");
  counter.textContent = `Выбрано: ${selectedServices.size}`;
}

function renderServiceDetails() {
  if (!selectedServices.size) {
    serviceDetails.className = "service-details-empty";
    serviceDetails.textContent = "Сначала выберите одно или несколько направлений выше.";
    return;
  }
  serviceDetails.className = "service-details-grid";
  serviceDetails.innerHTML = services.filter((service) => selectedServices.has(service.name)).map((service) => {
    const draft = drafts.get(service.name) || { details: "", references: "" };
    return `<article class="service-detail-card">
      <div class="service-detail-title"><span>${service.number}</span><h4>${service.name}</h4></div>
      <label>Что именно нужно сделать?<textarea data-detail-service="${service.name}" name="details_${service.number}" rows="4" minlength="10" maxlength="3000" required placeholder="Опишите задачу, функции и важные детали...">${escapeHtml(draft.details)}</textarea></label>
      <label>Ссылки или примеры <span class="optional">(необязательно)</span><input data-reference-service="${service.name}" name="references_${service.number}" maxlength="1000" placeholder="Сайт, макет, референс или файл" value="${escapeHtml(draft.references)}"></label>
    </article>`;
  }).join("");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

function saveDrafts() {
  serviceDetails.querySelectorAll("[data-detail-service]").forEach((field) => {
    const name = field.dataset.detailService;
    const draft = drafts.get(name) || {};
    draft.details = field.value;
    drafts.set(name, draft);
  });
  serviceDetails.querySelectorAll("[data-reference-service]").forEach((field) => {
    const name = field.dataset.referenceService;
    const draft = drafts.get(name) || {};
    draft.references = field.value;
    drafts.set(name, draft);
  });
}

function toggleService(name) {
  saveDrafts();
  if (selectedServices.has(name)) selectedServices.delete(name);
  else selectedServices.add(name);
  renderServiceChoices();
  renderServiceDetails();
}

function openOrder(service) {
  if (!dialog || !form) return;
  selectedServices.clear();
  drafts.clear();
  if (service && services.some((item) => item.name === service)) selectedServices.add(service);
  form.reset();
  renderServiceChoices();
  renderServiceDetails();
  statusLine.textContent = "После сохранения откроется Telegram с коротким сообщением и ссылкой на заявку. Подробности останутся на защищённой странице.";
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  document.body.classList.add("dialog-open");
  window.setTimeout(() => form.querySelector('input[name="name"]')?.focus(), 80);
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

serviceGrid?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-service-choice]");
  if (button) toggleService(button.dataset.serviceChoice);
});
serviceDetails?.addEventListener("input", saveDrafts);
closeButton?.addEventListener("click", () => {const ring=closeButton.querySelector(".press-ring");closeButton.classList.add("is-folded");if(ring){ring.classList.remove("go");void ring.offsetWidth;ring.classList.add("go");}window.setTimeout(closeOrder,180);});
dialog?.addEventListener("click", (event) => {
  if (event.target === dialog) closeOrder();
});
dialog?.addEventListener("close", () => document.body.classList.remove("dialog-open"));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && dialog?.open) closeOrder();
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  saveDrafts();
  if (!selectedServices.size) {
    statusLine.textContent = "Выберите хотя бы одно направление.";
    serviceGrid.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (!form.reportValidity()) return;

  const data = new FormData(form);
  const clean = (value) => String(value || "").trim();
  const telegram = clean(data.get("telegram")).replace(/^@/, "");
  const items = services.filter((service) => selectedServices.has(service.name)).map((service) => {
    const draft = drafts.get(service.name) || {};
    return { service: service.name, details: clean(draft.details), references: clean(draft.references) };
  });
  const payload = {
    name: clean(data.get("name")),
    telegram: telegram ? `@${telegram}` : "",
    deadline: clean(data.get("deadline")),
    items
  };

  // Open a blank tab during the user gesture so the browser does not block Telegram later.
  const telegramTab = window.open("about:blank", "_blank");
  if (telegramTab) {
    try { telegramTab.document.title = "KANWORKS — проверка заявки"; } catch {}
  }
  submitButton.disabled = true;
  submitButton.dataset.originalLabel = submitButton.innerHTML;
  submitButton.innerHTML = '<span class="submit-button-label">Проверяем ТЗ</span>';
  showSubmitTransition();
  statusLine.textContent = "ИИ проверяет описание проекта на соответствие правилам KANWORKS. Заявка пока не сохранена.";
  try {
    const response = await fetch(`${API_BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (result.code === "PROJECT_REJECTED") {
      telegramTab?.close();
      hideSubmitTransition();
      showAccessRestricted(result.reason || result.error);
      statusLine.textContent = "Заявка отклонена. Доступ к сайту на этом устройстве ограничен.";
      return;
    }
    if (!response.ok) {
      telegramTab?.close();
      const message = result.code === "PROJECT_REVIEW"
        ? `${result.error || "Нужно уточнить задачу."} ${result.reason || ""}`.trim()
        : (result.error || "Не удалось сохранить заявку.");
      throw new Error(message);
    }
    const message = `Привет! Хочу оставить заявку на KANWORKS.\n${result.url}`;
    const telegramUrl = `https://t.me/KANEKANKAN?text=${encodeURIComponent(message)}`;
    const quote = result.estimate;
    if (quote) {
      const rub = (value) => Math.round(Number(value) || 0).toLocaleString("ru-RU");
      statusLine.textContent = `Проверка пройдена. Предварительная стоимость: ${rub(quote.totalRub)} ₽. Предоплата 30%: ${rub(quote.prepaymentRub)} ₽. Остаток: ${rub(quote.remainingRub)} ₽. Итог подтвердится после проверки проекта.`;
    } else {
      statusLine.textContent = "Проверка пройдена. Заявка сохранена; стоимость уточняется.";
    }
    finishSubmitTransition(() => {
      if (telegramTab && !telegramTab.closed) {
        telegramTab.location.href = telegramUrl;
        telegramTab.focus();
      } else {
        statusLine.innerHTML = 'Заявка сохранена. <a href="' + telegramUrl + '" target="_blank" rel="noopener noreferrer">Открыть Telegram</a>.';
      }
    });
  } catch (error) {
    telegramTab?.close();
    hideSubmitTransition();
    statusLine.textContent = error.message || "Не удалось отправить заявку. Попробуйте ещё раз.";
    submitButton.disabled = false;
    submitButton.innerHTML = submitButton.dataset.originalLabel || 'Отправить заявку <span>↗</span>';
  }
});


// Portfolio category filters.
const portfolioFilters=document.querySelectorAll(".portfolio-filter");
const portfolioItems=document.querySelectorAll(".work-card[data-category],.bot-card[data-category]");
const portfolioCount=document.querySelector(".portfolio-count");
portfolioFilters.forEach((button)=>button.addEventListener("click",()=>{const selected=button.dataset.filter||"all";portfolioFilters.forEach((item)=>{const active=item===button;item.classList.toggle("is-active",active);item.setAttribute("aria-pressed",String(active));});let visible=0;portfolioItems.forEach((item)=>{const show=selected==="all"||(item.dataset.category||"").split(/\s+/).includes(selected);item.classList.toggle("is-filtered-out",!show);if(show)visible++;});if(portfolioCount)portfolioCount.textContent=String(visible).padStart(2,"0")+" ПРОЕКТОВ";}));
// Copy code samples.
document.querySelectorAll(".copy-code").forEach((button)=>button.addEventListener("click",async()=>{const code=button.closest(".code-card")?.querySelector("code")?.textContent;if(!code||!navigator.clipboard?.writeText){button.textContent="НЕДОСТУПНО";return;}try{await navigator.clipboard.writeText(code);button.textContent="СКОПИРОВАНО ✓";button.classList.add("is-copied");window.setTimeout(()=>{button.textContent="КОПИРОВАТЬ ↗";button.classList.remove("is-copied");},1800);}catch{button.textContent="ОШИБКА КОПИРОВАНИЯ";}}));
