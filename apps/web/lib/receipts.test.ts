import assert from "node:assert/strict";
import { test } from "node:test";
import { byDonor, financialYear, FORM_10BD_HEADER, form10bdRow, paiseToRupees, type Receipt } from "./receipts.ts";

test("financial year runs April to March on the India day", () => {
  assert.equal(financialYear("2026-04-01T00:00:00+05:30"), "2026-27");
  assert.equal(financialYear("2027-03-31T23:59:00+05:30"), "2026-27");
  // 19:00 UTC on 31 March is 00:30 IST on 1 April.
  assert.equal(financialYear("2027-03-31T19:00:00Z"), "2027-28");
  assert.equal(financialYear("2026-01-15"), "2025-26");
  assert.equal(financialYear("2099-12-31T00:00:00Z"), "2099-00");
});

test("paise to rupees without floating point", () => {
  assert.equal(paiseToRupees(10000), "100");
  assert.equal(paiseToRupees(12345), "123.45");
  assert.equal(paiseToRupees(1205), "12.05");
});

const receipt: Receipt = {
  id: "r1",
  receipt_number: "TSF/2026-27/000001",
  financial_year: "2026-27",
  donor_name: "Asha Devi",
  donor_address: "12 Main Road\nPune 411001",
  donor_email: null,
  amount_paise: 250050,
  received_at: "2026-05-01T10:00:00+05:30",
  mode: "electronic",
  donation_type: "others",
  created_at: "2026-05-02T10:00:00+05:30",
  voided_at: null,
  void_reason: null,
};

test("10BD row follows the template column order", () => {
  const row = form10bdRow(1, receipt, { reg_80g_number: "AAATT1234AF20231", reg_80g_valid_from: "2024-04-01" });
  assert.equal(row.length, FORM_10BD_HEADER.length);
  assert.deepEqual(row, [
    "1", "", "", "", "Section 80G", "AAATT1234AF20231", "01-04-2024", "Asha Devi", "12 Main Road, Pune 411001",
    "Others", "Electronic modes including account payee cheque/draft", "2500.50",
  ]);
  assert.equal(form10bdRow(2, receipt, { reg_80g_number: null, reg_80g_valid_from: null })[6], "");
});

test("10BE groups live receipts by donor", () => {
  const groups = byDonor([
    receipt,
    { ...receipt, id: "r2", donor_name: "asha  devi", donor_address: "12 main road pune 411001" },
    { ...receipt, id: "r3", voided_at: "2026-06-01", void_reason: "x" },
    { ...receipt, id: "r4", donor_name: "Someone Else" },
  ]);
  assert.deepEqual(groups.map((g) => g.map((r) => r.id)), [["r1", "r2"], ["r4"]]);
});

test("financial year turns at midnight IST, not midnight UTC, and accepts a Date", () => {
  // 18:29:59Z on 31 March is 23:59:59 IST; 18:30Z is 00:00 IST on 1 April.
  assert.equal(financialYear("2027-03-31T18:29:59Z"), "2026-27");
  assert.equal(financialYear("2027-03-31T18:30:00Z"), "2027-28");
  assert.equal(financialYear(new Date(Date.UTC(2026, 2, 31, 18, 29))), "2025-26");
  assert.equal(financialYear(new Date(Date.UTC(2026, 2, 31, 18, 30))), "2026-27");
  assert.equal(financialYear("2026-03-31T20:00:00-05:00"), "2026-27"); // 06:30 IST on 1 April
});

test("paise to rupees keeps small and large amounts exact", () => {
  assert.equal(paiseToRupees(0), "0");
  assert.equal(paiseToRupees(5), "0.05");
  assert.equal(paiseToRupees(99), "0.99");
  assert.equal(paiseToRupees(100), "1");
  assert.equal(paiseToRupees(110), "1.10");
  assert.equal(paiseToRupees(99_999_999_999), "999999999.99");
});
