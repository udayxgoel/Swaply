import React from "react";

export function EmptyState({
  title = "No exchanges yet",
  description = "When a customer requests an exchange, it will appear here.",
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      style={{
        backgroundColor: "#ffffff",
        borderRadius: "8px",
        border: "1px solid #e1e3e5",
        padding: "48px 24px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        margin: "16px 0",
      }}
    >
      <h3
        style={{
          fontSize: "16px",
          fontWeight: 600,
          color: "#202223",
          margin: "0 0 4px 0",
        }}
      >
        {title}
      </h3>
      <p
        style={{
          fontSize: "13px",
          color: "#6d7175",
          maxWidth: "400px",
          margin: "0 0 16px 0",
          lineHeight: "1.4",
        }}
      >
        {description}
      </p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
