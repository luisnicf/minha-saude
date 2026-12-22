import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  nativeFileService,
  type ExportResult,
} from '../../core/storage/nativeFileService';
import {
  getActiveClinicalConditions,
  getLocalTodayIsoDate,
  getResolvedClinicalConditions,
  isMedicationCurrentlyInUse,
} from './helpers';
import {
  ALLERGY_CATEGORY_META,
  ALLERGY_SEVERITY_META,
  ALLERGY_STATUS_LABELS,
  BIOLOGICAL_SEX_LABELS,
  CLINICAL_NOTE_CATEGORY_LABELS,
  CONDITION_SEVERITY_LABELS,
  CONDITION_STATUS_META,
  MEDICAL_HISTORY_TYPE_LABELS,
  RELATIVE_STATUS_LABELS,
  calculateAgeYears,
  calculateBmi,
  type ClinicalRecordBundle,
} from './types';

export interface ClinicalPdfSectionOptions {
  identification: boolean;
  conditions: boolean;
  includeResolvedConditions?: boolean;
  allergies: boolean;
  medications: boolean;
  medicalHistory: boolean;
  familyHistory: boolean;
  clinicalNotes: boolean;
  vaccines?: boolean;
  healthPlans?: boolean;
  menstrualCycles?: boolean;
  specializedRecords?: boolean;
}

export const DEFAULT_CLINICAL_PDF_SECTIONS: ClinicalPdfSectionOptions = {
  identification: true,
  conditions: true,
  includeResolvedConditions: false,
  allergies: true,
  medications: true,
  medicalHistory: true,
  familyHistory: true,
  clinicalNotes: true,
  vaccines: true,
  healthPlans: true,
  menstrualCycles: true,
  specializedRecords: true,
};

export interface GeneratedClinicalPdf {
  blob: Blob;
  fileName: string;
  pageCount: number;
  headerLineCount: number;
  activeConditionsCount: number;
  resolvedConditionsCount: number;
  activeMedicationsCount: number;
  generatedAtIso: string;
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\r\n/g, '\n')
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '');
}

function formatDateBr(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return null;
  return format(parsed, 'dd/MM/yyyy');
}

