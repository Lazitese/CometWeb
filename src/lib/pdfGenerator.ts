import type { DiscussionReportRecord } from "@/services/reportService";
import { formatEthiopianDate } from "@/lib/ethiopianDate";

export interface ReportPdfAttendee {
  name: string;
  status: string;
}

function escapeHtml(text?: string | null): string {
  if (!text) return "-";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function downloadDiscussionReportPdf(
  report: DiscussionReportRecord,
  attendees: ReportPdfAttendee[] = [],
) {
  const html2pdf = (await import("html2pdf.js")).default;

  const container = document.createElement("div");
  container.style.width = "760px";
  container.style.padding = "24px";
  container.style.background = "#FFFFFF";
  container.style.color = "#0F172A";
  container.style.fontFamily = "'Benaiah', system-ui, sans-serif";

  const proofHtml = report.live_verification_photo_url
    ? `
      <div style="margin-top:16px;padding:12px;border:1px solid #CBD5E1;border-radius:8px;background:#F8FAFC;">
        <div style="font-weight:bold;font-size:13px;color:#0A3C6E;margin-bottom:6px;">
          የቀጥታ ካሜራ የሰው ብዛት ማረጋገጫ (AI Live Crowd Verification)
        </div>
        <div style="font-size:12px;margin-bottom:8px;">
          በAI የተቆጠረ: <b>${report.detected_headcount ?? "-"}</b> |
          በፒን/QR የተመዘገበ: <b>${report.recorded_attendance_count ?? report.discussed_total_count}</b> |
          ሁኔታ: <b>${report.headcount_match_status === "MATCHED" ? "ተዛምዷል (±2)" : "ልዩነት ተመዝግቧል"}</b>
        </div>
        <img src="${report.live_verification_photo_url}" crossorigin="anonymous" style="max-height:220px;border-radius:6px;border:1px solid #E2E8F0;" />
      </div>
    `
    : "";

  const attendanceHtml =
    attendees.length > 0
      ? `
      <div style="margin-top:20px;page-break-before:always;">
        <h3 style="font-size:14px;font-weight:bold;border-bottom:1px solid #E2E8F0;padding-bottom:6px;margin-bottom:8px;">የአባላት ተሳትፎ ዝርዝር</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#F1F5F9;">
              <th style="border:1px solid #E2E8F0;padding:6px;text-align:left;">ስም</th>
              <th style="border:1px solid #E2E8F0;padding:6px;text-align:center;">ሁኔታ</th>
            </tr>
          </thead>
          <tbody>
            ${attendees
              .map((a) => {
                const ok = a.status === "COMPLETED" || a.status === "CHECKED_IN";
                return `<tr>
                  <td style="border:1px solid #E2E8F0;padding:6px;">${escapeHtml(a.name)}</td>
                  <td style="border:1px solid #E2E8F0;padding:6px;text-align:center;color:${ok ? "#059669" : "#DC2626"};font-weight:bold;">
                    ${ok ? "ተሳታፊ" : "ቀሪ"}
                  </td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `
      : "";

  container.innerHTML = `
    <div style="text-align:center;border-bottom:2px solid #0A2540;padding-bottom:12px;margin-bottom:16px;">
      <h1 style="font-size:18px;font-weight:800;margin:0;color:#0A2540;">ብልጽግና ፓርቲ አቃቂ ቃሊቲ ክፍለ ከተማ የሴቶች ክንፍ ዘርፍ</h1>
      <p style="font-size:13px;color:#475569;margin:4px 0 0 0;">ይፋዊ የቤተሰብ ውይይት (ቢጋር) ሪፖርት</p>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:12px;margin-bottom:14px;">
      <div><span style="color:#64748B;">የአጀንዳው ርዕስ:</span><br/><b>${escapeHtml(report.agenda_topic)}</b></div>
      <div><span style="color:#64748B;">የሪፖርቱ ቀን:</span><br/><b>${escapeHtml(formatEthiopianDate(report.report_date, { lang: "am", includeEra: true }))}</b></div>
      <div><span style="color:#64748B;">ክፍለ ከተማ / ዓ.ም:</span><br/><b>${escapeHtml(report.subcity)} • ${escapeHtml(report.year)}</b></div>
      <div><span style="color:#64748B;">ተቋም / ወረዳ:</span><br/><b>${escapeHtml(report.institution_name)}</b></div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:11px;text-align:center;margin-bottom:14px;">
      <thead>
        <tr style="background:#F1F5F9;">
          <th style="border:1px solid #CBD5E1;padding:6px;text-align:left;">የተሳትፎ ዘርፍ</th>
          <th style="border:1px solid #CBD5E1;padding:6px;">ወንድ</th>
          <th style="border:1px solid #CBD5E1;padding:6px;">ሴት</th>
          <th style="border:1px solid #CBD5E1;padding:6px;">ድምር</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="border:1px solid #CBD5E1;padding:6px;text-align:left;font-weight:bold;">አጠቃላይ አባላት</td>
          <td style="border:1px solid #CBD5E1;padding:6px;">${report.members_male_count}</td>
          <td style="border:1px solid #CBD5E1;padding:6px;">${report.members_female_count}</td>
          <td style="border:1px solid #CBD5E1;padding:6px;font-weight:bold;">${report.members_total_count}</td>
        </tr>
        <tr style="background:#F0FDF4;">
          <td style="border:1px solid #CBD5E1;padding:6px;text-align:left;font-weight:bold;color:#166534;">በውይይቱ የተሳተፉ</td>
          <td style="border:1px solid #CBD5E1;padding:6px;">${report.discussed_male_count}</td>
          <td style="border:1px solid #CBD5E1;padding:6px;">${report.discussed_female_count}</td>
          <td style="border:1px solid #CBD5E1;padding:6px;font-weight:bold;color:#166534;">${report.discussed_total_count}</td>
        </tr>
        <tr style="background:#FEF2F2;">
          <td style="border:1px solid #CBD5E1;padding:6px;text-align:left;font-weight:bold;color:#991B1B;">ያልተወያዩ (ቀሪ)</td>
          <td style="border:1px solid #CBD5E1;padding:6px;">${report.not_discussed_male_count}</td>
          <td style="border:1px solid #CBD5E1;padding:6px;">${report.not_discussed_female_count}</td>
          <td style="border:1px solid #CBD5E1;padding:6px;font-weight:bold;color:#991B1B;">${report.not_discussed_total_count}</td>
        </tr>
      </tbody>
    </table>

    <div style="font-size:12px;line-height:1.55;">
      <p><b>1. መግቢያ:</b> ${escapeHtml(report.introduction)}</p>
      <p><b>2. ጥንካሬ:</b> ${escapeHtml(report.main_ideas_strengths)}</p>
      <p><b>3. ድክመት / በአሉታ:</b> ${escapeHtml(report.main_ideas_weaknesses)}</p>
      <p><b>4. የተነሱ ጥያቄዎች:</b> ${escapeHtml(report.questions_raised)}</p>
      <p><b>5. የሀሳብ ድምዳሜ / ስምምነቶች:</b> ${escapeHtml(report.conclusion_agreements)}</p>
      <p><b>6. ልዩነት ሀሳቦች:</b> ${escapeHtml(report.dissenting_opinions)}</p>
      <p><b>7. አጠቃላይ አዝማሚያ (አዎንታ / አሉታ):</b> ${escapeHtml(report.trend_positive)} / ${escapeHtml(report.trend_negative)}</p>
      <p><b>8. ማጠቃለያ:</b> ${escapeHtml(report.summary)}</p>
    </div>

    ${proofHtml}

    <div style="margin-top:20px;border-top:1px dashed #CBD5E1;padding-top:12px;display:flex;justify-content:space-between;font-size:12px;">
      <div><b>ያዘጋጀዉ አካል:</b> ${escapeHtml(report.prepared_by)} (${escapeHtml(report.responsibility_role)})</div>
      <div><b>ቀን:</b> ${escapeHtml(formatEthiopianDate(report.report_date, { lang: "am", includeEra: true }))}</div>
    </div>

    ${attendanceHtml}
  `;

  document.body.appendChild(container);
  try {
    await html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: `AkakiKality_WomensWing_Report_${report.report_date || "document"}.pdf`,
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      })
      .from(container)
      .save();
  } finally {
    document.body.removeChild(container);
  }
}
