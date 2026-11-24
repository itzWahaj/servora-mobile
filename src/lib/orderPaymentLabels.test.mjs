import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Mirror of orderPaymentLabels.ts for Node's built-in test runner (no TS loader).
function paymentMethodLabel(method) {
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

function paymentStatusLabel(status) {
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

describe("order payment labels", () => {
  it("labels COD", () => {
    assert.equal(paymentMethodLabel("cod"), "Cash on delivery");
  });
  it("marks completed payments as Paid", () => {
    assert.deepEqual(paymentStatusLabel("completed"), {
      label: "Paid",
      tone: "ok",
    });
  });
  it("marks pending payments", () => {
    assert.equal(paymentStatusLabel("pending").tone, "warn");
  });
});
