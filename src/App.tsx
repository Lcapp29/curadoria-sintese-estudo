import React, { useEffect, useRef, useState } from "react";
import {
  Sun,
  Moon,
  Download,
  Upload,
  Check,
  Play,
} from "lucide-react";
import {
  DEFAULT_BASE_INSTRUCTIONS,
  type Agent1RouteResult,
  type Agent2AuditResult,
  type Agent3SynthesisResult,
  type BackupStatus,
  type ExamParameters,
  type IndexedPdfItem,
  type PipelineProgress,
  type SessionExportPayload,
  type UploadedPdfRef,
} from "./types/pipeline";
import { indexPdfFilesLocally } from "./utils/pdfIndexer";
import {
  runAgent1Route,
  runAgent2Audit,
  runAgent3Synthesize,
  saveLocalBackup,
  uploadPdfToGemini,
} from "./utils/apiClient";
import { Step1Instructions } from "./components/Step1Instructions";
import { Step2Parameters } from "./components/Step2Parameters";
import { Step3PdfSources } from "./components/Step3PdfSources";
import { Step4AuditCheckpoint } from "./components/Step4AuditCheckpoint";
import { Step5OutputExport } from "./components/Step5OutputExport";

const LS_INSTRUCTIONS_KEY = "bancada_base_instructions";
const LS_PARAMS_KEY = "bancada_exam_params";
const LS_THEME_KEY = "bancada_theme";

const DEFAULT_PARAMS: ExamParameters = {
  concurso: "PRF",
  banca: "CEBRASPE - Certo ou Errado",
  disciplina: "Direito Penal",
  topicos: "",
  nivel:
    "Intermediário (Foco em exceções, prazos, tabelas comparativas e pegadinhas)",
  quantidadeQuestoes: 10,
  ocultarCitacoesFonte: true,
};

type StepNumber = 1 | 2 | 3 | 4 | 5;

const STEPS: Array<{ id: StepNumber; label: string }> = [
  { id: 1, label: "1. Instruções" },
  { id: 2, label: "2. Parâmetros" },
  { id: 3, label: "3. Fontes PDF" },
  { id: 4, label: "4. Auditoria" },
  { id: 5, label: "5. Síntese" },
];

