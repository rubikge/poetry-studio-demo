/**
 * Compute a simple line-level diff between two multi-line texts using LCS.
 * Returns an array of { type: "same" | "add" | "remove", text: string }.
 */
export function diffLines(oldText = "", newText = "") {
  const a = String(oldText).split("\n");
  const b = String(newText).split("\n");
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "remove", text: a[i] });
      i += 1;
    } else {
      out.push({ type: "add", text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    out.push({ type: "remove", text: a[i] });
    i += 1;
  }
  while (j < n) {
    out.push({ type: "add", text: b[j] });
    j += 1;
  }
  return out;
}
