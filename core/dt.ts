// Felzenszwalb–Huttenlocher squared Euclidean distance transform, separable (1D pass on columns,
// then rows). Used to find pockets (§2.5) and, once extract.ts exists, court cores (§3.3).
const INF = 1e20;

function dt1d(f: Float64Array, n: number): Float64Array {
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const vk = v[k]!;
    d[q] = (q - vk) * (q - vk) + f[vk]!;
  }
  return d;
}

// `feature` is a binary mask (1 = distance-0 source, e.g. SOLID). Returns squared distances in
// cell units — sqrt and multiply by cell size for feet.
export function distanceTransform2D(feature: Uint8Array, cols: number, rows: number): Float64Array {
  const g = new Float64Array(cols * rows);
  for (let i = 0; i < g.length; i++) g[i] = feature[i] ? 0 : INF;

  const colBuf = new Float64Array(rows);
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) colBuf[y] = g[y * cols + x]!;
    const d = dt1d(colBuf, rows);
    for (let y = 0; y < rows; y++) g[y * cols + x] = d[y]!;
  }

  const rowBuf = new Float64Array(cols);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) rowBuf[x] = g[y * cols + x]!;
    const d = dt1d(rowBuf, cols);
    for (let x = 0; x < cols; x++) g[y * cols + x] = d[x]!;
  }

  return g;
}
