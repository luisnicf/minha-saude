# Procedimento Seguro de Recuperação de Acesso — Minha Saúde

Este documento descreve o modelo de proteção de acesso do **Minha Saúde** e os procedimentos seguros disponíveis caso o usuário esqueça seu PIN de 6 dígitos.

---

## 1. Princípios de Segurança

1. **Funcionamento 100% offline:** o aplicativo não utiliza servidores externos, contas em nuvem nem recuperação por e-mail/SMS.
2. **PIN de 6 dígitos obrigatório:** o acesso ao prontuário exige um PIN de 6 dígitos armazenado com derivação criptográfica **PBKDF2-SHA256 (100.000 iterações)** e *salt* aleatório de 16 bytes, protegido por bloqueio progressivo persistido em SQLite e temporizador monotônico em memória.
3. **Biometria opcional com fallback obrigatório:** a biometria nativa (Android) é oferecida apenas após a configuração do PIN e nunca substitui o PIN como alternativa de acesso.
4. **Proibição de bypass:** não existe mecanismo para redefinir o PIN mantendo acesso aos dados bloqueados no dispositivo, nem qualquer fluxo capaz de contornar a senha de criptografia de backups **AES-GCM 256-bit**.
5. **Isolamento por perfil:** os dados de cada paciente (titular e dependentes) permanecem segregados por `profile_id` em todas as tabelas e operações de cadastro/identificação.

---

## 2. Como Recuperar o Acesso em Caso de Esquecimento do PIN

Na tela de bloqueio (`AppLockOverlay`), toque em **"Esqueci meu PIN / Recuperar acesso"**. Duas opções seguras são apresentadas:

### Opção A — Restaurar a partir de um backup verificado (Recomendado)

Indicada quando o usuário possui um arquivo `.json` exportado anteriormente pelo Minha Saúde.

1. Selecione o arquivo de backup.
2. **Se o backup for criptografado (AES-GCM 256-bit):** o aplicativo exige obrigatoriamente a senha de criptografia definida na exportação. Sem a senha correta, a autenticação AES-GCM falha e o processo é interrompido sem alterar o banco local.
3. Após validar a estrutura e integridade do backup (compatível com versões v1, v2, v3 e v4), o aplicativo exibe o resumo dos registros e pede confirmação explícita.
4. O usuário define e confirma um **novo PIN obrigatório de 6 dígitos**.
5. O serviço `backupService.recoverAccessWithBackup(plainBackupJson, newPin)` executa de forma atômica:
   - Substituição integral de todas as tabelas locais bloqueadas pelos dados do backup validado (nenhum dado antigo bloqueado permanece acessível);
   - Gravação do novo hash PBKDF2-SHA256 com novo *salt* aleatório;
   - Limpeza de anexos obsoletos, cache temporário de exportação e contador de tentativas incorretas;
   - Reagendamento das notificações locais.

### Opção B — Apagar dados locais e recomeçar do zero

Indicada quando o usuário não possui nenhum backup salvo.

1. O aplicativo exibe alerta de irreversibilidade e exige confirmação digitando explicitamente **`APAGAR`**.
2. É executado `backupService.clearAllData()`, removendo permanentemente todos os perfis, fichas clínicas, medicamentos, consultas, exames, anexos, notificações agendadas e o PIN esquecido.
3. O dispositivo retorna à **Tela de Boas-Vindas** para criação de um novo prontuário individualizado e definição de um novo PIN de 6 dígitos.

---

## 3. Recomendações ao Usuário

- Exporte regularmente **backups criptografados com senha** em **Configurações → Backup e Dados** e guarde o arquivo em local seguro fora do dispositivo.
- Guarde a senha do backup separadamente do PIN do aplicativo: ela é indispensável para restaurar backups criptografados em caso de perda do aparelho ou esquecimento do PIN.
- Nota técnica sobre armazenamento em repouso: o PIN/Biometria protege o acesso pela interface do aplicativo e o backup AES-GCM protege as cópias exportadas; a criptografia nativa do banco em repouso via SQLCipher segue planejada para uma fase dedicada futura.
