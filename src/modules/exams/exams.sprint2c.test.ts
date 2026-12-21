import { describe, expect, it, vi } from 'vitest';
import {
  classifyAttachmentPreviewKind,
  MAX_ATTACHMENT_SIZE_BYTES,
  validateAttachmentFile,
} from '../../core/storage/attachmentValidation';
import {
  normalizeRouterBase,
  shouldUseHashRouter,
} from '../../core/pwa/routerConfig';

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: 'node_modules/sql.js/dist/sql-wasm.wasm',
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}));

vi.mock('../../core/storage/attachmentStorage', () => ({
  attachmentStorage: {
    saveFile: vi.fn(async () => undefined),
    getFileBlob: vi.fn(async () => null),
    deleteFile: vi.fn(async () => undefined),
  },
  formatFileSize: (b: number) => `${b} B`,
}));

import { db } from '../../core/database/connection';
import { profilesRepository } from '../profile/repository';
import { examsRepository } from './repository';

describe('Validação de anexos e preview — Sprint 2C', () => {
  it('aceita PDF e imagens suportadas dentro do limite de 15 MB', () => {
    expect(
      validateAttachmentFile({
        name: 'hemograma.pdf',
        type: 'application/pdf',
        size: 1024,
      })
    ).toEqual({ valid: true, kind: 'pdf' });

    expect(
      validateAttachmentFile({
        name: 'laudo.png',
        type: 'image/png',
        size: 2048,
      })
    ).toEqual({ valid: true, kind: 'image' });

    expect(
      validateAttachmentFile({
        name: 'foto.jpg',
        type: 'image/jpeg',
        size: 4096,
      })
    ).toEqual({ valid: true, kind: 'image' });
  });

  it('rejeita .txt, .svg, arquivos vazios e arquivos maiores que 15 MB', () => {
    expect(
      validateAttachmentFile({
        name: 'nota.txt',
        type: 'text/plain',
        size: 100,
      }).valid
    ).toBe(false);

    expect(
      validateAttachmentFile({
        name: 'vetor.svg',
        type: 'image/svg+xml',
        size: 500,
      }).valid
    ).toBe(false);

    expect(
      validateAttachmentFile({
        name: 'vazio.pdf',
        type: 'application/pdf',
        size: 0,
      }).valid
    ).toBe(false);

    expect(
      validateAttachmentFile({
        name: 'grande.pdf',
        type: 'application/pdf',
        size: MAX_ATTACHMENT_SIZE_BYTES + 1,
      }).valid
    ).toBe(false);
  });

  it('classifica corretamente o tipo de preview (pdf, image, unsupported)', () => {
    expect(classifyAttachmentPreviewKind('application/pdf', 'exame.pdf')).toBe(
      'pdf'
    );
    expect(classifyAttachmentPreviewKind('image/webp', 'exame.webp')).toBe(
      'image'
    );
    expect(classifyAttachmentPreviewKind('text/plain', 'nota.txt')).toBe(
      'unsupported'
    );
  });
});

describe('Isolamento por perfil em exames — Sprint 2C', () => {
  it('impede getById, update e delete de exames de outro perfil', async () => {
    await db.initialize();
    const profileA = await profilesRepository.createProfile({
      name: 'Perfil A Exame',
      relationship_label: 'Titular',
    });
    const profileB = await profilesRepository.createProfile({
      name: 'Perfil B Exame',
      relationship_label: 'Dependente',
    });

    const created = await examsRepository.create({
      name: 'Exame Privado A',
      status: 'resultado_disponivel',
      profile_id: profileA.id,
    });

    // Perfil A acessa normalmente
    const fetchedByA = await examsRepository.getById(created.id, profileA.id);
    expect(fetchedByA?.name).toBe('Exame Privado A');

    // Perfil B NÃO pode acessar exame do Perfil A
    const fetchedByB = await examsRepository.getById(created.id, profileB.id);
    expect(fetchedByB).toBeNull();

    // Tentativa de update pelo Perfil B não altera registro do Perfil A
    await examsRepository.update(
      created.id,
      { name: 'Tentativa Indevida', status: 'realizado' },
      [],
      profileB.id
    );
    const stillOriginal = await examsRepository.getById(
      created.id,
      profileA.id
    );
    expect(stillOriginal?.name).toBe('Exame Privado A');

    // Tentativa de delete pelo Perfil B não remove exame do Perfil A
    await examsRepository.delete(created.id, profileB.id);
    expect(
      await examsRepository.getById(created.id, profileA.id)
    ).not.toBeNull();

    // Delete pelo Perfil A funciona
    await examsRepository.delete(created.id, profileA.id);
    expect(await examsRepository.getById(created.id, profileA.id)).toBeNull();
  });
});

describe('Roteamento GitHub Pages vs APK/Web padrão — Sprint 2C', () => {
  it('usa HashRouter somente no modo github-pages e BrowserRouter nos demais', () => {
    expect(shouldUseHashRouter('github-pages')).toBe(true);
    expect(shouldUseHashRouter('production')).toBe(false);
    expect(shouldUseHashRouter('development')).toBe(false);
    expect(normalizeRouterBase('/minha-saude/')).toBe('/minha-saude');
    expect(normalizeRouterBase('/')).toBeUndefined();
  });
});
