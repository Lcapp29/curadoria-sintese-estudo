import React, { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  FileText,
  Code2,
  Copy,
  Check,
  Download,
  ArrowLeft,
  ClipboardCheck,
} from "lucide-react";
import type { Agent3SynthesisResult, ExamParameters } from "../types/pipeline";
import {
  buildDownloadFilename,
  copyRichTextForGoogleDocs,
} from "../utils/apiClient";

interface Step5OutputExportProps {
  synthesisResult: Agent3SynthesisResult | null;
  params: ExamParameters;
  onBack: () => void;
}

export const Step5OutputExport: React.FC<Step5OutputExportProps> = ({
  synthesisResult,
  params,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<"formatted" | "raw">("formatted");
  const [copiedDocs, setCopiedDocs] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const markdownContainerRef = useRef<HTMLDivElement | null>(null);

  const markdown = synthesisResult?.markdown || "";

  const handleCopyForGoogleDocs = async () => {
    if (!markdown) return;
    await copyRichTextForGoogleDocs(markdownContainerRef.current, markdown);
    setCopiedDocs(true);
    setTimeout(() => setCopiedDocs(false), 2500);
  };

  const handleCopyMarkdown = async () => {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown);
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 2500);
  };

  const handleDownloadMd = () => {
    if (!markdown) return;
    const filename = buildDownloadFilename(params.disciplina, params.topicos);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  if (!synthesisResult) {
    return (
      <section className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nenhuma síntese gerada nesta sessão
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Execute o pipeline multi-agente a partir da Etapa 3 para gerar o resumo direcionado e as questões comentadas.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar à Auditoria
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 05 · Saída em Texto Corrido &amp; Exportação
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Documento Consolidado (Staging)
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{params.concurso}</span>
            <span aria-hidden="true">·</span>
            <span>{params.disciplina || "Disciplina"}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              Modelo: {synthesisResult.modelUsed} (Free Tier)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("formatted")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "formatted"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Leitura Formatada
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("raw")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "raw"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Markdown Bruto &amp; Download
            </button>
          </div>
        </div>
      </div>

      {activeTab === "formatted" ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Visualização editorial pronta para cópia formatada (títulos, listas e tabelas preservados)
            </span>
            <button
              type="button"
              onClick={handleCopyForGoogleDocs}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedDocs ? (
                <>
                  <ClipboardCheck className="w-4 h-4" />
                  Copiado para Google Docs
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copiar para Google Docs
                </>
              )}
            </button>
          </div>

          <div
            ref={markdownContainerRef}
            className="p-6 sm:p-10 max-w-4xl mx-auto text-slate-800 dark:text-slate-200 prose-staging"
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90">
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              {buildDownloadFilename(params.disciplina, params.topicos)}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedMarkdown ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Markdown copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar Markdown
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadMd}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar .md
              </button>
            </div>
          </div>

          <pre className="p-5 overflow-x-auto bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap max-h-[70vh] overflow-y-auto">
            {markdown}
          </pre>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Checkpoint
        </button>
      </div>
    </section>
  );
};
