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
const aiDialog = document.querySelector("#ai-dialog");
let progressTimer = null;
let progressValue = 0;
function showSubmitTransition(){
  if (!transitionLayer) return;
  const panel=transitionLayer.querySelector(".ai-overlay-panel");
  const confirmation=transitionLayer.querySelector(".transition-confirmation");
  const analysis=transitionLayer.querySelector(".ai-analysis-state");
  const output=transitionLayer.querySelector(".ai-result-state");
  const errorState=transitionLayer.querySelector(".ai-error-state");
  if(panel)panel.hidden=false;
  if(confirmation)confirmation.hidden=true;
  if(analysis)analysis.hidden=false;
  if(output)output.hidden=true;
  if(errorState)errorState.hidden=true;
  transitionLayer.classList.remove("is-active","is-confirming","is-success","is-checking");
  transitionLayer.setAttribute("aria-hidden","false");
  if(aiDialog){
    aiDialog.classList.remove("is-visible");
    if(!aiDialog.open)aiDialog.showModal();
  }
  window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
    transitionLayer.classList.add("is-active","is-analyzing");
    aiDialog?.classList.add("is-visible");
  }));
  const bar=transitionLayer.querySelector(".ai-progress-fill");
  const percent=transitionLayer.querySelector(".ai-progress-percent");
  const caption=transitionLayer.querySelector(".ai-progress-caption");
  const stages=["Анализируем техническое задание","Оцениваем сложность проекта","Рассчитываем стоимость","Формируем предложение"];
  progressValue=4;
  if(bar){bar.style.width=progressValue+"%";bar.parentElement?.setAttribute("aria-valuenow",String(progressValue));}
  if(percent)percent.textContent=progressValue+"%";
  let stage=0;
  if(caption)caption.textContent=stages[0];
  window.clearInterval(progressTimer);
  progressTimer=window.setInterval(()=>{
    progressValue=Math.min(92,progressValue+2+Math.random()*4);
    if(bar){bar.style.width=progressValue+"%";bar.parentElement?.setAttribute("aria-valuenow",String(Math.floor(progressValue)));}
    if(percent)percent.textContent=Math.floor(progressValue)+"%";
    const next=Math.min(stages.length-1,Math.floor(progressValue/25));
    if(next!==stage){stage=next;if(caption)caption.textContent=stages[stage];}
    if(progressValue>=92&&caption)caption.textContent="ИИ обрабатывает запрос дольше обычного — пожалуйста, подождите.";
  },420);
}
function showEstimateResult(quote, result, telegramUrl){
  window.clearInterval(progressTimer);
  const bar=transitionLayer?.querySelector(".ai-progress-fill");
  const percent=transitionLayer?.querySelector(".ai-progress-percent");
  const analysis=transitionLayer?.querySelector(".ai-analysis-state");
  const output=transitionLayer?.querySelector(".ai-result-state");
  const panel=transitionLayer?.querySelector(".ai-overlay-panel");
  const confirmation=transitionLayer?.querySelector(".transition-confirmation");
  const errorState=transitionLayer?.querySelector(".ai-error-state");
  if(panel)panel.hidden=false;if(confirmation)confirmation.hidden=true;if(errorState)errorState.hidden=true;
  if(bar){bar.style.width="100%";bar.parentElement?.setAttribute("aria-valuenow","100");}
  if(percent)percent.textContent="100%";
  if(analysis)analysis.hidden=true;
  if(output)output.hidden=false;
  const rub=(value)=>Math.round(Number(value)||0).toLocaleString("ru-RU")+" ₽";
  const breakdown=Array.isArray(quote?.breakdown)?quote.breakdown:[];
  const lines=breakdown.map(part=>'<div class="ai-price-row"><span>'+escapeHtml(part.service||"Услуга")+'</span><strong>'+rub(part.priceRub)+'</strong><small>'+escapeHtml(part.reason||"")+'</small></div>').join("");
  const total=Number(quote?.totalRub)||0;
  const prepayment=Number(quote?.prepaymentRub)||Math.round(total*.3);
  const remaining=Number.isFinite(Number(quote?.remainingRub))?Number(quote.remainingRub):total-prepayment;
  const paymentSum=transitionLayer?.querySelector(".ai-payment-sum");if(paymentSum)paymentSum.textContent=rub(prepayment);
  const details=transitionLayer?.querySelector(".ai-estimate-details");
  const minimumTotal=Number(quote?.minimumTotalRub)||0;
  const minimumPrices=quote?.minimumPricesRub&&typeof quote.minimumPricesRub==="object"?quote.minimumPricesRub:{};
  const minimumRows=breakdown.map(part=>{const minimum=Number(minimumPrices[part.service])||0;return minimum?'<div class="ai-price-row ai-minimum-row"><span>Минимум · '+escapeHtml(part.service)+'</span><strong>'+rub(minimum)+'</strong></div>':'';}).join("");
  if(details)details.innerHTML=minimumRows+(minimumTotal?'<div class="ai-price-row"><span>Минимум за выбранные услуги</span><strong>'+rub(minimumTotal)+'</strong></div>':'')+lines+'<div class="ai-price-row ai-total"><span>Полная стоимость</span><strong>'+rub(total)+'</strong></div><div class="ai-price-row"><span>Предоплата · 30%</span><strong>'+rub(prepayment)+'</strong></div><div class="ai-price-row"><span>Остаток · 70%</span><strong>'+rub(remaining)+'</strong></div><p class="ai-explanation">'+escapeHtml(quote?.explanation||"Предварительная оценка по описанию задачи.")+'</p><p class="ai-timeline">Сроки согласуются напрямую в Telegram после обсуждения задачи.</p>';
  const accept=transitionLayer?.querySelector(".ai-accept");
  const decline=transitionLayer?.querySelector(".ai-decline");
  if(accept)accept.onclick=()=>{
    // Reserve the tab during the user gesture; delayed popup creation may be blocked.
    const telegramTab=window.open("about:blank","_blank");
    if(panel)panel.hidden=true;
    if(confirmation)confirmation.hidden=false;
    transitionLayer.classList.add("is-confirming");
    let telegramOpened=false;
    const openTelegram=()=>{
      if(telegramOpened)return;
      telegramOpened=true;
      if(aiDialog?.open)aiDialog.close();
      closeOrder();
      transitionLayer.classList.remove("is-active","is-analyzing","is-confirming","is-success","is-checking");
      transitionLayer.setAttribute("aria-hidden","true");
      if(telegramTab&&!telegramTab.closed){
        telegramTab.location.replace(telegramUrl);
        telegramTab.focus();
      }else if(statusLine){
        statusLine.innerHTML='Не удалось открыть новую вкладку автоматически. <a href="'+telegramUrl+'" target="_blank" rel="noopener noreferrer">Открыть Telegram</a>.';
      }
    };
    if(window.KanworksDrop?.start&&window.KanworksDrop?.success){
      window.KanworksDrop.start();
      window.KanworksDrop.success(openTelegram);
      // Do not leave an about:blank tab if the animation completion callback fails.
      window.setTimeout(openTelegram,2200);
    }else{
      window.setTimeout(openTelegram,900);
    }
  };
  if(decline)decline.onclick=()=>{
    const resultText=transitionLayer.querySelector(".ai-choice-message");
    if(resultText)resultText.textContent="Вы отказались от предложенной стоимости. Переход в Telegram отменён.";
    if(accept)accept.hidden=true;
    decline.hidden=true;
    const paymentBlock=transitionLayer.querySelector(".ai-payment");
    if(paymentBlock)paymentBlock.hidden=true;
    const closeTimer=window.setTimeout(()=>{if(aiDialog?.open)aiDialog.close();closeOrder();},1800);
  };
}
function showAnalysisError(message){
  window.clearInterval(progressTimer);
  const analysis=transitionLayer?.querySelector(".ai-analysis-state");
  const output=transitionLayer?.querySelector(".ai-result-state");
  const errorState=transitionLayer?.querySelector(".ai-error-state");
  const messageNode=transitionLayer?.querySelector(".ai-error-message");
  const retry=transitionLayer?.querySelector(".ai-retry");
  const close=transitionLayer?.querySelector(".ai-close-error");
  if(analysis)analysis.hidden=true;
  if(output)output.hidden=true;
  if(errorState)errorState.hidden=false;
  if(messageNode)messageNode.textContent=message||"ИИ временно недоступен. Заявка пока не сохранена.";
  if(retry)retry.onclick=()=>form?.requestSubmit();
  if(close)close.onclick=()=>{
    if(aiDialog?.open)aiDialog.close();
    aiDialog?.classList.remove("is-visible");
    closeOrder();
    transitionLayer?.classList.remove("is-active","is-analyzing","is-confirming");
    transitionLayer?.setAttribute("aria-hidden","true");
  };
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));}
function hideSubmitTransition(){
  window.clearInterval(progressTimer);
  transitionLayer?.classList.remove("is-active","is-analyzing","is-confirming","is-success","is-checking");
  transitionLayer?.setAttribute("aria-hidden","true");
  if(aiDialog?.open)aiDialog.close();
  aiDialog?.classList.remove("is-visible");
  const analysis=transitionLayer?.querySelector(".ai-analysis-state");
  const output=transitionLayer?.querySelector(".ai-result-state");
  const payment=transitionLayer?.querySelector(".ai-payment");
  if(analysis)analysis.hidden=false;if(output)output.hidden=true;if(payment)payment.hidden=true;
}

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
      <div class="ai-brief-editor">
        <button class="ai-brief-polish" type="button" data-ai-polish-service="${service.name}"><span aria-hidden="true">✦</span> Улучшить ТЗ с ИИ <small>DeepSeek</small></button>
        <section class="ai-brief-preview" data-ai-preview hidden aria-live="polite">
          <div class="ai-brief-preview-heading">ПРЕМИУМ-РЕДАКЦИЯ ТЗ</div>
          <div class="ai-brief-preview-text" data-ai-preview-text></div>
          <div class="ai-brief-preview-actions">
            <button type="button" data-ai-apply disabled>Применить</button>
            <button type="button" data-ai-keep>Оставить исходное</button>
          </div>
        </section>
      </div>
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
  statusLine.textContent = "После AI-анализа вы увидите предварительную стоимость, предоплату и остаток.";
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
serviceDetails?.addEventListener("click", async (event) => {
  const polishButton = event.target.closest("[data-ai-polish-service]");
  const applyButton = event.target.closest("[data-ai-apply]");
  const keepButton = event.target.closest("[data-ai-keep]");

  if (applyButton || keepButton) {
    const card = event.target.closest(".service-detail-card");
    const preview = card?.querySelector("[data-ai-preview]");
    if (applyButton && card) {
      const field = card.querySelector("[data-detail-service]");
      const previewText = card.querySelector("[data-ai-preview-text]");
      const serviceName = field?.dataset.detailService;
      if (field && previewText && serviceName) {
        field.value = previewText.textContent || "";
        const draft = drafts.get(serviceName) || { details: "", references: "" };
        draft.details = field.value;
        drafts.set(serviceName, draft);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    if (preview) preview.hidden = true;
    return;
  }

  if (!polishButton || polishButton.disabled) return;
  const card = polishButton.closest(".service-detail-card");
  const field = card?.querySelector("[data-detail-service]");
  const preview = card?.querySelector("[data-ai-preview]");
  const previewText = card?.querySelector("[data-ai-preview-text]");
  const serviceName = polishButton.dataset.aiPolishService;
  const original = String(field?.value || "").trim();
  if (!field || !preview || !previewText || original.length < 10) {
    if (statusLine) statusLine.textContent = "Сначала добавьте описание проекта (не менее 10 символов).";
    field?.focus();
    return;
  }

  saveDrafts();
  polishButton.disabled = true;
  polishButton.dataset.originalLabel = polishButton.innerHTML;
  polishButton.innerHTML = '<span aria-hidden="true">✦</span> ИИ редактирует ТЗ… <small>DeepSeek</small>';
  preview.hidden = false;
  const applyPreview = card.querySelector("[data-ai-apply]");
  if (applyPreview) applyPreview.disabled = true;
  previewText.textContent = "DeepSeek структурирует описание и сохраняет исходный объём требований…";
  try {
    const response = await fetch(API_BASE + "/api/ai/refine-brief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service: serviceName, description: original })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.refinedDescription) {
      throw new Error(result.error || "Не удалось улучшить ТЗ.");
    }
    if (String(field.value || "").trim() !== original) {
      previewText.textContent = "Исходное описание изменилось во время обработки. Запустите улучшение ещё раз, чтобы не потерять новые правки.";
      preview.dataset.ready = "false";
      if (applyPreview) applyPreview.disabled = true;
    } else {
      previewText.textContent = result.refinedDescription;
      preview.dataset.ready = "true";
      if (applyPreview) applyPreview.disabled = false;
    }
  } catch (error) {
    previewText.textContent = error.message || "ИИ временно недоступен. Исходное описание не изменено.";
    preview.dataset.ready = "false";
    if (applyPreview) applyPreview.disabled = true;
  } finally {
    polishButton.disabled = false;
    polishButton.innerHTML = polishButton.dataset.originalLabel || "✦ Улучшить ТЗ с ИИ";
  }
});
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
  if (!selectedServices.size) { statusLine.textContent="Выберите хотя бы одно направление."; serviceGrid.scrollIntoView({behavior:"smooth",block:"center"}); return; }
  if (!form.reportValidity()) return;
  const data=new FormData(form), clean=value=>String(value||"").trim();
  const telegram=clean(data.get("telegram")).replace(/^@/,"");
  const items=services.filter(service=>selectedServices.has(service.name)).map(service=>{const draft=drafts.get(service.name)||{};return {service:service.name,details:clean(draft.details),references:clean(draft.references)};});
  const payload={name:clean(data.get("name")),telegram:telegram?"@"+telegram:"",deadline:clean(data.get("deadline")),items};
  submitButton.disabled=true;submitButton.dataset.originalLabel=submitButton.innerHTML;submitButton.innerHTML='<span class="submit-button-label">ИИ АНАЛИЗИРУЕТ</span>';
  showSubmitTransition();
  statusLine.textContent="ИИ анализирует техническое задание и рассчитывает стоимость.";
  try {
    const response=await fetch(API_BASE+"/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const result=await response.json().catch(()=>({}));
    if(result.code==="PROJECT_REJECTED"){hideSubmitTransition();showAccessRestricted(result.reason||result.error);statusLine.textContent="Заявка отклонена.";return;}
    if(!response.ok){throw new Error(result.code==="PROJECT_REVIEW"?((result.error||"Нужно уточнить задачу.")+" "+(result.reason||"")).trim():(result.error||"Не удалось выполнить анализ."));}
    if(!result.estimate)throw new Error("ИИ не вернул расчёт стоимости. Попробуйте отправить заявку ещё раз.");
    const telegramMessage="Привет! Хочу оставить заявку на KANWORKS.\n"+result.url;
    const telegramUrl="https://t.me/KANEKANKAN?text="+encodeURIComponent(telegramMessage);
    showEstimateResult(result.estimate,result,telegramUrl);
    statusLine.textContent="Оценка готова. Проверьте стоимость и выберите дальнейшее действие.";
    submitButton.disabled=false;submitButton.innerHTML=submitButton.dataset.originalLabel||'Отправить заявку <span>↗</span>';
  } catch(error) {
    showAnalysisError(error.message||"ИИ временно недоступен. Заявка пока не сохранена.");
    statusLine.textContent=error.message||"Не удалось выполнить анализ. Попробуйте ещё раз.";
    submitButton.disabled=false;submitButton.innerHTML=submitButton.dataset.originalLabel||'Отправить заявку <span>↗</span>';
  }
});


// Portfolio category filters.
const portfolioFilters=document.querySelectorAll(".portfolio-filter");
const portfolioItems=document.querySelectorAll(".work-card[data-category],.bot-card[data-category]");
const portfolioCount=document.querySelector(".portfolio-count");
portfolioFilters.forEach((button)=>button.addEventListener("click",()=>{const selected=button.dataset.filter||"all";portfolioFilters.forEach((item)=>{const active=item===button;item.classList.toggle("is-active",active);item.setAttribute("aria-pressed",String(active));});let visible=0;portfolioItems.forEach((item)=>{const show=selected==="all"||(item.dataset.category||"").split(/\s+/).includes(selected);item.classList.toggle("is-filtered-out",!show);if(show)visible++;});if(portfolioCount)portfolioCount.textContent=String(visible).padStart(2,"0")+" ПРОЕКТОВ";}));
// Copy code samples.
document.querySelectorAll(".copy-code").forEach((button)=>button.addEventListener("click",async()=>{const code=button.closest(".code-card")?.querySelector("code")?.textContent;if(!code||!navigator.clipboard?.writeText){button.textContent="НЕДОСТУПНО";return;}try{await navigator.clipboard.writeText(code);button.textContent="СКОПИРОВАНО ✓";button.classList.add("is-copied");window.setTimeout(()=>{button.textContent="КОПИРОВАТЬ ↗";button.classList.remove("is-copied");},1800);}catch{button.textContent="ОШИБКА КОПИРОВАНИЯ";}}));
