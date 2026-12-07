import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import fsPromises from "fs/promises";
import os from "os";
import path from "path";
import multer from "multer";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import type { Part } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";
const FREE_TIER_MODEL = "gemini-3.5-flash-lite";

const upload = multer({
  dest: path.join(os.tmpdir(), "bancada_pdf_uploads"),
  limits: {
    fileSize: 150 * 1024 * 1024, // 150 MB per PDF
  },
});

function getAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error("GEMINI_API_KEY não configurada no ambiente do servidor."),
      { statusCode: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getErrorStatus(err: unknown): number {
  if (!err || typeof err !== "object") return 500;
  const e = err as Record<string, unknown>;
  if (typeof e.statusCode === "number") return e.statusCode;
  if (typeof e.status === "number") return e.status;
  if (typeof e.code === "number") return e.code;
  const msg = String(e.message ?? "");
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) return 429;
  if (msg.includes("503") || msg.includes("UNAVAILABLE")) return 503;
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED")) return 403;
  if (msg.includes("400") || msg.includes("API_KEY_INVALID")) return 400;
  if (msg.includes("404") || msg.includes("NOT_FOUND")) return 404;
  return 500;
}

function isRetryableQuotaOrTransient(err: unknown): boolean {
  const status = getErrorStatus(err);
  return status === 429 || status === 503;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractRetryDelayMs(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const msg = String((err as Record<string, unknown>).message ?? "");
  const match = msg.match(/retry(?:\s+in|\s*Delay["':\s]+)?(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0 && secs <= 60) {
      return Math.ceil(secs * 1000) + 500;
    }
  }
  return null;
}

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 4,
  baseDelayMs = 3500
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isRetryableQuotaOrTransient(err) || attempt === maxAttempts) {
        throw err;
      }
      const hintedDelay = extractRetryDelayMs(err);
      const jitter = Math.floor(Math.random() * 600);
      const backoff = hintedDelay ?? baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await sleep(Math.min(backoff, 45_000));
    }
  }
  throw lastError;
}

interface CatalogEntryInput {
  id: string;
  nome: string;
  totalPaginas: number;
  tamanhoMB: number;
  outlineText: string;
  previewText: string;
}

