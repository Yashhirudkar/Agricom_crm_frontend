import test from "node:test";
import assert from "node:assert/strict";
import { formatQtyThreeDecimals, formatShipmentQty } from "./scheduleUtils.js";

test("formatQtyThreeDecimals always preserves 3 decimal places", () => {
  assert.equal(formatQtyThreeDecimals(22.67), "22.670");
  assert.equal(formatQtyThreeDecimals("22.6"), "22.600");
  assert.equal(formatQtyThreeDecimals(22), "22.000");
  assert.equal(formatQtyThreeDecimals(22.667), "22.667");
  assert.equal(formatQtyThreeDecimals(5.1), "5.100");
  assert.equal(formatQtyThreeDecimals(""), "");
  assert.equal(formatQtyThreeDecimals(null), "");
});

test("formatShipmentQty keeps existing 2-or-3 decimal behavior", () => {
  assert.equal(formatShipmentQty(22.67), "22.67");
  assert.equal(formatShipmentQty(22.667), "22.667");
  assert.equal(formatShipmentQty(22), "22.00");
});
