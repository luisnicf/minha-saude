import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  FileDown,
  HeartPulse,
  LayoutDashboard,
  NotebookPen,
  Pill,
  RefreshCw,
  Stethoscope,
  UserCircle2,
  UserRound,
  Users,
} from 'lucide-react';
import { PatientAvatar } from '../../shared/components/PatientAvatar';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { physicalRepository } from '../physical/repository';
import { useProfile } from '../profile/ProfileProvider';
import { PROFILE_ACCENT_STYLES } from '../profile/types';
import {
  getActiveClinicalConditions,
  getLocalTodayIsoDate,
  isMedicationCurrentlyInUse,
} from './helpers';
import { clinicalRepository } from './repository';
import type { ClinicalRecordBundle, ClinicalSectionKey } from './types';
import { ClinicalSummaryPanel } from './components/ClinicalSummaryPanel';
import { IdentificationSection } from './components/IdentificationSection';
import { ConditionsSection } from './components/ConditionsSection';
import { MedicalHistorySection } from './components/MedicalHistorySection';
import { AllergiesSection } from './components/AllergiesSection';
import { FamilyHistorySection } from './components/FamilyHistorySection';
import { MedicationsOverviewSection } from './components/MedicationsOverviewSection';
import { ProvidersOverviewSection } from './components/ProvidersOverviewSection';
import { ClinicalNotesSection } from './components/ClinicalNotesSection';
import { ClinicalPdfModal } from './components/ClinicalPdfModal';

const VALID_SECTIONS: ClinicalSectionKey[] = [
  'resumo',
  'identificacao',
  'diagnosticos',
  'historico',
  'alergias',
  'familiar',
  'medicamentos',
  'profissionais',
  'observacoes',
];

function parseSectionParam(raw: string | null): ClinicalSectionKey {
  if (raw && VALID_SECTIONS.includes(raw as ClinicalSectionKey)) {
    return raw as ClinicalSectionKey;
  }
  return 'resumo';
}

function computeLastUpdatedAt(bundle: ClinicalRecordBundle): string | null {
  const timestamps: string[] = [];
  if (bundle.identification?.updated_at) {
    timestamps.push(bundle.identification.updated_at);
  }
  for (const c of bundle.conditions) timestamps.push(c.updated_at);
  for (const h of bundle.medicalHistory) timestamps.push(h.updated_at);
  for (const a of bundle.allergies) timestamps.push(a.updated_at);
  for (const f of bundle.familyHistory) timestamps.push(f.updated_at);
  for (const n of bundle.clinicalNotes) timestamps.push(n.updated_at);
  if (timestamps.length === 0) return null;
  timestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
  return timestamps[0] ?? null;
}

type FetchStatus = 'loading' | 'ready' | 'error';

