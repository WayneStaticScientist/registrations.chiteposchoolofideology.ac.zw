"use client";

import { Download, Eye, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  CertificateA4Preview,
  CertificateTemplate,
} from "@/components/CertificateTemplate";
import { downloadCertificatePdf } from "@/lib/certificate-export";

export type IssuedCertificateData = {
  certificateId: string;
  issueDate: string;
  performanceSummary?: string;
  courseName?: string;
  certificateType?: string;
  heldAt?: string;
};

export function IssuedCertificateActions({
  templateKey,
  studentName,
  certificate,
}: {
  templateKey: string;
  studentName: string;
  certificate: IssuedCertificateData;
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const [pdfRender, setPdfRender] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const exportTemplateId = `certificate-template-${templateKey}`;
  const previewTemplateId = `certificate-preview-${templateKey}`;
  const safeFileName = `${studentName.replace(/\s+/g, "_") || "Certificate"}_Certificate.pdf`;

  const handleDownload = useCallback(async () => {
    setDownloading(true);
    setPdfRender(true);
    try {
      await downloadCertificatePdf({
        templateId: exportTemplateId,
        fileName: safeFileName,
      });
    } catch {
      alert("Could not generate PDF. Please try again.");
    } finally {
      setPdfRender(false);
      setDownloading(false);
    }
  }, [exportTemplateId, safeFileName]);

  const summary = certificate.performanceSummary ?? "";

  useEffect(() => {
    if (!viewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewOpen]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
          type="button"
          onClick={() => setViewOpen(true)}
        >
          <Eye size={14} />
          View A4
        </button>
        <button
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-primary/30 hover:bg-primary/5 hover:text-primary disabled:opacity-50"
          disabled={downloading}
          type="button"
          onClick={() => void handleDownload()}
        >
          {downloading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download size={14} />
          )}
          A4 PDF
        </button>
      </div>

      {viewOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4"
          role="presentation"
        >
          <button
            aria-label="Close certificate preview"
            className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm"
            type="button"
            onClick={() => setViewOpen(false)}
          />
          <div
            aria-labelledby={`cert-view-title-${templateKey}`}
            aria-modal="true"
            className="relative flex max-h-[96vh] w-[96vw] max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            role="dialog"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div className="min-w-0">
                <h2
                  className="truncate text-lg font-bold text-slate-800"
                  id={`cert-view-title-${templateKey}`}
                >
                  {studentName}
                </h2>
                <p className="truncate font-mono text-xs text-primary">
                  {certificate.certificateId} · A4 Landscape (297 × 210 mm)
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"
                  disabled={downloading}
                  type="button"
                  onClick={() => void handleDownload()}
                >
                  {downloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download size={16} />
                  )}
                  Download A4 PDF
                </button>
                <button
                  aria-label="Close"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  type="button"
                  onClick={() => setViewOpen(false)}
                >
                  <X size={22} />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6">
              <div className="mx-auto max-w-[1123px]">
                <CertificateA4Preview
                  certificateId={certificate.certificateId}
                  certificateType={certificate.certificateType}
                  courseName={certificate.courseName}
                  heldAt={certificate.heldAt}
                  issueDate={certificate.issueDate}
                  performanceSummary={summary}
                  studentName={studentName}
                  templateId={previewTemplateId}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {pdfRender && (
        <div className="fixed top-[200vh] left-[200vw] pointer-events-none opacity-0">
          <CertificateTemplate
            certificateId={certificate.certificateId}
            certificateType={certificate.certificateType}
            courseName={certificate.courseName}
            heldAt={certificate.heldAt}
            issueDate={certificate.issueDate}
            performanceSummary={summary}
            studentName={studentName}
            templateId={exportTemplateId}
            variant="export"
          />
        </div>
      )}
    </>
  );
}
