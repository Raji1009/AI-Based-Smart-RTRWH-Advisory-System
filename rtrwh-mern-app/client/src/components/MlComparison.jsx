/**
 * MlComparison.jsx — Random Forest estimates beside the simulator values,
 * plus the honest metrics note (JS model vs corrected Python paper values).
 */

const fmt = (n) => Math.round(n).toLocaleString("en-IN");

export default function MlComparison({ simulator, mlEstimates, modelInfo }) {
  return (
    <section className="card">
      <h2>ML estimate vs simulator</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Output</th><th>Simulator (reference)</th><th>Random Forest estimate</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>Annual harvest</td>
              <td>{fmt(simulator.annual_harvest_l)} L</td>
              <td>{fmt(mlEstimates.annual_harvest_l)} L</td>
            </tr>
            <tr>
              <td>Tank size</td>
              <td>{fmt(simulator.recommended_tank_l)} L</td>
              <td>{fmt(mlEstimates.tank_l)} L</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="muted">{mlEstimates.model}. {mlEstimates.note}</p>

      <h3>How accurate is the ML?</h3>
      <p>
        Corrected Python paper metrics (Random Forest, 600 held-out synthetic
        scenarios): harvest R² <strong>0.9958</strong> (MAE 2,543 L), tank R²{" "}
        <strong>0.8425</strong> (MAE 992 L).
      </p>
      {modelInfo ? (
        <>
          <p>
            This app retrains the forest in JavaScript ({modelInfo.trees_per_target}{" "}
            trees), so its own holdout metrics are:
          </p>
          <ul>
            {modelInfo.js_model_holdout_metrics.map((m) => (
              <li key={m.target}>
                {m.target}: R² <strong>{m.r2}</strong>, MAE {fmt(m.mae_l)} L
              </li>
            ))}
          </ul>
          <p className="muted">{modelInfo.note}</p>
        </>
      ) : (
        <p className="muted">Loading this app's own JS-model metrics…</p>
      )}
    </section>
  );
}