export default function App() {
  const [activeStep, setActiveStep] = useState<StepNumber>(1);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  });

  // Step 1
  const [baseInstructions, setBaseInstructions] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LS_INSTRUCTIONS_KEY);
      return saved !== null ? saved : DEFAULT_BASE_INSTRUCTIONS;
    } catch {
      return DEFAULT_BASE_INSTRUCTIONS;
    }
  });
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Step 2
  const [params, setParams] = useState<ExamParameters>(() => {
    try {
      const saved = localStorage.getItem(LS_PARAMS_KEY);
      if (saved) {
        return { ...DEFAULT_PARAMS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_PARAMS;
  });

  // Step 3 (local catalog + File handles + session Gemini File API cache)
  const [catalog, setCatalog] = useState<IndexedPdfItem[]>([]);
  const fileMapRef = useRef<Map<string, File>>(new Map());
  const [uploadCache, setUploadCache] = useState<Record<string, UploadedPdfRef>>({});
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexingProgress, setIndexingProgress] = useState<{
    current: number;
    total: number;
    currentFileName: string;
  } | null>(null);

  // Step 4 & 5
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [progress, setProgress] = useState<PipelineProgress>({
    agent1: "idle",
    upload: "idle",
    agent2: "idle",
    agent3: "idle",
    activeMessage: "Aguardando execução do pipeline.",
  });
  const [routeResult, setRouteResult] = useState<Agent1RouteResult | null>(null);
  const [auditResult, setAuditResult] = useState<Agent2AuditResult | null>(null);
  const [synthesisResult, setSynthesisResult] =
    useState<Agent3SynthesisResult | null>(null);
  const [backupStatus, setBackupStatus] = useState<BackupStatus>({
    status: "idle",
  });

  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const [sessionToast, setSessionToast] = useState<string | null>(null);

  // Persist instructions & params
  useEffect(() => {
    try {
      localStorage.setItem(LS_INSTRUCTIONS_KEY, baseInstructions);
      setLastSavedAt(
        new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [baseInstructions]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PARAMS_KEY, JSON.stringify(params));
    } catch {
      // ignore
    }
  }, [params]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem(LS_THEME_KEY, "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem(LS_THEME_KEY, "light");
    }
  };

  const notify = (msg: string) => {
    setSessionToast(msg);
    setTimeout(() => setSessionToast(null), 3500);
  };

  const handleSelectFolder = async (fileList: FileList) => {
    setIsIndexing(true);
    setIndexingProgress({ current: 0, total: 0, currentFileName: "" });
    try {
      const { items, fileMap } = await indexPdfFilesLocally(fileList, (p) => {
        setIndexingProgress(p);
      });
      setCatalog(items);
      fileMapRef.current = fileMap;
      if (items.length === 0) {
        notify("Nenhum arquivo .pdf encontrado na pasta selecionada.");
      } else {
        notify(`${items.length} apostila(s) PDF indexada(s) localmente.`);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Falha ao indexar pasta de PDFs."
      );
    } finally {
      setIsIndexing(false);
      setIndexingProgress(null);
    }
  };

  const handleClearCatalog = () => {
    setCatalog([]);
    fileMapRef.current = new Map();
    setRouteResult(null);
    setAuditResult(null);
  };

  const canRunPipeline =
    catalog.length > 0 && params.topicos.trim().length > 0;

  const triggerBackupSave = async (
    markdownFinal: string,
    currentAudit: Agent2AuditResult | null,
    currentRoute: Agent1RouteResult | null
  ) => {
    if (!markdownFinal.trim()) return;
    setBackupStatus({ status: "saving" });
    try {
      const res = await saveLocalBackup({
        concurso: params.concurso,
        disciplina: params.disciplina,
        topico: params.topicos,
        markdownFinal,
        dadosAuditoria: {
          salvoEm: new Date().toISOString(),
          parametros: params,
          roteamento: currentRoute,
          auditoria: currentAudit,
        },
      });
      setBackupStatus({
        status: "saved",
        savedPath: res.savedPath,
        auditPath: res.auditPath,
        folderPath: res.folderPath,
        savedAt: new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    } catch (err) {
      setBackupStatus({
        status: "error",
        errorMessage:
          err instanceof Error
            ? err.message
            : "Erro ao salvar backup local em disco.",
      });
    }
  };

  const handleRunPipeline = async () => {
    if (!canRunPipeline || isPipelineRunning) return;

    setActiveStep(4);
    setIsPipelineRunning(true);
    setRouteResult(null);
    setAuditResult(null);
    setSynthesisResult(null);
    setBackupStatus({ status: "idle" });
    setProgress({
      agent1: "running",
      upload: "idle",
      agent2: "idle",
      agent3: "idle",
      activeMessage:
        "Agente 1 (gemini-3.5-flash-lite) analisando o catálogo leve para selecionar até 4 fontes...",
    });

    let currentStage: "agent1" | "upload" | "agent2" | "agent3" = "agent1";
    const workingCache = { ...uploadCache };

    try {
      // 1. Agent 1 — Source Routing
      const routing = await runAgent1Route(params, catalog);
      setRouteResult(routing);

      if (routing.arquivos_selecionados.length === 0) {
        throw new Error(
          "O Agente 1 não encontrou PDFs compatíveis no catálogo para os tópicos informados."
        );
      }

      // 2. Selective Upload + Session Cache
      currentStage = "upload";
      setProgress((prev) => ({
        ...prev,
        agent1: "completed",
        upload: "running",
        activeMessage: `Preparando envio seletivo de ${routing.arquivos_selecionados.length} fonte(s) aprovada(s)...`,
      }));

      const attachedFiles: Array<{ nome: string; uri: string; mimeType: string }> =
        [];
      let cachedHits = 0;
      let uploadedNow = 0;

      for (const sel of routing.arquivos_selecionados) {
        const cached = workingCache[sel.nome];
        if (cached) {
          cachedHits++;
          attachedFiles.push({
            nome: sel.nome,
            uri: cached.uri,
            mimeType: cached.mimeType,
          });
          continue;
        }

        const localFile = fileMapRef.current.get(sel.nome);
        if (!localFile) {
          throw new Error(
            `O arquivo "${sel.nome}" não está em cache e precisa ser selecionado novamente na Etapa 3.`
          );
        }

        setProgress((prev) => ({
          ...prev,
          activeMessage: `Enviando "${sel.nome}" para a Gemini File API...`,
        }));

        const uploadedRef = await uploadPdfToGemini(localFile);
        workingCache[sel.nome] = uploadedRef;
        uploadedNow++;
        setUploadCache({ ...workingCache });

        attachedFiles.push({
          nome: sel.nome,
          uri: uploadedRef.uri,
          mimeType: uploadedRef.mimeType,
        });
      }

      // 3. Agent 2 — Normative Audit & Curation
      currentStage = "agent2";
      setProgress((prev) => ({
        ...prev,
        upload: "completed",
        uploadSummary: {
          total: attachedFiles.length,
          cachedHits,
          uploadedNow,
        },
        agent2: "running",
        activeMessage:
          "Agente 2 (gemini-3.5-flash-lite) executando Auditoria Normativa nas fontes enviadas...",
      }));

      const audit = await runAgent2Audit(params, attachedFiles);
      setAuditResult(audit);

      // Brief Free Tier TPM cooldown before sending full PDFs again to Agent 3
      setProgress((prev) => ({
        ...prev,
        agent2: "completed",
        activeMessage:
          "Auditoria concluída. Aguardando 2,5s de janela Free Tier (TPM) antes da síntese...",
      }));
      await new Promise((resolve) => setTimeout(resolve, 2500));

      // 4. Agent 3 — Targeted Synthesis (gemini-3.5-flash-lite Free Tier)
      currentStage = "agent3";
      setProgress((prev) => ({
        ...prev,
        agent3: "running",
        activeMessage:
          "Agente 3 (gemini-3.5-flash-lite) redigindo Síntese Direcionada e Questões Comentadas...",
      }));

      const synthesis = await runAgent3Synthesize({
        baseInstructions,
        params,
        auditResult: audit,
        files: attachedFiles,
      });
      setSynthesisResult(synthesis);
      void triggerBackupSave(synthesis.markdown, audit, routing);

      setProgress((prev) => ({
        ...prev,
        agent3: "completed",
        activeMessage:
          "Pipeline concluído com sucesso no gemini-3.5-flash-lite (Free Tier). Documento pronto na Etapa 5.",
      }));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro inesperado durante a execução do pipeline.";
      setProgress((prev) => ({
        ...prev,
        [currentStage]: "error",
        activeMessage: "Execução interrompida com erro.",
        errorMessage: msg,
      }));
    } finally {
      setIsPipelineRunning(false);
    }
  };

  const handleRetrySynthesisOnly = async () => {
    if (!routeResult || !auditResult || isPipelineRunning) return;

    const attachedFiles = routeResult.arquivos_selecionados
      .map((s) => uploadCache[s.nome])
      .filter(Boolean)
      .map((u) => ({
        nome: u.nome,
        uri: u.uri,
        mimeType: u.mimeType,
      }));

    if (attachedFiles.length === 0) {
      handleRunPipeline();
      return;
    }

    setIsPipelineRunning(true);
    setProgress((prev) => ({
      ...prev,
      agent3: "running",
      errorMessage: undefined,
      activeMessage:
        "Reexecutando Agente 3 (gemini-3.5-flash-lite) com base na Auditoria Normativa...",
    }));

    try {
      const synthesis = await runAgent3Synthesize({
        baseInstructions,
        params,
        auditResult,
        files: attachedFiles,
      });
      setSynthesisResult(synthesis);
      void triggerBackupSave(synthesis.markdown, auditResult, routeResult);
      setProgress((prev) => ({
        ...prev,
        agent3: "completed",
        activeMessage: "Síntese regenerada com sucesso.",
      }));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao regenerar síntese.";
      setProgress((prev) => ({
        ...prev,
        agent3: "error",
        activeMessage: "Falha ao regenerar síntese.",
        errorMessage: msg,
      }));
    } finally {
      setIsPipelineRunning(false);
    }
  };

  const handleExportSession = () => {
    const payload: SessionExportPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      baseInstructions,
      params,
      catalog,
      uploadCache,
      routeResult,
      auditResult,
      synthesisResult,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sessao_curadoria_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify("Estado da sessão exportado em .json.");
  };

  const handleImportSession = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as Partial<SessionExportPayload>;
      if (typeof parsed.baseInstructions === "string") {
        setBaseInstructions(parsed.baseInstructions);
      }
      if (parsed.params) {
        setParams({ ...DEFAULT_PARAMS, ...parsed.params });
      }
      if (Array.isArray(parsed.catalog)) {
        setCatalog(parsed.catalog);
      }
      if (parsed.uploadCache && typeof parsed.uploadCache === "object") {
        setUploadCache(parsed.uploadCache);
      }
      setRouteResult(parsed.routeResult ?? null);
      setAuditResult(parsed.auditResult ?? null);
      setSynthesisResult(parsed.synthesisResult ?? null);

      setProgress({
        agent1: parsed.routeResult ? "completed" : "idle",
        upload:
          parsed.uploadCache && Object.keys(parsed.uploadCache).length > 0
            ? "completed"
            : "idle",
        agent2: parsed.auditResult ? "completed" : "idle",
        agent3: parsed.synthesisResult ? "completed" : "idle",
        activeMessage: parsed.synthesisResult
          ? "Sessão restaurada com síntese completa."
          : "Sessão restaurada.",
      });

      if (parsed.synthesisResult) {
        setActiveStep(5);
      } else if (parsed.auditResult || parsed.routeResult) {
        setActiveStep(4);
      }
      notify("Sessão importada com sucesso.");
    } catch {
      notify("Arquivo .json inválido para importação de sessão.");
    } finally {
      e.target.value = "";
    }
  };

  const isStepCompleted = (stepId: StepNumber): boolean => {
    if (stepId === 1) return baseInstructions.trim().length > 0;
    if (stepId === 2) return params.topicos.trim().length > 0;
    if (stepId === 3) return catalog.length > 0;
    if (stepId === 4) return Boolean(auditResult);
    if (stepId === 5) return Boolean(synthesisResult);
    return false;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar (3-zone layout) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveStep(1)}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Bancada de Curadoria &amp; Síntese
          </button>

          <nav
            aria-label="Etapas da bancada"
            className="hidden md:flex items-center gap-1 overflow-x-auto"
          >
            {STEPS.map((st) => {
              const active = activeStep === st.id;
              const done = isStepCompleted(st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStep(st.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-blue-600/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 font-semibold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
                  }`}
                >
                  <span>{st.label}</span>
                  {done && !active && (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canRunPipeline || isIndexing || isPipelineRunning}
              onClick={handleRunPipeline}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Executar Pipeline
            </button>
          </div>
        </div>

        {/* Mobile Stepper Strip */}
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {STEPS.map((st) => {
            const active = activeStep === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStep(st.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Workspace Sub-Toolbar: Context & Session JSON + Theme */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
            <span className="font-sans font-medium text-slate-800 dark:text-slate-200">
              Staging
            </span>
            <span aria-hidden="true">·</span>
            <span>{params.concurso || "Sem concurso"}</span>
            <span aria-hidden="true">/</span>
            <span>{params.disciplina || "Sem disciplina"}</span>
            <span aria-hidden="true">·</span>
            <span>{catalog.length} PDFs indexados</span>
            <span aria-hidden="true">·</span>
            <span>{Object.keys(uploadCache).length} em cache</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={importJsonRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportSession}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importJsonRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar .json
            </button>
            <button
              type="button"
              onClick={handleExportSession}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar .json
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  Claro
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Escuro
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {sessionToast && (
          <div className="mb-6 px-4 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/80 dark:bg-blue-950/40 text-xs font-medium text-blue-800 dark:text-blue-200 flex items-center justify-between">
            <span>{sessionToast}</span>
          </div>
        )}

        {activeStep === 1 && (
          <Step1Instructions
            value={baseInstructions}
            onChange={setBaseInstructions}
            lastSavedAt={lastSavedAt}
            onNext={() => setActiveStep(2)}
          />
        )}

        {activeStep === 2 && (
          <Step2Parameters
            params={params}
            onChange={setParams}
            onBack={() => setActiveStep(1)}
            onNext={() => setActiveStep(3)}
          />
        )}

        {activeStep === 3 && (
          <Step3PdfSources
            catalog={catalog}
            fileMap={fileMapRef.current}
            uploadCache={uploadCache}
            isIndexing={isIndexing}
            indexingProgress={indexingProgress}
            canRunPipeline={canRunPipeline}
            isPipelineRunning={isPipelineRunning}
            onSelectFolder={handleSelectFolder}
            onClearCatalog={handleClearCatalog}
            onRunPipeline={handleRunPipeline}
            onBack={() => setActiveStep(2)}
          />
        )}

        {activeStep === 4 && (
          <Step4AuditCheckpoint
            progress={progress}
            isPipelineRunning={isPipelineRunning}
            routeResult={routeResult}
            auditResult={auditResult}
            synthesisResult={synthesisResult}
            uploadCache={uploadCache}
            onRetryPipeline={handleRunPipeline}
            onRetrySynthesisOnly={handleRetrySynthesisOnly}
            onBack={() => setActiveStep(3)}
            onNext={() => setActiveStep(5)}
          />
        )}

        {activeStep === 5 && (
          <Step5OutputExport
            synthesisResult={synthesisResult}
            params={params}
            backupStatus={backupStatus}
            onSaveBackup={() => {
              if (synthesisResult) {
                void triggerBackupSave(
                  synthesisResult.markdown,
                  auditResult,
                  routeResult
                );
              }
            }}
            onBack={() => setActiveStep(4)}
          />
        )}
      </main>
    </div>
  );
}
