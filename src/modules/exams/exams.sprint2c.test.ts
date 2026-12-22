import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyAttachmentPreviewKind,
  MAX_ATTACHMENT_SIZE_BYTES,
  validateAttachmentFile,
} from '../../core/storage/attachmentValidation';
import { getNewExamDefaults } from './types';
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

const mockFiles = vi.hoisted(() => new Map<string, File>());

vi.mock('../../core/storage/attachmentStorage', () => ({
  attachmentStorage: {
    saveFile: vi.fn(async (storageKey: string, file: File) => {
      mockFiles.set(storageKey, file);
    }),
    getFileBlob: vi.fn(async (storageKey: string) => {
      const file = mockFiles.get(storageKey);
      return file ? new Blob([await file.arrayBuffer()], { type: file.type }) : null;
    }),
    deleteFile: vi.fn(async (storageKey: string) => {
      mockFiles.delete(storageKey);
    }),
  },
  formatFileSize: (b: number) => `${b} B`,
}));

import { db } from '../../core/database/connection';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import {
  getPendingAttachmentDeletions,
} from '../../core/storage/attachmentCleanupQueue';
import { appointmentsRepository } from '../appointments/repository';
import { profilesRepository } from '../profile/repository';
import { examsRepository } from './repository';

beforeEach(async () => {
  mockFiles.clear();
  vi.mocked(attachmentStorage.saveFile)
    .mockReset()
    .mockImplementation(async (storageKey, file) => {
      mockFiles.set(storageKey, file);
    });
  vi.mocked(attachmentStorage.getFileBlob)
    .mockReset()
    .mockImplementation(async (storageKey) => {
      const file = mockFiles.get(storageKey);
      return file
        ? new Blob([await file.arrayBuffer()], { type: file.type })
        : null;
    });
  vi.mocked(attachmentStorage.deleteFile)
    .mockReset()
    .mockImplementation(async (storageKey) => {
      mockFiles.delete(storageKey);
    });
  await db.initialize();
});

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
  it('inicia exames novos como solicitados e sem datas de realização ou solicitação', () => {
    expect(getNewExamDefaults()).toEqual({
      status: 'solicitado',
      requested_at: '',
      performed_at: '',
    });
  });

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
    await expect(
      examsRepository.update(
        created.id,
        { name: 'Tentativa Indevida', status: 'realizado' },
        [],
        profileB.id
      )
    ).rejects.toThrow('Exame não encontrado neste perfil.');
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

  it('update retorna erro explícito para exame inexistente sem alterar dados', async () => {
    const profile = await profilesRepository.createProfile({
      name: 'Perfil sem exame',
    });

    await expect(
      examsRepository.update(
        'exame-inexistente',
        { name: 'Não deve ser inserido', status: 'realizado' },
        [],
        profile.id
      )
    ).rejects.toThrow('Exame não encontrado neste perfil.');
  });

  it('rejeita vínculos de exame com entidades pertencentes a outro perfil', async () => {
    const profileA = await profilesRepository.createProfile({
      name: 'Perfil A para vínculos',
    });
    const profileB = await profilesRepository.createProfile({
      name: 'Perfil B para vínculos',
    });
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Médico A',
      profile_id: profileA.id,
    });
    const location = await appointmentsRepository.createLocation({
      name: 'Local A',
      type: 'clinica',
      profile_id: profileA.id,
    });
    const appointment = await appointmentsRepository.createAppointment({
      title: 'Consulta A',
      date_time: '2026-12-22T10:00:00.000Z',
      profile_id: profileA.id,
    });

    await expect(
      examsRepository.create({
        name: 'Exame B',
        status: 'solicitado',
        doctor_id: doctor.id,
        profile_id: profileB.id,
      })
    ).rejects.toThrow('O registro relacionado não foi encontrado');
    await expect(
      examsRepository.create({
        name: 'Exame B',
        status: 'solicitado',
        location_id: location.id,
        profile_id: profileB.id,
      })
    ).rejects.toThrow('O registro relacionado não foi encontrado');
    await expect(
      examsRepository.create({
        name: 'Exame B',
        status: 'solicitado',
        appointment_id: appointment.id,
        profile_id: profileB.id,
      })
    ).rejects.toThrow('O registro relacionado não foi encontrado');
    const exam = await examsRepository.create({
      name: 'Exame B editável',
      status: 'solicitado',
      profile_id: profileB.id,
    });
    await expect(
      examsRepository.update(
        exam.id,
        {
          name: 'Exame B editado',
          status: 'solicitado',
          doctor_id: doctor.id,
        },
        [],
        profileB.id
      )
    ).rejects.toThrow('O registro relacionado não foi encontrado');
  });

  it('preserva nomes de profissionais e locais excluídos no histórico de exames', async () => {
    const profile = await profilesRepository.createProfile({
      name: 'Perfil para relações históricas',
    });
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Médica histórica',
      profile_id: profile.id,
    });
    const location = await appointmentsRepository.createLocation({
      name: 'Clínica histórica',
      type: 'clinica',
      profile_id: profile.id,
    });
    const exam = await examsRepository.create({
      name: 'Exame histórico',
      status: 'solicitado',
      doctor_id: doctor.id,
      location_id: location.id,
      profile_id: profile.id,
    });

    await appointmentsRepository.deleteDoctor(doctor.id, profile.id);
    await appointmentsRepository.deleteLocation(location.id, profile.id);
    await examsRepository.update(
      exam.id,
      {
        name: 'Exame histórico atualizado',
        status: 'solicitado',
        doctor_id: doctor.id,
        location_id: location.id,
      },
      [],
      profile.id
    );

    expect(await appointmentsRepository.listDoctors(profile.id)).toHaveLength(0);
    expect(await appointmentsRepository.listLocations(profile.id)).toHaveLength(0);
    expect(await examsRepository.getById(exam.id, profile.id)).toMatchObject({
      doctor_id: doctor.id,
      doctor_name: 'Médica histórica',
      location_id: location.id,
      location_name: 'Clínica histórica',
    });
  });

  it('criação com falha no segundo arquivo não deixa exame ou blob parcial', async () => {
    const profile = await profilesRepository.createProfile({
      name: 'Perfil para anexos parciais',
    });
    vi.mocked(attachmentStorage.saveFile)
      .mockImplementationOnce(async (storageKey, file) => {
        mockFiles.set(storageKey, file);
      })
      .mockRejectedValueOnce(new Error('Falha simulada ao salvar arquivo'));

    await expect(
      examsRepository.create(
        { name: 'Exame parcial', status: 'solicitado', profile_id: profile.id },
        [
          new File(['um'], 'um.pdf', { type: 'application/pdf' }),
          new File(['dois'], 'dois.pdf', { type: 'application/pdf' }),
        ]
      )
    ).rejects.toThrow('Falha simulada ao salvar arquivo');

    expect(await examsRepository.listExams(profile.id)).toHaveLength(0);
    expect(mockFiles.size).toBe(0);
  });

  it('update transacional preserva o exame e limpa novos arquivos se o banco falhar', async () => {
    const profile = await profilesRepository.createProfile({
      name: 'Perfil para update transacional',
    });
    const exam = await examsRepository.create({
      name: 'Nome original',
      status: 'solicitado',
      profile_id: profile.id,
    });
    const transactionSpy = vi
      .spyOn(db, 'transaction')
      .mockRejectedValueOnce(new Error('Falha simulada na transação'));

    try {
      await expect(
        examsRepository.update(
          exam.id,
          { name: 'Nome novo', status: 'realizado' },
          [new File(['novo'], 'novo.pdf', { type: 'application/pdf' })],
          profile.id
        )
      ).rejects.toThrow('Falha simulada na transação');
    } finally {
      transactionSpy.mockRestore();
    }

    expect((await examsRepository.getById(exam.id, profile.id))?.name).toBe(
      'Nome original'
    );
    expect(mockFiles.size).toBe(0);
  });

  it('falha na exclusão do banco preserva anexos físicos', async () => {
    const profile = await profilesRepository.createProfile({
      name: 'Perfil para delete transacional',
    });
    const exam = await examsRepository.create(
      { name: 'Exame com anexo', status: 'solicitado', profile_id: profile.id },
      [new File(['anexo'], 'exame.pdf', { type: 'application/pdf' })]
    );
    const attachment = (await examsRepository.getById(exam.id, profile.id))!
      .attachments[0];
    const transactionSpy = vi
      .spyOn(db, 'transaction')
      .mockRejectedValueOnce(new Error('Falha simulada na transação'));

    try {
      await expect(examsRepository.delete(exam.id, profile.id)).rejects.toThrow(
        'Falha simulada na transação'
      );
    } finally {
      transactionSpy.mockRestore();
    }

    expect(mockFiles.has(attachment.file_path)).toBe(true);
    expect(await examsRepository.getById(exam.id, profile.id)).not.toBeNull();
  });

  it('falha ao apagar blob é registrada para limpeza recuperável', async () => {
    const profile = await profilesRepository.createProfile({
      name: 'Perfil para cleanup recuperável',
    });
    const exam = await examsRepository.create(
      { name: 'Exame com cleanup pendente', status: 'solicitado', profile_id: profile.id },
      [new File(['anexo'], 'exame.pdf', { type: 'application/pdf' })]
    );
    const attachment = (await examsRepository.getById(exam.id, profile.id))!
      .attachments[0];
    vi.mocked(attachmentStorage.deleteFile).mockRejectedValueOnce(
      new Error('Falha simulada ao apagar arquivo')
    );

    await examsRepository.removeAttachment(attachment, profile.id);

    expect(
      await db.query(
        'SELECT id FROM attachments WHERE id = ? AND deleted_at IS NULL;',
        [attachment.id]
      )
    ).toHaveLength(0);
    expect(await getPendingAttachmentDeletions()).toContain(
      attachment.file_path
    );
    expect(mockFiles.has(attachment.file_path)).toBe(true);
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
