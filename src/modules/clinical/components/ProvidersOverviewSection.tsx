import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import {
  Building2,
  Calendar,
  ExternalLink,
  MapPin,
  Phone,
  Stethoscope,
} from 'lucide-react';
import { sortAppointmentsNewestFirst } from '../helpers';
import type { ClinicalRecordBundle } from '../types';

function formatSafeDate(iso: string): string {
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : iso;
}

interface Props {
  bundle: ClinicalRecordBundle;
}

export function ProvidersOverviewSection({ bundle }: Props) {
  const sortedAppointments = sortAppointmentsNewestFirst(bundle.appointments);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Profissionais e estabelecimentos
            </h2>
            <p className="text-xs text-on-surface-variant">
              Integrado ao cadastro único de profissionais, locais e consultas.
            </p>
          </div>
        </div>

        <Link
          to="/cadastros"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Gerenciar cadastros</span>
        </Link>
      </div>

      {/* Profissionais */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          Profissionais de saúde ({bundle.doctors.length})
        </h3>

        {bundle.doctors.length === 0 ? (
          <div className="rounded-xl bg-surface-container-low p-5 text-center shadow-soft">
            <p className="text-xs text-on-surface-variant">
              Nenhum profissional cadastrado para este perfil.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {bundle.doctors.map((doc) => {
              const relatedAppts = sortedAppointments.filter(
                (a) => a.doctor_id === doc.id
              );
              const linkedLocations = Array.from(
                new Set(
                  relatedAppts
                    .map((a) => a.location_name)
                    .filter((l): l is string => Boolean(l))
                )
              );

              return (
                <li
                  key={doc.id}
                  className="rounded-xl bg-surface-container-low p-4 shadow-soft"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-semibold text-on-surface">
                        {doc.name}
                      </h4>
                      {doc.specialty && (
                        <p className="text-xs font-medium text-tertiary">
                          {doc.specialty}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-on-surface-variant">
                        {doc.phone && (
                          <span className="inline-flex items-center gap-1 font-tabular">
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            {doc.phone}
                          </span>
                        )}
                        {linkedLocations.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Building2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            {linkedLocations.join(', ')}
                          </span>
                        )}
                      </div>
                      {doc.notes && (
                        <p className="mt-1.5 text-xs text-on-surface-variant">
                          {doc.notes}
                        </p>
                      )}
                    </div>

                    <Link
                      to="/agenda"
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-surface-container px-3 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container-high font-tabular"
                    >
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      <span>{relatedAppts.length} consulta(s)</span>
                    </Link>
                  </div>

                  {relatedAppts.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-outline-variant/40 pt-2">
                      {relatedAppts.slice(0, 3).map((appt) => (
                        <Link
                          key={appt.id}
                          to={`/agenda/${appt.id}/editar`}
                          className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] text-on-surface-variant hover:text-on-surface font-tabular"
                        >
                          {formatSafeDate(appt.date_time)} — {appt.title}
                        </Link>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Estabelecimentos */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          Estabelecimentos e locais ({bundle.locations.length})
        </h3>

        {bundle.locations.length === 0 ? (
          <div className="rounded-xl bg-surface-container-low p-5 text-center shadow-soft">
            <p className="text-xs text-on-surface-variant">
              Nenhum hospital, clínica ou laboratório cadastrado para este perfil.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {bundle.locations.map((loc) => {
              const relatedAppts = bundle.appointments.filter(
                (a) => a.location_id === loc.id
              );

              return (
                <li
                  key={loc.id}
                  className="rounded-xl bg-surface-container-low p-4 shadow-soft"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-semibold text-on-surface">
                          {loc.name}
                        </h4>
                        <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold capitalize text-on-surface-variant">
                          {loc.type}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-on-surface-variant">
                        {loc.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {loc.address}
                          </span>
                        )}
                        {loc.phone && (
                          <span className="inline-flex items-center gap-1 font-tabular">
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            {loc.phone}
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant font-tabular">
                      {relatedAppts.length} consulta(s)
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
