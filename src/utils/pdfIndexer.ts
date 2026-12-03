import * as pdfjsLib from "pdfjs-dist";
import type { IndexedPdfItem } from "../types/pipeline";

// Configure pdfjs-dist worker via CDN compatible with Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

interface OutlineNode {
  title: string;
  items?: OutlineNode[];
}

function formatOutlineTree(nodes: OutlineNode[], depth = 0, lines: string[] = []): string[] {
  for (const node of nodes) {
    if (lines.length >= 120) break;
    const title = (node.title || "").replace(/\s+/g, " ").trim();
    if (title) {
      const indent = "  ".repeat(Math.min(depth, 4));
      lines.push(`${indent}- ${title}`);
    }
    if (Array.isArray(node.items) && node.items.length > 0) {
      formatOutlineTree(node.items, depth + 1, lines);
    }
  }
  return lines;
}

export interface IndexingProgressCallback {
  (progress: { current: number; total: number; currentFileName: string }): void;
}

export async function indexPdfFilesLocally(
  fileList: FileList | File[],
  onProgress?: IndexingProgressCallback
): Promise<{ items: IndexedPdfItem[]; fileMap: Map<string, File> }> {
  const pdfFiles = Array.from(fileList)
    .filter((f) => f.name.toLowerCase().endsWith(".pdf"))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const items: IndexedPdfItem[] = [];
  const fileMap = new Map<string, File>();

  for (let i = 0; i < pdfFiles.length; i++) {
    const file = pdfFiles[i];
    const relativePath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const id = `${relativePath}__${file.size}`;
    const tamanhoMB = Number((file.size / (1024 * 1024)).toFixed(2));

    onProgress?.({
      current: i + 1,
      total: pdfFiles.length,
      currentFileName: file.name,
    });

    fileMap.set(file.name, file);

    let totalPaginas = 0;
    let outlineText = "";
    let previewText = "";
    let summaryStatus: IndexedPdfItem["summaryStatus"] = "Páginas iniciais extraídas";
    let errorNote: string | undefined;

    let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    try {
      const buffer = await file.arrayBuffer();
      loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        verbosity: 0,
      });
      const pdf = await loadingTask.promise;
      totalPaginas = pdf.numPages;

      try {
        const outline = await pdf.getOutline();
        if (Array.isArray(outline) && outline.length > 0) {
          const lines = formatOutlineTree(outline as OutlineNode[]);
          if (lines.length > 0) {
            outlineText = lines.join("\n").slice(0, 1500);
            summaryStatus = "Sumário extraído";
          }
        }
      } catch {
        // Fallback silently to initial pages when outline is absent or malformed
      }

      const pagesToRead = Math.min(3, totalPaginas);
      const chunks: string[] = [];
      let totalChars = 0;

      for (let p = 1; p <= pagesToRead; p++) {
        if (totalChars >= 2500) break;
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (pageText) {
          const formatted = `[Pág. ${p}] ${pageText}`;
          chunks.push(formatted);
          totalChars += formatted.length;
        }
        page.cleanup();
      }

      previewText = chunks.join("\n").slice(0, 2500);
      await pdf.cleanup();
    } catch (err) {
      errorNote =
        err instanceof Error
          ? err.message
          : "Não foi possível extrair metadados completos deste PDF.";
    } finally {
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore cleanup failure
        }
      }
    }

    items.push({
      id,
      nome: file.name,
      relativePath,
      totalPaginas,
      tamanhoMB,
      outlineText,
      previewText,
      summaryStatus,
      errorNote,
    });
  }

  return { items, fileMap };
}
