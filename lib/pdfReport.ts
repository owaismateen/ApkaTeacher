import type {
  CheckWorkResult,
  MasteryDashboardResponse,
  ScanLessonResult,
  StudentProfile,
} from "@/types";
import { formatStudyLevelLabel } from "@/components/AccessibilityBar";

function escapeHtml(raw: string | undefined | null): string {
  if (!raw) {
    return "";
  }
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatReportDate(iso?: string): string {
  try {
    const d = iso ? new Date(iso) : new Date();
    return d.toLocaleDateString("en-PK", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return new Date().toLocaleDateString();
  }
}

function buildReportShell(params: {
  title: string;
  badgeText: string;
  badgeColor: string;
  student: StudentProfile | null;
  subject: string;
  topicTitle: string;
  dateLabel: string;
  bodyHtml: string;
}): string {
  const studentName = escapeHtml(params.student?.name || "Learner");
  const studyLevel = escapeHtml(
    formatStudyLevelLabel(params.student?.grade) || "General"
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Noto+Sans+Arabic:wght@400;600&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4;
      margin: 14mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #111827;
      font-family: "Inter", system-ui, -apple-system, sans-serif;
      font-size: 10.5pt;
      line-height: 1.55;
    }
    .report-header {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 12px;
      margin-bottom: 16px;
      break-inside: avoid;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .brand-title {
      font-size: 12pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
    }
    .report-badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 9999px;
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: ${params.badgeColor};
      color: #ffffff;
    }
    .topic-heading {
      margin: 4px 0 6px;
      font-size: 17pt;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
    }
    .meta-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 18px;
      font-size: 9pt;
      color: #475569;
    }
    .meta-item strong {
      color: #0f172a;
    }
    .section-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .section-label {
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #b45309;
      margin-bottom: 6px;
      display: block;
    }
    .section-label-emerald {
      color: #047857;
    }
    .urdu-block {
      direction: rtl;
      text-align: right;
      font-family: "Noto Nastaliq Urdu", "Noto Sans Arabic", serif;
      font-size: 12pt;
      line-height: 2.05;
      color: #0f172a;
      margin: 4px 0;
    }
    .english-block {
      color: #1e293b;
      font-size: 10pt;
      line-height: 1.6;
      white-space: pre-line;
      margin: 0;
    }
    .pill-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .pill {
      display: inline-block;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 8.5pt;
      font-weight: 600;
      color: #0f172a;
    }
    .pill-amber {
      background: #fef3c7;
      border-color: #f59e0b;
      color: #92400e;
    }
    .pill-emerald {
      background: #d1fae5;
      border-color: #10b981;
      color: #065f46;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .sub-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 10px;
      break-inside: avoid;
    }
    .answer-box {
      margin-top: 8px;
      padding: 8px 10px;
      background: #f0fdf4;
      border-left: 3px solid #10b981;
      border-radius: 4px;
      font-size: 9.5pt;
      white-space: pre-line;
    }
    .wrong-box {
      margin-top: 6px;
      padding: 8px 10px;
      background: #fef2f2;
      border-left: 3px solid #ef4444;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9pt;
      white-space: pre-wrap;
      color: #7f1d1d;
    }
    .hint-box {
      margin-top: 6px;
      padding: 8px 10px;
      background: #fffbeb;
      border-left: 3px solid #f59e0b;
      border-radius: 4px;
    }
    .code-fix {
      margin-top: 6px;
      padding: 8px 10px;
      background: #f0fdf4;
      border-left: 3px solid #10b981;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9pt;
      white-space: pre-wrap;
      color: #064e3b;
    }
    .progress-track {
      height: 8px;
      background: #e2e8f0;
      border-radius: 9999px;
      overflow: hidden;
      margin-top: 6px;
    }
    .progress-fill {
      height: 100%;
      background: #10b981;
    }
    .report-footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
      font-size: 8.5pt;
      color: #64748b;
      break-inside: avoid;
    }
  </style>
</head>
<body>
  <header class="report-header">
    <div class="brand-row">
      <span class="brand-title">Aapka Teacher</span>
      <span class="report-badge">${escapeHtml(params.badgeText)}</span>
    </div>
    <h1 class="topic-heading">${escapeHtml(params.topicTitle)}</h1>
    <div class="meta-grid">
      <span class="meta-item"><strong>Student:</strong> ${studentName}</span>
      <span class="meta-item"><strong>Level:</strong> ${studyLevel}</span>
      <span class="meta-item"><strong>Subject:</strong> ${escapeHtml(params.subject)}</span>
      <span class="meta-item"><strong>Date:</strong> ${escapeHtml(params.dateLabel)}</span>
    </div>
  </header>
  ${params.bodyHtml}
  <footer class="report-footer">
    Generated by Aapka Teacher — Accessible AI Exam Agent
  </footer>
</body>
</html>`;
}

function triggerCleanIframePrint(htmlDocument: string): void {
  if (typeof document === "undefined") {
    return;
  }

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(htmlDocument);
  doc.close();

  let printed = false;
  const runPrint = () => {
    if (printed) {
      return;
    }
    printed = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  };

  const fontsReady = doc.fonts?.ready;
  if (fontsReady) {
    Promise.race([
      fontsReady,
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ])
      .then(() => {
        setTimeout(runPrint, 120);
      })
      .catch(() => runPrint());
  } else {
    setTimeout(runPrint, 450);
  }
}

export function exportLessonReportPdf(
  lesson: ScanLessonResult,
  student: StudentProfile | null
): void {
  const keyTermsHtml =
    lesson.keyTerms.length > 0
      ? `<div class="section-card">
          <span class="section-label">Key Terms & Concepts</span>
          <div class="pill-row">
            ${lesson.keyTerms
              .map((term) => `<span class="pill pill-amber">${escapeHtml(term)}</span>`)
              .join("")}
          </div>
        </div>`
      : "";

  const urduChunksHtml = lesson.explanationUrduChunks
    .map((chunk) => `<p class="urdu-block" dir="rtl">${escapeHtml(chunk)}</p>`)
    .join("");

  const diagramHtml =
    lesson.diagramBreakdown.length > 0
      ? `<div class="section-card">
          <span class="section-label">Diagram & Concept Breakdown</span>
          <div class="grid-2">
            ${lesson.diagramBreakdown
              .map(
                (item) => `<div class="sub-card">
                  <strong>${escapeHtml(item.label)}</strong>
                  <p class="urdu-block" dir="rtl">${escapeHtml(item.roleUrdu)}</p>
                  <p class="english-block">${escapeHtml(item.roleEnglish)}</p>
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  const deepChapterHtml = lesson.deepChapter
    ? `<div class="section-card">
        <span class="section-label">Deep Chapter Roadmap</span>
        <p class="urdu-block" dir="rtl">${escapeHtml(lesson.deepChapter.chapter_overview_urdu)}</p>
        <p class="english-block">${escapeHtml(lesson.deepChapter.chapter_overview_english)}</p>
        ${
          lesson.deepChapter.high_yield_takeaways.length > 0
            ? `<div style="margin-top:10px;">
                <span class="section-label section-label-emerald">High-Yield Exam Takeaways</span>
                <ul style="margin:4px 0 0 18px;padding:0;">
                  ${lesson.deepChapter.high_yield_takeaways
                    .map((t) => `<li style="margin-bottom:3px;">${escapeHtml(t)}</li>`)
                    .join("")}
                </ul>
              </div>`
            : ""
        }
      </div>
      <div class="section-card">
        <span class="section-label">Detailed Chapter Sections</span>
        ${lesson.deepChapter.detailed_sections
          .map(
            (sec, idx) => `<div class="sub-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <strong>${idx + 1}. ${escapeHtml(sec.heading)}</strong>
                <span class="pill">${escapeHtml(sec.source_reference)}</span>
              </div>
              ${
                sec.important_formula_or_rule
                  ? `<div class="hint-box" style="margin-bottom:6px;"><strong>Formula / Rule:</strong> ${escapeHtml(sec.important_formula_or_rule)}</div>`
                  : ""
              }
              ${sec.key_points_urdu
                .map((pt) => `<p class="urdu-block" dir="rtl">• ${escapeHtml(pt)}</p>`)
                .join("")}
              <ul style="margin:4px 0 0 18px;padding:0;font-size:9.5pt;">
                ${sec.key_points_english
                  .map((pt) => `<li style="margin-bottom:3px;">${escapeHtml(pt)}</li>`)
                  .join("")}
              </ul>
            </div>`
          )
          .join("")}
      </div>`
    : "";

  const questionsHtml =
    lesson.boardQuestions.length > 0
      ? `<div class="section-card">
          <span class="section-label section-label-emerald">Practice Questions & Model Answers</span>
          ${lesson.boardQuestions
            .map(
              (q, i) => `<div class="sub-card">
                <div class="pill-row" style="margin-top:0;margin-bottom:6px;">
                  <span class="pill pill-emerald">Q${i + 1} • ${q.marks} ${q.marks === 1 ? "Mark" : "Marks"}</span>
                  ${q.boardReference ? `<span class="pill">${escapeHtml(q.boardReference)}</span>` : ""}
                  ${q.source?.label ? `<span class="pill pill-amber">${escapeHtml(q.source.label)}</span>` : ""}
                </div>
                <p class="english-block"><strong>${escapeHtml(q.question)}</strong></p>
                ${q.questionUrdu ? `<p class="urdu-block" dir="rtl">${escapeHtml(q.questionUrdu)}</p>` : ""}
                <div class="answer-box"><strong>Model Answer:</strong>\n${escapeHtml(q.answer)}</div>
              </div>`
            )
            .join("")}
        </div>`
      : "";

  const resourcesHtml = lesson.externalResources
    ? `<div class="section-card">
        <span class="section-label">Verified Study Resources, Reddit & YouTube</span>
        ${lesson.externalResources.youtube_videos
          .map(
            (v) => `<div class="sub-card">
              <strong>${escapeHtml(v.title)}</strong> <span class="pill">${escapeHtml(v.channel_or_source)}</span> <span class="pill ${v.isFallbackSearch ? "pill-amber" : "pill-emerald"}">${v.isFallbackSearch ? "Direct Topic Search" : "Verified Web Link"}</span>
              <p class="english-block">${escapeHtml(v.url)}</p>
            </div>`
          )
          .join("")}
        ${lesson.externalResources.community_discussions
          .map(
            (d) => `<div class="sub-card">
              <strong>${escapeHtml(d.title)}</strong> <span class="pill">${escapeHtml(d.platform)}</span> <span class="pill ${d.isFallbackSearch ? "pill-amber" : "pill-emerald"}">${d.isFallbackSearch ? "Direct Topic Search" : "Verified Web Link"}</span>
              <p class="english-block">${escapeHtml(d.summary)} — ${escapeHtml(d.url)}</p>
            </div>`
          )
          .join("")}
        ${lesson.externalResources.study_websites
          .map(
            (w) => `<div class="sub-card">
              <strong>${escapeHtml(w.title)}</strong> <span class="pill">${escapeHtml(w.domain)}</span> <span class="pill ${w.isFallbackSearch ? "pill-amber" : "pill-emerald"}">${w.isFallbackSearch ? "Direct Topic Search" : "Verified Web Link"}</span>
              <p class="english-block">${escapeHtml(w.why_useful)} — ${escapeHtml(w.url)}</p>
            </div>`
          )
          .join("")}
      </div>`
    : lesson.citations.length > 0
      ? `<div class="section-card">
          <span class="section-label">Source Citations</span>
          <ul style="margin:4px 0 0 18px;padding:0;font-size:9pt;">
            ${lesson.citations
              .map(
                (c) =>
                  `<li>${escapeHtml(c.title)} — ${escapeHtml(c.uri)}</li>`
              )
              .join("")}
          </ul>
        </div>`
      : "";

  const bodyHtml = `
    ${keyTermsHtml}
    ${deepChapterHtml}
    <div class="section-card">
      <span class="section-label">Urdu Explanation (اردو وضاحت)</span>
      ${urduChunksHtml}
    </div>
    ${
      lesson.explanationRomanUrdu
        ? `<div class="section-card">
            <span class="section-label">Roman Urdu Summary</span>
            <p class="english-block">${escapeHtml(lesson.explanationRomanUrdu)}</p>
          </div>`
        : ""
    }
    <div class="section-card">
      <span class="section-label section-label-emerald">English Summary</span>
      <p class="english-block">${escapeHtml(lesson.explanationEnglish)}</p>
    </div>
    ${diagramHtml}
    ${questionsHtml}
    ${resourcesHtml}
  `;

  const html = buildReportShell({
    title: `${lesson.topicTitle} — Aapka Teacher Study Guide`,
    badgeText: "Study Guide",
    badgeColor: "#d97706",
    student,
    subject: lesson.subject,
    topicTitle: lesson.topicTitle,
    dateLabel: formatReportDate(lesson.createdAt),
    bodyHtml,
  });

  triggerCleanIframePrint(html);
}

export function exportCheckWorkReportPdf(
  result: CheckWorkResult,
  student: StudentProfile | null
): void {
  const verdictLabel =
    result.verdict === "correct"
      ? "All Correct"
      : result.verdict === "partially_correct"
        ? "Almost There"
        : "Needs Fix";

  const rightHtml =
    result.what_you_did_right.length > 0
      ? `<div class="section-card">
          <span class="section-label section-label-emerald">What You Did Right</span>
          <ul style="margin:4px 0 0 18px;padding:0;">
            ${result.what_you_did_right
              .map((item) => `<li style="margin-bottom:4px;">${escapeHtml(item)}</li>`)
              .join("")}
          </ul>
        </div>`
      : "";

  const mistakesHtml =
    result.mistakes_found.length > 0
      ? `<div class="section-card">
          <span class="section-label">Pinpointed Mistakes & Fixes (${result.mistakes_found.length})</span>
          ${result.mistakes_found
            .map(
              (m) => `<div class="sub-card">
                <span class="pill pill-amber">${escapeHtml(m.step_or_line)}</span>
                <div class="wrong-box"><strong>You Wrote:</strong>\n${escapeHtml(m.student_wrote)}</div>
                <p class="urdu-block" dir="rtl">${escapeHtml(m.why_it_is_wrong_urdu)}</p>
                <p class="english-block" style="margin-top:4px;">${escapeHtml(m.why_it_is_wrong_english)}</p>
                <div class="hint-box">
                  <span class="section-label" style="margin-bottom:2px;">Guided Hint</span>
                  <p class="urdu-block" dir="rtl">${escapeHtml(m.guided_hint_urdu)}</p>
                </div>
                <div class="code-fix"><strong>Corrected Step:</strong>\n${escapeHtml(m.corrected_step)}</div>
              </div>`
            )
            .join("")}
        </div>`
      : `<div class="section-card">
          <span class="section-label section-label-emerald">Result</span>
          <p class="english-block">No mistakes found — excellent work!</p>
        </div>`;

  const bodyHtml = `
    <div class="section-card">
      <span class="section-label">Verdict & Accuracy Summary</span>
      <div class="pill-row" style="margin-top:4px;margin-bottom:8px;">
        <span class="pill pill-emerald">Verdict: ${verdictLabel}</span>
        <span class="pill pill-amber">Accuracy Score: ${result.accuracy_score}%</span>
        ${result.weak_concepts.map((wc) => `<span class="pill">${escapeHtml(wc)}</span>`).join("")}
      </div>
      <p class="urdu-block" dir="rtl">${escapeHtml(result.summary_urdu)}</p>
      <p class="english-block" style="margin-top:6px;">${escapeHtml(result.summary_english)}</p>
    </div>
    ${rightHtml}
    ${mistakesHtml}
    ${
      result.quick_revision_tip
        ? `<div class="section-card">
            <span class="section-label">Quick Revision Tip</span>
            <p class="english-block">${escapeHtml(result.quick_revision_tip)}</p>
          </div>`
        : ""
    }
  `;

  const html = buildReportShell({
    title: `${result.topic_title} — Diagnostic Report`,
    badgeText: "Mistake Diagnostic Report",
    badgeColor: "#059669",
    student,
    subject: result.subject,
    topicTitle: result.topic_title,
    dateLabel: formatReportDate(),
    bodyHtml,
  });

  triggerCleanIframePrint(html);
}

export function exportMasteryCheatSheetPdf(
  dashboard: MasteryDashboardResponse,
  student: StudentProfile | null
): void {
  const weakList = dashboard.mastery.filter(
    (m) => m.weak_concepts && m.weak_concepts.length > 0
  );

  const weakHtml =
    weakList.length > 0
      ? `<div class="section-card">
          <span class="section-label">Weak Concepts to Revise</span>
          ${weakList
            .map(
              (item) => `<div class="sub-card">
                <strong>[${escapeHtml(item.subject)}] ${escapeHtml(item.topic_name)} (${item.mastery_score}%)</strong>
                <div class="pill-row">
                  ${item.weak_concepts
                    .map((wc) => `<span class="pill pill-amber">${escapeHtml(wc)}</span>`)
                    .join("")}
                </div>
                ${item.revision_notes ? `<p class="english-block" style="margin-top:6px;">${escapeHtml(item.revision_notes)}</p>` : ""}
              </div>`
            )
            .join("")}
        </div>`
      : "";

  const masteryHtml =
    dashboard.mastery.length > 0
      ? `<div class="section-card">
          <span class="section-label section-label-emerald">Subject & Topic Mastery Progress</span>
          ${dashboard.mastery
            .map(
              (item) => `<div class="sub-card">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong>[${escapeHtml(item.subject)}] ${escapeHtml(item.topic_name)}</strong>
                  <span class="pill pill-emerald">${item.mastery_score}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${Math.max(0, Math.min(100, item.mastery_score))}%;"></div>
                </div>
                ${item.revision_notes ? `<p class="english-block" style="margin-top:6px;">${escapeHtml(item.revision_notes)}</p>` : ""}
              </div>`
            )
            .join("")}
        </div>`
      : `<div class="section-card"><p class="english-block">No tracked topics yet. Scan a study page or complete a viva round first.</p></div>`;

  const sessionsHtml =
    dashboard.sessions.length > 0
      ? `<div class="section-card">
          <span class="section-label">Recent Study Summaries</span>
          ${dashboard.sessions
            .slice(0, 5)
            .map(
              (s) => `<div class="sub-card">
                <strong>${escapeHtml(s.subject)}: ${escapeHtml(s.topic_title)}</strong>
                <p class="urdu-block" dir="rtl">${escapeHtml(s.explanation_urdu)}</p>
                <p class="english-block">${escapeHtml(s.explanation_english)}</p>
              </div>`
            )
            .join("")}
        </div>`
      : "";

  const bodyHtml = `
    <div class="section-card">
      <span class="section-label section-label-emerald">Overall Exam Readiness</span>
      <div class="pill-row" style="margin-top:4px;">
        <span class="pill pill-emerald">Readiness Score: ${dashboard.overallReadiness}%</span>
        <span class="pill">${dashboard.mastery.length} Topics Tracked</span>
        <span class="pill">${dashboard.sessions.length} Study Scans Saved</span>
      </div>
    </div>
    ${weakHtml}
    ${masteryHtml}
    ${sessionsHtml}
  `;

  const html = buildReportShell({
    title: "Aapka Teacher — Revision Cheat Sheet",
    badgeText: "Revision Cheat Sheet",
    badgeColor: "#0f172a",
    student,
    subject: "All Subjects",
    topicTitle: "Personalized Revision Cheat Sheet",
    dateLabel: formatReportDate(),
    bodyHtml,
  });

  triggerCleanIframePrint(html);
}
