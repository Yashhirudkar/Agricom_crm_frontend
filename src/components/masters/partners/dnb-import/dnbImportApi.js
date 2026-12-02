import axiosClient from "@/lib/axios";
import { normalizeCountryName } from "@/lib/countryUtils";

export const RISK_FACTOR_STYLES = {
  LOW: {
    label: "🟢 Low Risk",
    bg: "bg-[#DCFCE7]",
    text: "text-[#15803D]",
    border: "border-[#86EFAC]",
    activeRing: "ring-2 ring-emerald-500",
  },
  MODERATE: {
    label: "🟡 Moderate Risk",
    bg: "bg-[#FEF3C7]",
    text: "text-[#B45309]",
    border: "border-[#FDE68A]",
    activeRing: "ring-2 ring-amber-500",
  },
  HIGH: {
    label: "🔴 High Risk",
    bg: "bg-[#FEE2E2]",
    text: "text-[#B91C1C]",
    border: "border-[#FCA5A5]",
    activeRing: "ring-2 ring-red-500",
  },
  UNKNOWN: {
    label: "⚪ Not Assessed",
    bg: "bg-gray-100",
    text: "text-gray-600",
    border: "border-gray-200",
    activeRing: "ring-2 ring-gray-400",
  },
};

export const FAILURE_SCORE_MAPPINGS = [
  {
    rangeStr: "90 – 100",
    min: 90,
    max: 100,
    key: "VERY_LOW",
    label: "🟢 Very Low",
    riskLevel: "Very Low Risk",
    riskFactor: "LOW",
    meaning: "Strong buyer",
    action: "Credit can be considered",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
    cardClass: "bg-emerald-50/90 border-emerald-300 text-emerald-950",
  },
  {
    rangeStr: "75 – 89",
    min: 75,
    max: 89,
    key: "LOW",
    label: "🟢 Low",
    riskLevel: "Low Risk",
    riskFactor: "LOW",
    meaning: "Good buyer",
    action: "Normal due diligence",
    badgeClass: "bg-green-100 text-green-800 border-green-300",
    cardClass: "bg-green-50/90 border-green-300 text-green-950",
  },
  {
    rangeStr: "60 – 74",
    min: 60,
    max: 74,
    key: "MODERATE_LOW",
    label: "🟡 Moderate-Low",
    riskLevel: "Moderate-Low Risk",
    riskFactor: "MODERATE",
    meaning: "Acceptable buyer",
    action: "Control credit exposure",
    badgeClass: "bg-yellow-100 text-yellow-800 border-yellow-300",
    cardClass: "bg-yellow-50/90 border-yellow-300 text-yellow-950",
  },
  {
    rangeStr: "40 – 59",
    min: 40,
    max: 59,
    key: "MODERATE",
    label: "🟠 Moderate",
    riskLevel: "Moderate Risk",
    riskFactor: "MODERATE",
    meaning: "Average risk",
    action: "Prefer Advance / CAD or limited credit",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
    cardClass: "bg-amber-50/90 border-amber-300 text-amber-950",
  },
  {
    rangeStr: "20 – 39",
    min: 20,
    max: 39,
    key: "HIGH",
    label: "🔴 High",
    riskLevel: "High Risk",
    riskFactor: "HIGH",
    meaning: "High default risk",
    action: "Avoid significant unsecured credit",
    badgeClass: "bg-red-100 text-red-800 border-red-300",
    cardClass: "bg-red-50/90 border-red-300 text-red-950",
  },
  {
    rangeStr: "1 – 19",
    min: 1,
    max: 19,
    key: "VERY_HIGH",
    label: "🔴 Very High",
    riskLevel: "Very High Risk",
    riskFactor: "HIGH",
    meaning: "Extremely high default risk",
    action: "Do not give open credit",
    badgeClass: "bg-rose-900 text-white border-rose-950",
    cardClass: "bg-rose-100/90 border-rose-300 text-rose-950",
  },
  {
    rangeStr: "0 / No Score",
    min: 0,
    max: 0,
    key: "UNKNOWN",
    label: "⚪ Unknown",
    riskLevel: "Unknown Risk",
    riskFactor: "MODERATE",
    meaning: "Insufficient data",
    action: "Manual assessment required",
    badgeClass: "bg-gray-100 text-gray-700 border-gray-300",
    cardClass: "bg-gray-50 border-gray-200 text-gray-800",
  },
];

