"use strict";

const form = document.getElementById("predict-form");
const submitBtn = document.getElementById("submit-btn");
const errorsBox = document.getElementById("form-errors");
const warningsBox = document.getElementById("warnings");
const results = document.getElementById("results");

const fmt = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const fmtL = (n) => fmt(n) + " L";

function showList(box, title, items) {
  if (!items.length) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  box.innerHTML = "<strong>" + title + "</strong><ul>" +
    items.map((item) => "<li>" + item + "</li>").join("") + "</ul>";
  box.hidden = false;
}

function render(data) {
  const sim = data.simulator;
  const ml = data.ml_estimates;

  document.getElementById("stat-harvest").textContent = fmtL(sim.annual_harvest_l);
  document.getElementById("stat-tank").textContent = fmtL(sim.recommended_tank_l);
  document.getElementById("stat-coverage").textContent =
    sim.demand_coverage_pct.toFixed(2) + "%";
  document.getElementById("stat-coverage-sub").textContent =
    fmtL(sim.annual_supply_l) + " of " + fmtL(sim.annual_demand_l) +
    " non-potable demand met";
  document.getElementById("stat-overflow").textContent = fmtL(sim.annual_overflow_l);

  const pit = sim.recharge_pit;
  document.getElementById("pit-summary").innerHTML =
    (pit.recommended ? "✅ " : "❌ ") + "<strong>" + pit.summary + "</strong>";
  document.getElementById("pit-checks").innerHTML = pit.checks.map((check) =>
    '<li class="' + (check.passed ? "pass" : "fail") + '">' + check.rule +
    ' <span class="detail">— ' + check.detail + "</span></li>"
  ).join("");

  const maxHarvest = Math.max(...sim.monthly.map((m) => m.harvest_l), 1);
  document.querySelector("#monthly-table tbody").innerHTML = sim.monthly.map((m) =>
    "<tr><td>" + m.month + "</td><td>" + m.rain_mm.toFixed(1) + "</td><td>" +
    fmt(m.harvest_l) + '</td><td class="bar-cell"><div class="bar" style="width:' +
    Math.max(2, (100 * m.harvest_l) / maxHarvest) + '%"></div></td><td>' +
    fmt(m.demand_l) + "</td><td>" + fmt(m.supplied_l) + "</td><td>" +
    fmt(m.overflow_l) + "</td><td>" + fmt(m.end_storage_l) + "</td></tr>"
  ).join("");

  document.getElementById("ml-note").textContent = ml.model + ". " + ml.note;
  document.getElementById("cmp-harvest-sim").textContent = fmtL(sim.annual_harvest_l);
  document.getElementById("cmp-harvest-ml").textContent = fmtL(ml.annual_harvest_l);
  document.getElementById("cmp-tank-sim").textContent = fmtL(sim.recommended_tank_l);
  document.getElementById("cmp-tank-ml").textContent = fmtL(ml.tank_l);

  showList(warningsBox, "Heads up:", data.warnings || []);
  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorsBox.hidden = true;
  submitBtn.disabled = true;
  submitBtn.textContent = "Calculating… (first run also trains the ML model, so it can take a little while)";

  const payload = {};
  for (const [key, value] of new FormData(form).entries()) {
    payload[key] = value;
  }

  try {
    const response = await fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      showList(errorsBox, "Please fix:", Object.values(data.errors || {}));
      return;
    }
    render(data);
  } catch (error) {
    showList(errorsBox, "Something went wrong:", [
      "Could not reach the server. Is the Flask app still running?",
    ]);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Calculate my rainwater plan";
  }
});
