import { ExchangeStatusBadge } from "./ExchangeStatusBadge";

export type ExchangeRowItem = {
  id: string;
  orderName: string;
  customerName: string;
  customerEmail?: string | null;
  itemTitle: string;
  originalSize: string;
  requestedSize: string;
  status: string;
  createdAt: Date | string;
};

export function ExchangeTable({ exchanges }: { exchanges: ExchangeRowItem[] }) {
  return (
    <div
      style={{
        backgroundColor: "#ffffff",
        borderRadius: "8px",
        border: "1px solid #e1e3e5",
        overflow: "hidden",
      }}
    >
      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            textAlign: "left",
            fontSize: "13px",
            fontFamily: "inherit",
          }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: "#f6f6f7",
                borderBottom: "1px solid #e1e3e5",
                color: "#6d7175",
                fontWeight: 600,
                fontSize: "12px",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              <th style={{ padding: "12px 16px" }}>Order</th>
              <th style={{ padding: "12px 16px" }}>Customer</th>
              <th style={{ padding: "12px 16px" }}>Product & Size</th>
              <th style={{ padding: "12px 16px" }}>Status</th>
              <th style={{ padding: "12px 16px" }}>Date</th>
              <th style={{ padding: "12px 16px", textAlign: "right" }}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {exchanges.map((exchange, idx) => (
              <tr
                key={exchange.id}
                style={{
                  borderBottom:
                    idx === exchanges.length - 1 ? "none" : "1px solid #e1e3e5",
                }}
              >
                <td style={{ padding: "12px 16px", fontWeight: 600, color: "#202223" }}>
                  {exchange.orderName}
                </td>
                <td style={{ padding: "12px 16px" }}>
                  <div style={{ fontWeight: 500, color: "#202223" }}>
                    {exchange.customerName}
                  </div>
                  {exchange.customerEmail ? (
                    <div style={{ fontSize: "12px", color: "#6d7175" }}>
                      {exchange.customerEmail}
                    </div>
                  ) : null}
                </td>
                <td style={{ padding: "12px 16px" }}>
                  <div style={{ fontWeight: 500, color: "#202223" }}>
                    {exchange.itemTitle}
                  </div>
                  <div style={{ fontSize: "12px", color: "#6d7175", marginTop: "2px" }}>
                    <span>{exchange.originalSize}</span> →{" "}
                    <span style={{ fontWeight: 600, color: "#008060" }}>
                      {exchange.requestedSize}
                    </span>
                  </div>
                </td>
                <td style={{ padding: "12px 16px" }}>
                  <ExchangeStatusBadge status={exchange.status} />
                </td>
                <td style={{ padding: "12px 16px", color: "#6d7175", fontSize: "12px" }}>
                  {formatRelativeDate(exchange.createdAt)}
                </td>
                <td style={{ padding: "12px 16px", textAlign: "right" }}>
                  <s-link href={`/app/exchanges/${exchange.id}`}>
                    <s-button variant="tertiary">View</s-button>
                  </s-link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatRelativeDate(dateInput: Date | string): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
