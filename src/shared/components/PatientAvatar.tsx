import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, UserRound, X } from 'lucide-react';
import { suppressAutoLockTemporarily } from '../../core/security/appLockProvider';
import {
  PROFILE_PHOTO_UPDATED_EVENT,
  profilePhotoService,
} from '../../modules/profile/profilePhotoService';
import {
  PROFILE_ACCENT_STYLES,
  type ProfileAvatarAccent,
} from '../../modules/profile/types';
import { Modal } from './Modal';

function extractInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'meu perfil') return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

// oxlint-disable-next-line react/only-export-components
export function useProfilePhoto(profileId?: string | null) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    function onPhotoEvent(event: Event) {
      const detail = (event as CustomEvent<{ profileId?: string }>).detail;
      if (!detail?.profileId || detail.profileId === profileId) {
        setVersion((v) => v + 1);
      }
    }
    window.addEventListener(PROFILE_PHOTO_UPDATED_EVENT, onPhotoEvent);
    return () =>
      window.removeEventListener(PROFILE_PHOTO_UPDATED_EVENT, onPhotoEvent);
  }, [profileId]);

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;

    async function load() {
      if (!profileId) {
        if (active) {
          setPhotoUrl(null);
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      try {
        const blob = await profilePhotoService.getPhotoBlob(profileId);
        if (!active) return;
        if (blob) {
          createdObjectUrl = URL.createObjectURL(blob);
          setPhotoUrl(createdObjectUrl);
        } else {
          setPhotoUrl(null);
        }
      } catch {
        if (active) setPhotoUrl(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    void Promise.resolve().then(() => load());

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [profileId, version]);

  return { photoUrl, loading };
}

interface PatientAvatarProps {
  profileId: string;
  name?: string | null;
  accent?: ProfileAvatarAccent;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  editable?: boolean;
  className?: string;
}

const SIZE_MAP: Record<
  NonNullable<PatientAvatarProps['size']>,
  { box: string; text: string; icon: string; badge: string }
> = {
  sm: {
    box: 'h-10 w-10',
    text: 'text-xs',
    icon: 'h-5 w-5',
    badge: 'h-6 w-6',
  },
  md: {
    box: 'h-14 w-14',
    text: 'text-base',
    icon: 'h-7 w-7',
    badge: 'h-7 w-7',
  },
  lg: {
    box: 'h-20 w-20',
    text: 'text-xl',
    icon: 'h-9 w-9',
    badge: 'h-8 w-8',
  },
  hero: {
    box: 'h-28 w-28 sm:h-32 sm:w-32',
    text: 'text-3xl sm:text-4xl',
    icon: 'h-12 w-12',
    badge: 'h-9 w-9',
  },
};

export function PatientAvatar({
  profileId,
  name,
  accent = 'sage',
  size = 'hero',
  editable = false,
  className = '',
}: PatientAvatarProps) {
  const { photoUrl } = useProfilePhoto(profileId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initials = extractInitials(name);
  const dimensions = SIZE_MAP[size];
  const accentStyle = PROFILE_ACCENT_STYLES[accent].badge;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      await profilePhotoService.savePhoto(profileId, file);
      setModalOpen(false);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a foto selecionada.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemovePhoto() {
    setBusy(true);
    setErrorMsg(null);
    try {
      await profilePhotoService.removePhoto(profileId);
      setModalOpen(false);
    } catch {
      setErrorMsg('Não foi possível remover a foto neste momento.');
    } finally {
      setBusy(false);
    }
  }

  const avatarFrame = (
    <div
      className={`relative inline-flex items-center justify-center rounded-full p-1 ms-glass-strong ${className}`.trim()}
    >
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-full ${dimensions.box} ${
          photoUrl ? 'bg-surface-container' : accentStyle
        }`}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={`Foto de perfil de ${name || 'paciente'}`}
            className="h-full w-full object-cover"
          />
        ) : initials ? (
          <span className={`font-display font-semibold ${dimensions.text}`}>
            {initials}
          </span>
        ) : (
          <UserRound className={dimensions.icon} aria-hidden="true" />
        )}
      </div>

      {editable && (
        <span
          aria-hidden="true"
          className={`absolute -right-0.5 -bottom-0.5 flex ${dimensions.badge} items-center justify-center rounded-full border-2 border-surface-container-lowest bg-primary text-primary-foreground shadow-soft`}
        >
          <Camera className="h-4 w-4" />
        </span>
      )}
    </div>
  );

  if (!editable) {
    return avatarFrame;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMsg(null);
          setModalOpen(true);
        }}
        aria-label={
          photoUrl
            ? 'Alterar ou remover foto de perfil'
            : 'Adicionar foto de perfil'
        }
        className="group relative inline-flex rounded-full transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        {avatarFrame}
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        preventClose={busy}
        panelClassName="max-w-sm"
        ariaLabel="Gerenciar foto do paciente"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg text-on-surface">
                Foto do paciente
              </h2>
              <p className="text-xs text-on-surface-variant">
                Armazenada apenas localmente neste dispositivo e isolada para{' '}
                <strong>{name || 'este perfil'}</strong>.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => setModalOpen(false)}
              aria-label="Fechar janela de foto"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex justify-center py-2">
            <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-outline-variant/40 bg-surface-container shadow-soft">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={`Prévia da foto de ${name || 'paciente'}`}
                  className="h-full w-full object-cover"
                />
              ) : initials ? (
                <span className="font-display text-3xl text-primary">
                  {initials}
                </span>
              ) : (
                <UserRound
                  className="h-12 w-12 text-primary"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl bg-tint-coral p-3 text-xs font-semibold text-coral"
            >
              {errorMsg}
            </p>
          )}

          <div className="space-y-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                suppressAutoLockTemporarily(120_000);
                fileInputRef.current?.click();
              }}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {busy
                  ? 'Salvando foto...'
                  : photoUrl
                    ? 'Substituir foto'
                    : 'Importar foto da galeria'}
              </span>
            </button>

            {photoUrl && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRemovePhoto()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-tint-coral px-4 py-2 text-xs font-semibold text-coral hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Remover foto atual</span>
              </button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
