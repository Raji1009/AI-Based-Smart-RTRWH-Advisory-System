/**
 * MonthlyTable.jsx — month-by-month simulation rows with simple CSS bars
 * (no chart library needed). Bar length is relative to the biggest month.
 */

const fmt = (n) => Math.round(n).toLocaleString("en-IN");

export default function MonthlyTable({ monthly }) {
  const maxHarvest = Math.max(...monthly.map((m) => m.harvest_l), 1);
  return (
    <section className="card">
      <h2>Month by month</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Month</th><th>Rain (mm)</th><th>Harvest (L)</th><th></th>
              <th>Demand (L)</th><th>Supplied (L)</th><th>Overflow (L)</th><th>Tank end (L)</th>
            </tr>
          </thead>
          <tbody>
            {monthly.map((m) => (
              <tr key={m.month}>
                <td>{m.month}</td>
                <td>{m.rain_mm}</td>
                <td>{fmt(m.harvest_l)}</td>
                <td className="bar-cell">
                  <div className="bar" style={{ width: `${(m.harvest_l / maxHarvest) * 100}%` }} />
                </td>
                <td>{fmt(m.demand_l)}</td>
                <td>{fmt(m.supplied_l)}</td>
                <td>{fmt(m.overflow_l)}</td>
                <td>{fmt(m.end_storage_l)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        Most rain arrives in Oct–Nov in this seasonal profile, so the tank
        fills then and slowly empties through the dry months.
      </p>
    </section>
  );
}