export const getFailureScoreMapping = (scoreVal) => {
  if (scoreVal === null || scoreVal === undefined || scoreVal === "") return FAILURE_SCORE_MAPPINGS[6];
  const num = parseInt(scoreVal, 10);
  if (Number.isNaN(num)) {
    const found = FAILURE_SCORE_MAPPINGS.find((m) => m.key === String(scoreVal).toUpperCase());
    if (found) return found;
    return FAILURE_SCORE_MAPPINGS[6];
  }
  if (num >= 90) return FAILURE_SCORE_MAPPINGS[0];
  if (num >= 75) return FAILURE_SCORE_MAPPINGS[1];
  if (num >= 60) return FAILURE_SCORE_MAPPINGS[2];
  if (num >= 40) return FAILURE_SCORE_MAPPINGS[3];
  if (num >= 20) return FAILURE_SCORE_MAPPINGS[4];
  if (num >= 1) return FAILURE_SCORE_MAPPINGS[5];
  return FAILURE_SCORE_MAPPINGS[6];
};

export const DNB_IMPORT_ALLOWED_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "pdf"];
export const DNB_IMPORT_ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
];
export const DNB_IMPORT_MAX_BYTES = 10 * 1024 * 1024;

export function validateDnbImportFile(file) {
  if (!file) {
    return "No file selected. Please choose or paste a D&B report image or PDF.";
  }

  const fileName = String(file.name || "").toLowerCase();
  const ext = fileName.includes(".") ? fileName.split(".").pop() : "";
  const mime = String(file.type || "").toLowerCase();

  const validMime = DNB_IMPORT_ALLOWED_MIME_TYPES.includes(mime);
  const validExt = DNB_IMPORT_ALLOWED_EXTENSIONS.includes(ext);

  if (!validMime && !validExt) {
    return "Unsupported file format. Please use PNG, JPG, JPEG, WEBP, or PDF.";
  }

  if (file.size === 0) {
    return "The selected file is empty. Please choose a valid D&B report.";
  }

  if (file.size > DNB_IMPORT_MAX_BYTES) {
    return "File size exceeds maximum allowed limit of 10MB.";
  }

  return null;
}

export function extractClipboardImportFile(clipboardData) {
  if (!clipboardData) return null;

  const items = Array.from(clipboardData.items || []);
  for (const item of items) {
    if (item.kind === "file") {
      const blob = item.getAsFile();
      if (blob && (blob.type.startsWith("image/") || blob.type === "application/pdf")) {
        const ext = blob.type === "application/pdf"
          ? "pdf"
          : blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const fileName = blob.name && blob.name !== "image.png"
          ? blob.name
          : `pasted-dnb-report-${Date.now()}.${ext}`;
        return new File([blob], fileName, {
          type: blob.type || "image/png",
          lastModified: Date.now(),
        });
      }
    }
  }

  const files = Array.from(clipboardData.files || []);
  if (files.length > 0) {
    return files[0];
  }

  return null;
}

