export type KnowledgeLevel =
  | "Primeiro Contato (Explicação didática da base teórica antes das exceções)"
  | "Intermediário (Foco em exceções, prazos, tabelas comparativas e pegadinhas)"
  | "Reta Final (Síntese cirúrgica de alta incidência e jurisprudência recente)";

export interface ExamParameters {
  concurso: string;
  banca: string;
  disciplina: string;
  topicos: string;
  nivel: KnowledgeLevel;
  quantidadeQuestoes: number;
  ocultarCitacoesFonte: boolean;
}

export type SummaryExtractionStatus =
  | "Sumário extraído"
  | "Páginas iniciais extraídas";

export interface IndexedPdfItem {
  id: string;
  nome: string;
  relativePath: string;
  totalPaginas: number;
  tamanhoMB: number;
  outlineText: string;
  previewText: string;
  summaryStatus: SummaryExtractionStatus;
  errorNote?: string;
}

export interface UploadedPdfRef {
  nome: string;
  fileName: string;
  uri: string;
  mimeType: string;
  displayName: string;
  uploadedAt: string;
}

export interface SelectedSourceItem {
  nome: string;
  justificativa: string;
}

export interface DiscardedSourceItem {
  nome: string;
  motivo: string;
}

export interface Agent1RouteResult {
  arquivos_selecionados: SelectedSourceItem[];
  arquivos_descartados: DiscardedSourceItem[];
}

export interface AuditUpdatedItem {
  norma_ou_tema: string;
  o_que_consta_no_pdf: string;
  regra_vigente_atualizada: string;
}

export interface AuditExcludedItem {
  norma_ou_tema: string;
  motivo_exclusao: string;
}

export interface AuditAddedItem {
  norma_ou_tema: string;
  motivo_inclusao: string;
}

export interface Agent2AuditResult {
  atualizados: AuditUpdatedItem[];
  excluidos: AuditExcludedItem[];
  adicionados: AuditAddedItem[];
  pontos_alta_incidencia: string[];
  pegadinhas_banca: string[];
}

export interface Agent3SynthesisResult {
  markdown: string;
  modelUsed: string;
  fallbackTriggered: boolean;
  fallbackReason?: string;
  generatedAt: string;
}

export type StageStatus =
  | "idle"
  | "running"
  | "completed"
  | "error"
  | "skipped";

export interface PipelineProgress {
  agent1: StageStatus;
  upload: StageStatus;
  agent2: StageStatus;
  agent3: StageStatus;
  activeMessage: string;
  uploadSummary?: {
    total: number;
    cachedHits: number;
    uploadedNow: number;
  };
  errorMessage?: string;
}

export interface BackupStatus {
  status: "idle" | "saving" | "saved" | "error";
  savedPath?: string;
  auditPath?: string;
  folderPath?: string;
  savedAt?: string;
  errorMessage?: string;
}

export interface SessionExportPayload {
  version: number;
  exportedAt: string;
  baseInstructions: string;
  params: ExamParameters;
  catalog: IndexedPdfItem[];
  uploadCache: Record<string, UploadedPdfRef>;
  routeResult: Agent1RouteResult | null;
  auditResult: Agent2AuditResult | null;
  synthesisResult: Agent3SynthesisResult | null;
}

export const KNOWLEDGE_LEVEL_OPTIONS: KnowledgeLevel[] = [
  "Primeiro Contato (Explicação didática da base teórica antes das exceções)",
  "Intermediário (Foco em exceções, prazos, tabelas comparativas e pegadinhas)",
  "Reta Final (Síntese cirúrgica de alta incidência e jurisprudência recente)",
];

export const DEFAULT_BASE_INSTRUCTIONS = `# Diretrizes de Curadoria e Síntese Editorial

1. **Rigor Normativo**: Verifique sempre a vigência de leis, decretos, resoluções e entendimentos sumulados antes de consolidar o material.
2. **Fidelidade às Fontes**: Utilize os PDFs selecionados como base técnica do conteúdo, respeitando a configuração de exibição ou omissão de citações às apostilas definida nos parâmetros.
3. **Sinalização de Atualizações**: Substitua integralmente dispositivos superados pelas regras vigentes e sinalize inclusões externas relevantes com \`[ADIÇÃO EXTERNA]\`.
4. **Clareza Didática**: Utilize linguagem técnica precisa, tabelas comparativas para institutos correlatos e alertas objetivos para inversões literais típicas da banca.
5. **Questões Comentadas**: Elabore itens inéditos fiéis ao padrão da banca examinadora, com gabarito explícito e fundamentação objetiva.`;
