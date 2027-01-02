/**
 * mlModel.js — Random Forest models trained in JavaScript
 * (see randomForest.js for the forest implementation itself).
 *
 * What the ML does here: it learns to APPROXIMATE the simulator. Given a
 * house's inputs, it quickly estimates the annual harvest and the tank size
 * that the simulator would choose. The simulator stays the reference answer;
 * the ML numbers are shown beside it as a fast estimate / sanity check.
 *
 * Training data: server/data/rtrwh_synthetic_dataset.csv — 3,000 synthetic
 * (computer-generated) household scenarios from the research pipeline.
 * We train on the 2,400 rows where split == "train" and honestly evaluate
 * on the 600 held-out rows where split == "test" (see GET /api/model-info).
 *
 * Features (same as the Python pipeline):
 *   numeric:     roof_area, runoff_coeff, occupants, garden_area,
 *                annual_rainfall, gw_depth, ground_slope, rainfall_cv
 *   categorical: roof_material, soil_class  -> one-hot encoded (0/1 columns)
 *
 * Differences from the Python model (be honest about these in viva):
 *   - Python used 250 trees + feature scaling; a Random Forest does not need
 *     scaling, so the JS model skips it. We use 100 trees and binned split
 *     thresholds (see randomForest.js): on this dataset both forests train
 *     in a few seconds (important on a free hosting tier) with almost the
 *     same accuracy as more trees.
 *   - The random seed is fixed (42), so results are reproducible run to run,
 *     but the JS forest is a different implementation, so its R²/MAE differ
 *     slightly from the corrected Python metrics in the paper
 *     (harvest R² 0.9958, MAE 2543.46 L; tank R² 0.8425, MAE 991.89 L).
 *     GET /api/model-info reports the real JS-model numbers.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { trainRandomForest } from "./randomForest.js";
import { RUNOFF_COEFFICIENTS, SOIL_CLASSES, rainfallCv } from "./simulator.js";

const DATA_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "rtrwh_synthetic_dataset.csv");

const N_TREES = 100;      // balance of speed (free tier) vs accuracy
const SEED = 42;          // fixed seed = same model every run
const ROOF_MATERIALS = Object.keys(RUNOFF_COEFFICIENTS); // ["RCC", "Tile", "Metal"]

// The dataset CSV has no quoted fields/commas inside values, so a simple
// split is safe here (and easy to read). Each row becomes an object.
function loadDataset() {
  const text = readFileSync(DATA_PATH, "utf8").trim();
  const [headerLine, ...lines] = text.split("\n");
  const headers = headerLine.split(",");
  return lines.map((line) => {
    const cells = line.split(",");
    const row = {};
    headers.forEach((h, i) => { row[h] = cells[i]; });
    return row;
  });
}

/**
 * Turn one household (dataset row OR user input) into the numeric feature
 * vector the forest expects. One-hot encoding example: roof_material "Tile"
 * becomes [0, 1, 0] for [RCC, Tile, Metal].
 */
function toFeatures({ roof_area, runoff_coeff, occupants, garden_area, annual_rainfall, gw_depth, ground_slope, rainfall_cv, roof_material, soil_class }) {
  return [
    Number(roof_area),
    Number(runoff_coeff),
    Number(occupants),
    Number(garden_area),
    Number(annual_rainfall),
    Number(gw_depth),
    Number(ground_slope),
    Number(rainfall_cv),
    ...ROOF_MATERIALS.map((m) => (roof_material === m ? 1 : 0)),
    ...SOIL_CLASSES.map((s) => (soil_class === s ? 1 : 0)),
  ];
}

// R² (how much variance the model explains; 1.0 = perfect) and MAE
// (average absolute error, in litres — easy to explain in viva).
function regressionMetrics(actual, predicted) {
  const mean = actual.reduce((a, b) => a + b, 0) / actual.length;
  let ssRes = 0, ssTot = 0, absErr = 0;
  for (let i = 0; i < actual.length; i++) {
    ssRes += (actual[i] - predicted[i]) ** 2;
    ssTot += (actual[i] - mean) ** 2;
    absErr += Math.abs(actual[i] - predicted[i]);
  }
  return {
    r2: Math.round((1 - ssRes / ssTot) * 10000) / 10000,
    mae_l: Math.round((absErr / actual.length) * 100) / 100,
    rmse_l: Math.round(Math.sqrt(ssRes / actual.length) * 100) / 100,
  };
}

