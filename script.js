const METALS_API = "https://api.gold-api.com/price";
const FX_API = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR";
const TROY_OUNCE_GRAMS = 31.1034768;
let rates = null;

const form = document.querySelector("#purchase-form");
const metalSelect = document.querySelector("#metal-select");
const quantityInput = document.querySelector("#quantity");
const estimateOutput = document.querySelector("#estimate");
const orderDialog = document.querySelector("#order-dialog");
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function getEstimate() {
  if (!rates || !rates[metalSelect.value]) return null;
  return rates[metalSelect.value].rate * Number(quantityInput.value);
}

function updateEstimate() {
  if (!rates || quantityInput.value === "" || !quantityInput.validity.valid) {
    estimateOutput.textContent = "—";
    return;
  }
  const estimate = getEstimate();
  estimateOutput.textContent = estimate === null ? "—" : money.format(estimate);
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Data request failed (${response.status})`);
  return response.json();
}

function formatUpdateTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Live data timestamp unavailable"
    : `Last market update: ${date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" })}`;
}

async function loadLiveRates() {
  const status = document.querySelector("#rate-status");
  status.className = "rate-disclaimer";
  status.innerHTML = "<span aria-hidden=\"true\">ⓘ</span> Loading live prices…";
  document.querySelector("#estimate-disclaimer").textContent = "Refreshing live prices…";

  try {
    const [gold, silver, fx] = await Promise.all([
      fetchJson(`${METALS_API}/XAU`),
      fetchJson(`${METALS_API}/XAG`),
      fetchJson(FX_API)
    ]);

    const usdToInr = Number(fx.rates?.INR);
    if (!Number.isFinite(usdToInr) || usdToInr <= 0) throw new Error("INR exchange rate unavailable");

    const gold24 = (Number(gold.price) * usdToInr) / TROY_OUNCE_GRAMS;
    const silverPerGram = (Number(silver.price) * usdToInr) / TROY_OUNCE_GRAMS;
    if (!Number.isFinite(gold24) || !Number.isFinite(silverPerGram)) throw new Error("Metal price unavailable");

    rates = {
      gold24: { label: "Gold · 24K", rate: gold24 },
      gold22: { label: "Gold · 22K", rate: gold24 * (22 / 24) },
      gold18: { label: "Gold · 18K", rate: gold24 * (18 / 24) },
      silver: { label: "Silver · 999 purity", rate: silverPerGram }
    };

    document.querySelector("#gold24-price").innerHTML = `${money.format(rates.gold24.rate)}<small>/ g</small>`;
    document.querySelector("#gold22-price").innerHTML = `${money.format(rates.gold22.rate)}<small>/ g</small>`;
    document.querySelector("#gold18-price").innerHTML = `${money.format(rates.gold18.rate)}<small>/ g</small>`;
    document.querySelector("#silver-price").textContent = money.format(silverPerGram);

    const goldUpdate = formatUpdateTime(gold.updatedAt);
    const silverUpdate = formatUpdateTime(silver.updatedAt);
    const fxDate = new Date(`${fx.date}T00:00:00`);
    const fxDateLabel = Number.isNaN(fxDate.getTime())
      ? "FX date unavailable"
      : `USD/INR rate dated ${fxDate.toLocaleDateString("en-IN", { dateStyle: "medium" })}`;
    document.querySelector("#gold-update").textContent = goldUpdate;
    document.querySelector("#silver-update").textContent = silverUpdate;
    document.querySelector("#gold-source").textContent =
      `Source: Gold-API (XAU spot, USD) · Frankfurter (USD → INR; ${fxDateLabel})`;
    document.querySelector("#silver-source").textContent =
      `Source: Gold-API (XAG spot, USD) · Frankfurter (USD → INR; ${fxDateLabel})`;
    document.querySelector("#silver-detail").textContent = "Live spot price · converted per gram";
    status.className = "rate-disclaimer status-live";
    status.innerHTML = `<span aria-hidden="true">●</span> Live · refreshed ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
    document.querySelector("#gold-status-pill").textContent = "LIVE";
    document.querySelector("#silver-status-pill").textContent = "LIVE";
    document.querySelector("#estimate-disclaimer").textContent =
      "Live market estimate. Taxes, making charges, and dealer spreads may differ.";
    updateEstimate();
  } catch (error) {
    rates = null;
    status.className = "rate-disclaimer status-error";
    status.innerHTML = "<span aria-hidden=\"true\">!</span> Live prices unavailable";
    document.querySelector("#gold-status-pill").textContent = "UNAVAILABLE";
    document.querySelector("#silver-status-pill").textContent = "UNAVAILABLE";
    ["#gold24-price", "#gold22-price", "#gold18-price"].forEach(selector => {
      document.querySelector(selector).innerHTML = "Unavailable";
    });
    document.querySelector("#silver-price").textContent = "Unavailable";
    document.querySelector("#gold-update").textContent = "Live source unavailable";
    document.querySelector("#silver-update").textContent = "Live source unavailable";
    document.querySelector("#gold-source").textContent =
      "Source unavailable: Gold-API and/or Frankfurter could not be reached.";
    document.querySelector("#silver-source").textContent =
      "Source unavailable: Gold-API and/or Frankfurter could not be reached.";
    document.querySelector("#silver-detail").textContent = "No live price shown";
    document.querySelector("#estimate-disclaimer").textContent =
      "Live price unavailable. No estimated purchase value is shown.";
    updateEstimate();
  }
}

metalSelect.addEventListener("change", updateEstimate);
quantityInput.addEventListener("input", updateEstimate);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form.reportValidity() || !rates) return;

  const selected = rates[metalSelect.value];
  document.querySelector("#summary-metal").textContent = selected.label;
  document.querySelector("#summary-quantity").textContent =
    `${Number(quantityInput.value).toLocaleString("en-IN")} g`;
  document.querySelector("#summary-total").textContent = money.format(getEstimate());
  orderDialog.showModal();
});

document.querySelector(".dialog-close").addEventListener("click", () => orderDialog.close());
document.querySelector(".dialog-done").addEventListener("click", () => orderDialog.close());

updateEstimate();
loadLiveRates();
setInterval(loadLiveRates, 5 * 60 * 1000);
