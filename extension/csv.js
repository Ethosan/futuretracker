export function parseCsv(text, delimiter = ",") {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        if (ch === '"') {
          quoted = false;
        } else {
          cell += ch;
        }
      }
    } else {
      if (ch === '"') {
        quoted = true;
      } else {
        if (ch === delimiter) {
          row.push(cell);
          cell = "";
        } else {
          if (
            ch ===
              `
` ||
            ch === "\r"
          ) {
            if (
              ch === "\r" &&
              src[i + 1] ===
                `
`
            ) {
              i++;
            }
            row.push(cell);
            rows.push(row);
            row = [];
            cell = "";
          } else {
            cell += ch;
          }
        }
      }
    }
  }
  if (quoted) throw Error("Unfinished quoted CSV field.");
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
