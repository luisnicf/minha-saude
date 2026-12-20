import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Edit3,
  MapPin,
  Phone,
  Plus,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { useProfile } from '../profile/ProfileProvider';
import { appointmentsRepository } from './repository';
import type { Doctor, Location, LocationType } from './types';

const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  clinica: 'Clínica',
  hospital: 'Hospital',
  laboratorio: 'Laboratório',
  consultorio: 'Consultório',
};

export function ProvidersLocationsPage() {
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();

  const [tab, setTab] = useState<'doctors' | 'locations'>('doctors');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);

  // Form Profissional
  const [showDoctorForm, setShowDoctorForm] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [docName, setDocName] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('');
  const [docPhone, setDocPhone] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [savingDoctor, setSavingDoctor] = useState(false);

  // Form Local
  const [showLocationForm, setShowLocationForm] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [locName, setLocName] = useState('');
  const [locType, setLocType] = useState<LocationType>('clinica');
  const [locAddress, setLocAddress] = useState('');
  const [locPhone, setLocPhone] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'doctor' | 'location'; id: string; name: string } | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [docs, locs] = await Promise.all([
        appointmentsRepository.listDoctors(activeProfileId),
        appointmentsRepository.listLocations(activeProfileId),
      ]);
      setDoctors(docs);
      setLocations(locs);
    } catch (error) {
      console.error('Erro ao carregar profissionais e locais:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData());
  }, [fetchData]);

  function openNewDoctor() {
    setEditingDoctor(null);
    setDocName('');
    setDocSpecialty('');
    setDocPhone('');
    setDocNotes('');
    setShowDoctorForm(true);
  }

  function openEditDoctor(doc: Doctor) {
    setEditingDoctor(doc);
    setDocName(doc.name);
    setDocSpecialty(doc.specialty ?? '');
    setDocPhone(doc.phone ?? '');
    setDocNotes(doc.notes ?? '');
    setShowDoctorForm(true);
  }

  async function handleSaveDoctor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!docName.trim()) return;
    setSavingDoctor(true);
    try {
      const payload = {
        name: docName.trim(),
        specialty: docSpecialty.trim() || undefined,
        phone: docPhone.trim() || undefined,
        notes: docNotes.trim() || undefined,
      };
      if (editingDoctor) {
        await appointmentsRepository.updateDoctor(editingDoctor.id, payload);
      } else {
        await appointmentsRepository.createDoctor({
          ...payload,
          profile_id: activeProfileId,
        });
      }
      setShowDoctorForm(false);
      setEditingDoctor(null);
      await fetchData();
    } catch (error) {
      console.error('Erro ao salvar profissional:', error);
    } finally {
      setSavingDoctor(false);
    }
  }

  function openNewLocation() {
    setEditingLocation(null);
    setLocName('');
    setLocType('clinica');
    setLocAddress('');
    setLocPhone('');
    setShowLocationForm(true);
  }

  function openEditLocation(loc: Location) {
    setEditingLocation(loc);
    setLocName(loc.name);
    setLocType(loc.type);
    setLocAddress(loc.address ?? '');
    setLocPhone(loc.phone ?? '');
    setShowLocationForm(true);
  }

  async function handleSaveLocation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locName.trim()) return;
    setSavingLocation(true);
    try {
      const payload = {
        name: locName.trim(),
        type: locType,
        address: locAddress.trim() || undefined,
        phone: locPhone.trim() || undefined,
      };
      if (editingLocation) {
        await appointmentsRepository.updateLocation(
          editingLocation.id,
          payload
        );
      } else {
        await appointmentsRepository.createLocation({
          ...payload,
          profile_id: activeProfileId,
        });
      }
      setShowLocationForm(false);
      setEditingLocation(null);
      await fetchData();
    } catch (error) {
      console.error('Erro ao salvar local:', error);
    } finally {
      setSavingLocation(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'doctor') {
        await appointmentsRepository.deleteDoctor(deleteTarget.id);
      } else {
        await appointmentsRepository.deleteLocation(deleteTarget.id);
      }
      setDeleteTarget(null);
      await fetchData();
    } catch (error) {
      console.error('Erro ao remover item:', error);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Voltar"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-surface-container-low text-on-surface shadow-soft hover:bg-surface-container"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-tertiary">
              Cadastros auxiliares
            </p>
            <h1 className="font-display text-2xl text-on-surface">
              Profissionais e locais
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={tab === 'doctors' ? openNewDoctor : openNewLocation}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{tab === 'doctors' ? 'Novo profissional' : 'Novo local'}</span>
        </button>
      </header>

      <div role="tablist" className="flex gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'doctors'}
          onClick={() => setTab('doctors')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'doctors'
              ? 'bg-primary text-primary-foreground'
              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Profissionais ({doctors.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'locations'}
          onClick={() => setTab('locations')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'locations'
              ? 'bg-tertiary text-tertiary-foreground'
              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Locais ({locations.length})</span>
        </button>
      </div>

      {tab === 'doctors' && showDoctorForm && (
        <form
          onSubmit={(e) => void handleSaveDoctor(e)}
          className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
        >
          <h2 className="text-sm font-semibold text-on-surface">
            {editingDoctor ? 'Editar profissional' : 'Novo profissional'}
          </h2>
          <input
            type="text"
            value={docName}
            onChange={(e) => setDocName(e.target.value)}
            placeholder="Nome completo"
            required
            className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={docSpecialty}
              onChange={(e) => setDocSpecialty(e.target.value)}
              placeholder="Especialidade (opcional)"
              className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            />
            <input
              type="tel"
              value={docPhone}
              onChange={(e) => setDocPhone(e.target.value)}
              placeholder="Telefone (opcional)"
              className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            />
          </div>
          <textarea
            rows={2}
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            placeholder="Observações (CRM, convênio, horários...)"
            className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDoctorForm(false)}
              className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingDoctor}
              className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
            >
              {savingDoctor ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      )}

      {tab === 'locations' && showLocationForm && (
        <form
          onSubmit={(e) => void handleSaveLocation(e)}
          className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
        >
          <h2 className="text-sm font-semibold text-on-surface">
            {editingLocation ? 'Editar local' : 'Novo local'}
          </h2>
          <input
            type="text"
            value={locName}
            onChange={(e) => setLocName(e.target.value)}
            placeholder="Nome da clínica, hospital ou laboratório"
            required
            className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={locType}
              onChange={(e) => setLocType(e.target.value as LocationType)}
              className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            >
              <option value="clinica">Clínica</option>
              <option value="hospital">Hospital</option>
              <option value="laboratorio">Laboratório</option>
              <option value="consultorio">Consultório</option>
            </select>
            <input
              type="tel"
              value={locPhone}
              onChange={(e) => setLocPhone(e.target.value)}
              placeholder="Telefone (opcional)"
              className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            />
          </div>
          <input
            type="text"
            value={locAddress}
            onChange={(e) => setLocAddress(e.target.value)}
            placeholder="Endereço completo (opcional)"
            className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLocationForm(false)}
              className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingLocation}
              className="min-h-[44px] rounded-full bg-tertiary px-4 py-2 text-xs font-semibold text-tertiary-foreground disabled:opacity-60"
            >
              {savingLocation ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-surface-container-low" />
      ) : tab === 'doctors' ? (
        doctors.length === 0 ? (
          <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
            <p className="text-sm text-on-surface-variant">
              Nenhum profissional cadastrado ainda.
            </p>
          </section>
        ) : (
          <ul className="space-y-2.5">
            {doctors.map((doc) => (
              <li
                key={doc.id}
                className="rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-semibold text-on-surface">
                      {doc.name}
                    </h2>
                    {doc.specialty && (
                      <p className="text-xs text-primary font-medium">
                        {doc.specialty}
                      </p>
                    )}
                    {doc.phone && (
                      <a
                        href={`tel:${doc.phone.replace(/[^\d+]/g, '')}`}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-tertiary hover:underline font-tabular"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{doc.phone}</span>
                      </a>
                    )}
                    {doc.notes && (
                      <p className="mt-1.5 text-xs text-on-surface-variant">
                        {doc.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditDoctor(doc)}
                      aria-label={`Editar profissional ${doc.name}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          kind: 'doctor',
                          id: doc.id,
                          name: doc.name,
                        })
                      }
                      aria-label={`Excluir profissional ${doc.name}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : locations.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm text-on-surface-variant">
            Nenhum local cadastrado ainda.
          </p>
        </section>
      ) : (
        <ul className="space-y-2.5">
          {locations.map((loc) => (
            <li
              key={loc.id}
              className="rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="rounded-full bg-tint-slate px-2.5 py-0.5 text-[11px] font-semibold text-tertiary">
                    {LOCATION_TYPE_LABELS[loc.type] ?? loc.type}
                  </span>
                  <h2 className="mt-1 text-base font-semibold text-on-surface">
                    {loc.name}
                  </h2>
                  {loc.address && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-on-surface-variant">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{loc.address}</span>
                    </p>
                  )}
                  {loc.phone && (
                    <a
                      href={`tel:${loc.phone.replace(/[^\d+]/g, '')}`}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-tertiary hover:underline font-tabular"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{loc.phone}</span>
                    </a>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditLocation(loc)}
                    aria-label={`Editar local ${loc.name}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        kind: 'location',
                        id: loc.id,
                        name: loc.name,
                      })
                    }
                    aria-label={`Excluir local ${loc.name}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-aux-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2
              id="delete-aux-title"
              className="font-display text-lg text-on-surface"
            >
              Remover {deleteTarget.kind === 'doctor' ? 'profissional' : 'local'}?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              &ldquo;{deleteTarget.name}&rdquo; será removido da lista. Suas
              consultas e exames anteriores continuam preservados.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
              >
                Manter
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-sm font-semibold text-coral-foreground disabled:opacity-60"
              >
                {deleting ? 'Removendo...' : 'Remover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