function formatDateTimeBr(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return null;
  return format(parsed, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

function resolvePatientDisplayName(bundle: ClinicalRecordBundle): string {
  const social = bundle.identification?.social_name?.trim();
  const full = bundle.identification?.full_name?.trim();
  if (social && full && social.toLowerCase() !== full.toLowerCase()) {
    return `${social} (${full})`;
  }
  return social || full || bundle.profileName || 'Paciente';
}

export async function generateClinicalSummaryPdfBlob(
  bundle: ClinicalRecordBundle,
  sections: ClinicalPdfSectionOptions = DEFAULT_CLINICAL_PDF_SECTIONS
): Promise<GeneratedClinicalPdf> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const footerTopY = pageHeight - 18;

  const generatedNow = new Date();
  const todayStr = getLocalTodayIsoDate(generatedNow.getTime());
  const generatedLabel = format(generatedNow, "dd/MM/yyyy 'às' HH:mm", {
    locale: ptBR,
  });

  const patientName = resolvePatientDisplayName(bundle);
  const ageYears = calculateAgeYears(bundle.identification?.birth_date);
  const birthFormatted = formatDateBr(bundle.identification?.birth_date);
  const bloodType =
    bundle.identification?.blood_type &&
    bundle.identification.blood_type !== 'desconhecido'
      ? bundle.identification.blood_type
      : null;

  const patientHeaderSub = [
    `Paciente: ${patientName}`,
    birthFormatted
      ? `Nasc.: ${birthFormatted}${ageYears !== null ? ` (${ageYears} anos)` : ''}`
      : null,
    bloodType ? `Tipo sanguíneo: ${bloodType}` : null,
  ]
    .filter(Boolean)
    .join('  |  ');

  // Calcula quebra dinâmica do cabeçalho ANTES do corpo para nunca cortar nome,
  // idade ou tipo sanguíneo nem sobrepor conteúdo.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  const headerLines = doc.splitTextToSize(
    sanitizePdfText(patientHeaderSub),
    contentWidth
  ) as string[];
  const headerTextStartY = 17.5;
  const headerLineHeight = 4.2;
  const headerBottomY = Math.max(
    27,
    headerTextStartY + Math.max(1, headerLines.length) * headerLineHeight + 4
  );

  let y = headerBottomY + 4;
  let activeConditionsCount = 0;
  let resolvedConditionsCount = 0;
  let activeMedicationsCount = 0;

  const startNewPage = () => {
    doc.addPage();
    y = headerBottomY + 4;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > footerTopY - 2) {
      startNewPage();
    }
  };

  const addSectionHeader = (title: string) => {
    ensureSpace(14);
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(54, 83, 60); // #36533C Soft Wellness sage
    doc.text(sanitizePdfText(title), marginX, y);
    y += 2;
    doc.setDrawColor(196, 204, 195);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(29, 27, 24);
  };

  const addParagraph = (
    text: string,
    options?: {
      indent?: number;
      bold?: boolean;
      color?: [number, number, number];
      fontSize?: number;
      lineHeight?: number;
      spaceAfter?: number;
    }
  ) => {
    const indent = options?.indent ?? 0;
    const fontSize = options?.fontSize ?? 9.5;
    const lineHeight = options?.lineHeight ?? 4.6;
    const color = options?.color ?? [29, 27, 24];

    doc.setFont('helvetica', options?.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);

    const paragraphs = sanitizePdfText(text).split('\n');
    for (const para of paragraphs) {
      const lines = doc.splitTextToSize(
        para || ' ',
        contentWidth - indent
      ) as string[];
      for (const line of lines) {
        ensureSpace(lineHeight + 1);
        doc.text(line, marginX + indent, y);
        y += lineHeight;
      }
    }

    if (options?.spaceAfter) {
      y += options.spaceAfter;
    }
  };

  // --- 1. IDENTIFICAÇÃO ---
  if (sections.identification) {
    addSectionHeader('1. Identificação do Paciente');
    const id = bundle.identification;
    const latestWeight = bundle.latestWeight;
    const bmi = calculateBmi(latestWeight?.weight_kg, id?.height_cm);

    const fields: string[] = [];
    if (id?.full_name) fields.push(`Nome completo: ${id.full_name}`);
    if (id?.social_name) fields.push(`Nome social: ${id.social_name}`);
    if (!id?.full_name && !id?.social_name) {
      fields.push(`Perfil: ${bundle.profileName}`);
    }
    if (birthFormatted) {
      fields.push(
        `Data de nascimento: ${birthFormatted}${ageYears !== null ? ` (${ageYears} anos)` : ''}`
      );
    }
    if (id?.biological_sex && id.biological_sex !== 'nao_informado') {
      fields.push(
        `Sexo biológico: ${BIOLOGICAL_SEX_LABELS[id.biological_sex]}`
      );
    }
    if (bloodType) {
      fields.push(`Tipo sanguíneo / Rh: ${bloodType}`);
    }
    if (id?.height_cm) {
      fields.push(
        `Altura: ${String(id.height_cm).replace('.', ',')} cm`
      );
    }
    if (latestWeight) {
      const wDate = formatDateBr(latestWeight.recorded_at);
      fields.push(
        `Peso mais recente: ${String(latestWeight.weight_kg).replace('.', ',')} kg${wDate ? ` (em ${wDate})` : ''}${bmi ? ` | IMC estimado: ${bmi}` : ''}`
      );
    }
    if (id?.occupation) {
      fields.push(`Profissão / Ocupação: ${id.occupation}`);
    }
    if (id?.emergency_contact_name || id?.emergency_contact_phone) {
      const contactParts = [
        id.emergency_contact_name,
        id.emergency_contact_relation
          ? `(${id.emergency_contact_relation})`
          : null,
        id.emergency_contact_phone ? `- ${id.emergency_contact_phone}` : null,
      ].filter(Boolean);
      fields.push(`Contato de emergência: ${contactParts.join(' ')}`);
    }

    if (fields.length === 0) {
      addParagraph('Nenhuma informação pessoal detalhada foi registrada.', {
        color: [98, 102, 97],
        spaceAfter: 2,
      });
    } else {
      for (const line of fields) {
        addParagraph(line, { spaceAfter: 0.5 });
      }
      if (id?.general_notes) {
        addParagraph(`Observações gerais: ${id.general_notes}`, {
          color: [68, 72, 67],
          spaceAfter: 1.5,
        });
      }
    }
    y += 1.5;
  }

  // --- 2. DIAGNÓSTICOS E CONDIÇÕES ATIVAS ---
  if (sections.conditions) {
    const activeConditions = getActiveClinicalConditions(bundle.conditions);
    const resolvedConditions = sections.includeResolvedConditions
      ? getResolvedClinicalConditions(bundle.conditions)
      : [];
    activeConditionsCount = activeConditions.length;
    resolvedConditionsCount = resolvedConditions.length;

    addSectionHeader(
      `2. Diagnósticos e Condições Ativas (${activeConditions.length})`
    );

    const renderConditionEntry = (cond: ClinicalRecordBundle['conditions'][number]) => {
      const statusLabel = CONDITION_STATUS_META[cond.status].label;
      const cidSuffix = cond.cid_code
        ? ` [CID: ${cond.cid_code}${cond.cid_description ? ` - ${cond.cid_description}` : ''}]`
        : '';
      addParagraph(`- ${cond.name}${cidSuffix}`, {
        bold: true,
        indent: 1,
      });

      const metaParts = [
        `Situação: ${statusLabel}`,
        cond.category ? `Categoria: ${cond.category}` : null,
        cond.severity
          ? `Gravidade: ${CONDITION_SEVERITY_LABELS[cond.severity]}`
          : null,
        cond.diagnosed_at
          ? `Diagnóstico: ${formatDateBr(cond.diagnosed_at) ?? cond.diagnosed_at}`
          : null,
        cond.doctor_name ? `Profissional: ${cond.doctor_name}` : null,
      ].filter(Boolean);

      if (metaParts.length > 0) {
        addParagraph(metaParts.join(' | '), {
          indent: 4,
          fontSize: 8.8,
          color: [74, 79, 73],
        });
      }
      if (cond.description) {
        addParagraph(`Descrição: ${cond.description}`, {
          indent: 4,
          fontSize: 9,
        });
      }
      if (cond.notes) {
        addParagraph(`Observações: ${cond.notes}`, {
          indent: 4,
          fontSize: 8.8,
          color: [74, 79, 73],
        });
      }
      y += 1.5;
    };

    if (activeConditions.length === 0) {
      addParagraph('Nenhum diagnóstico ou condição clínica ativa registrada.', {
        color: [98, 102, 97],
        spaceAfter: 2,
      });
    } else {
      for (const cond of activeConditions) {
        renderConditionEntry(cond);
      }
    }

    if (resolvedConditions.length > 0) {
      ensureSpace(12);
      addParagraph(
        `Condições Resolvidas — Histórico (${resolvedConditions.length})`,
        {
          bold: true,
          fontSize: 10,
          color: [84, 92, 85],
          spaceAfter: 1,
        }
      );
      for (const cond of resolvedConditions) {
        renderConditionEntry(cond);
      }
    }
  }

  // --- 3. ALERGIAS E REAÇÕES ADVERSAS ---
  if (sections.allergies) {
    const activeAllergies = bundle.allergies.filter(
      (a) => a.status !== 'resolvida'
    );
    addSectionHeader(
      `3. Alergias e Reações Adversas (${activeAllergies.length})`
    );

    if (activeAllergies.length === 0) {
      addParagraph(
        'Nenhuma alergia ou reação adversa ativa registrada até o momento.',
        { color: [98, 102, 97], spaceAfter: 2 }
      );
    } else {
      for (const allergy of activeAllergies) {
        const isSevere = allergy.severity === 'grave';
        const catLabel = ALLERGY_CATEGORY_META[allergy.category].label;
        const sevLabel = ALLERGY_SEVERITY_META[allergy.severity].label;
        const statusLabel = ALLERGY_STATUS_LABELS[allergy.status];

        addParagraph(
          `- ${allergy.substance} (${catLabel} | Gravidade: ${sevLabel.toUpperCase()} | ${statusLabel})`,
          {
            bold: true,
            indent: 1,
            color: isSevere ? [178, 56, 40] : [29, 27, 24],
          }
        );

        const detailParts = [
          allergy.reaction_type ? `Tipo de reação: ${allergy.reaction_type}` : null,
          allergy.symptoms ? `Sintomas: ${allergy.symptoms}` : null,
          allergy.identified_at
            ? `Identificada em: ${formatDateBr(allergy.identified_at) ?? allergy.identified_at}`
            : null,
        ].filter(Boolean);

        if (detailParts.length > 0) {
          addParagraph(detailParts.join(' | '), {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        if (allergy.notes) {
          addParagraph(`Observações: ${allergy.notes}`, {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        y += 1.5;
      }
    }
  }

  // --- 4. MEDICAMENTOS EM USO ---
  if (sections.medications) {
    const activeMeds = bundle.medications.filter((m) =>
      isMedicationCurrentlyInUse(m, todayStr)
    );
    activeMedicationsCount = activeMeds.length;
    addSectionHeader(`4. Medicamentos em Uso (${activeMeds.length})`);

    if (activeMeds.length === 0) {
      addParagraph('Nenhum medicamento ativo registrado no momento.', {
        color: [98, 102, 97],
        spaceAfter: 2,
      });
    } else {
      for (const med of activeMeds) {
        const sched =
          med.schedulesList.length > 0
            ? ` | Horários: ${med.schedulesList.join(', ')}`
            : '';
        addParagraph(`- ${med.name} - ${med.dosage}`, {
          bold: true,
          indent: 1,
        });
        const metaParts = [
          `Frequência: ${med.frequency}${sched}`,
          med.route ? `Via: ${med.route}` : null,
          med.start_date
            ? `Início: ${formatDateBr(med.start_date) ?? med.start_date}`
            : null,
          med.end_date
            ? `Término: ${formatDateBr(med.end_date) ?? med.end_date}`
            : 'Uso contínuo',
        ].filter(Boolean);
        addParagraph(metaParts.join(' | '), {
          indent: 4,
          fontSize: 8.8,
          color: [74, 79, 73],
        });
        if (med.notes) {
          addParagraph(`Observações: ${med.notes}`, {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        y += 1.2;
      }
    }
  }

  // --- 5. HISTÓRICO DE INTERNAÇÕES, CIRURGIAS E OCORRÊNCIAS ---
  if (sections.medicalHistory) {
    addSectionHeader(
      `5. Histórico de Internações, Cirurgias e Ocorrências (${bundle.medicalHistory.length})`
    );

    if (bundle.medicalHistory.length === 0) {
      addParagraph(
        'Nenhuma internação, cirurgia ou ocorrência médica registrada.',
        { color: [98, 102, 97], spaceAfter: 2 }
      );
    } else {
      for (const ev of bundle.medicalHistory) {
        const typeLabel = MEDICAL_HISTORY_TYPE_LABELS[ev.event_type];
        const startBr = formatDateBr(ev.start_date);
        const endBr = formatDateBr(ev.end_date);
        const dateLabel = startBr
          ? endBr && endBr !== startBr
            ? `${startBr} a ${endBr}`
            : startBr
          : null;

        addParagraph(
          `- [${typeLabel}] ${ev.title}${dateLabel ? ` (${dateLabel})` : ''}`,
          { bold: true, indent: 1 }
        );

        const facility = ev.location_name || ev.facility_name;
        const doctor = ev.doctor_name || ev.doctor_name_free;
        const metaParts = [
          facility ? `Local: ${facility}` : null,
          doctor ? `Profissional: ${doctor}` : null,
        ].filter(Boolean);
        if (metaParts.length > 0) {
          addParagraph(metaParts.join(' | '), {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        if (ev.description) {
          addParagraph(`Descrição: ${ev.description}`, {
            indent: 4,
            fontSize: 9,
          });
        }
        if (ev.outcome) {
          addParagraph(`Resultado / Evolução: ${ev.outcome}`, {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        if (ev.notes) {
          addParagraph(`Observações: ${ev.notes}`, {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        y += 1.5;
      }
    }
  }

  // --- 6. HISTÓRICO FAMILIAR ---
  if (sections.familyHistory) {
    addSectionHeader(
      `6. Histórico Familiar (${bundle.familyHistory.length})`
    );

    if (bundle.familyHistory.length === 0) {
      addParagraph('Nenhum antecedente familiar registrado.', {
        color: [98, 102, 97],
        spaceAfter: 2,
      });
    } else {
      for (const fam of bundle.familyHistory) {
        const metaParts = [
          fam.onset_age !== null && fam.onset_age !== undefined
            ? `Início aprox.: ${fam.onset_age} anos`
            : null,
          fam.relative_status && fam.relative_status !== 'desconhecido'
            ? `Situação: ${RELATIVE_STATUS_LABELS[fam.relative_status]}`
            : null,
        ].filter(Boolean);
        addParagraph(
          `- ${fam.relationship}: ${fam.condition_name}${metaParts.length > 0 ? ` (${metaParts.join(' | ')})` : ''}`,
          { indent: 1 }
        );
        if (fam.notes) {
          addParagraph(`Observações: ${fam.notes}`, {
            indent: 4,
            fontSize: 8.8,
            color: [74, 79, 73],
          });
        }
        y += 1;
      }
    }
  }

  // --- 7. OBSERVAÇÕES CLÍNICAS ---
  if (sections.clinicalNotes) {
    addSectionHeader(
      `7. Observações Clínicas (${bundle.clinicalNotes.length})`
    );

    if (bundle.clinicalNotes.length === 0) {
      addParagraph('Nenhuma observação clínica registrada.', {
        color: [98, 102, 97],
        spaceAfter: 2,
      });
    } else {
      for (const note of bundle.clinicalNotes) {
        const dtLabel = formatDateTimeBr(note.recorded_at) ?? '';
        const catLabel = CLINICAL_NOTE_CATEGORY_LABELS[note.category];
        addParagraph(
          `- ${note.title} (${catLabel}${dtLabel ? ` - ${dtLabel}` : ''})`,
          { bold: true, indent: 1 }
        );
        const linkParts = [
          note.doctor_name ? `Profissional: ${note.doctor_name}` : null,
          note.appointment_title ? `Consulta: ${note.appointment_title}` : null,
          note.exam_name ? `Exame: ${note.exam_name}` : null,
        ].filter(Boolean);
        if (linkParts.length > 0) {
          addParagraph(linkParts.join(' | '), {
            indent: 4,
            fontSize: 8.5,
            color: [74, 79, 73],
          });
        }
        addParagraph(note.content, { indent: 4, fontSize: 9, spaceAfter: 1.5 });
      }
    }
  }

  // --- 8. CARTEIRA DE VACINAÇÃO (somente quando houver registros) ---
  const vaccinesList = (bundle.vaccines ?? []).filter((v) => !v.deleted_at);
  if (sections.vaccines !== false && vaccinesList.length > 0) {
    addSectionHeader(`8. Carteira de Vacinação (${vaccinesList.length})`);

    const upcomingDoses = vaccinesList
      .filter((v) => {
        const d = v.next_dose_date?.trim().slice(0, 10);
        return Boolean(d && d >= todayStr);
      })
      .sort((a, b) =>
        a.next_dose_date!.slice(0, 10).localeCompare(b.next_dose_date!.slice(0, 10))
      );

    if (upcomingDoses.length > 0) {
      addParagraph('Próximas doses previstas:', {
        bold: true,
        indent: 1,
        fontSize: 9,
        color: [31, 91, 66],
      });
      for (const up of upcomingDoses) {
        const nextLabel = formatDateBr(up.next_dose_date) ?? up.next_dose_date;
        addParagraph(`- ${up.name}: prevista para ${nextLabel}`, {
          indent: 3,
          fontSize: 8.8,
        });
      }
      y += 1;
    }

    for (const vac of vaccinesList.slice(0, 20)) {
      const doseInfo =
        vac.dose_number && vac.total_doses
          ? `Dose ${vac.dose_number}/${vac.total_doses}`
          : vac.dose_number
            ? `Dose ${vac.dose_number}`
            : null;
      const appliedLabel = formatDateBr(vac.applied_at) ?? vac.applied_at;
      const metaParts = [
        appliedLabel ? `Aplicada em ${appliedLabel}` : null,
        doseInfo,
        vac.manufacturer ? `Lab.: ${vac.manufacturer}` : null,
        vac.lot_number ? `Lote: ${vac.lot_number}` : null,
        vac.location_name ? `Local: ${vac.location_name}` : null,
      ].filter(Boolean);

      addParagraph(`- ${vac.name}`, { bold: true, indent: 1 });
      if (metaParts.length > 0) {
        addParagraph(metaParts.join(' | '), {
          indent: 4,
          fontSize: 8.6,
          color: [74, 79, 73],
        });
      }
      if (vac.notes) {
        addParagraph(`Observações: ${vac.notes}`, {
          indent: 4,
          fontSize: 8.5,
          color: [74, 79, 73],
        });
      }
      y += 0.8;
    }
  }

  // --- 9. PLANO DE SAÚDE (somente quando houver registros) ---
  const plansList = (bundle.healthPlans ?? []).filter((p) => !p.deleted_at);
  if (sections.healthPlans !== false && plansList.length > 0) {
    addSectionHeader(`9. Plano de Saúde (${plansList.length})`);

    for (const plan of plansList) {
      addParagraph(
        `- ${plan.operator_name}${plan.plan_type ? ` (${plan.plan_type})` : ''}`,
        { bold: true, indent: 1 }
      );
      const details = [
        `Matrícula: ${plan.membership_number}`,
        plan.holder_name ? `Titular: ${plan.holder_name}` : null,
        plan.dependents ? `Dependentes: ${plan.dependents}` : null,
        plan.valid_until
          ? `Validade: ${formatDateBr(plan.valid_until) ?? plan.valid_until}`
          : null,
        plan.support_phone ? `Atendimento: ${plan.support_phone}` : null,
      ].filter(Boolean);
      addParagraph(details.join(' | '), {
        indent: 4,
        fontSize: 8.6,
        color: [74, 79, 73],
      });
      if (plan.notes) {
        addParagraph(`Observações: ${plan.notes}`, {
          indent: 4,
          fontSize: 8.5,
          color: [74, 79, 73],
        });
      }
      y += 0.8;
    }
  }

  // --- 10. CICLOS MENSTRUAIS (somente se módulo ativo e houver registros) ---
  const enabledSet = bundle.enabledModuleKeys
    ? new Set(bundle.enabledModuleKeys)
    : null;
  const womenModuleActive =
    !enabledSet ||
    enabledSet.has('saude_mulher') ||
    enabledSet.has('saude_feminina_masculina');
  const cyclesList = (bundle.menstrualCycles ?? []).filter((c) => !c.deleted_at);
  if (
    sections.menstrualCycles !== false &&
    womenModuleActive &&
    cyclesList.length > 0
  ) {
    addSectionHeader(
      `10. Histórico Menstrual (últimos ${Math.min(cyclesList.length, 6)} ciclos)`
    );
    for (const cycle of cyclesList.slice(0, 6)) {
      const startBr = formatDateBr(cycle.start_date) ?? cycle.start_date;
      const endBr = cycle.end_date
        ? formatDateBr(cycle.end_date) ?? cycle.end_date
        : null;
      const details = [
        endBr ? `${startBr} a ${endBr}` : `Início em ${startBr}`,
        cycle.flow_intensity ? `Fluxo: ${cycle.flow_intensity}` : null,
        cycle.cramps_level ? `Cólicas: ${cycle.cramps_level}` : null,
      ].filter(Boolean);
      addParagraph(`- ${details.join(' | ')}`, { bold: true, indent: 1 });
      const symptoms = [
        ...cycle.physical_symptoms,
        ...cycle.emotional_symptoms,
      ];
      if (symptoms.length > 0) {
        addParagraph(`Sintomas: ${symptoms.join(', ')}`, {
          indent: 4,
          fontSize: 8.5,
          color: [74, 79, 73],
        });
      }
      if (cycle.notes) {
        addParagraph(`Observações: ${cycle.notes}`, {
          indent: 4,
          fontSize: 8.5,
          color: [74, 79, 73],
        });
      }
      y += 0.8;
    }
  }

  // --- 11. REGISTROS ESPECIALIZADOS RELEVANTES (respeitando módulo ativo) ---
  const specializedList = (bundle.specializedRecords ?? []).filter((r) => {
    if (r.deleted_at) return false;
    if (!enabledSet) return true;
    return enabledSet.has(r.module_key);
  });
  if (sections.specializedRecords !== false && specializedList.length > 0) {
    const moduleLabels: Record<string, string> = {
      saude_mulher: 'Saúde da Mulher',
      saude_homem: 'Saúde do Homem',
      saude_infantil: 'Saúde da Criança',
      saude_idoso: 'Saúde do Idoso',
    };
    addSectionHeader(
      `11. Acompanhamento Especializado (${Math.min(specializedList.length, 10)})`
    );
    for (const rec of specializedList.slice(0, 10)) {
      const recDate = formatDateBr(rec.recorded_at) ?? rec.recorded_at;
      const modName = moduleLabels[rec.module_key] ?? rec.module_key;
      addParagraph(`- ${rec.title} (${modName} - ${recDate})`, {
        bold: true,
        indent: 1,
      });
      const extras = [
        rec.value_primary ? `Detalhe: ${rec.value_primary}` : null,
        rec.notes ? `Observações: ${rec.notes}` : null,
      ].filter(Boolean);
      if (extras.length > 0) {
        addParagraph(extras.join(' | '), {
          indent: 4,
          fontSize: 8.5,
          color: [74, 79, 73],
        });
      }
      y += 0.8;
    }
  }

  // --- CABEÇALHO E RODAPÉ EM TODAS AS PÁGINAS ---
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);

    // Cabeçalho superior fixo em todas as páginas
    doc.setFillColor(246, 243, 236);
    doc.rect(0, 0, pageWidth, headerBottomY - 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(54, 83, 60);
    doc.text(sanitizePdfText('Resumo Clínico do Paciente'), marginX, 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(94, 100, 93);
    doc.text(
      sanitizePdfText(`Minha Saúde  |  Gerado em ${generatedLabel}`),
      pageWidth - marginX,
      11,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(40, 44, 40);
    headerLines.forEach((line, idx) => {
      doc.text(line, marginX, headerTextStartY + idx * headerLineHeight);
    });

    doc.setDrawColor(196, 204, 195);
    doc.setLineWidth(0.3);
    doc.line(
      marginX,
      headerBottomY - 2,
      pageWidth - marginX,
      headerBottomY - 2
    );

    // Rodapé fixo em todas as páginas
    doc.setDrawColor(210, 214, 208);
    doc.line(marginX, footerTopY, pageWidth - marginX, footerTopY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(102, 108, 101);
    const disclaimer =
      'Resumo informativo gerado localmente pelo aplicativo Minha Saúde a partir de registros pessoais. Não substitui avaliação, laudo ou diagnóstico médico.';
    const disclaimerLines = doc.splitTextToSize(
      sanitizePdfText(disclaimer),
      contentWidth - 26
    ) as string[];
    doc.text(disclaimerLines, marginX, footerTopY + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(54, 83, 60);
    doc.text(
      sanitizePdfText(`Página ${pageNum} de ${totalPages}`),
      pageWidth - marginX,
      footerTopY + 5,
      { align: 'right' }
    );
  }

  const blob = doc.output('blob');
  const stamp = format(generatedNow, 'yyyy-MM-dd-HHmm');
  const safePatientSlug = patientName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);

  const fileName = `resumo-clinico-${safePatientSlug || 'paciente'}-${stamp}.pdf`;

  return {
    blob,
    fileName,
    pageCount: totalPages,
    headerLineCount: headerLines.length,
    activeConditionsCount,
    resolvedConditionsCount,
    activeMedicationsCount,
    generatedAtIso: generatedNow.toISOString(),
  };
}

export async function exportClinicalSummaryPdf(
  bundle: ClinicalRecordBundle,
  sections: ClinicalPdfSectionOptions = DEFAULT_CLINICAL_PDF_SECTIONS
): Promise<{ exportResult: ExportResult; generated: GeneratedClinicalPdf }> {
  const generated = await generateClinicalSummaryPdfBlob(bundle, sections);
  const patientName = resolvePatientDisplayName(bundle);

  const exportResult = await nativeFileService.exportBinaryFile({
    fileName: generated.fileName,
    blob: generated.blob,
    shareTitle: 'Resumo Clínico do Paciente — Minha Saúde',
    shareText: `Resumo clínico informativo de ${patientName}.`,
  });

  return { exportResult, generated };
}
