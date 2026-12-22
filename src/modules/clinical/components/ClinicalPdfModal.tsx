import { useState } from 'react';
import { CheckCircle2, FileDown, Share2, X } from 'lucide-react';
import { nativeFileService } from '../../../core/storage/nativeFileService';
import { Modal } from '../../../shared/components/Modal';
import {
  DEFAULT_CLINICAL_PDF_SECTIONS,
  exportClinicalSummaryPdf,
  type ClinicalPdfSectionOptions,
} from '../clinicalPdfService';
import type { ClinicalRecordBundle } from '../types';

interface Props {
  open: boolean;
  bundle: ClinicalRecordBundle;
  onClose: () => void;
}

type MainSectionKey = Exclude<
  keyof ClinicalPdfSectionOptions,
  'includeResolvedConditions'
>;

const SECTION_CHECKBOXES: {
  key: MainSectionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'identification',
    label: '1. Identificação do paciente',
    description: 'Nome, idade, tipo sanguíneo, altura, peso e contato de emergência.',
  },
  {
    key: 'conditions',
    label: '2. Diagnósticos e condições ativas',
    description:
      'Condições ativas, controladas ou em investigação (exclui resolvidas por padrão).',
  },
  {
    key: 'allergies',
    label: '3. Alergias e reações adversas',
    description: 'Alergias ativas/suspeitas com destaque para casos graves.',
  },
  {
    key: 'medications',
    label: '4. Medicamentos em uso',
    description:
      'Apenas medicamentos efetivamente ativos e dentro do prazo de tratamento.',
  },
  {
    key: 'medicalHistory',
    label: '5. Histórico de internações e cirurgias',
    description: 'Internações, cirurgias, procedimentos, emergências e ocorrências.',
  },
  {
    key: 'familyHistory',
    label: '6. Histórico familiar',
    description: 'Condições informadas em familiares e idade aproximada de início.',
  },
  {
    key: 'clinicalNotes',
    label: '7. Observações clínicas',
    description: 'Anotações clínicas gerais e orientações profissionais.',
  },
  {
    key: 'vaccines',
    label: '8. Carteira de vacinação',
    description: 'Vacinas aplicadas e próximas doses previstas (se houver).',
  },
  {
    key: 'healthPlans',
    label: '9. Plano de saúde',
    description: 'Operadora, matrícula, titular e telefone de atendimento (se houver).',
  },
  {
    key: 'menstrualCycles',
    label: '10. Histórico menstrual',
    description: 'Últimos ciclos registrados quando o módulo Saúde da Mulher está ativo.',
  },
  {
    key: 'specializedRecords',
    label: '11. Acompanhamento especializado',
    description: 'Registros relevantes dos módulos especializados ativos no perfil.',
  },
];

export function ClinicalPdfModal({ open, bundle, onClose }: Props) {
  const isNative = nativeFileService.isNative();
  const [sections, setSections] = useState<ClinicalPdfSectionOptions>(
    DEFAULT_CLINICAL_PDF_SECTIONS
  );
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedCount = SECTION_CHECKBOXES.filter(
    (item) => sections[item.key]
  ).length;

  function toggleSection(key: MainSectionKey) {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
    setFeedback(null);
    setErrorMsg(null);
  }

  async function handleGenerate() {
    if (selectedCount === 0) {
      setErrorMsg('Selecione ao menos uma seção para gerar o documento.');
      return;
    }

    setGenerating(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const { exportResult, generated } = await exportClinicalSummaryPdf(
        bundle,
        sections
      );
      setFeedback(
        exportResult.mode === 'native-share'
          ? `PDF gerado (${generated.pageCount} pág.). Escolha o aplicativo para compartilhar ou salvar.`
          : `PDF salvo (${generated.pageCount} pág.): ${generated.fileName}`
      );
    } catch {
      setErrorMsg('Não foi possível gerar o documento PDF neste momento.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      preventClose={generating}
      layer="modal"
      variant="sheet"
      ariaLabelledBy="clinical-pdf-modal-title"
    >
      <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Documento clínico em PDF
            </p>
            <h2
              id="clinical-pdf-modal-title"
              className="font-display text-xl text-on-surface"
            >
              Resumo Clínico do Paciente
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Selecione quais seções da ficha de{' '}
              <strong>{bundle.profileName}</strong> deseja incluir no PDF.
            </p>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            aria-label="Fechar janela de exportação PDF"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 max-h-[52vh] space-y-2 overflow-y-auto pr-1">
          {SECTION_CHECKBOXES.map((item) => (
            <div key={item.key} className="space-y-1.5">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-surface-container-low p-3 transition-colors hover:bg-surface-container">
                <input
                  type="checkbox"
                  checked={sections[item.key]}
                  onChange={() => toggleSection(item.key)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded accent-primary"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-on-surface">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {item.description}
                  </p>
                </div>
              </label>

              {item.key === 'conditions' && sections.conditions && (
                <label className="ml-6 flex cursor-pointer items-center gap-2.5 rounded-lg bg-surface-container/60 px-3 py-2 text-[11px] text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={Boolean(sections.includeResolvedConditions)}
                    onChange={() =>
                      setSections((prev) => ({
                        ...prev,
                        includeResolvedConditions:
                          !prev.includeResolvedConditions,
                      }))
                    }
                    className="h-3.5 w-3.5 shrink-0 rounded accent-primary"
                  />
                  <span>
                    Incluir também condições já resolvidas (em subseção
                    separada)
                  </span>
                </label>
              )}
            </div>
          ))}
        </div>

        {feedback && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-xl bg-tint-sage p-3 text-xs font-semibold text-success"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-tint-coral p-3 text-xs font-semibold text-coral"
          >
            {errorMsg}
          </div>
        )}

        <p className="mt-3 text-[11px] leading-relaxed text-on-surface-variant">
          O documento inclui cabeçalho, identificação do paciente e aviso
          informativo em todas as páginas. Nenhum dado sai do dispositivo sem a
          sua ação.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface disabled:opacity-50"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={generating || selectedCount === 0}
            onClick={() => void handleGenerate()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-60"
          >
            {isNative ? (
              <Share2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <FileDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {generating
                ? 'Gerando PDF...'
                : isNative
                  ? 'Gerar e compartilhar PDF'
                  : 'Baixar PDF'}
            </span>
          </button>
        </div>
    </Modal>
  );
}
