import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

import "./Report.css";

// =====================================
// PDF SETTINGS
// =====================================

// Minimum margin around the report on the A4 page, in millimetres.
const PDF_PAGE_MARGIN_MM = 10;

// Standard CSS pixels to millimetres conversion (96 DPI).
const CSS_PX_TO_MM = 25.4 / 96;

// Sharpness of the PDF. 4 = about 380 dpi (sharp text).
// Use 3 if the download is slow on an old phone.
const PDF_QUALITY_SCALE = 4;

export default function Report({ onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();

  // Get report directly from backend response
  const report = location.state?.report;

  const [downloading, setDownloading] = useState(false);
  const [downloadDateTime, setDownloadDateTime] = useState(null);

  // =====================================
  // FORMAT FUNCTIONS
  // =====================================

  const formatMoney = (value) => {
    return `₹${Number(value ?? 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDateTime = (date) => {
    if (!date) return "-";

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  };

  // =====================================
  // PRINT REPORT
  // =====================================

  const handlePrint = () => {
    window.print();
  };

  // =====================================
  // DOWNLOAD PDF
  // =====================================

  const handleDownloadPDF = async () => {
    const reportElement = document.querySelector(".payslip");

    if (!reportElement) return;

    try {
      setDownloading(true);

      // Set current download date and time
      const currentDateTime = new Date();
      setDownloadDateTime(currentDateTime);

      // Wait for React to update the footer
      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      });

      // Use the main report page's .payslip width from Report.css
      // so any page width change automatically applies to the PDF.
      const computedStyle = window.getComputedStyle(reportElement);
      const cssMaxWidth = parseFloat(computedStyle.maxWidth);
      const renderedWidth = reportElement.getBoundingClientRect().width;
      const reportWidthPx =
        window.innerWidth > 520 && renderedWidth > 0
          ? renderedWidth
          : Number.isFinite(cssMaxWidth) && cssMaxWidth > 0
            ? cssMaxWidth
            : renderedWidth;

      // Always capture the desktop layout at the page's configured width,
      // even when downloading from a phone. High scale = sharp text.
      const canvas = await html2canvas(reportElement, {
        scale: PDF_QUALITY_SCALE,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: 1200,
        onclone: (clonedDocument) => {
          const clonedPayslip = clonedDocument.querySelector(".payslip");

          if (clonedPayslip && reportWidthPx > 0) {
            clonedPayslip.style.width = `${reportWidthPx}px`;
            clonedPayslip.style.maxWidth = `${reportWidthPx}px`;
          }
        },
      });

      if (!canvas.width || !canvas.height) {
        throw new Error("Captured report canvas is empty");
      }

      // PNG is lossless, so the text stays sharp (no JPEG blur).
      const imageData = canvas.toDataURL("image/png");

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      // Convert the captured main report page width & height to millimetres,
      // then scale down proportionally only if needed so it always fits on 1 page.
      const capturedWidthPx = canvas.width / PDF_QUALITY_SCALE;
      const capturedHeightPx = canvas.height / PDF_QUALITY_SCALE;

      const desiredWidthMm = capturedWidthPx * CSS_PX_TO_MM;
      const desiredHeightMm = capturedHeightPx * CSS_PX_TO_MM;

      const maxContentWidth = pageWidth - PDF_PAGE_MARGIN_MM * 2;
      const maxContentHeight = pageHeight - PDF_PAGE_MARGIN_MM * 2;

      const fitScale = Math.min(
        1,
        maxContentWidth / desiredWidthMm,
        maxContentHeight / desiredHeightMm
      );

      const contentWidth = desiredWidthMm * fitScale;
      const contentHeight = desiredHeightMm * fitScale;

      const x = (pageWidth - contentWidth) / 2;

      pdf.addImage(
        imageData,
        "PNG",
        x,
        PDF_PAGE_MARGIN_MM,
        contentWidth,
        contentHeight,
        undefined,
        "FAST"
      );

      // =====================================
      // PDF TITLE AND METADATA
      // =====================================

      const club = report.clubName || "Club";
      const eventStartDate = formatDate(report.eventDate);
      const payableAmount = formatMoney(report.payable);

      const pdfTitle = `${club}, ${eventStartDate}`;

      const pdfDescription =
        `Club: ${club} | ` +
        `Event Date: ${eventStartDate} | ` +
        `Payable: ${payableAmount}`;

      pdf.setProperties({
        title: pdfTitle,
        subject: pdfDescription,
        author: "PayNthra",
        keywords: `PayNthra, ${club}, ${eventStartDate}, ${payableAmount}`,
        creator: "PayNthra Club Management",
      });

      // =====================================
      // DYNAMIC PDF FILE NAME
      // =====================================

      const safeClubName = String(club)
        .replace(/[<>:"/\\|?*]/g, "-")
        .trim();

      const safeDate = eventStartDate.replace(/[, ]/g, "-");

      const fileName =
        `${safeClubName}-${safeDate}-Payable-${Number(
          report.payable ?? 0
        ).toFixed(2)}.pdf`;

      pdf.save(fileName);

    } catch (error) {
      console.error("PDF download error:", error);
      alert("Unable to download PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  // =====================================
  // LOGOUT
  // =====================================

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      navigate("/login");
    }
  };

  // =====================================
  // REPORT NOT FOUND
  // =====================================

  if (!report) {
    return (
      <div className="report-empty">
        <h2>Report Not Found</h2>

        <p>Please select a report from the Admin Panel.</p>

        <Link to="/admin">
          Back to Admin Panel
        </Link>
      </div>
    );
  }

  // =====================================
  // BACKEND REPORT VALUES
  // =====================================

  const {
    clubName,
    eventId,
    eventDate,
    eventEndDate,

    topups,
    sales,
    devices,
    days,

    card,
    cash,
    upi,

    // NEW FIELD
    posWallet,

    coverAmount,
    updateAmount,

    activations,
    activationRate,
    activationAmount,

    manPower,
    manpowerRate,
    manpowerAmount,

    breakage,

    licenceFeeRate,
    licenceFee,

    paymentsTotal,

    subTotal,
    gstRate,
    gst,
    invoiceTotal,

    payable,

    refNo,
  } = report;

  const dateRange =
    eventDate && eventEndDate
      ? `${formatDate(eventDate)} - ${formatDate(eventEndDate)}`
      : formatDate(eventDate);

  // =====================================
  // RENDER REPORT
  // =====================================

  return (
    <div className="report-page">

      {/* HEADER */}

      <div className="report-header">

        <h2>Club Management</h2>

        <div className="report-actions">

          <Link to="/admin" className="report-btn">
            Admin Panel
          </Link>

          <button
            type="button"
            onClick={handlePrint}
            className="report-btn"
          >
            Print Report
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            className="report-btn"
            disabled={downloading}
          >
            {downloading ? "Downloading..." : "Download PDF"}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="report-btn"
          >
            Logout
          </button>

        </div>
      </div>

      {/* PAYSLIP */}

      <div className="payslip">

        {/* BRAND */}

        <div className="payslip-brand">

          <div className="atomx-text-logo">

            <span className="atomx-name">
              PayNthra
            </span>

            <span className="atomx-highlight">
              atomx
            </span>

          </div>

        </div>

        {/* REPORT HEADING */}

        <div className="payslip-heading">

          <h2>PAYSLIP</h2>

          <h3 className="payslip-club">
            {clubName}
          </h3>

          <p className="payslip-date">
            {dateRange}
          </p>

          <p className="report-description">
            Event ID: {eventId || "-"}
          </p>

        </div>

        {/* SUMMARY */}

        <table className="payslip-table">

          <thead>
            <tr>
              <th colSpan="2" className="table-heading">
                SUMMARY
              </th>
            </tr>
          </thead>

          <tbody>

            <tr>
              <td className="report-label">
                TOPUPS
              </td>

              <td className="report-amount">
                {formatMoney(topups)}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                SALES
              </td>

              <td className="report-amount">
                {formatMoney(sales)}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                DEVICES
              </td>

              <td className="report-amount">
                {devices ?? 0}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                DAYS
              </td>

              <td className="report-amount">
                {days ?? 0}
              </td>
            </tr>

            {/* BREAKAGE */}

            <tr className="bold-row">
              <td className="report-label">
                BREAKAGE

                <small className="payslip-formula">
                  (TOPUPS - SALES - ACTIVATION AMOUNT)
                </small>
              </td>

              <td className="report-amount">
                {formatMoney(breakage)}
              </td>
            </tr>

          </tbody>
        </table>

        {/* AMOUNT WITH PAYNTHRA */}

        <table className="payslip-table">

          <thead>
            <tr>
              <th colSpan="2" className="section-heading">
                AMOUNT WITH PayNthra
              </th>
            </tr>
          </thead>

          <tbody>

            <tr>
              <td className="report-label">
                CARD
              </td>

              <td className="report-amount">
                {formatMoney(card)}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                CASH (HANDOVER)
              </td>

              <td className="report-amount">
                {formatMoney(cash)}
              </td>
            </tr>

            {Number(coverAmount) > 0 && (
              <tr>
                <td className="report-label">
                  COVER (HANDOVER)
                </td>

                <td className="report-amount">
                  {formatMoney(coverAmount)}
                </td>
              </tr>
            )}

            <tr>
              <td className="report-label">
                UPI
              </td>

              <td className="report-amount">
                {formatMoney(upi)}
              </td>
            </tr>

            {/* POS WALLET (HANDOVER) - shown only when entered, just below UPI */}

            {Number(posWallet) > 0 && (
              <tr>
                <td className="report-label">
                  POS WALLET (HANDOVER)
                </td>

                <td className="report-amount">
                  {formatMoney(posWallet)}
                </td>
              </tr>
            )}

            {Number(updateAmount) > 0 && (
              <tr>
                <td className="report-label">
                  UPDATE AMOUNT
                </td>

                <td className="report-amount">
                  {formatMoney(updateAmount)}
                </td>
              </tr>
            )}

            {/* SUB TOTAL */}

            <tr className="bold-row">
              <td className="report-label">
                SUB TOTAL
              </td>

              <td className="report-amount">
                {formatMoney(paymentsTotal)}
              </td>
            </tr>

            {/* TOTAL */}

            <tr className="bold-row">
              <td className="report-label">
                TOTAL
              </td>

              <td className="report-amount">
                {formatMoney(paymentsTotal)}
              </td>
            </tr>

          </tbody>
        </table>

        {/* INVOICE */}

        <table className="payslip-table">

          <thead>
            <tr>
              <th colSpan="2" className="section-heading">
                INVOICE
              </th>
            </tr>
          </thead>

          <tbody>

            <tr>
              <td className="report-label">
                LICENCE FEE ({licenceFeeRate ?? 0}%)

                <small className="payslip-formula">
                  (TOPUPS × {licenceFeeRate ?? 0}%)
                </small>
              </td>

              <td className="report-amount">
                {formatMoney(licenceFee)}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                ACTIVATIONS ({activations ?? 0} × ₹
                {Number(activationRate ?? 0).toLocaleString("en-IN")})
              </td>

              <td className="report-amount">
                {formatMoney(activationAmount)}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                MANPOWER ({manPower ?? 0} × ₹
                {Number(manpowerRate ?? 0).toLocaleString("en-IN")})
              </td>

              <td className="report-amount">
                {formatMoney(manpowerAmount)}
              </td>
            </tr>

            <tr className="bold-row">
              <td className="report-label">
                SUB TOTAL
              </td>

              <td className="report-amount">
                {formatMoney(subTotal)}
              </td>
            </tr>

            <tr>
              <td className="report-label">
                GST ({gstRate ?? 18}%)
              </td>

              <td className="report-amount">
                {formatMoney(gst)}
              </td>
            </tr>

            <tr className="bold-row">
              <td className="report-label">
                TOTAL
              </td>

              <td className="report-amount">
                {formatMoney(invoiceTotal)}
              </td>
            </tr>

          </tbody>
        </table>

        {/* PAYABLE */}

        <table className="payslip-table">

          <tbody>

            <tr className="payable-row">

              <td className="report-label">
                PAYABLE
              </td>

              <td className="report-amount">
                {formatMoney(payable)}
              </td>

            </tr>

          </tbody>
        </table>

        {/* FOOTER */}

        <div className="payslip-footer">

          <p className="payslip-confidential">
            This report is confidential and intended
            for authorized use only.
          </p>

          <p className="payslip-reference">
            Ref: {refNo || "-"}
          </p>

          <p className="payslip-reference">
            Downloaded: {formatDateTime(downloadDateTime)}
          </p>

        </div>

      </div>

    </div>
  );
}