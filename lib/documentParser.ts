export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const DIRECT_PDF_INLINE_LIMIT = 3 * 1024 * 1024;

export type SupportedDocumentType = "PDF" | "DOCX" | "PPTX" | "TXT" | "MD";

export interface DocumentParseResult {
  kind: "pdf_inline" | "extracted_text";
  fileName: string;
  fileSizeLabel: string;
  documentType: SupportedDocumentType;
  fileBase64?: string;
  mimeType?: string;
  extractedText?: string;
  pageCount?: number;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file contents."));
      }
    };
    reader.onerror = () => reject(new Error("Unable to read selected file."));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read text file."));
      }
    };
    reader.onerror = () => reject(new Error("Unable to read text file."));
    reader.readAsText(file);
  });
}

function extractSlideNumber(path: string): number {
  const match = path.match(/slide(\d+)\.xml$/i);
  return match ? Number(match[1]) : 0;
}

function extractXmlTextNodes(xmlString: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, "application/xml");
  const allElements = doc.getElementsByTagName("*");
  const lines: string[] = [];

  for (let i = 0; i < allElements.length; i++) {
    const el = allElements[i];
    if (el.localName === "t" && el.textContent) {
      const cleaned = el.textContent.trim();
      if (cleaned) {
        lines.push(cleaned);
      }
    }
  }

  return lines.join(" ");
}

async function extractPdfText(
  file: File,
  onProgress?: (status: string) => void
): Promise<{ text: string; pageCount: number }> {
  onProgress?.("Reading PDF text...");
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pageChunks: string[] = [];
  const totalPages = pdf.numPages;

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.(`Reading PDF (page ${pageNum} of ${totalPages})...`);
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageStrings: string[] = [];

    for (const item of textContent.items) {
      if ("str" in item && typeof item.str === "string" && item.str.trim()) {
        pageStrings.push(item.str);
      }
    }

    const combinedPageText = pageStrings.join(" ").trim();
    if (combinedPageText) {
      pageChunks.push(`--- Page ${pageNum} ---\n${combinedPageText}`);
    }
  }

  const finalText = pageChunks.join("\n\n").trim();
  return {
    text: finalText.slice(0, 50000),
    pageCount: totalPages,
  };
}

export async function parseStudyDocument(
  file: File,
  onProgress?: (status: string) => void
): Promise<DocumentParseResult> {
  const fileSizeLabel = formatFileSize(file.size);

  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error(
      `This file is ${fileSizeLabel}, which exceeds the 20 MB limit. Please upload a document under 20 MB.`
    );
  }

  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".doc") && !lowerName.endsWith(".docx")) {
    throw new Error(
      "Legacy binary .doc files are not supported in browser extraction. Please save the file as .docx or .pdf and upload again."
    );
  }

  if (file.type === "application/pdf" || lowerName.endsWith(".pdf")) {
    try {
      const { text, pageCount } = await extractPdfText(file, onProgress);
      if (text.trim()) {
        return {
          kind: "extracted_text",
          fileName: file.name,
          fileSizeLabel,
          documentType: "PDF",
          extractedText: text,
          pageCount,
        };
      }
    } catch {}

    if (file.size <= DIRECT_PDF_INLINE_LIMIT) {
      onProgress?.("Preparing PDF for scan...");
      const dataUrl = await readFileAsDataUrl(file);
      return {
        kind: "pdf_inline",
        fileName: file.name,
        fileSizeLabel,
        documentType: "PDF",
        fileBase64: dataUrl,
        mimeType: "application/pdf",
      };
    }

    throw new Error(
      "This large PDF contains scanned images without selectable text. Please upload a smaller PDF under 3 MB or capture screenshots of the pages."
    );
  }

  if (
    lowerName.endsWith(".docx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    onProgress?.("Extracting text from Word document...");
    const mammothModule = await import("mammoth");
    const mammoth = mammothModule.default ?? mammothModule;
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = (result.value || "").trim();

    if (!text) {
      throw new Error(
        "No readable text was found inside this Word (.docx) document."
      );
    }

    return {
      kind: "extracted_text",
      fileName: file.name,
      fileSizeLabel,
      documentType: "DOCX",
      extractedText: text.slice(0, 80000),
    };
  }

  if (
    lowerName.endsWith(".pptx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    onProgress?.("Extracting PowerPoint slides...");
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default ?? JSZipModule;
    const arrayBuffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);

    const slidePaths = Object.keys(zip.files)
      .filter((path) => /^ppt\/slides\/slide\d+\.xml$/i.test(path))
      .sort((a, b) => extractSlideNumber(a) - extractSlideNumber(b));

    if (slidePaths.length === 0) {
      throw new Error(
        "No slides were found inside this PowerPoint (.pptx) file."
      );
    }

    const slidesText: string[] = [];
    for (const slidePath of slidePaths) {
      const xml = await zip.files[slidePath].async("string");
      const slideText = extractXmlTextNodes(xml);
      if (slideText) {
        slidesText.push(
          `--- Slide ${extractSlideNumber(slidePath)} ---\n${slideText}`
        );
      }
    }

    const combined = slidesText.join("\n\n").trim();
    if (!combined) {
      throw new Error(
        "No readable text was found inside this PowerPoint (.pptx) presentation."
      );
    }

    return {
      kind: "extracted_text",
      fileName: file.name,
      fileSizeLabel,
      documentType: "PPTX",
      extractedText: combined.slice(0, 80000),
      pageCount: slidePaths.length,
    };
  }

  if (
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md") ||
    file.type.startsWith("text/")
  ) {
    onProgress?.("Reading notes file...");
    const rawText = (await readFileAsText(file)).trim();
    if (!rawText) {
      throw new Error("The selected notes file is empty.");
    }

    return {
      kind: "extracted_text",
      fileName: file.name,
      fileSizeLabel,
      documentType: lowerName.endsWith(".md") ? "MD" : "TXT",
      extractedText: rawText.slice(0, 80000),
    };
  }

  throw new Error(
    "Unsupported document format. Please upload PDF, DOCX, PPTX, TXT, or MD files (up to 20 MB)."
  );
}
