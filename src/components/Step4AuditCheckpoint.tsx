import React, { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  XCircle,
  Clock,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  FileCheck2,
  FileX2,
  AlertTriangle,
  PlusCircle,
  Trash2,
  Crosshair,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type {
  Agent1RouteResult,
  Agent2AuditResult,
  Agent3SynthesisResult,
  PipelineProgress,
  StageStatus,
  UploadedPdfRef,
} from "../types/pipeline";

interface Step4AuditCheckpointProps {
  progress: PipelineProgress;
  isPipelineRunning: boolean;
  routeResult: Agent1RouteResult | null;
  auditResult: Agent2AuditResult | null;
  synthesisResult: Agent3SynthesisResult | null;
  uploadCache: Record<string, UploadedPdfRef>;
  onRetryPipeline: () => void;
  onRetrySynthesisOnly: () => void;
  onBack: () => void;
  onNext: () => void;
}

function StageStatusIcon({ status }: { status: StageStatus }) {
  switch (status) {
    case "running":
      return <Loader2 className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />;
    case "completed":
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case "error":
      return <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
    default:
      return <Clock className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />;
  }
}

function stageLabel(status: StageStatus): string {
  switch (status) {
    case "running":
      return "Em execução";
    case "completed":
      return "Concluído";
    case "error":
      return "Erro";
    case "skipped":
      return "Pulado";
    default:
      return "Aguardando";
  }
}

export const Step4AuditCheckpoint: React.FC<Step4AuditCheckpointProps> = ({
  progress,
  isPipelineRunning,
  routeResult,
  auditResult,
  synthesisResult,
  uploadCache,
  onRetryPipeline,
  onRetrySynthesisOnly,
  onBack,
  onNext,
}) => {
  const [showDiscarded, setShowDiscarded] = useState(false);

  const stages = [
    {
      key: "agent1",
      title: "Agente 1 · Roteador de Fontes",
      model: "gemini-3.5-flash-lite (JSON)",
      status: progress.agent1,
    },
    {
      key: "upload",
      title: "Upload Seletivo & Cache",
      model: progress.uploadSummary
        ? `${progress.uploadSummary.cachedHits} cache · ${progress.uploadSummary.uploadedNow} enviados`
        : "ai.files.upload (URI)",
      status: progress.upload,
    },
    {
      key: "agent2",
      title: "Agente 2 · Auditor Normativo",
      model: "gemini-3.5-flash-lite (JSON)",
      status: progress.agent2,
    },
    {
      key: "agent3",
      title: "Agente 3 · Sintetizador Direcionado",
      model: synthesisResult?.modelUsed
        ? `${synthesisResult.modelUsed} (Free Tier)`
        : "gemini-3.5-flash-lite (Free Tier)",
      status: progress.agent3,
    },
  ];

  const completedCount = stages.filter((s) => s.status === "completed").length;
  const percentComplete = Math.round((completedCount / stages.length) * 100);

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 04 · Execução Multi-Agente &amp; Checkpoint
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Auditoria Normativa &amp; Curadoria de Fontes
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Acompanhe o funil de roteamento, o envio seletivo de PDFs e o checkpoint de alterações legislativas e jurisprudenciais aplicadas ao material final.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {auditResult && !isPipelineRunning && (
            <button
              type="button"
              onClick={onRetrySynthesisOnly}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Regerar Síntese (Agente 3)
            </button>
          )}
          <button
            type="button"
            disabled={isPipelineRunning}
            onClick={onRetryPipeline}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reexecutar Pipeline
          </button>
        </div>
      </div>

      {/* Pipeline Progress Overview */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {progress.activeMessage || "Aguardando execução do pipeline."}
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {percentComplete}% ({completedCount}/4 etapas)
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              progress.errorMessage ? "bg-red-600" : "bg-blue-600"
            }`}
            style={{ width: `${percentComplete}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {stages.map((st) => (
            <div
              key={st.key}
              className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <StageStatusIcon status={st.status} />
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {stageLabel(st.status)}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                {st.title}
              </p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                {st.model}
              </p>
            </div>
          ))}
        </div>

        {progress.errorMessage && (
          <div className="p-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-red-800 dark:text-red-300">
              <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{progress.errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={onRetryPipeline}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>
          </div>
        )}

        {synthesisResult?.fallbackTriggered && (
          <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Contingência Free Tier ativada: a síntese foi concluída com sucesso usando{" "}
              <strong className="font-mono">{synthesisResult.modelUsed}</strong>.
            </span>
          </div>
        )}
      </div>

      {/* Checkpoint 1: Agent 1 Selected / Discarded Sources */}
      {routeResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Roteamento de Fontes (Agente 1)
            </h2>
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {routeResult.arquivos_selecionados.length} selecionadas ·{" "}
              {routeResult.arquivos_descartados.length} descartadas
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  <FileCheck2 className="w-4 h-4" />
                  Fontes Selecionadas (máx. 4)
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {routeResult.arquivos_selecionados.length}
                </span>
              </div>

              {routeResult.arquivos_selecionados.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Nenhum PDF foi selecionado pelo roteador para este tópico.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {routeResult.arquivos_selecionados.map((item) => (
                    <li key={item.nome} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-all">
                          {item.nome}
                        </span>
                        {uploadCache[item.nome] && (
                          <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                            File API pronta
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.justificativa}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  <FileX2 className="w-4 h-4 text-slate-500" />
                  Fontes Descartadas (não enviadas)
                </span>
                <button
                  type="button"
                  onClick={() => setShowDiscarded((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {showDiscarded ? (
                    <>
                      Recolher
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      Exibir ({routeResult.arquivos_descartados.length})
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>

              {!showDiscarded ? (
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {routeResult.arquivos_descartados.length} arquivos permaneceram apenas no catálogo local para economizar tokens. Clique em "Exibir" para ver a justificativa individual de descarte.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto pr-1">
                  {routeResult.arquivos_descartados.map((item) => (
                    <li key={item.nome} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 break-all">
                        {item.nome}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.motivo}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Checkpoint 2: Agent 2 Normative Audit (3 distinct blocks + exam focus) */}
      {auditResult && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Checkpoint de Auditoria Normativa (Agente 2)
            </h2>
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {auditResult.atualizados.length} atualizados ·{" "}
              {auditResult.excluidos.length} excluídos ·{" "}
              {auditResult.adicionados.length} adicionados
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Block 1: Atualizados */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                  Atualizados
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {auditResult.atualizados.length}
                </span>
              </div>

              {auditResult.atualizados.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma alteração legislativa ou jurisprudencial superveniente detectada nos trechos auditados.
                </p>
              ) : (
                <div className="space-y-4">
                  {auditResult.atualizados.map((item, idx) => (
                    <div
                      key={`${item.norma_ou_tema}-${idx}`}
                      className="pb-4 border-b border-slate-100 dark:border-slate-800 last:pb-0 last:border-b-0 space-y-2"
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.norma_ou_tema}
                      </p>
                      <div className="text-xs space-y-1">
                        <p className="text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            No PDF:{" "}
                          </span>
                          {item.o_que_consta_no_pdf}
                        </p>
                        <p className="text-amber-800 dark:text-amber-300">
                          <span className="font-semibold">Regra vigente: </span>
                          {item.regra_vigente_atualizada}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Block 2: Excluídos */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
                  <Trash2 className="w-4 h-4" />
                  Excluídos
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {auditResult.excluidos.length}
                </span>
              </div>

              {auditResult.excluidos.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma norma revogada ou tópico superado marcado para corte.
                </p>
              ) : (
                <div className="space-y-4">
                  {auditResult.excluidos.map((item, idx) => (
                    <div
                      key={`${item.norma_ou_tema}-${idx}`}
                      className="pb-4 border-b border-slate-100 dark:border-slate-800 last:pb-0 last:border-b-0 space-y-1.5"
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.norma_ou_tema}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.motivo_exclusao}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Block 3: Adicionados */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  <PlusCircle className="w-4 h-4" />
                  Adicionados
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {auditResult.adicionados.length}
                </span>
              </div>

              {auditResult.adicionados.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma norma complementar externa precisou ser adicionada além do conteúdo das apostilas.
                </p>
              ) : (
                <div className="space-y-4">
                  {auditResult.adicionados.map((item, idx) => (
                    <div
                      key={`${item.norma_ou_tema}-${idx}`}
                      className="pb-4 border-b border-slate-100 dark:border-slate-800 last:pb-0 last:border-b-0 space-y-1.5"
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.norma_ou_tema}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.motivo_inclusao}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* High Incidence & Exam Traps */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <Crosshair className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Pontos de Alta Incidência na Banca
              </div>
              {auditResult.pontos_alta_incidencia.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhum ponto específico registrado.
                </p>
              ) : (
                <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {auditResult.pontos_alta_incidencia.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Pegadinhas Típicas da Banca
              </div>
              {auditResult.pegadinhas_banca.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma pegadinha específica registrada.
                </p>
              ) : (
                <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {auditResult.pegadinhas_banca.map((trap, idx) => (
                    <li key={idx}>{trap}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar às Fontes
        </button>

        {synthesisResult && (
          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Abrir Síntese Final
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </section>
  );
};
