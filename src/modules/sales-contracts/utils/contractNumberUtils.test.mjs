import test from "node:test";
import assert from "node:assert/strict";
import {
  doesContractNumberMatchSeller,
  isAutoContractSellerName,
  isContractNumberLockedForEdit,
  mergeSellerOptions,
  normalizeEntityName,
  resolveSellerFromEnquiry,
} from "./contractNumberUtils.js";

test("normalizeEntityName normalizes punctuation and Private Limited suffix", () => {
  assert.equal(normalizeEntityName("Agricom Impex Pvt. Ltd."), "AGRICOM IMPEX PVT LTD");
  assert.equal(normalizeEntityName("Agricom Impex Private Limited"), "AGRICOM IMPEX PVT LTD");
  assert.equal(normalizeEntityName("  agricom impex  "), "AGRICOM IMPEX");
});

test("isAutoContractSellerName identifies configured Agricom sellers only", () => {
  assert.equal(isAutoContractSellerName("AGRICOM IMPEX"), true);
  assert.equal(isAutoContractSellerName("AGRICOM IMPEX PVT LTD"), true);
  assert.equal(isAutoContractSellerName("Agricom Impex Private Limited"), true);
  assert.equal(isAutoContractSellerName("Agricom Impex Pvt. Ltd."), true);
  assert.equal(isAutoContractSellerName("ACE TRADE LINK"), false);
  assert.equal(isAutoContractSellerName("AGRICOM IMPEX RUS LLC"), false);
});

test("mergeSellerOptions prioritizes EXPORTER/SELLER list and deduplicates by id", () => {
  const exporters = [
    { id: 431, entityName: "AGRICOM IMPEX", linkedCompanyId: 2 },
    { id: 4590, entityName: "AGRICOM IMPEX PVT LTD", linkedCompanyId: 1 },
  ];
  const fallback = [
    { id: 4590, entityName: "AGRICOM IMPEX PVT LTD", linkedCompanyId: 1 },
    { id: 4624, entityName: "ACE TRADE LINK", linkedCompanyId: 5 },
    { id: 4744, entityName: "AGRICOM IMPEX", linkedCompanyId: 2 },
  ];

  const merged = mergeSellerOptions(exporters, fallback);
  assert.deepEqual(
    merged.map((m) => m.id),
    [431, 4590, 4624, 4744],
  );
});

test("resolveSellerFromEnquiry matches EXPORTER seller by linkedCompanyId and company name", () => {
  const exporters = [
    { id: 431, entityName: "AGRICOM IMPEX", linkedCompanyId: 2 },
    { id: 4590, entityName: "AGRICOM IMPEX PVT LTD", linkedCompanyId: 1 },
  ];
  const enquiry = { id: "enq-138", companyId: 1, company: { id: 1, name: "Agricom Impex Pvt. Ltd.", legalName: "Agricom Impex Private Limited" } };

  assert.deepEqual(
    resolveSellerFromEnquiry(enquiry, exporters, [], { id: 1, name: "Agricom Impex Pvt. Ltd.", legalName: "Agricom Impex Private Limited" }, "1"),
    {
      sellerId: 4590,
      sellerCompanyId: 1,
      sellerName: "AGRICOM IMPEX PVT LTD",
    },
  );

  // When active workspace is company 2 (Agricom Impex), resolve 431
  assert.deepEqual(
    resolveSellerFromEnquiry(enquiry, exporters, [], { id: 2, name: "Agricom Impex", legalName: "Agricom Impex" }, "2"),
    {
      sellerId: 431,
      sellerCompanyId: 2,
      sellerName: "AGRICOM IMPEX",
    },
  );

  // Even without linkedCompanyId, normalized name matching resolves AGRICOM IMPEX PVT LTD
  const exportersWithoutLinks = [
    { id: 431, entityName: "AGRICOM IMPEX", linkedCompanyId: null },
    { id: 4590, entityName: "AGRICOM IMPEX PVT LTD", linkedCompanyId: null },
  ];
  assert.deepEqual(
    resolveSellerFromEnquiry(enquiry, exportersWithoutLinks, [], null, null),
    {
      sellerId: 4590,
      sellerCompanyId: null,
      sellerName: "AGRICOM IMPEX PVT LTD",
    },
  );
});

test("isContractNumberLockedForEdit locks Enquiry-linked Agricom contracts and keeps manual contracts editable", () => {
  assert.equal(
    isContractNumberLockedForEdit({
      isEdit: true,
      enquiryId: "1543bbe5-a236-4727-9726-31b414871f03",
      sellerName: "AGRICOM IMPEX PVT LTD",
    }),
    true,
  );
  assert.equal(
    isContractNumberLockedForEdit({
      isEdit: true,
      enquiryId: "09753598-eda5-4029-9a4d-9c1dcf579e66",
      sellerName: "AGRICOM IMPEX",
    }),
    true,
  );
  // Direct Sales Contract (manual) remains editable
  assert.equal(
    isContractNumberLockedForEdit({
      isEdit: true,
      enquiryId: null,
      sellerName: "AGRICOM IMPEX PVT LTD",
    }),
    false,
  );
  // Non-Agricom seller remains editable
  assert.equal(
    isContractNumberLockedForEdit({
      isEdit: true,
      enquiryId: "enq-1",
      sellerName: "ACE TRADE LINK",
    }),
    false,
  );
});

test("doesContractNumberMatchSeller checks prefix and FY against seller config", () => {
  assert.equal(
    doesContractNumberMatchSeller("FA.1912627", "AGRICOM IMPEX PVT LTD", "2026-2027"),
    false,
  );
  assert.equal(
    doesContractNumberMatchSeller("AGPL.15012627", "AGRICOM IMPEX PVT LTD", "2026-2027"),
    true,
  );
  assert.equal(
    doesContractNumberMatchSeller("FA.1912627", "AGRICOM IMPEX", "2026-2027"),
    true,
  );
});
