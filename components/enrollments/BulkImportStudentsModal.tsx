"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { exportToCsv, parseCsvText } from "@/lib/csv-export";
import api from "@/services/api";

type DefaultStatus = "accepted" | "pending" | "registered";

type ParsedStudentRow = {
  rowNumber: number;
  firstName: string;
  lastName: string;
  nationalId: string;
  email: string;
  phoneNumber: string;
  countryOfResidence: string;
  city: string;
  birthCity: string;
  status?: string;
  password?: string;
  clientError?: string;
};

type BulkImportResult = {
  created: Array<{
    rowNumber: number;
    _id: string;
    studentName: string;
    nationalId: string;
    status: string;
    accountCreated: boolean;
  }>;
  skipped: Array<{
    rowNumber: number;
    studentName?: string;
    nationalId?: string;
    reason: string;
  }>;
  failed: Array<{
    rowNumber: number;
    studentName?: string;
    nationalId?: string;
    reason: string;
  }>;
  summary: {
    totalRows: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
  };
};

const TEMPLATE_HEADERS = [
  "firstName",
  "lastName",
  "nationalId",
  "email",
  "phoneNumber",
  "countryOfResidence",
  "city",
  "birthCity",
  "status",
  "password",
];

type CsvMappedField = Exclude<
  keyof ParsedStudentRow,
  "rowNumber" | "clientError"
>;

const HEADER_ALIASES: Record<string, CsvMappedField> = {
  firstname: "firstName",
  first_name: "firstName",
  "first name": "firstName",
  lastname: "lastName",
  last_name: "lastName",
  "last name": "lastName",
  surname: "lastName",
  nationalid: "nationalId",
  national_id: "nationalId",
  "national id": "nationalId",
  id: "nationalId",
  email: "email",
  "email address": "email",
  phonenumber: "phoneNumber",
  phone_number: "phoneNumber",
  "phone number": "phoneNumber",
  phone: "phoneNumber",
  mobile: "phoneNumber",
  countryofresidence: "countryOfResidence",
  country_of_residence: "countryOfResidence",
  "country of residence": "countryOfResidence",
  country: "countryOfResidence",
  city: "city",
  "city of residence": "city",
  town: "city",
  birthcity: "birthCity",
  birth_city: "birthCity",
  "birth city": "birthCity",
  status: "status",
  password: "password",
};

function validateParsedRow(
  row: Omit<ParsedStudentRow, "clientError">,
  seenIds: Set<string>,
): string | undefined {
  if (!row.firstName) return "Missing firstName";
  if (!row.lastName) return "Missing lastName";
  const normalizedId = row.nationalId
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();

  if (!normalizedId) return "Missing nationalId";
  if (seenIds.has(normalizedId))
    return `Duplicate National ID (${normalizedId}) in file`;
  seenIds.add(normalizedId);
  if (!row.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
    return "Invalid or missing email";
  }
  if (!row.phoneNumber) return "Missing phoneNumber";
  if (!row.countryOfResidence) return "Missing countryOfResidence";
  if (!row.city) return "Missing city";
  if (!row.birthCity) return "Missing birthCity";
  if (
    row.status &&
    !["pending", "accepted", "registered"].includes(row.status.toLowerCase())
  ) {
    return `Invalid status "${row.status}" (use pending, accepted, or registered)`;
  }

  return undefined;
}

