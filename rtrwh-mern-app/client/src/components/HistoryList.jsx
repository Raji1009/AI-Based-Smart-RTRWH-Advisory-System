/**
 * HistoryList.jsx — the logged-in user's recent calculations from MySQL.
 * The API filters by user_id, so you only ever see your own history.
 */

const fmt = (n) => Math.round(n).toLocaleString("en-IN");

export default function HistoryList({ history, note }) {
  return (
    <section className="card">
      <h2>Your saved calculations</h2>
      {history.length === 0 ? (
        <p className="muted">{note || "No saved calculations yet. Press Calculate to add one."}</p>
      ) : (
        <ul className="history">
          {history.map((item) => (
            <li key={item.id}>
              <strong>{fmt(item.simulator.recommended_tank_l)} L tank</strong>
              {" · "}{fmt(item.simulator.annual_harvest_l)} L harvest
              {" · "}{item.simulator.demand_coverage_pct}% coverage
              <br />
              <span className="muted">
                Roof {item.inputs.roof_area} m² {item.inputs.roof_material},
                {" "}{item.inputs.occupants} people, {item.inputs.annual_rainfall} mm rain
                {item.inputs.pin_code ? `, PIN ${item.inputs.pin_code}` : ""}
                {" — "}{new Date(item.createdAt).toLocaleString("en-IN")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
