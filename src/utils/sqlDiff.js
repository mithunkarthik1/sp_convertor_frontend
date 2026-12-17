/**
 * Compute a side-by-side line diff between source SQL and converted PostgreSQL SQL
 * using LCS alignment, pairing adjacent removals/additions into modified rows.
 *
 * @param {string} sourceText
 * @param {string} targetText
 * @returns {{
 *   rows: Array<{
 *     type: 'same' | 'removed' | 'added' | 'modified',
 *     leftLineNo: number | null,
 *     leftText: string,
 *     rightLineNo: number | null,
 *     rightText: string,
 *   }>,
 *   stats: { added: number, removed: number, modified: number, unchanged: number }
 * }}
 */
export function computeSideBySideDiff(sourceText = '', targetText = '') {
  const leftLines = sourceText ? sourceText.replace(/\r\n?/g, '\n').split('\n') : [];
  const rightLines = targetText ? targetText.replace(/\r\n?/g, '\n').split('\n') : [];

  const m = leftLines.length;
  const n = rightLines.length;

  // Build LCS table (bounded nicely for typical stored procedures)
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    const leftTrimmed = leftLines[i].trim();
    for (let j = n - 1; j >= 0; j--) {
      if (leftLines[i] === rightLines[j] || (leftTrimmed && leftTrimmed === rightLines[j].trim())) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  // Collect raw opcodes first
  const ops = [];
  let i = 0;
  let j = 0;
  let leftLineNo = 1;
  let rightLineNo = 1;

  while (i < m && j < n) {
    const exactMatch = leftLines[i] === rightLines[j];
    const trimMatch = leftLines[i].trim() !== '' && leftLines[i].trim() === rightLines[j].trim();

    if (exactMatch || trimMatch) {
      ops.push({
        type: exactMatch ? 'same' : 'modified',
        leftLineNo: leftLineNo++,
        leftText: leftLines[i++],
        rightLineNo: rightLineNo++,
        rightText: rightLines[j++],
      });
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({
        type: 'removed',
        leftLineNo: leftLineNo++,
        leftText: leftLines[i++],
        rightLineNo: null,
        rightText: '',
      });
    } else {
      ops.push({
        type: 'added',
        leftLineNo: null,
        leftText: '',
        rightLineNo: rightLineNo++,
        rightText: rightLines[j++],
      });
    }
  }

  while (i < m) {
    ops.push({
      type: 'removed',
      leftLineNo: leftLineNo++,
      leftText: leftLines[i++],
      rightLineNo: null,
      rightText: '',
    });
  }

  while (j < n) {
    ops.push({
      type: 'added',
      leftLineNo: null,
      leftText: '',
      rightLineNo: rightLineNo++,
      rightText: rightLines[j++],
    });
  }

  // Pair contiguous removed + added blocks into side-by-side modified rows
  const rows = [];
  let idx = 0;
  while (idx < ops.length) {
    if (ops[idx].type === 'removed') {
      const removedBlock = [];
      while (idx < ops.length && ops[idx].type === 'removed') {
        removedBlock.push(ops[idx]);
        idx++;
      }
      const addedBlock = [];
      while (idx < ops.length && ops[idx].type === 'added') {
        addedBlock.push(ops[idx]);
        idx++;
      }

      const pairCount = Math.max(removedBlock.length, addedBlock.length);
      for (let k = 0; k < pairCount; k++) {
        const rem = removedBlock[k];
        const add = addedBlock[k];
        if (rem && add) {
          rows.push({
            type: 'modified',
            leftLineNo: rem.leftLineNo,
            leftText: rem.leftText,
            rightLineNo: add.rightLineNo,
            rightText: add.rightText,
          });
        } else if (rem) {
          rows.push(rem);
        } else if (add) {
          rows.push(add);
        }
      }
    } else {
      rows.push(ops[idx]);
      idx++;
    }
  }

  const stats = { added: 0, removed: 0, modified: 0, unchanged: 0 };
  for (const row of rows) {
    if (row.type === 'same') stats.unchanged++;
    else if (row.type === 'added') stats.added++;
    else if (row.type === 'removed') stats.removed++;
    else if (row.type === 'modified') stats.modified++;
  }

  return { rows, stats };
}
