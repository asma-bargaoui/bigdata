// Shows a few sample rows. When the other side of the before/after pair shares enough columns,
// cells that changed, were added or were removed are highlighted.
const isEmpty = (v) => v === "" || v == null;

export default function SampleGrid({ rows, other = [], side }) {
  if (!rows.length) {
    return <p className="border border-dashed border-line px-4 py-6 text-sm text-ink-soft">No rows to show for this step.</p>;
  }
  const cols = Object.keys(rows[0]);
  const otherCols = other.length ? Object.keys(other[0]) : [];
  const overlap = cols.filter((c) => otherCols.includes(c)).length;
  const compare = overlap >= 3;

  const cellState = (row, i, c) => {
    if (!compare) return "plain";
    if (side === "before") {
      if (i >= other.length) return "removedRow";
      if (!otherCols.includes(c)) return "removedCol";
      return String(other[i][c]) !== String(row[c]) ? "old" : "plain";
    }
    if (!otherCols.includes(c)) return "added";
    return other[i] && String(other[i][c]) !== String(row[c]) ? "new" : "plain";
  };

  const style = {
    plain: "",
    added: "bg-added",
    new: "bg-added font-medium",
    old: "bg-cut text-cut-ink",
    removedCol: "bg-cut text-cut-ink line-through",
    removedRow: "bg-cut text-cut-ink line-through",
  };

  return (
    <div className="overflow-x-auto border border-line bg-panel">
      <table className="w-full border-collapse font-data text-[12px]">
        <thead>
          <tr className="border-b border-line text-left text-ink-soft">
            {cols.map((c) => {
              const s = compare && !otherCols.includes(c) ? (side === "after" ? "added" : "removedCol") : "plain";
              return (
                <th key={c} className={`whitespace-nowrap px-2.5 py-1.5 font-medium ${style[s]}`}>
                  {c}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {cols.map((c) => {
                const s = cellState(row, i, c);
                return (
                  <td key={c} className={`whitespace-nowrap px-2.5 py-1.5 ${style[s]}`}>
                    {isEmpty(row[c]) ? <span className="italic text-ink-soft">empty</span> : String(row[c])}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DiffLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-soft">
      <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 bg-added" /> Added or changed</span>
      <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 bg-cut" /> Removed or replaced</span>
    </div>
  );
}