export function formatInrPreview(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return "₹0";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

export function formatExchangeRatePreview(rate, currency) {
  if (!rate || !currency) return null;
  const formattedRate = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(Number(rate));
  return `1 ${currency} = ₹${formattedRate}`;
}

export async function compressDnbImageFile(file) {
  if (!file || !file.type?.startsWith("image/")) return file;
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;
        const maxDim = 1920;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob && blob.size < file.size) {
              const baseName = (file.name || "dnb-report").replace(/\.[^.]+$/, "");
              const compressedFile = new File([blob], `${baseName}.jpg`, {
                type: "image/jpeg",
                lastModified: Date.now(),
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function buildDnbReportFormData(fields, file, options = {}) {
  const formData = new FormData();
  if (file) {
    const fileToUpload = await compressDnbImageFile(file);
    formData.append("file", fileToUpload);
  }

  const todayIso = new Date().toISOString().split("T")[0];
  const reportDate =
    fields?.reportDate && String(fields.reportDate).trim()
      ? String(fields.reportDate).trim()
      : todayIso;
  formData.append("reportDate", reportDate);

  const hasVal = (v) => v !== undefined && v !== null && String(v).trim() !== "";
  const isUpdate = Boolean(options.isUpdate);

  if (hasVal(fields?.riskFactor)) {
    const normalizedRisk = String(fields.riskFactor).toUpperCase().trim();
    if (["LOW", "MODERATE", "HIGH"].includes(normalizedRisk)) {
      formData.append("riskFactor", normalizedRisk);
    }
  } else if (isUpdate) {
    formData.append("riskFactor", "");
  }

  if (hasVal(fields?.creditLimit)) {
    formData.append("creditLimit", String(fields.creditLimit).trim());
  } else if (isUpdate) {
    formData.append("creditLimit", "");
  }

  if (hasVal(fields?.annualTurnover)) {
    formData.append("annualTurnover", String(fields.annualTurnover).trim());
  } else if (isUpdate) {
    formData.append("annualTurnover", "");
  }

  if (hasVal(fields?.failureScore)) {
    formData.append("failureScore", String(fields.failureScore).trim());
  } else if (isUpdate) {
    formData.append("failureScore", "");
  }

  if (hasVal(fields?.paydex)) {
    formData.append("paydex", String(fields.paydex).trim());
  } else if (isUpdate) {
    formData.append("paydex", "");
  }

  if (hasVal(fields?.dnbRating)) {
    formData.append("dnbRating", String(fields.dnbRating).toUpperCase().trim());
  } else if (isUpdate) {
    formData.append("dnbRating", "");
  }

  const extractedData = options.extractedData ?? fields?.extractedData;
  if (extractedData && typeof extractedData === "object") {
    formData.append("extractedData", JSON.stringify(extractedData));
  }

  const source = options.source || fields?.source || "MANUAL";
  formData.append("source", source);

  return formData;
}

const makeManualField = (value = null) => ({
  value,
  confidence: value !== null && value !== "" ? 100 : 0,
  source: "MANUAL",
  rawText: null,
  needsReview: false,
});

export function createEmptyExtractedReport() {
  return {
    companyInfo: {
      companyName: makeManualField(),
      tradeName: makeManualField(),
      dunsNumber: makeManualField(),
      registrationNumber: makeManualField(),
      vatNumber: makeManualField(),
      legalForm: makeManualField(),
      ownership: makeManualField(),
      companyStatus: makeManualField(),
      headquarters: makeManualField(),
      branchIndicator: makeManualField(),
    },
    address: {
      fullAddress: makeManualField(),
      street: makeManualField(),
      area: makeManualField(),
      city: makeManualField(),
      stateProvince: makeManualField(),
      country: makeManualField(),
      postalCode: makeManualField(),
    },
    contact: {
      phone: makeManualField(),
      mobile: makeManualField(),
      email: makeManualField(),
      website: makeManualField(),
      fax: makeManualField(),
    },
    business: {
      lineOfBusiness: makeManualField(),
      industry: makeManualField(),
      businessDescription: makeManualField(),
      sicCode: makeManualField(),
      naicsCode: makeManualField(),
    },
    financial: {
      annualSalesOriginal: makeManualField(),
      originalCurrency: makeManualField(),
      annualSalesInr: makeManualField(),
      exchangeRate: null,
      exchangeRateDate: null,
      exchangeRateSource: null,
      detectedValueDisplay: null,
      latestFinancialDate: makeManualField(),
    },
    employees: {
      employeeCount: makeManualField(),
    },
    companyAge: {
      yearEstablished: makeManualField(),
      incorporationDate: makeManualField(),
    },
    risk: {
      dnbRating: makeManualField(),
      failureScore: makeManualField(),
      paydex: makeManualField(),
      delinquencyScore: makeManualField(),
      financialStressScore: makeManualField(),
      creditLimitOriginal: makeManualField(),
      creditLimitCurrency: makeManualField(),
      creditLimitInr: makeManualField(),
      riskClass: makeManualField(),
      riskRecommendation: makeManualField(),
    },
    parent: {
      parentCompany: makeManualField(),
      globalParent: makeManualField(),
      ultimateParent: makeManualField(),
    },
    directors: [],
    additional: {
      importExportStatus: makeManualField(),
      ownershipType: makeManualField(),
      publicPrivate: makeManualField(),
      numberOfBranches: makeManualField(),
      legalEvents: makeManualField(),
      bankruptcyStatus: makeManualField(),
      businessActivity: makeManualField(),
    },
  };
}

export function updateExtractedReportField(
  report,
  section,
  key,
  nextValue,
  fieldType = "text"
) {
  const baseReport = report || createEmptyExtractedReport();
  if (section === "directors" && Array.isArray(nextValue)) {
    return {
      ...baseReport,
      directors: nextValue,
    };
  }

  const existingSection = baseReport[section] || {};
  const currentField = existingSection[key] || makeManualField();

  const isNumeric = fieldType === "number" || typeof currentField.value === "number";
  let finalVal;
  if (isNumeric) {
    if (nextValue === "" || nextValue === null || nextValue === undefined) {
      finalVal = null;
    } else {
      const parsed = Number(nextValue);
      finalVal = Number.isNaN(parsed) ? null : parsed;
    }
  } else {
    finalVal = nextValue === "" || nextValue === undefined ? null : nextValue;
  }

  const nextSection = {
    ...existingSection,
    [key]: {
      ...currentField,
      value: finalVal,
      confidence: finalVal !== null && finalVal !== "" ? 100 : 0,
      needsReview: false,
    },
  };

  if (section === "financial" && (key === "annualSalesOriginal" || key === "originalCurrency")) {
    const amt = nextSection.annualSalesOriginal?.value;
    const cur = String(nextSection.originalCurrency?.value || "").toUpperCase().trim();
    const rate = cur === "INR" ? 1 : Number(existingSection.exchangeRate);
    if (key === "originalCurrency" && cur) {
      nextSection.originalCurrency = {
        ...nextSection.originalCurrency,
        value: cur,
      };
      if (cur === "INR") {
        nextSection.exchangeRate = 1;
      }
    }
    if (
      amt !== null &&
      amt !== undefined &&
      Number.isFinite(Number(amt)) &&
      Number.isFinite(rate) &&
      rate > 0
    ) {
      nextSection.annualSalesInr = {
        ...(existingSection.annualSalesInr || makeManualField()),
        value: Math.round(Number(amt) * rate * 100) / 100,
        confidence: 100,
        needsReview: false,
      };
      nextSection.detectedValueDisplay = cur ? `${amt} ${cur}` : String(amt);
    }
  }

  return {
    ...baseReport,
    [section]: nextSection,
  };
}

export async function extractDnbAnnualSales(file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await axiosClient.post(
    "/masters/partners/dnb-import/extract-annual-sales",
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      skipToast: true,
      timeout: 60000,
    }
  );

  return response.data;
}

export async function extractDnbFullReport(file, excludePartnerId = null) {
  const formData = new FormData();
  formData.append("file", file);

  const query = excludePartnerId
    ? `?excludePartnerId=${encodeURIComponent(excludePartnerId)}`
    : "";

  const response = await axiosClient.post(
    `/masters/partners/dnb-import/extract-report${query}`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      skipToast: true,
      timeout: 90000,
    }
  );

  return response.data;
}

const RISK_CLASS_DEFAULT_SCORE = {
  LOW: 82,
  MODERATE: 50,
  HIGH: 30,
};

export const DNB_CONFIDENCE_REVIEW_THRESHOLD = 80;

export function isFieldAutoFillReady(field) {
  if (!field || typeof field !== "object") return false;
  const hasVal =
    field.value !== null &&
    field.value !== undefined &&
    String(field.value).trim() !== "";
  if (!hasVal) return false;
  return (
    Number(field.confidence ?? 0) >= DNB_CONFIDENCE_REVIEW_THRESHOLD &&
    !field.needsReview
  );
}

function verifiedVal(field) {
  return isFieldAutoFillReady(field) ? field.value : null;
}

export function collectSuggestedFields(report) {
  if (!report) return [];
  const specs = [
    { section: "companyInfo", key: "companyName", label: "Company Name" },
    { section: "companyInfo", key: "dunsNumber", label: "D-U-N-S" },
    { section: "companyInfo", key: "vatNumber", label: "VAT / Tax ID" },
    { section: "companyInfo", key: "registrationNumber", label: "Registration No" },
    { section: "address", key: "fullAddress", label: "Full Address" },
    { section: "address", key: "street", label: "Street" },
    { section: "address", key: "postalCode", label: "Postal Code" },
    { section: "address", key: "city", label: "City" },
    { section: "address", key: "stateProvince", label: "State / Province" },
    { section: "address", key: "country", label: "Country" },
    { section: "contact", key: "phone", label: "Phone" },
    { section: "contact", key: "email", label: "Email" },
    { section: "contact", key: "website", label: "Website" },
    { section: "business", key: "industry", label: "Industry" },
    { section: "business", key: "lineOfBusiness", label: "Line of Business" },
    { section: "financial", key: "annualSalesOriginal", label: "Annual Sales" },
    { section: "financial", key: "originalCurrency", label: "Original Currency" },
    { section: "financial", key: "latestFinancialDate", label: "Financial Date" },
    { section: "employees", key: "employeeCount", label: "Employees" },
    { section: "companyAge", key: "yearEstablished", label: "Year Established" },
    { section: "risk", key: "dnbRating", label: "D&B Rating" },
    { section: "risk", key: "creditLimitOriginal", label: "Credit Limit" },
    { section: "risk", key: "paydex", label: "PAYDEX Score" },
    { section: "risk", key: "failureScore", label: "Failure Score" },
    { section: "risk", key: "riskClass", label: "Risk Class" },
  ];

  return specs
    .map((spec) => {
      const f = report[spec.section]?.[spec.key];
      const hasVal =
        f &&
        f.value !== null &&
        f.value !== undefined &&
        String(f.value).trim() !== "";
      if (!hasVal || isFieldAutoFillReady(f)) return null;
      return {
        ...spec,
        value: f.value,
        confidence: Number(f.confidence ?? 0),
      };
    })
    .filter(Boolean);
}

export function buildDnbReferenceNotes(report, existingNotes = "") {
  if (!report) return existingNotes || "";

  const lines = [];
  const pushVal = (label, val) => {
    if (val !== null && val !== undefined && String(val).trim() !== "") {
      lines.push(`${label}: ${String(val).trim()}`);
    }
  };
  const pushField = (label, field) => {
    if (isFieldAutoFillReady(field)) {
      pushVal(label, field.value);
    }
  };

  pushField("D-U-N-S", report.companyInfo?.dunsNumber);
  pushField("Trade Name", report.companyInfo?.tradeName);
  pushField("Registration No", report.companyInfo?.registrationNumber);
  pushField("VAT / Tax ID", report.companyInfo?.vatNumber);
  pushField("Legal Form", report.companyInfo?.legalForm);
  pushField("Ownership", report.companyInfo?.ownership);
  pushField("Company Status", report.companyInfo?.companyStatus);
  pushField("Headquarters", report.companyInfo?.headquarters);
  pushField("Branch Indicator", report.companyInfo?.branchIndicator);
  pushField("Street", report.address?.street);
  pushField("Postal Code", report.address?.postalCode);

  if (
    isFieldAutoFillReady(report.financial?.annualSalesOriginal) &&
    isFieldAutoFillReady(report.financial?.originalCurrency)
  ) {
    const origCur = report.financial.originalCurrency.value;
    pushVal(
      "Original Annual Sales",
      `${report.financial.annualSalesOriginal.value} ${origCur}`
    );
    pushVal("Original Currency", origCur);
  }
  if (report.financial?.exchangeRate && isFieldAutoFillReady(report.financial?.annualSalesInr)) {
    pushVal(
      "FX Rate Used",
      `1 ${report.financial?.originalCurrency?.value || ""} = INR ${report.financial.exchangeRate} (${report.financial.exchangeRateDate || ""})`
    );
  }

  pushField("Employees", report.employees?.employeeCount);
  pushField("Industry", report.business?.industry);
  pushField("Line of Business", report.business?.lineOfBusiness);
  pushField("SIC Code", report.business?.sicCode);
  pushField("NAICS Code", report.business?.naicsCode);
  pushField("Business Description", report.business?.businessDescription);
  pushField("Parent Company", report.parent?.parentCompany);
  pushField("Global Parent", report.parent?.globalParent);
  pushField("Ultimate Parent", report.parent?.ultimateParent);

  if (Array.isArray(report.directors) && report.directors.length > 0) {
    const verifiedDirectors = report.directors.filter(
      (d) => Number(d.confidence ?? 0) >= DNB_CONFIDENCE_REVIEW_THRESHOLD
    );
    if (verifiedDirectors.length > 0) {
      pushVal(
        "Directors / Principals",
        verifiedDirectors.map((d) => (d.role ? `${d.name} (${d.role})` : d.name)).join("; ")
      );
    }
  }

  pushField("Delinquency Score", report.risk?.delinquencyScore);
  pushField("Financial Stress Score", report.risk?.financialStressScore);
  pushField("Risk Recommendation", report.risk?.riskRecommendation);
  pushField("Import / Export", report.additional?.importExportStatus);
  pushField("Public / Private", report.additional?.publicPrivate);
  pushField("Branches", report.additional?.numberOfBranches);
  pushField("Legal Events", report.additional?.legalEvents);
  pushField("Bankruptcy Status", report.additional?.bankruptcyStatus);
  pushField("Business Activity", report.additional?.businessActivity);

  if (lines.length === 0) return existingNotes || "";

  const refBlock = `[D&B Report Reference]\n${lines.join("\n")}\n[/D&B Report Reference]`;
  const cleanExisting = String(existingNotes || "")
    .replace(/\[D&B Report Reference\][\s\S]*?\[\/D&B Report Reference\]/g, "")
    .trim();

  return cleanExisting ? `${cleanExisting}\n\n${refBlock}` : refBlock;
}

export function mapReportToCrmFields(report) {
  if (!report) {
    return { dnbFields: {}, partnerFields: {}, suggestedFields: [] };
  }

  const todayIso = new Date().toISOString().split("T")[0];
  const rawReportDate = verifiedVal(report.financial?.latestFinancialDate);
  const safeReportDate =
    rawReportDate && /^\d{4}-\d{2}-\d{2}$/.test(rawReportDate) && rawReportDate <= todayIso
      ? rawReportDate
      : null;

  const yearEst = verifiedVal(report.companyAge?.yearEstablished);
  const incDate = verifiedVal(report.companyAge?.incorporationDate);

  const salesReady = isFieldAutoFillReady(report.financial?.annualSalesInr);
  const salesInr = salesReady ? report.financial.annualSalesInr.value : null;

  const creditInrReady = isFieldAutoFillReady(report.risk?.creditLimitInr);
  const creditInrDirectReady =
    report.risk?.creditLimitCurrency?.value === "INR" &&
    isFieldAutoFillReady(report.risk?.creditLimitOriginal);
  const creditInr = creditInrReady
    ? report.risk.creditLimitInr.value
    : creditInrDirectReady
      ? report.risk.creditLimitOriginal.value
      : null;

  let failureScore = verifiedVal(report.risk?.failureScore);
  if (failureScore === null && isFieldAutoFillReady(report.risk?.riskClass)) {
    failureScore = RISK_CLASS_DEFAULT_SCORE[report.risk.riskClass.value] ?? null;
  }

  const dnbRatingVal = verifiedVal(report.risk?.dnbRating);
  const paydexVal = verifiedVal(report.risk?.paydex);

  const dnbFields = {
    yearOfEstablishment: yearEst !== null ? String(yearEst) : null,
    establishmentDate:
      incDate && /^\d{4}-\d{2}-\d{2}$/.test(incDate)
        ? incDate
        : yearEst
          ? `${yearEst}-01-01`
          : null,
    reportDate: safeReportDate,
    dnbRating: dnbRatingVal ? String(dnbRatingVal).toUpperCase().trim() : null,
    annualTurnover:
      salesInr !== null && Number.isFinite(Number(salesInr))
        ? String(Math.round(Number(salesInr) * 100) / 100)
        : null,
    creditLimit:
      creditInr !== null && Number.isFinite(Number(creditInr))
        ? String(Math.round(Number(creditInr) * 100) / 100)
        : null,
    paydex: paydexVal !== null ? String(paydexVal) : null,
    failureScore: failureScore !== null ? String(failureScore) : null,
  };

  const rawCountry = verifiedVal(report.address?.country);
  const normalizedCountry = rawCountry ? normalizeCountryName(rawCountry) : null;

  const fullAddr = verifiedVal(report.address?.fullAddress);
  const verifiedStreet = verifiedVal(report.address?.street);
  const verifiedPostal = verifiedVal(report.address?.postalCode);
  const verifiedCity = verifiedVal(report.address?.city);
  const composedAddr =
    fullAddr ||
    (verifiedStreet || verifiedPostal || verifiedCity
      ? [verifiedStreet, verifiedPostal, verifiedCity, normalizedCountry].filter(Boolean).join(", ")
      : null);

  const verifiedDirectors = Array.isArray(report.directors)
    ? report.directors.filter((d) => Number(d.confidence ?? 0) >= DNB_CONFIDENCE_REVIEW_THRESHOLD)
    : [];

  const partnerFields = {
    entityName: verifiedVal(report.companyInfo?.companyName),
    country: normalizedCountry,
    city: verifiedCity,
    address: composedAddr,
    street: verifiedStreet,
    postalCode: verifiedPostal,
    website: verifiedVal(report.contact?.website),
    contactEmail: verifiedVal(report.contact?.email),
    taxId:
      verifiedVal(report.companyInfo?.vatNumber) ||
      verifiedVal(report.companyInfo?.registrationNumber) ||
      null,
    yearOfEstablishment: yearEst !== null ? String(yearEst) : null,
    annualTurnover: dnbFields.annualTurnover,
    phone:
      verifiedVal(report.contact?.phone) ||
      verifiedVal(report.contact?.mobile) ||
      null,
    directors: verifiedDirectors,
    report,
  };

  return {
    dnbFields,
    partnerFields,
    suggestedFields: collectSuggestedFields(report),
  };
}
