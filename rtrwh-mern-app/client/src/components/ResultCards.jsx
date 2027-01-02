/**
 * ResultCards.jsx — the headline simulator results as cards, plus the
 * recharge-pit screening with its per-rule reasons.
 */

const fmt = (n) => Math.round(n).toLocaleString("en-IN");

export default function ResultCards({ simulator }) {
  const pit = simulator.recharge_pit;
  return (
    <section className="card">
      <h2>Simulator result (reference)</h2>
      <div className="cards">
        <div className="stat">
          <span>Annual harvest</span>
          <strong>{fmt(simulator.annual_harvest_l)} L</strong>
        </div>
        <div className="stat highlight">
          <span>Recommended tank</span>
          <strong>{fmt(simulator.recommended_tank_l)} L</strong>
        </div>
        <div className="stat">
          <span>Demand coverage</span>
          <strong>{simulator.demand_coverage_pct}%</strong>
          <small>of {fmt(simulator.annual_demand_l)} L/year demand</small>
        </div>
        <div className="stat">
          <span>Annual supply / overflow</span>
          <strong>{fmt(simulator.annual_supply_l)} L</strong>
          <small>{fmt(simulator.annual_overflow_l)} L overflow</small>
        </div>
      </div>

      <h3>Groundwater recharge pit</h3>
      <p className={pit.recommended ? "pass" : "fail"}>
        {pit.recommended ? "✅ " : "❌ "}{pit.summary}
      </p>
      <ul className="checks">
        {pit.checks.map((check) => (
          <li key={check.rule}>
            {check.passed ? "✅" : "❌"} {check.rule} — <span className="muted">{check.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
