export function MetricCard({
  label,
  value,
  subtitle,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
}) {
  return (
    <div
      style={{
        backgroundColor: "#ffffff",
        borderRadius: "6px",
        border: "1px solid #e1e3e5",
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div>
        <div
          style={{
            fontSize: "12px",
            fontWeight: 500,
            color: "#6d7175",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            marginBottom: "6px",
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: "20px",
            fontWeight: 600,
            color: "#202223",
            lineHeight: "24px",
          }}
        >
          {value}
        </div>
      </div>
      {subtitle ? (
        <div
          style={{
            fontSize: "12px",
            color: "#6d7175",
            marginTop: "8px",
          }}
        >
          {subtitle}
        </div>
      ) : null}
    </div>
  );
}
