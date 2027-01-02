/**
 * App.jsx — the main page. It holds the form state and the latest result,
 * and passes them down to the small components in src/components/.
 *
 * Flow when you press Calculate:
 *   React form -> POST /api/predict (api.js) -> Express server
 *   -> simulator + Random Forest (+ MySQL save) -> JSON back -> React
 *   re-renders the result cards, monthly table and ML comparison.
 *
 * Login gate: on load we ask GET /api/auth/me. Nobody logged in -> show
 * AuthPage. Logged in -> show the app, with your name + Logout in the
 * header, and history shows only your own saved calculations.
 */
import { useEffect, useState } from "react";
import { fetchHistory, fetchMe, fetchModelInfo, logout, predict } from "./api.js";
import AuthPage from "./components/AuthPage.jsx";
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
  // undefined = still checking login, null = logged out, object = logged in.
  const [user, setUser] = useState(undefined);
  const [inputs, setInputs] = useState(DEFAULT_INPUTS);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyNote, setHistoryNote] = useState("");
  const [modelInfo, setModelInfo] = useState(null);

  // On first load: who is logged in? (The session cookie answers this.)
  useEffect(() => {
    fetchMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null));
  }, []);

  // Once logged in: fetch your saved history and the ML metrics.
  // (Model-info also warms up ML training on the server, so the first
  // Calculate is faster.)
  useEffect(() => {
    if (!user) return;
    loadHistory();
    fetchModelInfo().then(setModelInfo).catch(() => setModelInfo(null));
  }, [user]);

  async function handleLogout() {
    try {
      await logout();
    } catch {
      // Even if the request fails, show the login page again.
    }
    setUser(null);
    setResult(null);
    setHistory([]);
    setHistoryNote("");
  }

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
      if (err.status === 401) {
        setUser(null); // session expired — back to the login page
      } else if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setErrors(err.fieldErrors);
      } else {
        setErrors({ body: "Could not reach the server. Is it running on port 5000?" });
      }
    } finally {
      setLoading(false);
    }
  }

  if (user === undefined) {
    return (
      <main className="page">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={setUser} />;
  }

  return (
    <main className="page">
      <header>
        <div className="header-row">
          <h1>🌧️ Rainwater Harvesting Advisory System</h1>
          <div className="user-box">
            <span>
              <strong>{user.name}</strong>
              <br />
              <span className="muted">{user.email}</span>
            </span>
            <button type="button" className="logout-button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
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
        Stack: MySQL (accounts + history) · Express (API) · React (this page) ·
        Node.js (server). Simulator is the reference; ML is an estimate
        trained on synthetic data.
      </footer>
    </main>
  );
}
