/**
 * App.jsx — the main page. It holds the form state and the latest result,
 * and passes them down to the small components in src/components/.
 *
 * Flow when you press Calculate:
 *   React form -> POST /api/predict (api.js) -> Express server
 *   -> simulator + Random Forest (+ MongoDB save) -> JSON back -> React
 *   re-renders the result cards, monthly table and ML comparison.
 */
import { useEffect, useState } from "react";
import { fetchHistory, fetchModelInfo, predict } from "./api.js";
import HistoryList from "./components/HistoryList.jsx";
import InputForm from "./components/InputForm.jsx";
import MlComparison from "./components/MlComparison.jsx";
import MonthlyTable from "./components/MonthlyTable.jsx";
import ResultCards from "./components/ResultCards.jsx";

// The paper's hypothetical Coimbatore-like example house.
const DEFAULT_INPUTS = {
  pin_code: "641001",
  roof_area: 120,
  roof_material: "RCC",
  occupants: 4,
  garden_area: 30,
  annual_rainfall: 700,
  soil_class: "Loam",
  gw_depth: 4.5,
  ground_slope: 2,
};

export default function App() {
  const [inputs, setInputs] = useState(DEFAULT_INPUTS);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyNote, setHistoryNote] = useState("");
  const [modelInfo, setModelInfo] = useState(null);

  // On first load: fetch saved history and the ML metrics. (Model-info also
  // warms up ML training on the server, so the first Calculate is faster.)
  useEffect(() => {
    loadHistory();
    fetchModelInfo().then(setModelInfo).catch(() => setModelInfo(null));
  }, []);

  async function loadHistory() {
    try {
      const data = await fetchHistory();
      setHistory(data.history || []);
      setHistoryNote(data.note || "");
    } catch {
      setHistoryNote("History could not be loaded (is the server running?).");
    }
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setInputs((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setErrors({});
    try {
      // Convert numeric fields from strings (form values) to numbers.
      const payload = {
        ...inputs,
        roof_area: Number(inputs.roof_area),
        occupants: Number(inputs.occupants),
        garden_area: Number(inputs.garden_area),
        annual_rainfall: Number(inputs.annual_rainfall),
        gw_depth: Number(inputs.gw_depth),
        ground_slope: Number(inputs.ground_slope),
      };
      const data = await predict(payload);
      setResult(data);
      loadHistory(); // refresh the saved-calculations list
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setErrors(err.fieldErrors);
      } else {
        setErrors({ body: "Could not reach the server. Is it running on port 5000?" });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page">
      <header>
        <h1>🌧️ Rainwater Harvesting Advisory System</h1>
        <p className="muted">
          How much rainwater can your roof collect, what tank size do you need,
          and is your site suitable for a groundwater recharge pit?
        </p>
      </header>

      <InputForm
        values={inputs}
        errors={errors}
        loading={loading}
        onChange={handleChange}
        onSubmit={handleSubmit}
      />
      {errors.body && <p className="error card">{errors.body}</p>}

      {result && (
        <>
          {result.warnings.length > 0 && (
            <section className="card warning">
              <h2>⚠️ Please note</h2>
              <ul>
                {result.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </section>
          )}
          <ResultCards simulator={result.simulator} />
          <MonthlyTable monthly={result.simulator.monthly} />
          <MlComparison
            simulator={result.simulator}
            mlEstimates={result.ml_estimates}
            modelInfo={modelInfo}
          />
          <p className="muted">{result.pin_note}</p>
          <p className="muted">{result.disclaimer}</p>
        </>
      )}

      <HistoryList history={history} note={historyNote} />

      <footer className="muted">
        MERN stack: MongoDB (history) · Express (API) · React (this page) ·
        Node.js (server). Simulator is the reference; ML is an estimate
        trained on synthetic data.
      </footer>
    </main>
  );
}
