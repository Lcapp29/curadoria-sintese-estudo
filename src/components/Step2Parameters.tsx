import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  KNOWLEDGE_LEVEL_OPTIONS,
  type ExamParameters,
  type KnowledgeLevel,
} from "../types/pipeline";

interface Step2ParametersProps {
  params: ExamParameters;
  onChange: (next: ExamParameters) => void;
  onBack: () => void;
  onNext: () => void;
}

export const Step2Parameters: React.FC<Step2ParametersProps> = ({
  params,
  onChange,
  onBack,
  onNext,
}) => {
  const updateField = <K extends keyof ExamParameters>(
    key: K,
    val: ExamParameters[K]
  ) => {
    onChange({ ...params, [key]: val });
  };

  const canContinue = params.topicos.trim().length > 0;

  return (
    <section className="space-y-6">
      <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-5 max-w-2xl">
        <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
          Etapa 02 · Calibragem Pedagógica
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
          Parâmetros do Concurso &amp; Nível de Conhecimento
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Defina o edital de destino, a banca examinadora e a profundidade teórica desejada para orientar o roteamento, a auditoria normativa e a síntese final.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="param-concurso"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Concurso
            </label>
            <input
              id="param-concurso"
              type="text"
              value={params.concurso}
              onChange={(e) => updateField("concurso", e.target.value)}
              placeholder="Ex.: PRF"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="param-banca"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Banca Examinadora
            </label>
            <input
              id="param-banca"
              type="text"
              value={params.banca}
              onChange={(e) => updateField("banca", e.target.value)}
              placeholder="Ex.: CEBRASPE - Certo ou Errado"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="param-disciplina"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Disciplina
            </label>
            <input
              id="param-disciplina"
              type="text"
              value={params.disciplina}
              onChange={(e) => updateField("disciplina", e.target.value)}
              placeholder="Ex.: Direito Penal"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="param-questoes"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Quantidade de Questões de Fixação
            </label>
            <input
              id="param-questoes"
              type="number"
              min={1}
              max={50}
              value={params.quantidadeQuestoes}
              onChange={(e) =>
                updateField(
                  "quantidadeQuestoes",
                  Math.max(1, Math.min(50, Number(e.target.value) || 1))
                )
              }
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="param-nivel"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Nível de Conhecimento Atual na Matéria
          </label>
          <select
            id="param-nivel"
            value={params.nivel}
            onChange={(e) =>
              updateField("nivel", e.target.value as KnowledgeLevel)
            }
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          >
            {KNOWLEDGE_LEVEL_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="param-topicos"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Tópico(s) do Edital
          </label>
          <textarea
            id="param-topicos"
            rows={5}
            value={params.topicos}
            onChange={(e) => updateField("topicos", e.target.value)}
            placeholder="Cole aqui o item ou subitens do edital (ex.: 1. Aplicação da lei penal. 1.1 Princípios da legalidade e da anterioridade. 1.2 A lei penal no tempo e no espaço.)"
            className="w-full p-3.5 text-sm leading-relaxed rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 resize-y"
          />
          {!canContinue && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Preencha ao menos um tópico do edital para habilitar a execução do pipeline.
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <label
            htmlFor="param-ocultar-citacoes"
            className="flex items-start gap-3 cursor-pointer select-none"
          >
            <input
              id="param-ocultar-citacoes"
              type="checkbox"
              checked={params.ocultarCitacoesFonte}
              onChange={(e) =>
                updateField("ocultarCitacoesFonte", e.target.checked)
              }
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-2 focus:ring-blue-600/30 bg-white dark:bg-slate-950 cursor-pointer shrink-0"
            />
            <span className="space-y-0.5">
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Ocultar citações às apostilas de origem (cursinho, arquivo, aula e páginas)
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Mantém o conteúdo ancorado tecnicamente nos PDFs, mas gera um texto autônomo e limpo para estudo ou compartilhamento. Desmarque para exibir referências como aula e página.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>

        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Avançar para Fontes PDF
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
};