interface UploadedFileRefInput {
  nome: string;
  uri: string;
  mimeType: string;
  fileName?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Agent 1 — Source Router (gemini-3.5-flash-lite + responseSchema JSON)
  app.post("/api/agent/route", async (req: Request, res: Response) => {
    try {
      const { concurso, banca, disciplina, topicos, nivel, catalog } = req.body as {
        concurso?: string;
        banca?: string;
        disciplina?: string;
        topicos?: string;
        nivel?: string;
        catalog?: CatalogEntryInput[];
      };

      if (!topicos?.trim() || !Array.isArray(catalog) || catalog.length === 0) {
        res.status(400).json({
          error: "Informe os tópicos do edital e indexe pelo menos 1 PDF antes de rotear.",
        });
        return;
      }

      const compactCatalogText = catalog
        .map((item, idx) => {
          const outlineSection = item.outlineText?.trim()
            ? `Sumário/Marcadores:\n${item.outlineText.slice(0, 1500)}`
            : "Sumário/Marcadores: (não disponível no PDF)";
          const previewSection = item.previewText?.trim()
            ? `Amostra das páginas iniciais:\n${item.previewText.slice(0, 2500)}`
            : "Amostra das páginas iniciais: (sem texto extraível)";
          return [
            `[ARQUIVO ${idx + 1}] ${item.nome}`,
            `Páginas: ${item.totalPaginas} | Tamanho: ${item.tamanhoMB} MB`,
            outlineSection,
            previewSection,
          ].join("\n");
        })
        .join("\n\n---\n\n");

      const ai = getAI();

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FREE_TIER_MODEL,
          contents: [
            {
              text: [
                `CONTEXTO DO CONCURSO:`,
                `- Concurso: ${concurso || "Não especificado"}`,
                `- Banca Examinadora: ${banca || "Não especificada"}`,
                `- Disciplina: ${disciplina || "Não especificada"}`,
                `- Nível do Aluno: ${nivel || "Intermediário"}`,
                `- Tópico(s) do Edital:\n${topicos}`,
                ``,
                `CATÁLOGO COMPACTO DE FONTES LOCAIS (${catalog.length} PDFs):`,
                compactCatalogText,
              ].join("\n"),
            },
          ],
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            systemInstruction:
              "Você é o Agente 1 (Roteador de Fontes) de uma bancada de curadoria para concursos públicos operando em plano gratuito (Free Tier). Analise o catálogo compacto (nomes, total de páginas, sumários e trechos iniciais) e selecione NO MÁXIMO 4 arquivos PDF estritamente necessários para o(s) tópico(s) do edital (se 1 a 3 arquivos já cobrirem integralmente o tema, não inclua PDFs redundantes para economizar cota TPM). Retorne exatamente os nomes dos arquivos conforme listados no catálogo e coloque os demais em 'arquivos_descartados' com motivo objetivo.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                arquivos_selecionados: {
                  type: Type.ARRAY,
                  description: "Lista com no máximo 4 PDFs selecionados para envio.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      nome: {
                        type: Type.STRING,
                        description: "Nome exato do arquivo PDF conforme o catálogo.",
                      },
                      justificativa: {
                        type: Type.STRING,
                        description: "Motivo objetivo da seleção com base no sumário/conteúdo inicial.",
                      },
                    },
                    required: ["nome", "justificativa"],
                  },
                },
                arquivos_descartados: {
                  type: Type.ARRAY,
                  description: "Lista dos arquivos restantes do catálogo que não foram selecionados.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      nome: {
                        type: Type.STRING,
                        description: "Nome exato do arquivo PDF conforme o catálogo.",
                      },
                      motivo: {
                        type: Type.STRING,
                        description: "Motivo objetivo pelo qual o arquivo foi descartado.",
                      },
                    },
                    required: ["nome", "motivo"],
                  },
                },
              },
              required: ["arquivos_selecionados", "arquivos_descartados"],
            },
          },
        })
      );

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText) as {
        arquivos_selecionados?: Array<{ nome: string; justificativa: string }>;
        arquivos_descartados?: Array<{ nome: string; motivo: string }>;
      };

      const catalogNames = new Set(catalog.map((c) => c.nome));
      const selected = (parsed.arquivos_selecionados ?? [])
        .filter((s) => catalogNames.has(s.nome))
        .slice(0, 4);

      const selectedSet = new Set(selected.map((s) => s.nome));
      const discardedMap = new Map<string, string>();
      for (const d of parsed.arquivos_descartados ?? []) {
        if (catalogNames.has(d.nome) && !selectedSet.has(d.nome)) {
          discardedMap.set(d.nome, d.motivo);
        }
      }
      // Ensure every non-selected catalog file is accounted for
      for (const item of catalog) {
        if (!selectedSet.has(item.nome) && !discardedMap.has(item.nome)) {
          discardedMap.set(
            item.nome,
            "Fora do recorte prioritário de até 4 fontes para este tópico do edital."
          );
        }
      }

      const discarded = Array.from(discardedMap.entries()).map(([nome, motivo]) => ({
        nome,
        motivo,
      }));

      res.json({
        arquivos_selecionados: selected,
        arquivos_descartados: discarded,
      });
    } catch (err) {
      const status = getErrorStatus(err);
      const message =
        err instanceof Error ? err.message : "Erro ao executar Agente 1 (Roteador).";
      res.status(status).json({ error: message });
    }
  });

  // 2. Selective PDF Upload to Gemini File API (ai.files.upload)
  app.post(
    "/api/files/upload",
    upload.single("file"),
    async (req: Request, res: Response) => {
      const tempPath = req.file?.path;
      try {
        if (!req.file || !tempPath) {
          res.status(400).json({ error: "Nenhum arquivo PDF recebido para upload." });
          return;
        }

        const displayName =
          (typeof req.body?.displayName === "string" && req.body.displayName.trim()) ||
          req.file.originalname ||
          "apostila.pdf";

        const ai = getAI();
        const uploaded = await withRetry(() =>
          ai.files.upload({
            file: tempPath,
            config: {
              mimeType: "application/pdf",
              displayName,
            },
          })
        );

        let currentFile = uploaded;
        const maxPollMs = 45_000;
        const startTime = Date.now();

        while (
          currentFile.state === "PROCESSING" &&
          currentFile.name &&
          Date.now() - startTime < maxPollMs
        ) {
          await sleep(1500);
          currentFile = await ai.files.get({ name: currentFile.name });
        }

        if (currentFile.state === "FAILED") {
          throw new Error(`Falha no processamento do arquivo "${displayName}" pela Gemini File API.`);
        }

        if (!currentFile.uri) {
          throw new Error(`URI não retornada pela Gemini File API para "${displayName}".`);
        }

        res.json({
          fileName: currentFile.name,
          uri: currentFile.uri,
          mimeType: currentFile.mimeType || "application/pdf",
          displayName,
        });
      } catch (err) {
        const status = getErrorStatus(err);
        const message =
          err instanceof Error ? err.message : "Erro ao enviar PDF para Gemini File API.";
        res.status(status).json({ error: message });
      } finally {
        if (tempPath && fs.existsSync(tempPath)) {
          fs.unlink(tempPath, () => {});
        }
      }
    }
  );

  // 3. Agent 2 — Normative Auditor & Curator (gemini-3.5-flash-lite + responseSchema JSON, Free Tier: no Google Search Grounding / no Context Caching)
  app.post("/api/agent/audit", async (req: Request, res: Response) => {
    try {
      const { concurso, banca, disciplina, topicos, nivel, files } = req.body as {
        concurso?: string;
        banca?: string;
        disciplina?: string;
        topicos?: string;
        nivel?: string;
        files?: UploadedFileRefInput[];
      };

      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({
          error: "Nenhum PDF anexado para auditoria normativa.",
        });
        return;
      }

      const ai = getAI();

      const parts: Part[] = files.map((f) => ({
        fileData: {
          fileUri: f.uri,
          mimeType: f.mimeType || "application/pdf",
        },
      }));

      parts.push({
        text: [
          `FONTES ANEXADAS (em ordem): ${files.map((f) => f.nome).join(", ")}`,
          ``,
          `ALVO DA AUDITORIA NORMATIVA:`,
          `- Concurso: ${concurso || "Não especificado"}`,
          `- Banca Examinadora: ${banca || "Não especificada"}`,
          `- Disciplina: ${disciplina || "Não especificada"}`,
          `- Nível do Candidato: ${nivel || "Intermediário"}`,
          `- Tópico(s) do Edital:\n${topicos || ""}`,
          ``,
          `INSTRUÇÕES:`,
          `Leia integralmente os trechos pertinentes nos PDFs anexados e execute o Protocolo de Curadoria e Auditoria adaptando automaticamente o critério à natureza da disciplina "${disciplina || "Não especificada"}":`,
          `- Se for disciplina Jurídica, Legislação Especial, Trânsito ou Ética: audite em face da legislação vigente, decretos, resoluções (ex.: CONTRAN) e jurisprudência dominante (STF/STJ).`,
          `- Se for Língua Portuguesa ou Redação Oficial: audite em face do Novo Acordo Ortográfico (1990), da 3ª edição do Manual de Redação da Presidência da República (2018), da norma culta e do entendimento gramatical adotado pela banca "${banca || "examinadora"}".`,
          `- Se for disciplina de Exatas, Informática, Física, Geopolítica ou outra não jurídica: audite precisão conceitual, fórmulas, versões/padrões técnicos obsoletos ou dados superados.`,
          ``,
          `Preencha as listas conforme o critério aplicável à disciplina:`,
          `1. atualizados: regras, dispositivos, normas ortográficas, padrões de redação oficial, conceitos técnicos ou entendimentos do PDF que estejam superados ou divergentes da regra vigente/entendimento consolidado da banca.`,
          `2. excluidos: normas revogadas, regras pré-Acordo Ortográfico, modelos superados de redação oficial ou tópicos obsoletos que devem ser cortados do estudo.`,
          `3. adicionados: normas recentes, exceções gramaticais/sintáticas de alta cobrança, padrões técnicos ou entendimentos indispensáveis para a banca que NÃO constavam nos PDFs.`,
          `4. pontos_alta_incidencia: tópicos e padrões mais cobrados pela banca neste tema.`,
          `5. pegadinhas_banca: armadilhas típicas da banca (inversões literais, exceções, prazos, reescritas, deslocamento de vírgulas/termos, casos limítrofes).`,
          `REGRA RIGOROSA: Caso o PDF esteja íntegro e atualizado em alguma categoria (muito comum em gramática ou exatas), retorne lista vazia [] naquela lista sem inventar alterações artificiais, concentrando o valor em pontos_alta_incidencia e pegadinhas_banca.`,
        ].join("\n"),
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FREE_TIER_MODEL,
          contents: [{ role: "user", parts }],
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MEDIUM,
            },
            systemInstruction:
              "Você é o Agente 2 (Auditor & Curador Técnico-Pedagógico) de uma bancada multidisciplinar para concursos públicos. Adapte seu critério de auditoria à natureza da disciplina informada (jurídica/legislação, Língua Portuguesa/Redação Oficial ou exatas/tecnologia/demais áreas), sem inventar desatualizações quando o conteúdo do PDF estiver correto e vigente, retornando exclusivamente JSON estruturado conforme o schema.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                atualizados: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      norma_ou_tema: { type: Type.STRING },
                      o_que_consta_no_pdf: { type: Type.STRING },
                      regra_vigente_atualizada: { type: Type.STRING },
                    },
                    required: [
                      "norma_ou_tema",
                      "o_que_consta_no_pdf",
                      "regra_vigente_atualizada",
                    ],
                  },
                },
                excluidos: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      norma_ou_tema: { type: Type.STRING },
                      motivo_exclusao: { type: Type.STRING },
                    },
                    required: ["norma_ou_tema", "motivo_exclusao"],
                  },
                },
                adicionados: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      norma_ou_tema: { type: Type.STRING },
                      motivo_inclusao: { type: Type.STRING },
                    },
                    required: ["norma_ou_tema", "motivo_inclusao"],
                  },
                },
                pontos_alta_incidencia: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                pegadinhas_banca: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                "atualizados",
                "excluidos",
                "adicionados",
                "pontos_alta_incidencia",
                "pegadinhas_banca",
              ],
            },
          },
        })
      );

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const status = getErrorStatus(err);
      const message =
        err instanceof Error ? err.message : "Erro ao executar Agente 2 (Auditor Normativo).";
      res.status(status).json({ error: message });
    }
  });

  // 4. Agent 3 — Targeted Synthesizer (gemini-3.5-flash-lite Free Tier: max 1M input, max 65,536 output, retry/backoff on 429/503)
  app.post("/api/agent/synthesize", async (req: Request, res: Response) => {
    try {
      const {
        baseInstructions,
        concurso,
        banca,
        disciplina,
        topicos,
        nivel,
        quantidadeQuestoes,
        ocultarCitacoesFonte,
        auditResult,
        files,
      } = req.body as {
        baseInstructions?: string;
        concurso?: string;
        banca?: string;
        disciplina?: string;
        topicos?: string;
        nivel?: string;
        quantidadeQuestoes?: number;
        ocultarCitacoesFonte?: boolean;
        auditResult?: unknown;
        files?: UploadedFileRefInput[];
      };

      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({
          error: "Nenhum PDF anexado para síntese.",
        });
        return;
      }

      const hideCitations = ocultarCitacoesFonte !== false;
      const qCount = Math.max(1, Math.min(50, Number(quantidadeQuestoes) || 10));
      const ai = getAI();

      const parts: Part[] = files.map((f) => ({
        fileData: {
          fileUri: f.uri,
          mimeType: f.mimeType || "application/pdf",
        },
      }));

      const anchoringRule = hideCitations
        ? `1. Utilize exclusivamente os PDFs anexados e o resultado da Auditoria Normativa como base técnica do conteúdo, mas NÃO mencione nomes de cursinhos (ex.: Gran Cursos, Estratégia), nomes de arquivos PDF, números de aula ou números de página no texto final; redija o material como uma fonte primária autônoma e limpa.`
        : `1. Ancore todo o conteúdo teórico nos PDFs anexados, citando explicitamente o arquivo/aula e a página sempre que aplicável.`;

      const questionsAnchoringRule = hideCitations
        ? `   - Parte 2: "# Questões de Fixação Comentadas" (exatamente ${qCount} questões inéditas no estilo fiel da banca "${banca || "CEBRASPE - Certo ou Errado"}", seguidas imediatamente ou organizadas com Gabarito oficial da questão e Justificativa detalhada fundamentada na lei, doutrina ou jurisprudência aplicável — sem citar arquivo, cursinho, aula ou página de apostila).`
        : `   - Parte 2: "# Questões de Fixação Comentadas" (exatamente ${qCount} questões inéditas no estilo fiel da banca "${banca || "CEBRASPE - Certo ou Errado"}", seguidas imediatamente ou organizadas com Gabarito oficial da questão e Justificativa detalhada ancorada na fonte).`;

      parts.push({
        text: [
          `FONTES PDF ANEXADAS: ${files.map((f) => f.nome).join(", ")}`,
          ``,
          `PARÂMETROS DO ESTUDO:`,
          `- Concurso: ${concurso || "PRF"}`,
          `- Banca Examinadora: ${banca || "CEBRASPE - Certo ou Errado"}`,
          `- Disciplina: ${disciplina || "Não especificada"}`,
          `- Nível de Conhecimento Atual na Matéria: ${nivel || "Intermediário"}`,
          `- Quantidade de Questões de Fixação: ${qCount}`,
          `- Ocultar Citações às Apostilas de Origem: ${hideCitations ? "SIM (não citar cursinho, arquivo, aula ou página)" : "NÃO (citar arquivo/aula/página)"}`,
          `- Tópico(s) do Edital:\n${topicos || ""}`,
          ``,
          `RESULTADO DA AUDITORIA NORMATIVA (OBRIGATÓRIO APLICAR INTEGRALMENTE):`,
          JSON.stringify(auditResult ?? {}, null, 2),
          ``,
          `DIRETRIZES DE REDAÇÃO E ANCORAGEM:`,
          anchoringRule,
          `2. Aplique OBRIGATORIAMENTE todas as atualizações (substituindo o que estava desatualizado no PDF pela regra vigente), remova integralmente os itens listados em 'excluidos' e incorpore os itens de 'adicionados' sinalizando-os explicitamente com a marcação [ADIÇÃO EXTERNA].`,
          `3. Calibre a profundidade, didática e densidade ao nível escolhido ("${nivel || "Intermediário"}").`,
          `4. Entregue um ÚNICO documento completo em Markdown corrido (sem blocos JSON ou meta-comentários), respeitando com folga o teto de 65.536 tokens de saída, dividido exatamente em duas grandes partes:`,
          `   - Parte 1: "# Resumo Direcionado Completo" (incluindo tabelas comparativas em Markdown GFM e alertas de pegadinhas da banca).`,
          questionsAnchoringRule,
        ].join("\n"),
      });

      const combinedSystemInstruction = [
        baseInstructions?.trim()
          ? `INSTRUÇÕES BASE DO USUÁRIO:\n${baseInstructions.trim()}`
          : "",
        hideCitations
          ? `REGRA DE PRIORIDADE MÁXIMA: O usuário ativou a opção de ocultar referências às apostilas de origem. É estritamente proibido mencionar nomes de cursinhos, arquivos PDF, aulas ou números de página (ex.: "(Gran Cursos, p. 19-20)", "Aula 02", "p. 15") em qualquer parte do resumo ou nos comentários das questões, mesmo que alguma instrução anterior mencione referência de página.`
          : "",
        `Você é o Agente 3 (Sintetizador Direcionado) de uma bancada de curadoria de alto desempenho para concursos públicos. Produza apenas o documento final em Markdown corrido de alta qualidade editorial, pronto para leitura e exportação ao Google Docs.`,
      ]
        .filter(Boolean)
        .join("\n\n---\n\n");

      const response = await withRetry(
        () =>
          ai.models.generateContent({
            model: FREE_TIER_MODEL,
            contents: [{ role: "user", parts }],
            config: {
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.MEDIUM,
              },
              systemInstruction: combinedSystemInstruction,
            },
          }),
        4,
        4000
      );

      res.json({
        markdown: response.text ?? "",
        modelUsed: FREE_TIER_MODEL,
        fallbackTriggered: false,
      });
    } catch (err) {
      const status = getErrorStatus(err);
      const rawMessage =
        err instanceof Error ? err.message : "Erro ao executar Agente 3 (Sintetizador).";
      const message =
        status === 429
          ? `Limite de cota gratuita (RPM/TPM) atingido no ${FREE_TIER_MODEL}. Aguarde cerca de 30–60 segundos e clique em "Regerar Síntese (Agente 3)" para aproveitar a auditoria já salva. (${rawMessage})`
          : rawMessage;
      res.status(status).json({ error: message });
    }
  });

  function sanitizePathSegment(
    raw: string | undefined,
    fallback: string,
    maxLen = 60
  ): string {
    const cleaned = (raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^[_-]+|[_-]+$/g, "")
      .slice(0, maxLen);
    return cleaned || fallback;
  }

  function formatBackupTimestamp(date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}_${pad(date.getHours())}-${pad(date.getMinutes())}`;
  }

  // 5. Local Disk Backup (outputs/<concurso>/<disciplina>/)
  app.post("/api/save-backup", async (req: Request, res: Response) => {
    try {
      const {
        concurso,
        disciplina,
        topico,
        markdownFinal,
        dadosAuditoria,
      } = req.body as {
        concurso?: string;
        disciplina?: string;
        topico?: string;
        markdownFinal?: string;
        dadosAuditoria?: unknown;
      };

      if (typeof markdownFinal !== "string" || !markdownFinal.trim()) {
        res.status(400).json({
          error: "Conteúdo Markdown vazio — nada para salvar no backup.",
        });
        return;
      }

      const firstTopicLine =
        typeof topico === "string" ? topico.split("\n")[0] || topico : "";
      const concursoSlug = sanitizePathSegment(concurso, "Geral", 48);
      const disciplinaSlug = sanitizePathSegment(disciplina, "Disciplina", 48);
      const topicoSlug = sanitizePathSegment(firstTopicLine, "Topico", 60);
      const timestamp = formatBackupTimestamp();

      const outputsRoot = path.resolve(process.cwd(), "outputs");
      const targetDir = path.resolve(outputsRoot, concursoSlug, disciplinaSlug);
      if (!targetDir.startsWith(outputsRoot + path.sep)) {
        res.status(400).json({ error: "Caminho de destino inválido." });
        return;
      }

      await fsPromises.mkdir(targetDir, { recursive: true });

      const mdFileName = `${timestamp}_${topicoSlug}.md`;
      const auditFileName = `${timestamp}_${topicoSlug}_auditoria.json`;

      const mdFilePath = path.join(targetDir, mdFileName);
      const auditFilePath = path.join(targetDir, auditFileName);

      await Promise.all([
        fsPromises.writeFile(mdFilePath, markdownFinal, "utf-8"),
        fsPromises.writeFile(
          auditFilePath,
          JSON.stringify(dadosAuditoria ?? {}, null, 2),
          "utf-8"
        ),
      ]);

      const folderRelative = path.posix.join(
        "outputs",
        concursoSlug,
        disciplinaSlug
      );
      const savedPath = path.posix.join(folderRelative, mdFileName);
      const auditPath = path.posix.join(folderRelative, auditFileName);

      res.json({
        success: true,
        savedPath,
        auditPath,
        folderPath: folderRelative,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erro ao gravar backup local em disco.";
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