// Trained models + their holdout metrics are cached in memory after the
// first training, so only the first prediction pays the training cost.
let cached = null;

function trainModels() {
  const startedAt = Date.now();
  const rows = loadDataset();
  const trainRows = rows.filter((r) => r.split === "train");
  const testRows = rows.filter((r) => r.split === "test");

  const trainX = trainRows.map(toFeatures);
  const testX = testRows.map(toFeatures);

  // One forest per target: annual harvest and tank size.
  const targets = [
    { key: "annual_harvest_l", column: "annual_harvest", label: "Annual Harvest" },
    { key: "tank_l", column: "tank_target", label: "Tank Target" },
  ];

  const models = {};
  const metrics = {};
  for (const target of targets) {
    const forest = trainRandomForest(
      trainX,
      trainRows.map((r) => Number(r[target.column])),
      { trees: N_TREES, seed: SEED }
    );
    models[target.key] = forest;
    metrics[target.key] = {
      target: target.label,
      ...regressionMetrics(
        testRows.map((r) => Number(r[target.column])),
        forest.predict(testX)
      ),
    };
  }

  return {
    models,
    metrics,
    trainingMs: Date.now() - startedAt,
    trainRows: trainRows.length,
    testRows: testRows.length,
  };
}

/** Train on first use, then reuse the cached models. */
export function getModels() {
  if (!cached) {
    cached = trainModels();
    console.log(
      `Random Forest trained: ${N_TREES} trees x2 targets on ${cached.trainRows} rows ` +
      `in ${(cached.trainingMs / 1000).toFixed(1)}s. Holdout: ` +
      `harvest R²=${cached.metrics.annual_harvest_l.r2}, tank R²=${cached.metrics.tank_l.r2}.`
    );
  }
  return cached;
}

/** ML estimates for one household input (same shape as the simulator input). */
export function predictMlEstimates(input) {
  const { models } = getModels();
  const features = [toFeatures({
    ...input,
    runoff_coeff: RUNOFF_COEFFICIENTS[input.roof_material],
    rainfall_cv: rainfallCv(input.annual_rainfall),
  })];
  return {
    model: `Random Forest (${N_TREES} trees, JavaScript, trained on 2,400 synthetic scenarios)`,
    annual_harvest_l: Math.round(models.annual_harvest_l.predict(features)[0] * 100) / 100,
    tank_l: Math.round(models.tank_l.predict(features)[0] * 100) / 100,
    note: "ML estimates that approximate the simulator. The simulator values are the reference calculation.",
  };
}

/** Honest model report for GET /api/model-info (trains first if needed). */
export function modelInfo() {
  const { metrics, trainingMs, trainRows, testRows } = getModels();
  return {
    model: "Random Forest (JavaScript implementation in server/src/randomForest.js)",
    trees_per_target: N_TREES,
    seed: SEED,
    training_rows: trainRows,
    holdout_test_rows: testRows,
    training_time_ms: trainingMs,
    js_model_holdout_metrics: [metrics.annual_harvest_l, metrics.tank_l],
    corrected_python_paper_metrics: [
      { target: "Annual Harvest", model: "Random Forest (scikit-learn, 250 trees)", r2: 0.9958, mae_l: 2543.46, rmse_l: 3420.96 },
      { target: "Tank Target", model: "Random Forest (scikit-learn, 250 trees)", r2: 0.8425, mae_l: 991.89, rmse_l: 1364.64 },
    ],
    note:
      "The JS model is retrained in this app (100 trees, no feature scaling — " +
      "forests do not need it), so its holdout metrics differ slightly from the " +
      "corrected Python paper metrics. Both are measured on synthetic data and " +
      "show how well ML approximates the simulator, not real-world accuracy.",
  };
}
