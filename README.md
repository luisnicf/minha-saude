# Minha Saúde

Aplicativo pessoal **offline-first** e **multi-perfil** para organização de rotina de saúde, desenvolvido em React, TypeScript, Vite, Tailwind CSS e Capacitor (Android + Web).

## Principais Funcionalidades

- **Múltiplos perfis locais:** criação, edição, exclusão e troca de perfis com cores de identificação e módulos opcionais (*Saúde Infantil*, *Saúde do Idoso*, *Saúde Feminina e Masculina*).
- **Medicamentos:** rotina programada, suporte dedicado a medicamentos **Se necessário (SOS)** com registro de doses avulsas, pausa/reativação, controle de data de término e notificações locais no Android.
- **Agenda e Consultas:** consultas, retornos vinculados, preparo, lembretes locais automáticos e cadastro completo de **Profissionais e Locais**.
- **Exames e Anexos:** organização por categoria e etapa com armazenamento local de PDFs e imagens (até 15 MB) e abertura/compartilhamento nativo no Android.
- **Saúde Física:** registro, edição, exclusão confirmada e histórico de peso, medidas corporais (cintura, quadril, tórax/busto, braço), pressão arterial e frequência cardíaca com validações fisiológicas.
- **Humor, Sono e Diário:** registros diários detalhados, médias de 7/30 dias e cruzamento observacional Sono × Humor.
- **Evolução e Linha do Tempo:** gráficos de tendência (Humor, Sono, Peso, Pressão Arterial) e taxa de adesão a medicamentos em 7, 30 ou 90 dias, além de feed cronológico unificado.
- **Segurança e Privacidade:** armazenamento 100% local (SQLite nativo no Android / `sql.js` + IndexedDB na Web), bloqueio por PIN de 6 dígitos com **PBKDF2-SHA256**, bloqueio progressivo contra tentativas incorretas, biometria nativa Android (`@capgo/capacitor-native-biometric`) e **backup JSON criptografado com senha (AES-GCM 256-bit)**.
- **Resumo para Consulta em PDF:** geração offline de relatório clínico em PDF por perfil (`jsPDF`), pronto para impressão ou compartilhamento nativo.
- **Experiência Web/PWA e Tema:** interface responsiva com barra flutuante inferior central (ilha de vidro), cabeçalho minimalista com símbolo `HeartPulse` + **Minha Saúde**, ícones PWA/favicon oficiais, roteamento compatível com GitHub Pages e **tema claro como padrão inicial** (com alternância manual persistente para modo escuro em `localStorage`).

## Atualizações e caches da Web

O Service Worker mantém caches versionados do shell e dos assets. Caches antigos
não são removidos automaticamente: abas ainda abertas podem precisar de chunks
da versão anterior. Somente o cache incompleto de uma instalação que falhou é
removido. Essa política pode aumentar o uso de armazenamento; a limpeza manual
dos dados do site também remove o armazenamento local do aplicativo.

Atualizações solicitadas aguardam a conclusão das gravações, transações e
operações de anexos sinalizadas como críticas. Depois que a operação termina, o
usuário precisa confirmar novamente a ativação ou recarga.

## Scripts

```bash
npm run dev           # Servidor de desenvolvimento local
npm run lint          # Verificação Oxlint
npm run test          # Testes unitários (Vitest)
npm run build         # Build padrão (base "/") — usado pelo Capacitor Android
npm run build:pages   # Build para GitHub Pages (base "/minha-saude/" + 404.html)
npm run build:android # Build padrão + npx cap sync android
```

## Compilar APK Android

Com JDK 21 e Android SDK instalados:

```bash
npm run build:android
cd android
./gradlew assembleDebug
```

O APK de debug é gerado em `android/app/build/outputs/apk/debug/app-debug.apk` (também gerado automaticamente via GitHub Actions em `.github/workflows/build-android.yml`).
