import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizePiDeclaration,
  sanitizePiRemarks,
} from "./proformaTextUtils.js";

test("sanitizePiDeclaration strips legacy auto-generated origin certification", () => {
  assert.equal(sanitizePiDeclaration(null), "");
  assert.equal(sanitizePiDeclaration(undefined), "");
  assert.equal(
    sanitizePiDeclaration(
      "WE HEREBY CERTIFY THAT THE GOODS SUPPLIED ARE OF 100% MOLDOVA ORIGIN.",
    ),
    "",
  );
  assert.equal(
    sanitizePiDeclaration(
      "we hereby certify that the goods supplied are of 100% India origin",
    ),
    "",
  );
  assert.equal(
    sanitizePiDeclaration("CUSTOM PI DECLARATION"),
    "CUSTOM PI DECLARATION",
  );
});

test("sanitizePiRemarks strips legacy Sales Contract cancellation note", () => {
  assert.equal(sanitizePiRemarks(null), "");
  assert.equal(
    sanitizePiRemarks(
      "IF BUYER CANCEL THE CONTRACT, THE MARKET PRICE DIFFERENCE WILL BE PAID\nBY BUYER TO SELLER ACCOUNT WITHIN 2 DAYS OF CANCELLATION OF THE CONTRACT",
    ),
    "",
  );
  assert.equal(
    sanitizePiRemarks(
      "REMARKS: IF BUYER CANCEL THE CONTRACT, THE MARKET PRICE DIFFERENCE WILL BE PAID BY BUYER TO SELLER ACCOUNT WITHIN 2 DAYS OF CANCELLATION OF THE CONTRACT.",
    ),
    "",
  );
  assert.equal(
    sanitizePiRemarks("CUSTOM PI REMARKS"),
    "CUSTOM PI REMARKS",
  );
});
