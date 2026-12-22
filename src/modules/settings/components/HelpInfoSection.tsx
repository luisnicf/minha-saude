import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

interface Props {
  open: boolean;
  onToggle: () => void;
}

interface HelpTopic {
  id: string;
  title: string;
  body: string;
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'what-is',
    title: 'O que é o Minha Saúde',
    body: 'O Minha Saúde é um aplicativo pessoal para organizar prontuário, vacinas, plano de saúde, medicamentos, exames, consultas e evolução de bem-estar em um só lugar, com suporte a múltiplos perfis (titular e dependentes).',
  },
  {
    id: 'offline-storage',
    title: 'Armazenamento local e modo offline',
    body: 'Na versão atual, o Minha Saúde funciona 100% offline. Todos os registros e anexos ficam salvos exclusivamente no banco SQLite local deste dispositivo (e no armazenamento interno do navegador na versão Web). Não há envio de dados clínicos para servidores externos nem sincronização automática em nuvem.',
  },
  {
    id: 'security-password',
    title: 'Proteção por senha e biometria',
    body: 'O acesso ao aplicativo é protegido por uma senha de 6 dígitos validada localmente por derivação PBKDF2 com bloqueio progressivo após tentativas incorretas. Em dispositivos compatíveis, você também pode ativar o desbloqueio biométrico. A opção "Lembrar de mim" memoriza apenas o perfil selecionado — sem desativar a senha nem a biometria.',
  },
  {
    id: 'backups',
    title: 'Como funcionam os backups',
    body: 'Você pode exportar um arquivo de backup local na seção "Backup e dados" destas Configurações. Ao informar uma senha de proteção na exportação, o arquivo de backup é criptografado com AES-GCM 256-bit. Guarde o arquivo em local seguro, pois sem sincronização em nuvem ele é a forma de restaurar seus dados em caso de troca de aparelho ou esquecimento da senha.',
  },
  {
    id: 'modules-guide',
    title: 'Como usar os principais módulos',
    body: 'Use a aba Início para ver informações rápidas e próximos compromissos; Prontuário para identificação, alergias, diagnósticos, carteira de vacinação, plano de saúde e exportação em PDF; o botão central (+) para registros rápidos; Evolução para acompanhar tendências; e Perfil para gerenciar perfis e ativar módulos especializados (Saúde da Mulher, do Homem, da Criança e do Idoso).',
  },
];

export function HelpInfoSection({ open, onToggle }: Props) {
  const [expandedTopic, setExpandedTopic] = useState<string | null>('what-is');

  return (
    <section
      aria-label="Ajuda e informações"
      className="ms-glass-card overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint-slate text-tertiary">
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-on-surface">
              Ajuda e informações
            </h2>
            <p className="truncate text-xs text-on-surface-variant">
              Funcionamento offline, privacidade, senha, backups e guia rápido
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="space-y-2 border-t border-outline-variant/30 p-4">
          {HELP_TOPICS.map((topic) => {
            const isOpen = expandedTopic === topic.id;
            return (
              <div
                key={topic.id}
                className="overflow-hidden rounded-xl bg-surface-container/75"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedTopic((prev) =>
                      prev === topic.id ? null : topic.id
                    )
                  }
                  aria-expanded={isOpen}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                >
                  <span className="text-xs font-semibold text-on-surface">
                    {topic.title}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-on-surface-variant transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="border-t border-outline-variant/25 px-3.5 py-2.5 text-xs leading-relaxed text-on-surface-variant">
                    {topic.body}
                  </p>
                )}
              </div>
            );
          })}

          <p className="pt-1 text-[11px] leading-relaxed text-on-surface-variant">
            Versão local offline-first • Todos os dados permanecem armazenados
            exclusivamente neste dispositivo.
          </p>
        </div>
      )}
    </section>
  );
}
