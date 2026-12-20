import type { Block } from "@/lib/content/article";

/** One non-heading block of body text: a paragraph, a list or a table (lib/content/article.ts). */
export function TextBlock({ block, className }: { block: Extract<Block, { heading: false }>; className?: string }) {
  if (block.items) {
    const items = block.items.map((item, i) => <li key={i}>{item}</li>);
    return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
  }
  if (!block.rows) return <p className={className}>{block.text}</p>;
  const [head = [], ...rows] = block.rows;
  return (
    <table className="texttable">
      <thead>
        <tr>{head.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
      </tbody>
    </table>
  );
}
