import type {
  Agent1RouteResult,
  Agent2AuditResult,
  Agent3SynthesisResult,
  ExamParameters,
  IndexedPdfItem,
  UploadedPdfRef,
} from "../types/pipeline";

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Resposta inválida do servidor (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errMsg =
      typeof data.error === "string" && data.error.trim()
        ? data.error
        : `Erro HTTP ${res.status} ao comunicar com o servidor.`;
    const error = new Error(errMsg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return data as T;
}

export async function runAgent1Route(
  params: ExamParameters,
  catalog: IndexedPdfItem[]
): Promise<Agent1RouteResult> {
  const res = await fetch("/api/agent/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      catalog: catalog.map((c) => ({
        id: c.id,
        nome: c.nome,
        totalPaginas: c.totalPaginas,
        tamanhoMB: c.tamanhoMB,
        outlineText: c.outlineText,
        previewText: c.previewText,
      })),
    }),
  });
  return parseJsonResponse<Agent1RouteResult>(res);
}

export async function uploadPdfToGemini(file: File): Promise<UploadedPdfRef> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("displayName", file.name);

  const res = await fetch("/api/files/upload", {
    method: "POST",
    body: formData,
  });

  const data = await parseJsonResponse<{
    fileName: string;
    uri: string;
    mimeType: string;
    displayName: string;
  }>(res);

  return {
    nome: file.name,
    fileName: data.fileName,
    uri: data.uri,
    mimeType: data.mimeType,
    displayName: data.displayName,
    uploadedAt: new Date().toISOString(),
  };
}

export async function runAgent2Audit(
  params: ExamParameters,
  files: Array<{ nome: string; uri: string; mimeType: string }>
): Promise<Agent2AuditResult> {
  const res = await fetch("/api/agent/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      files,
    }),
  });
  return parseJsonResponse<Agent2AuditResult>(res);
}

export async function runAgent3Synthesize(payload: {
  baseInstructions: string;
  params: ExamParameters;
  auditResult: Agent2AuditResult;
  files: Array<{ nome: string; uri: string; mimeType: string }>;
}): Promise<Agent3SynthesisResult> {
  const res = await fetch("/api/agent/synthesize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      baseInstructions: payload.baseInstructions,
      concurso: payload.params.concurso,
      banca: payload.params.banca,
      disciplina: payload.params.disciplina,
      topicos: payload.params.topicos,
      nivel: payload.params.nivel,
      quantidadeQuestoes: payload.params.quantidadeQuestoes,
      ocultarCitacoesFonte: payload.params.ocultarCitacoesFonte,
      auditResult: payload.auditResult,
      files: payload.files,
    }),
  });
  const data = await parseJsonResponse<Omit<Agent3SynthesisResult, "generatedAt">>(res);
  return {
    ...data,
    generatedAt: new Date().toISOString(),
  };
}

export async function saveLocalBackup(payload: {
  concurso: string;
  disciplina: string;
  topico: string;
  markdownFinal: string;
  dadosAuditoria: unknown;
}): Promise<{
  success: boolean;
  savedPath: string;
  auditPath?: string;
  folderPath?: string;
}> {
  const res = await fetch("/api/save-backup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{
    success: boolean;
    savedPath: string;
    auditPath?: string;
    folderPath?: string;
  }>(res);
}

export async function copyRichTextForGoogleDocs(
  renderedElement: HTMLElement | null,
  fallbackMarkdown: string
): Promise<void> {
  if (!renderedElement) {
    await navigator.clipboard.writeText(fallbackMarkdown);
    return;
  }

  const clone = renderedElement.cloneNode(true) as HTMLElement;
  // Normalize inline styles slightly so Google Docs pastes clean tables and headings
  const tables = clone.querySelectorAll("table");
  tables.forEach((table) => {
    table.setAttribute("border", "1");
    table.style.borderCollapse = "collapse";
    table.style.width = "100%";
  });
  const cells = clone.querySelectorAll("th, td");
  cells.forEach((cell) => {
    (cell as HTMLElement).style.border = "1px solid #cbd5e1";
    (cell as HTMLElement).style.padding = "6px 10px";
  });

  const htmlPayload = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.5;">${clone.innerHTML}</body></html>`;
  const plainText = renderedElement.innerText || fallbackMarkdown;

  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    const item = new ClipboardItem({
      "text/html": new Blob([htmlPayload], { type: "text/html" }),
      "text/plain": new Blob([plainText], { type: "text/plain" }),
    });
    await navigator.clipboard.write([item]);
    return;
  }

  await navigator.clipboard.writeText(plainText);
}

export function buildDownloadFilename(disciplina: string, topicos: string): string {
  const clean = (val: string, fallback: string) =>
    (val || fallback)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toLowerCase()
      .slice(0, 36) || fallback;

  const discSlug = clean(disciplina, "disciplina");
  const topicSlug = clean(topicos.split("\n")[0] || topicos, "topico");
  return `${discSlug}_${topicSlug}.md`;
}
