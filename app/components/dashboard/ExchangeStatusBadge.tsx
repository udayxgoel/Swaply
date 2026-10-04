import type { ExchangeStatus } from "../../features/exchanges/status";

const statusStyles: Record<
  ExchangeStatus,
  { label: string; bg: string; color: string }
> = {
  REQUESTED: {
    label: "Requested",
    bg: "#ffea8a",
    color: "#5c4300",
  },
  INVENTORY_RESERVED: {
    label: "Inventory Reserved",
    bg: "#c4e5cc",
    color: "#005c2a",
  },
  APPROVED: {
    label: "Approved",
    bg: "#c4e5cc",
    color: "#005c2a",
  },
  RETURN_PENDING: {
    label: "Return Pending",
    bg: "#ffea8a",
    color: "#5c4300",
  },
  RETURN_RECEIVED: {
    label: "Return Received",
    bg: "#e4e5e7",
    color: "#202223",
  },
  REPLACEMENT_FULFILLED: {
    label: "Replacement Shipped",
    bg: "#e4e5e7",
    color: "#202223",
  },
  COMPLETED: {
    label: "Completed",
    bg: "#c4e5cc",
    color: "#005c2a",
  },
  CANCELLED: {
    label: "Cancelled",
    bg: "#fed4d4",
    color: "#8a0000",
  },
  EXPIRED: {
    label: "Expired",
    bg: "#e4e5e7",
    color: "#5c5f62",
  },
  OUT_OF_STOCK: {
    label: "Out of Stock",
    bg: "#fed4d4",
    color: "#8a0000",
  },
  RETURN_REJECTED: {
    label: "Return Rejected",
    bg: "#fed4d4",
    color: "#8a0000",
  },
  FAILED: {
    label: "Failed",
    bg: "#fed4d4",
    color: "#8a0000",
  },
};

export function ExchangeStatusBadge({ status }: { status: ExchangeStatus | string }) {
  const config =
    statusStyles[status as ExchangeStatus] || {
      label: status,
      bg: "#e4e5e7",
      color: "#202223",
    };

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: "4px",
        fontSize: "12px",
        fontWeight: 500,
        backgroundColor: config.bg,
        color: config.color,
        lineHeight: "16px",
        whiteSpace: "nowrap",
      }}
    >
      {config.label}
    </span>
  );
}