export function BulkImportStudentsModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState<ParsedStudentRow[]>([]);
  const [defaultStatus, setDefaultStatus] = useState<DefaultStatus>("accepted");
  const [defaultPassword, setDefaultPassword] = useState("");
  const [parseError, setParseError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BulkImportResult | null>(null);

  useEffect(() => {
    if (open) {
      setFileName("");
      setParsedRows([]);
      setDefaultStatus("accepted");
      setDefaultPassword("");
      setParseError("");
      setBusy(false);
      setResult(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  const counts = useMemo(() => {
    let valid = 0;
    let invalid = 0;

    for (const r of parsedRows) {
      if (r.clientError) invalid += 1;
      else valid += 1;
    }

    return { valid, invalid };
  }, [parsedRows]);

  if (!open) return null;

  const handleDownloadTemplate = (includeSample: boolean) => {
    const sampleRows = includeSample
      ? [
          [
            "Tatenda",
            "Moyo",
            "631234567A42",
            "tatenda.moyo@example.com",
            "+263771234567",
            "Zimbabwe",
            "Harare",
            "Masvingo",
            "accepted",
            "",
          ],
          [
            "Rudo",
            "Ndlovu",
            "089876543B21",
            "rudo.ndlovu@example.com",
            "+263719876543",
            "Zimbabwe",
            "Bulawayo",
            "Bulawayo",
            "pending",
            "",
          ],
        ]
      : [];

    exportToCsv(
      includeSample
        ? "Chitepo_Students_Sample_Template.csv"
        : "Chitepo_Students_Import_Template.csv",
      TEMPLATE_HEADERS,
      sampleRows,
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;
    setFileName(file.name);
    setParseError("");
    setResult(null);

    try {
      const content = await file.text();
      const matrix = parseCsvText(content);

      if (matrix.length < 2) {
        setParsedRows([]);
        setParseError(
          "The CSV file needs a header row and at least one student row.",
        );

        return;
      }

      const rawHeaders = matrix[0] ?? [];
      const columnMap = rawHeaders.map((h) => {
        const key = h.trim().toLowerCase();

        return HEADER_ALIASES[key] ?? null;
      });

      const hasFirst = columnMap.includes("firstName");
      const hasLast = columnMap.includes("lastName");
      const hasId = columnMap.includes("nationalId");

      if (!hasFirst || !hasLast || !hasId) {
        setParsedRows([]);
        setParseError(
          "Could not find required columns (firstName, lastName, nationalId). Download and use the CSV template above.",
        );

        return;
      }

      const seenIds = new Set<string>();
      const rows: ParsedStudentRow[] = [];

      for (let i = 1; i < matrix.length; i++) {
        const cells = matrix[i] ?? [];
        const base: Omit<ParsedStudentRow, "clientError"> = {
          rowNumber: i,
          firstName: "",
          lastName: "",
          nationalId: "",
          email: "",
          phoneNumber: "",
          countryOfResidence: "",
          city: "",
          birthCity: "",
          status: "",
          password: "",
        };

        columnMap.forEach((field, colIdx) => {
          if (!field) return;
          const val = cells[colIdx] ?? "";

          base[field] = val;
        });

        const clientError = validateParsedRow(base, seenIds);

        rows.push({ ...base, clientError });
      }

      if (rows.length > 500) {
        setParseError(
          `Found ${rows.length} rows. Please split files to at most 500 rows per import.`,
        );
        setParsedRows(rows.slice(0, 500));

        return;
      }

      setParsedRows(rows);
    } catch {
      setParseError("Could not read CSV file.");
      setParsedRows([]);
    }
  };

  const handleImport = async () => {
    if (parsedRows.length === 0 || busy) return;
    if (
      defaultStatus === "registered" &&
      defaultPassword.trim().length > 0 &&
      defaultPassword.trim().length < 6
    ) {
      setParseError("Default password must be at least 6 characters.");

      return;
    }

    setBusy(true);
    setParseError("");
    try {
      const res = await api.post<BulkImportResult>(
        "/enrollments/admin/bulk-import",
        {
          rows: parsedRows.map((r) => ({
            firstName: r.firstName,
            lastName: r.lastName,
            nationalId: r.nationalId,
            email: r.email,
            phoneNumber: r.phoneNumber,
            countryOfResidence: r.countryOfResidence,
            city: r.city,
            birthCity: r.birthCity,
            status: r.status || undefined,
            password: r.password || undefined,
          })),
          defaultStatus,
          defaultPassword:
            defaultStatus === "registered" && defaultPassword.trim()
              ? defaultPassword.trim()
              : undefined,
        },
      );

      setResult(res.data);
      if (res.data.summary.createdCount > 0) {
        onImported();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };

      setParseError(axiosErr.response?.data?.error || "Bulk import failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadIssuesCsv = () => {
    if (!result) return;
    const rows = [
      ...result.skipped.map((s) => [
        s.rowNumber,
        "SKIPPED",
        s.studentName ?? "",
        s.nationalId ?? "",
        s.reason,
      ]),
      ...result.failed.map((f) => [
        f.rowNumber,
        "FAILED",
        f.studentName ?? "",
        f.nationalId ?? "",
        f.reason,
      ]),
    ];

    exportToCsv(
      `Student_import_issues_${new Date().toISOString().slice(0, 10)}.csv`,
      ["Row #", "Outcome", "Student", "National ID", "Reason"],
      rows,
    );
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="presentation"
    >
      <button
        aria-label="Close bulk import dialog"
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        type="button"
        onClick={() => {
          if (!busy) onClose();
        }}
      />
      <div
        aria-labelledby="bulk-import-title"
        aria-modal="true"
        className="relative flex max-h-[92vh] w-[96vw] max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2
                className="text-lg font-bold text-slate-900"
                id="bulk-import-title"
              >
                Bulk import students (CSV)
              </h2>
              <p className="text-xs text-slate-500">
                Export the template, fill in student records in Excel or Sheets,
                then upload to preview and import.
              </p>
            </div>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            disabled={busy}
            type="button"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
          {/* Step 1: Template Download */}
          <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-primary">
                  Step 1 · Export template
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Required columns: <code className="font-mono">firstName</code>
                  , <code className="font-mono">lastName</code>,{" "}
                  <code className="font-mono">nationalId</code>,{" "}
                  <code className="font-mono">email</code>,{" "}
                  <code className="font-mono">phoneNumber</code>,{" "}
                  <code className="font-mono">countryOfResidence</code>,{" "}
                  <code className="font-mono">city</code>,{" "}
                  <code className="font-mono">birthCity</code>. Optional:{" "}
                  <code className="font-mono">status</code>,{" "}
                  <code className="font-mono">password</code>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-primary/90"
                  type="button"
                  onClick={() => handleDownloadTemplate(false)}
                >
                  <Download size={14} />
                  Download blank template
                </button>
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  type="button"
                  onClick={() => handleDownloadTemplate(true)}
                >
                  <Download size={14} />
                  Download sample CSV
                </button>
              </div>
            </div>
          </section>

          {/* Step 2: Upload & Options */}
          <section className="grid gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-primary hover:bg-primary/5">
              <Upload className="mb-2 text-primary" size={24} />
              <span className="font-bold text-slate-800">
                {fileName ? fileName : "Choose CSV file to upload"}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Up to 500 students per CSV batch
              </span>
              <input
                accept=".csv,text/csv"
                className="hidden"
                type="file"
                onChange={(e) => void handleFileChange(e)}
              />
            </label>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Step 2 · Default import settings
              </p>
              <label className="block text-xs">
                <span className="mb-1 block font-bold text-slate-700">
                  Default status (when row&apos;s status column is blank)
                </span>
                <select
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  value={defaultStatus}
                  onChange={(e) =>
                    setDefaultStatus(e.target.value as DefaultStatus)
                  }
                >
                  <option value="accepted">
                    Accepted (billed mandatory fees)
                  </option>
                  <option value="pending">Pending (awaiting review)</option>
                  <option value="registered">Registered (active stage)</option>
                </select>
              </label>

              {defaultStatus === "registered" && (
                <label className="block text-xs">
                  <span className="mb-1 block font-bold text-slate-700">
                    Default portal password (optional, min 6 chars)
                  </span>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    minLength={6}
                    placeholder="Used if row password column is blank"
                    type="password"
                    value={defaultPassword}
                    onChange={(e) => setDefaultPassword(e.target.value)}
                  />
                </label>
              )}
            </div>
          </section>

          {parseError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              <AlertCircle className="shrink-0" size={16} />
              {parseError}
            </div>
          )}

          {/* Import Result Summary */}
          {result && (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-emerald-950">
                  <CheckCircle2 className="text-emerald-600" size={18} />
                  Import complete: {result.summary.createdCount} added ·{" "}
                  {result.summary.skippedCount} skipped (duplicates) ·{" "}
                  {result.summary.failedCount} failed
                </div>
                {(result.skipped.length > 0 || result.failed.length > 0) && (
                  <button
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-bold text-emerald-900 hover:bg-emerald-100"
                    type="button"
                    onClick={handleDownloadIssuesCsv}
                  >
                    <Download size={12} />
                    Download skipped/failed CSV
                  </button>
                )}
              </div>

              {(result.skipped.length > 0 || result.failed.length > 0) && (
                <div className="max-h-36 overflow-y-auto rounded-xl border border-emerald-200 bg-white p-3 text-slate-700">
                  {result.skipped.map((s) => (
                    <p key={`skip-${s.rowNumber}`}>
                      Row {s.rowNumber} ({s.nationalId || s.studentName || "—"}
                      ):{" "}
                      <span className="font-semibold text-amber-700">
                        {s.reason}
                      </span>
                    </p>
                  ))}
                  {result.failed.map((f) => (
                    <p key={`fail-${f.rowNumber}`}>
                      Row {f.rowNumber} ({f.nationalId || f.studentName || "—"}
                      ):{" "}
                      <span className="font-semibold text-rose-700">
                        {f.reason}
                      </span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Parsed Preview Table */}
          {parsedRows.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
                <span className="font-bold text-slate-700">
                  Preview ({parsedRows.length} rows)
                </span>
                <div className="flex gap-3 font-semibold">
                  <span className="text-emerald-700">{counts.valid} ready</span>
                  {counts.invalid > 0 && (
                    <span className="text-rose-600">
                      {counts.invalid} invalid
                    </span>
                  )}
                </div>
              </div>
              <div className="max-h-60 overflow-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">National ID</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">City / Country</th>
                      <th className="px-3 py-2">Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.clientError ? "bg-rose-50/50" : ""}
                      >
                        <td className="px-3 py-2 text-slate-400">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {row.firstName} {row.lastName}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700">
                          {row.nationalId || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {row.email || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {row.phoneNumber || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {[row.city, row.countryOfResidence]
                            .filter(Boolean)
                            .join(", ") || "—"}
                        </td>
                        <td className="px-3 py-2">
                          {row.clientError ? (
                            <span className="font-semibold text-rose-700">
                              {row.clientError}
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                              Ready ({row.status || defaultStatus})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
          <button
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            disabled={busy}
            type="button"
            onClick={onClose}
          >
            {result ? "Done" : "Cancel"}
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={parsedRows.length === 0 || busy}
            type="button"
            onClick={() => void handleImport()}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload size={16} />
            )}
            {busy
              ? "Importing…"
              : `Import ${parsedRows.length} row${parsedRows.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
