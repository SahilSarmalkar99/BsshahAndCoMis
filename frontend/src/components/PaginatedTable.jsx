import React, { useEffect, useState } from "react";

function flattenRows(children, output = []) {
  React.Children.forEach(children, child => {
    if (!child) return;
    if (Array.isArray(child)) return flattenRows(child, output);
    if (React.isValidElement(child) && child.type === React.Fragment) {
      flattenRows(child.props.children, output);
      return;
    }
    output.push(child);
  });
  return output;
}

export default function PaginatedTable({ children, defaultPageSize = 10, pageSizeOptions = [10, 25, 50], scrollMaxHeight = "min(58vh, 600px)", scrollable = true, ...tableProps }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const tableChildren = React.Children.toArray(children);
  const bodyIndex = tableChildren.findIndex(child => React.isValidElement(child) && child.type === "tbody");
  const body = bodyIndex >= 0 ? tableChildren[bodyIndex] : null;
  const allRows = body ? flattenRows(body.props.children) : [];
  const dataRows = allRows
    .filter(row => React.isValidElement(row) && row.type === "tr")
    // Voucher numbers / database IDs are not guaranteed to be unique in imported Tally data.
    // Give every rendered row a unique key within this table while retaining its source key.
    .map((row, index) => React.cloneElement(row, { key: `paginated-row-${index}-${String(row.key ?? "row")}` }));
  const total = dataRows.length;
  useEffect(() => { setPage(1); }, [total, pageSize]);

  if (bodyIndex < 0) return <div className="global-table-shell"><div className="global-table-scroll" role="region" aria-label="Scrollable records table" tabIndex={0} style={scrollMaxHeight ? { maxHeight: scrollMaxHeight } : undefined}><table {...tableProps}>{children}</table></div></div>;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const visibleRows = total > pageSize ? dataRows.slice(start, start + pageSize) : dataRows;
  const updatedBody = React.cloneElement(body, {}, visibleRows);
  tableChildren[bodyIndex] = updatedBody;

  return <div className="global-table-shell">
    <div className={`global-table-scroll${scrollable ? " is-scrollable" : ""}`} role="region" aria-label="Scrollable records table" tabIndex={0} style={scrollMaxHeight ? { maxHeight: scrollMaxHeight } : undefined}>
      {React.cloneElement(<table>{children}</table>, tableProps, tableChildren)}
    </div>
    {total > 0 && <div className="global-table-pagination">
      <span className="global-table-pagination-info">Showing <strong>{Math.min(start + 1, total)}–{Math.min(start + visibleRows.length, total)}</strong> of <strong>{total}</strong> records</span>
      <div className="global-table-pagination-controls">
        <label>Rows per page
          <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
            {pageSizeOptions.map(size => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <button type="button" disabled={currentPage <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} aria-label="Previous page">Previous</button>
        <span>Page {currentPage} of {totalPages}</span>
        <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(value => Math.min(totalPages, value + 1))} aria-label="Next page">Next</button>
      </div>
    </div>}
  </div>;
}
