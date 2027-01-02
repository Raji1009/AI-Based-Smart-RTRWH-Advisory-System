/**
 * HistoryList.jsx — recent calculations saved in MongoDB.
 * Without a database the API returns an empty list plus an explanatory
 * note, and this component simply shows that note.
 */

const fmt = (n) => Math.round(n).toLocaleString("en-IN");

export default function HistoryList({ history, note }) {
  return (
    <section className="card">
      <h2>Saved calculations</h2>
      {history.length === 0 ? (
        <p className="muted">{note || "No saved calculations yet. Press Calculate to add one."}</p>
      ) : (
        <ul className="history">
          {history.map((item) => (
            <li key={item._id}>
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
