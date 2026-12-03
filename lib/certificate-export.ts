export async function downloadCertificatePdf(options: {
  templateId: string;
  fileName: string;
  renderDelayMs?: number;
}): Promise<void> {
  const { templateId, fileName, renderDelayMs = 400 } = options;

  await new Promise((resolve) => setTimeout(resolve, renderDelayMs));

  const element = document.getElementById(templateId);

  if (!element) {
    throw new Error("Could not render certificate.");
  }

  const { toPng } = await import("html-to-image");
  const jsPDF = (await import("jspdf")).default;
  const dataUrl = await toPng(element, {
    width: 1123,
    height: 794,
    quality: 1,
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    cacheBust: true,
  });

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  pdf.addImage(dataUrl, "PNG", 0, 0, pageW, pageH);
  pdf.save(fileName);
}

export async function downloadBulkCertificatesPdf(options: {
  templateIds: string[];
  fileName: string;
  renderDelayMs?: number;
}): Promise<void> {
  const { templateIds, fileName, renderDelayMs = 450 } = options;

  if (templateIds.length === 0) return;

  await new Promise((resolve) => setTimeout(resolve, renderDelayMs));

  const { toPng } = await import("html-to-image");
  const jsPDF = (await import("jspdf")).default;
  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  let added = 0;

  for (const id of templateIds) {
    const element = document.getElementById(id);

    if (!element) continue;
    const dataUrl = await toPng(element, {
      width: 1123,
      height: 794,
      quality: 1,
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: true,
    });

    if (added > 0) {
      pdf.addPage("a4", "landscape");
    }
    pdf.addImage(dataUrl, "PNG", 0, 0, pageW, pageH);
    added += 1;
  }

  if (added === 0) {
    throw new Error("Could not render certificates.");
  }
  pdf.save(fileName);
}
