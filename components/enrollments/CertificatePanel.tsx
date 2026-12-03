"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Download, Eye, EyeOff, Loader2 } from "lucide-react";

import {
  CertificateA4Preview,
  CertificateTemplate,
} from "@/components/CertificateTemplate";
import { IssueCertificateDialog } from "@/components/certifications/IssueCertificateDialog";
import { downloadCertificatePdf } from "@/lib/certificate-export";
import api from "@/services/api";

type CertRecord = {
  certificateId: string;
  issueDate: string;
  performanceSummary?: string;
  courseName?: string;
  certificateType?: string;
  heldAt?: string;
};

type Performance = {
  averageScore: string;
  completedQuizzes: number;
  attendanceRate?: number;
  hasStudentAccount?: boolean;
};

export function CertificatePanel({
  enrollmentId,
  studentName,
  nationalId = "",
  enrollmentStatus,
  courseTitle,
  amountDue,
  initialCertificate,
  initialPerformance,
  onIssued,
}: {
  enrollmentId: string;
  studentName: string;
  nationalId?: string;
  enrollmentStatus?: string;
  courseTitle?: string;
  amountDue?: number;
  initialCertificate?: CertRecord | null;
  initialPerformance?: Performance | null;
  onIssued?: (cert: CertRecord) => void;
}) {
  const [performance, setPerformance] = useState<Performance | null>(
    initialPerformance ?? null,
  );
  const [certificate, setCertificate] = useState<CertRecord | null>(
    initialCertificate ?? null,
  );
  const [loading, setLoading] = useState(!initialPerformance);
  const [issueDialogOpen, setIssueDialogOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [pdfCert, setPdfCert] = useState<CertRecord | null>(null);

  useEffect(() => {
    if (initialPerformance) return;
    const load = async () => {
      try {
        const perfRes = await api.get(
          `/certificates/performance/${enrollmentId}`,
        );

        setPerformance(perfRes.data);
      } catch {
        setPerformance(null);
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [enrollmentId, initialPerformance]);

  useEffect(() => {
    if (initialCertificate !== undefined) {
      setCertificate(initialCertificate);
    }
  }, [initialCertificate]);

  const downloadPdf = useCallback(
    async (cert: CertRecord) => {
      setPdfCert(cert);
      try {
        await downloadCertificatePdf({
          templateId: `certificate-template-${enrollmentId}`,
          fileName: `${studentName.replace(/\s+/g, "_")}_Certificate.pdf`,
        });
      } catch {
        alert("Could not render certificate preview.");
      } finally {
        setPdfCert(null);
      }
    },
    [enrollmentId, studentName],
  );

  const handleIssueOrView = () => {
    if (certificate) {
      setShowPreview((v) => !v);

      return;
    }
    setIssueDialogOpen(true);
  };

  const issued = Boolean(certificate);

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Award size={22} />
          </div>
          <div>
            <h3 className="font-bold text-slate-800">Certification</h3>
            <p className="text-xs text-slate-500">
              {issued
                ? "Certificate on file for this student."
                : "Issue when the student has completed programme requirements."}
            </p>
          </div>
        </div>
        {issued && (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
            Issued
          </span>
        )}
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-3">
        {loading ? (
          <p className="col-span-3 flex items-center gap-2 text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading academic
            summary…
          </p>
        ) : performance ? (
          <>
            <div>
              <p className="text-slate-500">Completed quizzes</p>
              <p className="text-lg font-bold text-slate-800">
                {performance.completedQuizzes}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Average score</p>
              <p className="text-lg font-bold text-primary">
                {performance.averageScore}%
              </p>
            </div>
            <div>
              <p className="text-slate-500">Live attendance</p>
              <p className="text-lg font-bold text-slate-800">
                {performance.attendanceRate ?? 0}%
              </p>
            </div>
          </>
        ) : (
          <p className="col-span-3 text-slate-500">
            Academic data unavailable.
          </p>
        )}
        {issued && certificate && (
          <>
            <div className="sm:col-span-2">
              <p className="text-slate-500">Certificate ID</p>
              <p className="font-mono text-sm font-semibold text-primary">
                {certificate.certificateId}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Issue date</p>
              <p className="font-medium text-slate-800">
                {new Date(certificate.issueDate).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"
          disabled={loading}
          type="button"
          onClick={handleIssueOrView}
        >
          {issued ? (
            showPreview ? (
              <EyeOff size={18} />
            ) : (
              <Eye size={18} />
            )
          ) : (
            <Award size={18} />
          )}
          {issued
            ? showPreview
              ? "Hide certificate"
              : "View certificate"
            : "Issue certificate"}
        </button>
        {issued && certificate && (
          <button
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            type="button"
            onClick={() => void downloadPdf(certificate)}
          >
            <Download size={18} />
            Download A4 PDF
          </button>
        )}
      </div>

      {showPreview && certificate && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-100 p-3">
          <CertificateA4Preview
            certificateId={certificate.certificateId}
            certificateType={certificate.certificateType}
            courseName={certificate.courseName}
            heldAt={certificate.heldAt}
            issueDate={certificate.issueDate}
            performanceSummary={certificate.performanceSummary ?? ""}
            studentName={studentName}
            templateId={`certificate-preview-${enrollmentId}`}
          />
        </div>
      )}

      {pdfCert && (
        <div className="fixed top-[200vh] left-[200vw] opacity-0 pointer-events-none">
          <CertificateTemplate
            certificateId={pdfCert.certificateId}
            certificateType={pdfCert.certificateType}
            courseName={pdfCert.courseName}
            heldAt={pdfCert.heldAt}
            issueDate={pdfCert.issueDate}
            performanceSummary={pdfCert.performanceSummary ?? ""}
            studentName={studentName}
            templateId={`certificate-template-${enrollmentId}`}
            variant="export"
          />
        </div>
      )}

      <IssueCertificateDialog
        open={issueDialogOpen}
        recipients={[
          {
            enrollmentId,
            studentName,
            nationalId,
            status: enrollmentStatus,
            courseTitle,
            amountDue,
            averageScore: performance?.averageScore,
            completedQuizzes: performance?.completedQuizzes,
            attendanceRate: performance?.attendanceRate,
            hasStudentAccount: performance?.hasStudentAccount,
          },
        ]}
        onClose={() => setIssueDialogOpen(false)}
        onIssued={(res) => {
          const created = res.issued[0];

          if (created) {
            const cert: CertRecord = {
              certificateId: created.certificateId,
              issueDate: created.issueDate,
            };

            setCertificate(cert);
            setShowPreview(true);
            onIssued?.(cert);
          }
        }}
      />
    </section>
  );
}
