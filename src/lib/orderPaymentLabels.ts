import type { CustomerOrder, PaymentMethod } from "@/types";

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case "cod":
      return "Cash on delivery";
    case "jazzcash":
      return "JazzCash";
    case "easypaisa":
      return "EasyPaisa";
    case "jazzcash_transfer":
      return "JazzCash transfer";
    case "easypaisa_transfer":
      return "EasyPaisa transfer";
    default:
      return method;
  }
}

export function paymentStatusLabel(
  status: CustomerOrder["payment_status"]
): { label: string; tone: "ok" | "warn" | "bad" | "muted" } {
  switch (status) {
    case "completed":
      return { label: "Paid", tone: "ok" };
    case "pending":
      return { label: "Payment pending", tone: "warn" };
    case "failed":
      return { label: "Payment failed", tone: "bad" };
    case "refunded":
      return { label: "Refunded", tone: "muted" };
    default:
      return { label: "Payment", tone: "muted" };
  }
}
