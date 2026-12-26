/* Line comparison for Markdown revisions. Return the original text, including indentation. */
const Comparison = (() => {
  const split = value => value === '' ? [] : value.split(/\r\n?|\n/);

  function lines(before, after) {
    const a = split(before);
    const b = split(after);
    const rows = [];
    let start = 0, endA = a.length, endB = b.length;
    while (start < endA && start < endB && a[start] === b[start]) {
      rows.push({type:'same', text:a[start++]});
    }
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
      endA--;
      endB--;
    }

    // Keep the longest common subsequence table below 4 MiB. For very large
    // edits, show the unmatched middle as a replacement between the shared ends.
    const n = endA - start, m = endB - start, width = m + 1;
    let i = start, j = start;
    if (n && m && (n + 1) * width <= 1_000_000) {
      const score = new Uint32Array((n + 1) * width);
      const base = Math.min(n, m) + 1;
      for (let x = n - 1; x >= 0; x--) {
        // Break ties in favor of matching content over empty Markdown separators.
        const weight = base + (a[start + x].trim() ? 1 : 0);
        for (let y = m - 1; y >= 0; y--) {
          const k = x * width + y;
          score[k] = a[start + x] === b[start + y]
            ? weight + score[k + width + 1]
            : Math.max(score[k + width], score[k + 1]);
        }
      }
      while (i < endA && j < endB) {
        const k = (i - start) * width + j - start;
        if (a[i] === b[j]) {
          rows.push({type:'same', text:a[i++]});
          j++;
        } else if (score[k + width] >= score[k + 1]) rows.push({type:'removed', text:a[i++]});
        else rows.push({type:'added', text:b[j++]});
      }
    }
    while (i < endA) rows.push({type:'removed', text:a[i++]});
    while (j < endB) rows.push({type:'added', text:b[j++]});
    while (i < a.length) rows.push({type:'same', text:a[i++]});
    return rows;
  }
  return {lines};
})();
if (typeof module !== 'undefined') module.exports = Comparison;
