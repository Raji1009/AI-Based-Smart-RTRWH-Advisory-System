/**
 * randomForest.js — a small Random Forest regressor written for this project.
 *
 * Why not an npm package? We tried `ml-random-forest`, but on this dataset
 * (2,400 rows of mostly continuous numbers) it took over two minutes to
 * train, which is unusable on a free hosting tier. This implementation uses
 * the standard trick that makes forests fast: each feature is first grouped
 * into at most 64 "bins" (like histogram bars), so finding the best split
 * only needs bin totals instead of re-sorting every value at every node.
 * Both forests (harvest + tank) train in a few seconds.
 *
 * How a Random Forest works (viva-friendly version):
 *   1. Build many decision trees (here: 100 per target).
 *   2. Each tree is trained on a bootstrap sample — 2,400 rows drawn WITH
 *      replacement from the training data, so every tree sees a slightly
 *      different dataset.
 *   3. At each split, a tree may only consider a random subset of features
 *      (here: 8 of 16), so the trees do not all make the same choices.
 *   4. A split is chosen to minimise squared error: it separates the rows
 *      into two groups whose target values are as "pure" (similar) as
 *      possible. Leaves predict the average target of their rows.
 *   5. The forest prediction is the average of all trees. Averaging many
 *      slightly-different trees cancels individual mistakes — that is why a
 *      forest beats a single decision tree.
 *
 * The seed is fixed, so the same dataset always produces the same model.
 */

/** Small seeded random-number generator (mulberry32) for reproducibility. */
function mulberry32(seed) {
  return function nextRandom() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * For each feature, choose up to `maxBins - 1` split thresholds at evenly
 * spaced quantiles of the training values. Binary (one-hot) features simply
 * get one threshold at 0.5.
 */
function makeThresholds(X, maxBins) {
  const featureCount = X[0].length;
  const thresholds = [];
  for (let f = 0; f < featureCount; f++) {
    const unique = [...new Set(X.map((row) => row[f]))].sort((a, b) => a - b);
    if (unique.length <= maxBins) {
      thresholds.push(unique.slice(0, -1).map((v, i) => (v + unique[i + 1]) / 2));
    } else {
      const cuts = [];
      for (let b = 1; b < maxBins; b++) {
        const value = unique[Math.floor((b * unique.length) / maxBins)];
        if (!cuts.length || value > cuts[cuts.length - 1]) cuts.push(value);
      }
      thresholds.push(cuts);
    }
  }
  return thresholds;
}

/** Convert every row to bin numbers (0..thresholds.length) per feature. */
function binMatrix(X, thresholds) {
  return X.map((row) => {
    const bins = new Uint8Array(row.length);
    for (let f = 0; f < row.length; f++) {
      const cuts = thresholds[f];
      let lo = 0;
      let hi = cuts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (row[f] <= cuts[mid]) hi = mid;
        else lo = mid + 1;
      }
      bins[f] = lo;
    }
    return bins;
  });
}

/**
 * Train a Random Forest.
 *   X: array of feature rows, y: array of target numbers (same length).
 * Returns { predict(rows) -> array of predicted numbers }.
 */
export function trainRandomForest(X, y, options = {}) {
  const {
    trees = 100,
    seed = 42,
    maxDepth = 20,
    minLeaf = 2,          // same idea as sklearn min_samples_leaf=2
    featuresPerSplit = 8, // random feature subset considered at each split
    maxBins = 64,
  } = options;

  const thresholds = makeThresholds(X, maxBins);
  const binned = binMatrix(X, thresholds);
  const featureCount = X[0].length;
  const rowCount = X.length;
  const random = mulberry32(seed);
  const forest = [];

  for (let t = 0; t < trees; t++) {
    // Bootstrap sample: draw rowCount row indexes WITH replacement.
    const bootstrap = Array.from(
      { length: rowCount },
      () => Math.floor(random() * rowCount)
    );

    const nodes = []; // flat array; each node points to left/right indexes

    const buildNode = (indices, depth) => {
      const nodeIndex = nodes.length;
      let sum = 0;
      let sumSq = 0;
      for (const i of indices) {
        sum += y[i];
        sumSq += y[i] * y[i];
      }
      const mean = sum / indices.length;
      nodes.push({ value: mean }); // leaf prediction (overwritten if we split)

      const sse = sumSq - (sum * sum) / indices.length; // squared error here
      if (depth >= maxDepth || indices.length <= minLeaf * 2 || sse <= 1e-9) {
        return nodeIndex;
      }

      // Shuffle feature order and consider only the first few (random subset).
      const features = [...Array(featureCount).keys()];
      for (let i = features.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [features[i], features[j]] = [features[j], features[i]];
      }

      let best = null;
      for (const f of features.slice(0, featuresPerSplit)) {
        const binCount = thresholds[f].length + 1;
        if (binCount < 2) continue;
        // Histogram of this node's rows over the feature's bins.
        const count = new Float64Array(binCount);
        const binSum = new Float64Array(binCount);
        const binSumSq = new Float64Array(binCount);
        for (const i of indices) {
          const b = binned[i][f];
          count[b] += 1;
          binSum[b] += y[i];
          binSumSq[b] += y[i] * y[i];
        }
        // Walk the bins left-to-right, scoring every possible split point.
        let leftCount = 0;
        let leftSum = 0;
        let leftSumSq = 0;
        for (let b = 0; b < binCount - 1; b++) {
          leftCount += count[b];
          leftSum += binSum[b];
          leftSumSq += binSumSq[b];
          const rightCount = indices.length - leftCount;
          if (leftCount < minLeaf || rightCount < minLeaf) continue;
          const rightSum = sum - leftSum;
          const rightSumSq = sumSq - leftSumSq;
          const splitSse =
            leftSumSq - (leftSum * leftSum) / leftCount +
            (rightSumSq - (rightSum * rightSum) / rightCount);
          if (!best || splitSse < best.sse) best = { feature: f, bin: b, sse: splitSse };
        }
      }

      if (!best || best.sse >= sse - 1e-9) return nodeIndex; // no useful split

      const left = [];
      const right = [];
      for (const i of indices) {
        (binned[i][best.feature] <= best.bin ? left : right).push(i);
      }
      if (!left.length || !right.length) return nodeIndex;

      nodes[nodeIndex].feature = best.feature;
      nodes[nodeIndex].threshold = thresholds[best.feature][best.bin];
      nodes[nodeIndex].left = buildNode(left, depth + 1);
      nodes[nodeIndex].right = buildNode(right, depth + 1);
      return nodeIndex;
    };

    buildNode(bootstrap, 0);
    forest.push(nodes);
  }

  return {
    /** Average prediction of all trees for each input row. */
    predict(rowsToPredict) {
      return rowsToPredict.map((row) => {
        let total = 0;
        for (const nodes of forest) {
          let node = nodes[0];
          while (node.feature !== undefined) {
            node = nodes[row[node.feature] <= node.threshold ? node.left : node.right];
          }
          total += node.value;
        }
        return total / forest.length;
      });
    },
  };
}
