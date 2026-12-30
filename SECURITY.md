# Segurança

## Como relatar uma falha

**Não abra uma issue pública para falhas de segurança.** Use o relato privado do GitHub:

👉 [Relatar uma vulnerabilidade](https://github.com/ArmandoN3to/learngram/security/advisories/new)

Conte o que você encontrou, como reproduzir e qual o impacto. A resposta vem em até 7 dias. Depois da correção, o relato vira público com o seu crédito, se você quiser.

## Versões cobertas

Só a versão mais recente (a branch `main` e a última release) recebe correções.

## Por que segurança importa aqui

O Learngram não tem servidor: o navegador fala direto com o Telegram. Isso é bom para a privacidade, mas tem uma consequência importante:

> **A sessão do Telegram fica no `localStorage` do navegador.** Quem conseguir rodar JavaScript na página do Learngram consegue ler essa sessão e agir como você no Telegram: ler suas conversas, mandar mensagens, sair de grupos.

Por isso, uma falha de XSS (código de fora rodando na página) é o problema mais grave que o projeto pode ter. As defesas atuais:

- **Content-Security-Policy** na versão gerada (`vite.config.ts`): só scripts do próprio site rodam, e a página só abre conexões com os servidores do Telegram (`*.web.telegram.org`).
- **Nada de HTML vindo do Telegram.** Legendas e nomes de arquivo viram texto pelo React, nunca por `dangerouslySetInnerHTML`. Links nas legendas só viram links se começarem com `http://` ou `https://`.
- **Sincronização sem credenciais.** O arquivo que a sincronização grava nas Mensagens Salvas da própria pessoa (`src/lib/syncData.ts`) leva só cursos e progresso, nunca a chave, a sessão ou dados da conta. Ao ler o arquivo, o app descarta o que estiver fora do formato.
- **Servidor local fechado.** O servidor do atalho do Windows (`launcher/servidor.mjs`) só escuta em `localhost`, não serve arquivos fora de `dist/` e só aceita o pedido de criar o atalho vindo da própria página do Learngram.

Ao contribuir, mantenha essas regras. Um PR que precise afrouxar a CSP ou renderizar HTML de mensagens tem que explicar o motivo.

## O que você pode fazer para se proteger

- Use o Learngram só no seu computador e no seu navegador.
- Não instale extensões de navegador em que você não confia: elas conseguem ler o `localStorage`.
- Nunca compartilhe o `api_id`, o `api_hash` nem a sessão, nem em prints de issues.
- Se achar que a sessão vazou, encerre-a no app do Telegram em **Configurações → Dispositivos**.
