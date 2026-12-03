import React, { useMemo, useRef, useState } from "react";
import {
  FolderOpen,
  Play,
  ArrowLeft,
  Search,
  FileText,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Database,
  AlertCircle,
} from "lucide-react";
import type { IndexedPdfItem, UploadedPdfRef } from "../types/pipeline";

interface Step3PdfSourcesProps {
  catalog: IndexedPdfItem[];
  fileMap: Map<string, File>;
  uploadCache: Record<string, UploadedPdfRef>;
  isIndexing: boolean;
  indexingProgress: { current: number; total: number; currentFileName: string } | null;
  canRunPipeline: boolean;
  isPipelineRunning: boolean;
  onSelectFolder: (files: FileList) => void;
  onClearCatalog: () => void;
  onRunPipeline: () => void;
  onBack: () => void;
}

export const Step3PdfSources: React.FC<Step3PdfSourcesProps> = ({
  catalog,
  fileMap,
  uploadCache,
  isIndexing,
  indexingProgress,
  canRunPipeline,
  isPipelineRunning,
  onSelectFolder,
  onClearCatalog,
  onRunPipeline,
  onBack,
}) => {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.nome.toLowerCase().includes(q) ||
        item.outlineText.toLowerCase().includes(q)
    );
  }, [catalog, searchQuery]);

  const totalPages = useMemo(
    () => catalog.reduce((acc, item) => acc + item.totalPaginas, 0),
    [catalog]
  );

  const totalSizeMB = useMemo(
    () => catalog.reduce((acc, item) => acc + item.tamanhoMB, 0),
    [catalog]
  );

  const cachedCount = useMemo(
    () => catalog.filter((item) => Boolean(uploadCache[item.nome])).length,
    [catalog, uploadCache]
  );

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onSelectFolder(e.target.files);
    }
    e.target.value = "";
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 03 · Indexação Local (Zero Tokens)
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Seleção da Pasta Local de Fontes (PDFs)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Os arquivos são indexados localmente no navegador via pdfjs-dist (sumário e primeiras 3 páginas até 2.500 caracteres). Apenas os 4 PDFs escolhidos pelo roteador serão enviados à API.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <input
            ref={folderInputRef}
            type="file"
            multiple
            onChange={handleFolderInputChange}
            className="hidden"
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
          />
          <button
            type="button"
            disabled={isIndexing || isPipelineRunning}
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Selecionar Pasta de PDFs
          </button>

          <button
            type="button"
            disabled={!canRunPipeline || isIndexing || isPipelineRunning}
            onClick={onRunPipeline}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Executar Pipeline
          </button>
        </div>
      </div>

      {isIndexing && indexingProgress && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Indexando PDFs localmente no navegador...
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {indexingProgress.current} / {indexingProgress.total}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-150"
              style={{
                width: `${Math.round(
                  (indexingProgress.current / Math.max(1, indexingProgress.total)) * 100
                )}%`,
              }}
            />
          </div>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            Processando: {indexingProgress.currentFileName}
          </p>
        </div>
      )}

      {catalog.length === 0 && !isIndexing ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nenhuma pasta de apostilas indexada
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Clique em "Selecionar Pasta de PDFs" para indexar localmente até 30+ apostilas em segundos sem consumir tokens da API.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              Selecionar Pasta de PDFs
            </button>
          </div>
        </div>
      ) : (
        catalog.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                <span className="font-sans font-medium text-slate-900 dark:text-slate-100">
                  {catalog.length} {catalog.length === 1 ? "arquivo PDF" : "arquivos PDF"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{totalPages.toLocaleString("pt-BR")} páginas totais</span>
                <span aria-hidden="true">·</span>
                <span>{totalSizeMB.toFixed(2)} MB</span>
                {cachedCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-sans">
                      <Database className="w-3.5 h-3.5" />
                      {cachedCount} em cache na sessão
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar por nome ou sumário..."
                    className="pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 w-64"
                  />
                </div>
                <button
                  type="button"
                  onClick={onClearCatalog}
                  className="text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Limpar lista
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-3 px-4">Nome do Arquivo</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Páginas</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Tamanho (MB)</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status do Sumário</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Prévia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredCatalog.map((item) => {
                      const isExpanded = expandedId === item.id;
                      const isCached = Boolean(uploadCache[item.nome]);
                      const hasLocalHandle = fileMap.has(item.nome);
                      return (
                        <React.Fragment key={item.id}>
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900 dark:text-slate-100 break-all">
                                {item.nome}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {item.relativePath !== item.nome && (
                                  <span className="truncate max-w-md">{item.relativePath}</span>
                                )}
                                {isCached && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    Upload em cache
                                  </span>
                                )}
                                {!isCached && !hasLocalHandle && (
                                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                    <AlertCircle className="w-3 h-3" />
                                    Sessão importada — reselecione a pasta se precisar enviar
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {item.totalPaginas}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {item.tamanhoMB.toFixed(2)} MB
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {item.summaryStatus === "Sumário extraído" ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  <BookOpen className="w-3.5 h-3.5" />
                                  Sumário extraído
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                                  <FileText className="w-3.5 h-3.5" />
                                  Páginas iniciais extraídas
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId(isExpanded ? null : item.id)
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                {isExpanded ? (
                                  <>
                                    Ocultar
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </>
                                ) : (
                                  <>
                                    Inspecionar
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/80 dark:bg-slate-950/60">
                              <td colSpan={5} className="p-4">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                  <div className="space-y-1.5">
                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                      Árvore de Marcadores (Outline)
                                    </p>
                                    <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                      {item.outlineText || "(Sem árvore de marcadores embutida no PDF)"}
                                    </pre>
                                  </div>
                                  <div className="space-y-1.5">
                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                      Amostra das 3 Primeiras Páginas (máx. 2.500 caracteres)
                                    </p>
                                    <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                      {item.previewText || "(Nenhum texto extraível nas páginas iniciais)"}
                                    </pre>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>

        {!canRunPipeline && catalog.length > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Informe ao menos um tópico do edital na Etapa 2 para executar o pipeline.
          </p>
        )}
      </div>
    </section>
  );
};
