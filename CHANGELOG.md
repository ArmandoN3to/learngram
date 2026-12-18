# Changelog

As mudanças de cada versão ficam aqui. O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [SemVer](https://semver.org/lang/pt-BR/).

## [0.1.0] - ainda não lançada

Primeira versão pública.

### O app

- Biblioteca de cursos a partir dos canais e grupos do Telegram da própria conta.
- Aulas em ordem de postagem ou pelos números do título ("Aula 2" antes de "Aula 10").
- Módulos detectados automaticamente e materiais ligados à aula postada antes deles.
- Progresso salvo: aulas concluídas, posição exata do vídeo e última aula vista.
- Sincronização opcional entre aparelhos pelas Mensagens Salvas da própria conta do Telegram, sem servidor. Num aparelho novo, ela liga sozinha ao entrar com a mesma conta.
- Só uma aba por vez se conecta ao Telegram. Com o Learngram aberto em outra aba, esta mostra o aviso "O Learngram está aberto em outra aba" e não conecta, não sincroniza nem toca vídeo; **Usar aqui** passa a conexão para ela, e se a outra aba fechar, esta assume sozinha. Isso evita que o Telegram encerre a sessão (`AUTH_KEY_DUPLICATED`) por ver a mesma sessão conectada duas vezes.
- Vídeos e arquivos abertos numa aba nova carregam inteiros: o service worker pede cada pedaço às abas do Learngram e fica com a resposta da que está conectada.
- Player com streaming direto do Telegram por service worker, velocidade de 0,75x a 2x, próxima aula automática e atalhos `Shift+N`, `Shift+P` e `Shift+C`.
- Busca e filtros na lista de aulas.
- Respeito a canais com "restringir salvamento de conteúdo".
- Modo claro e escuro.
- A lista de aulas centraliza a aula atual sem rolar a página inteira.
- Modo demonstração (`npm run demo`), sem conta do Telegram.
- Configuração inicial com o nome do usuário e o atalho na área de trabalho do Windows.

### Segurança

- Content-Security-Policy na versão gerada, para proteger a sessão do Telegram contra XSS.
- O servidor local do atalho não serve arquivos fora de `dist/`.

### O projeto

- Testes da organização das aulas (`src/lib/outline.ts`) com Vitest.
- Testes de qual aba fala com o Telegram (`src/lib/tabLockState.ts` e o caminho sem Web Locks de `src/lib/tabLock.ts`).
- CI no GitHub Actions: typecheck, lint, formatação, testes e build em cada PR.
- ESLint e Prettier.
- `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` e modelos de issue e de PR.
- README em inglês (`README.en.md`) e GIF de demonstração no topo dos READMEs.

[0.1.0]: https://github.com/ArmandoN3to/learngram/releases/tag/v0.1.0
