import { MAX_AMOUNT, parsePaymentRequest, validateAmount } from "./parser";

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures++;
    console.error(`FAIL ${name}: got ${a}, want ${e}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

// --- parsing ---------------------------------------------------------
check("parses R prefix", parsePaymentRequest("send R500 to Mama"), { amount: 500, recipient: "Mama" });
check("parses without prefix", parsePaymentRequest("send 500 to Mama"), { amount: 500, recipient: "Mama" });
check("parses decimals", parsePaymentRequest("send R25.50 to Uncle Sipho"), { amount: 25.5, recipient: "Uncle Sipho" });
check("is case insensitive", parsePaymentRequest("SEND r75 TO mom"), { amount: 75, recipient: "mom" });
check("tolerates extra spaces", parsePaymentRequest("send   R500   to   Mama"), { amount: 500, recipient: "Mama" });
check("parses pay recipient first", parsePaymentRequest("pay Mama R500"), { amount: 500, recipient: "Mama" });
check("parses pay multi-word recipient", parsePaymentRequest("pay Uncle Sipho 25.50"), { amount: 25.5, recipient: "Uncle Sipho" });
check("parses transfer phrasing", parsePaymentRequest("transfer R120 to Bob"), { amount: 120, recipient: "Bob" });
check("rejects greeting", parsePaymentRequest("hello"), null);
check("rejects missing recipient", parsePaymentRequest("send R500 to "), null);
check("rejects missing amount", parsePaymentRequest("send to Mama"), null);

// --- validation ------------------------------------------------------
check("accepts 0.01", validateAmount(0.01), null);
check("accepts whole amounts", validateAmount(500), null);
check("rejects zero", validateAmount(0), "The amount must be more than R0.");
check("rejects negative", validateAmount(-5), "The amount must be more than R0.");
check("rejects 3 decimals", validateAmount(50.999), "Use at most 2 decimal places, e.g. R50.50");
check(
  "rejects above limit",
  validateAmount(MAX_AMOUNT + 1),
  `That's over the R${MAX_AMOUNT.toLocaleString("en-ZA")} per-transfer limit.`
);
check("float precision: 0.07 ok", validateAmount(0.07), null);
check("float precision: 1.15 ok", validateAmount(1.15), null);

if (failures > 0) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log("\nAll parser tests passed");
