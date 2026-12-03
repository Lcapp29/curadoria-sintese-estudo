import React, { useRef, useState } from "react";
import { FileUp, RotateCcw, ArrowRight, Check } from "lucide-react";
import { DEFAULT_BASE_INSTRUCTIONS } from "../types/pipeline";

interface Step1InstructionsProps {
  value: string;
  onChange: (next: string) => void;
  lastSavedAt: string | null;
  onNext: () => void;
}

export const Step1Instructions: React.FC<Step1InstructionsProps> = ({
  value,
  onChange,
  lastSavedAt,
  onNext,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onChange(text);
    setLoadedFileName(file.name);
    e.target.value = "";
  };

  const lineCount = value ? value.split("\n").length : 0;
  const charCount = value.length;

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 01 · Diretrizes Editoriais
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Instruções Base (System Prompt)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Carregue um arquivo Markdown local (ex.: instrucoes_ineditas.md) ou edite as diretrizes diretamente abaixo. As alterações são salvas automaticamente no navegador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            Carregar arquivo .md
          </button>
          <button
            type="button"
            onClick={() => {
              onChange(DEFAULT_BASE_INSTRUCTIONS);
              setLoadedFileName(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restaurar padrão
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Prompt de Sistema do Sintetizador</span>
            {loadedFileName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-700 dark:text-slate-200 font-medium">
                  Arquivo: {loadedFileName}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span>{lineCount} linhas</span>
            <span aria-hidden="true">·</span>
            <span>{charCount.toLocaleString("pt-BR")} caracteres</span>
            {lastSavedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-sans">
                  <Check className="w-3.5 h-3.5" />
                  Salvo às {lastSavedAt}
                </span>
              </>
            )}
          </div>
        </div>

        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={15}
          placeholder="Cole ou escreva aqui as instruções base em Markdown para guiar o Agente 3 (Sintetizador Direcionado)..."
          className="w-full p-4 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600/40 resize-y min-h-[320px]"
        />
      </div>

      <div className="flex items-center justify-end pt-2">
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Avançar para Parâmetros
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
};