export function ClinicalRecordPage() {
  const {
    activeProfile,
    activeProfileId,
    loading: profileLoading,
    refreshProfiles,
  } = useProfile();
  const { nowMs } = useCurrentTimestamp();
  const [searchParams, setSearchParams] = useSearchParams();

  const section = parseSectionParam(searchParams.get('secao'));
  const [bundle, setBundle] = useState<ClinicalRecordBundle | null>(null);
  const [fetchStatus, setFetchStatus] = useState<FetchStatus>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Sequenciador para descartar respostas assíncronas fora de ordem ou de perfis anteriores
  const requestSeqRef = useRef<number>(0);

  const loadBundle = useCallback(async () => {
    if (!activeProfileId || profileLoading) return;
    const reqId = ++requestSeqRef.current;
    const targetProfileId = activeProfileId;

    setFetchStatus('loading');
    setErrorMsg(null);
    setPdfModalOpen(false);
    setBundle((prev) => (prev?.profileId === targetProfileId ? prev : null));

    try {
      const data = await clinicalRepository.getClinicalRecordBundle(
        targetProfileId
      );
      if (requestSeqRef.current !== reqId) return;
      setBundle(data);
      setFetchStatus('ready');
    } catch {
      if (requestSeqRef.current !== reqId) return;
      setBundle(null);
      setFetchStatus('error');
      setErrorMsg('Não foi possível carregar os dados da Ficha Clínica.');
    }
  }, [activeProfileId, profileLoading]);

  useEffect(() => {
    void Promise.resolve().then(() => loadBundle());
  }, [loadBundle]);

  // Recargas seletivas por seção (evita reexecutar todas as 17 queries após edição pontual)
  const reloadIdentification = useCallback(async () => {
    const seqAtStart = requestSeqRef.current;
    const targetProfileId = activeProfileId;
    const [identification, weights] = await Promise.all([
      clinicalRepository.getIdentification(targetProfileId),
      physicalRepository.listWeights(targetProfileId),
    ]);
    if (requestSeqRef.current !== seqAtStart) return;
    setBundle((prev) => {
      if (!prev || prev.profileId !== targetProfileId) return prev;
      const next: ClinicalRecordBundle = {
        ...prev,
        identification,
        latestWeight: weights[0] ?? null,
      };
      return { ...next, lastUpdatedAt: computeLastUpdatedAt(next) };
    });
    await refreshProfiles();
  }, [activeProfileId, refreshProfiles]);

  const reloadConditions = useCallback(async () => {
    const seqAtStart = requestSeqRef.current;
    const targetProfileId = activeProfileId;
    const conditions = await clinicalRepository.listConditions(
      targetProfileId,
      { includeArchived: true }
    );
    if (requestSeqRef.current !== seqAtStart) return;
    setBundle((prev) => {
      if (!prev || prev.profileId !== targetProfileId) return prev;
      const next: ClinicalRecordBundle = { ...prev, conditions };
      return { ...next, lastUpdatedAt: computeLastUpdatedAt(next) };
    });
  }, [activeProfileId]);

  const reloadMedicalHistory = useCallback(async () => {
    const seqAtStart = requestSeqRef.current;
    const targetProfileId = activeProfileId;
    const medicalHistory =
      await clinicalRepository.listMedicalHistory(targetProfileId);
    if (requestSeqRef.current !== seqAtStart) return;
    setBundle((prev) => {
      if (!prev || prev.profileId !== targetProfileId) return prev;
      const next: ClinicalRecordBundle = { ...prev, medicalHistory };
      return { ...next, lastUpdatedAt: computeLastUpdatedAt(next) };
    });
  }, [activeProfileId]);

  const reloadAllergies = useCallback(async () => {
    const seqAtStart = requestSeqRef.current;
    const targetProfileId = activeProfileId;
    const allergies = await clinicalRepository.listAllergies(targetProfileId);
    if (requestSeqRef.current !== seqAtStart) return;
    setBundle((prev) => {
      if (!prev || prev.profileId !== targetProfileId) return prev;
      const next: ClinicalRecordBundle = { ...prev, allergies };
      return { ...next, lastUpdatedAt: computeLastUpdatedAt(next) };
    });
  }, [activeProfileId]);

  const reloadFamilyHistory = useCallback(async () => {
    const seqAtStart = requestSeqRef.current;
    const targetProfileId = activeProfileId;
    const familyHistory =
      await clinicalRepository.listFamilyHistory(targetProfileId);
    if (requestSeqRef.current !== seqAtStart) return;
    setBundle((prev) => {
      if (!prev || prev.profileId !== targetProfileId) return prev;
      const next: ClinicalRecordBundle = { ...prev, familyHistory };
      return { ...next, lastUpdatedAt: computeLastUpdatedAt(next) };
    });
  }, [activeProfileId]);

  const reloadClinicalNotes = useCallback(async () => {
    const seqAtStart = requestSeqRef.current;
    const targetProfileId = activeProfileId;
    const clinicalNotes =
      await clinicalRepository.listClinicalNotes(targetProfileId);
    if (requestSeqRef.current !== seqAtStart) return;
    setBundle((prev) => {
      if (!prev || prev.profileId !== targetProfileId) return prev;
      const next: ClinicalRecordBundle = { ...prev, clinicalNotes };
      return { ...next, lastUpdatedAt: computeLastUpdatedAt(next) };
    });
  }, [activeProfileId]);

  // Só expõe dados quando o bundle corresponde estritamente ao perfil ativo
  const readyBundle =
    !profileLoading &&
    fetchStatus === 'ready' &&
    bundle &&
    bundle.profileId === activeProfileId
      ? bundle
      : null;

  const isLoading =
    profileLoading ||
    fetchStatus === 'loading' ||
    (fetchStatus === 'ready' && !readyBundle);

  const todayStr = getLocalTodayIsoDate(nowMs);

  function handleSelectSection(next: ClinicalSectionKey) {
    setSearchParams(next === 'resumo' ? {} : { secao: next }, { replace: true });
  }

  const navItems: {
    key: ClinicalSectionKey;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { key: 'resumo', label: 'Resumo', icon: LayoutDashboard },
    { key: 'identificacao', label: 'Identificação', icon: UserRound },
    {
      key: 'diagnosticos',
      label: 'Diagnósticos',
      icon: HeartPulse,
      count: readyBundle
        ? getActiveClinicalConditions(readyBundle.conditions).length
        : undefined,
    },
    {
      key: 'alergias',
      label: 'Alergias',
      icon: AlertTriangle,
      count: readyBundle
        ? readyBundle.allergies.filter((a) => a.status !== 'resolvida').length
        : undefined,
    },
    {
      key: 'historico',
      label: 'Histórico médico',
      icon: Building2,
      count: readyBundle?.medicalHistory.length,
    },
    {
      key: 'familiar',
      label: 'Familiar',
      icon: Users,
      count: readyBundle?.familyHistory.length,
    },
    {
      key: 'medicamentos',
      label: 'Medicamentos',
      icon: Pill,
      count: readyBundle
        ? readyBundle.medications.filter((m) =>
            isMedicationCurrentlyInUse(m, todayStr)
          ).length
        : undefined,
    },
    {
      key: 'profissionais',
      label: 'Profissionais',
      icon: Stethoscope,
      count: readyBundle
        ? readyBundle.doctors.length + readyBundle.locations.length
        : undefined,
    },
    {
      key: 'observacoes',
      label: 'Observações',
      icon: NotebookPen,
      count: readyBundle?.clinicalNotes.length,
    },
  ];

  const accentBadge =
    PROFILE_ACCENT_STYLES[activeProfile?.avatar_accent ?? 'sage'].badge;
  const headerDisplayName =
    readyBundle?.identification?.social_name ||
    readyBundle?.identification?.full_name ||
    activeProfile?.name ||
    'Meu prontuário';

  return (
    <div className="space-y-5 px-4 pt-4 pb-8 sm:px-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PatientAvatar
              profileId={activeProfileId}
              name={headerDisplayName}
              accent={activeProfile?.avatar_accent ?? 'sage'}
              size="sm"
            />
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prontuário pessoal</span>
              </div>
              <h1 className="font-display text-2xl leading-tight text-on-surface">
                Prontuário
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/perfil"
              aria-label="Trocar perfil do prontuário"
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${accentBadge}`}
            >
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-[110px] truncate">
                {headerDisplayName}
              </span>
            </Link>

            <button
              type="button"
              disabled={!readyBundle}
              onClick={() => {
                if (readyBundle) setPdfModalOpen(true);
              }}
              aria-label="Exportar Resumo Clínico em PDF"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-on-surface-variant">
          Identificação, tipo sanguíneo, alergias, reações adversas,
          diagnósticos, cirurgias, internações, histórico familiar, contato de
          emergência e resumo clínico em PDF.
        </p>
      </header>

      {/* Navegação por seções independentes */}
      <nav
        aria-label="Seções do Prontuário"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {navItems.map((item) => {
          const IconComp = item.icon;
          const active = section === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => handleSelectSection(item.key)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-150 ${
                active
                  ? 'bg-primary text-primary-foreground shadow-soft'
                  : 'ms-glass-subtle text-on-surface-variant hover:bg-surface-container-lowest/90 hover:text-on-surface'
              }`}
            >
              <IconComp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-tabular ${
                    active
                      ? 'bg-surface-container-lowest/20 text-primary-foreground'
                      : 'bg-surface-container-high text-on-surface'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {fetchStatus === 'error' ? (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral p-5 text-center shadow-soft"
        >
          <p className="text-sm font-semibold text-coral">
            {errorMsg ?? 'Não foi possível carregar os dados da Ficha Clínica.'}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Verifique o armazenamento local e tente recarregar os dados deste
            perfil.
          </p>
          <button
            type="button"
            onClick={() => void loadBundle()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : isLoading || !readyBundle ? (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando ficha clínica">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : (
        <div>
          {section === 'resumo' && (
            <ClinicalSummaryPanel
              bundle={readyBundle}
              onNavigateSection={handleSelectSection}
              onOpenPdfModal={() => setPdfModalOpen(true)}
            />
          )}

          {section === 'identificacao' && (
            <IdentificationSection
              key={`${readyBundle.profileId}:${readyBundle.identification?.updated_at ?? 'new'}:${readyBundle.latestWeight?.id ?? 'none'}`}
              bundle={readyBundle}
              onSaved={reloadIdentification}
            />
          )}

          {section === 'diagnosticos' && (
            <ConditionsSection
              key={readyBundle.profileId}
              bundle={readyBundle}
              onChanged={reloadConditions}
            />
          )}

          {section === 'historico' && (
            <MedicalHistorySection
              key={readyBundle.profileId}
              bundle={readyBundle}
              onChanged={reloadMedicalHistory}
            />
          )}

          {section === 'alergias' && (
            <AllergiesSection
              key={readyBundle.profileId}
              bundle={readyBundle}
              onChanged={reloadAllergies}
            />
          )}

          {section === 'familiar' && (
            <FamilyHistorySection
              key={readyBundle.profileId}
              bundle={readyBundle}
              onChanged={reloadFamilyHistory}
            />
          )}

          {section === 'medicamentos' && (
            <MedicationsOverviewSection bundle={readyBundle} />
          )}

          {section === 'profissionais' && (
            <ProvidersOverviewSection bundle={readyBundle} />
          )}

          {section === 'observacoes' && (
            <ClinicalNotesSection
              key={readyBundle.profileId}
              bundle={readyBundle}
              onChanged={reloadClinicalNotes}
            />
          )}

          {pdfModalOpen && (
            <ClinicalPdfModal
              key={readyBundle.profileId}
              open={pdfModalOpen}
              bundle={readyBundle}
              onClose={() => setPdfModalOpen(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}
