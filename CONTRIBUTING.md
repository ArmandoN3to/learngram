# Como contribuir

Que bom que você quer ajudar! Correções, ideias, traduções e melhorias na documentação são bem-vindas.

Se você está procurando por onde começar, veja as [issues marcadas como `good first issue`](https://github.com/ArmandoN3to/learngram/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Antes de começar

- Para mudanças grandes, abra uma issue antes e conte a ideia. Assim ninguém perde tempo com algo que não vai entrar.
- Falhas de segurança **não** vão em issues: veja o [SECURITY.md](SECURITY.md).
- Ao participar, você concorda com o [Código de Conduta](CODE_OF_CONDUCT.md).

## Preparando o ambiente

Você precisa do [Node.js](https://nodejs.org/) 20.19 ou mais novo.

```bash
git clone https://github.com/ArmandoN3to/learngram.git
cd learngram
npm install
npm run demo
```

O `npm run demo` abre o app em http://localhost:5175 com cursos de exemplo e **sem conta do Telegram**. É o jeito mais rápido de testar mudanças visuais e de navegação. Para testar com uma conta real, use `npm run dev` (http://localhost:5174).

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | App com recarga automática, conectando no Telegram de verdade |
| `npm run demo` | App com dados de exemplo, sem Telegram |
| `npm test` | Roda os testes (Vitest) |
| `npm run test:watch` | Testes em modo observação |
| `npm run typecheck` | Checa os tipos do TypeScript |
| `npm run lint` | ESLint |
| `npm run format` | Formata o código com Prettier |
| `npm run build` | Gera a versão final em `dist/` |

O CI roda `typecheck`, `lint`, `format:check`, `test` e `build` em cada pull request. Rode esses comandos antes de abrir o seu.

## Onde mexer

| Quero mudar... | Arquivo |
| --- | --- |
| Como as aulas, módulos e materiais são montados | `src/lib/outline.ts` (com testes em `outline.test.ts`) |
| Login, leitura de canais e mensagens | `src/lib/telegram.ts` |
| Streaming dos vídeos | `public/sw.js` e `src/lib/stream.ts` |
| Dados salvos (cursos, progresso) | `src/store.ts` |
| Sincronização entre aparelhos | `src/lib/sync.ts` (quando sincronizar) e `src/lib/syncData.ts` (como juntar, com testes em `syncData.test.ts`) |
| Qual aba fala com o Telegram (uma por vez) | `src/lib/tabLockState.ts` (a decisão, com testes em `tabLockState.test.ts`) e `src/lib/tabLock.ts` (Web Locks e BroadcastChannel) |
| Telas | `src/pages/` e `src/components/` |
| Dados do modo demonstração | `scripts/demo/telegram.ts` |

Mudou a lógica de `outline.ts`? Acrescente um caso em `outline.test.ts` com o exemplo de canal que motivou a mudança.

## Padrões

- **Idioma:** a interface, os comentários e as mensagens de commit são em português.
- **Estilo:** o Prettier decide a formatação. Rode `npm run format` antes do commit.
- **Commits:** uma frase no imperativo dizendo o que a mudança faz, por exemplo `Corrige a ordem das aulas com número no nome do arquivo`. Se precisar, explique o motivo no corpo.
- **Pull requests:** um assunto por PR. Descreva o que mudou e como você testou. Em mudanças visuais, mande um print do antes e do depois (feito no modo demonstração).
- **Dados pessoais:** nunca inclua `api_id`, `api_hash`, sessão, telefone ou conversas reais em código, testes, prints ou logs.
- **Segurança:** não use `dangerouslySetInnerHTML` com texto vindo do Telegram e não afrouxe a Content-Security-Policy sem explicar o motivo no PR.

## Licença

Ao contribuir, você concorda que a sua contribuição é publicada sob a [licença MIT](LICENSE) do projeto.
