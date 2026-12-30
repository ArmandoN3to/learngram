<div align="center">

<img src="public/logo.svg" alt="Logo do Learngram" width="112" />

# Learngram

**Os cursos dos seus canais do Telegram, organizados como uma plataforma de estudos de verdade.**

Aulas em ordem, módulos, progresso salvo e materiais ao lado de cada aula. Tudo roda no seu navegador, sem servidor e sem baixar nada.

![React 19](https://img.shields.io/badge/React-19-1F3B57?logo=react&logoColor=9FB7C9)
![Mantine 9](https://img.shields.io/badge/Mantine-9-1F3B57?logo=mantine&logoColor=9FB7C9)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-1F3B57?logo=typescript&logoColor=9FB7C9)
![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-1F3B57)
[![CI](https://github.com/ArmandoN3to/learngram/actions/workflows/ci.yml/badge.svg)](https://github.com/ArmandoN3to/learngram/actions/workflows/ci.yml)

**[Usar o Learngram online →](https://learngram-nine.vercel.app)**

**Português** · [English](README.en.md)

</div>

![Learngram em ação: continuar um curso, avançar para a próxima aula, filtrar os materiais e trocar o tema](docs/demo.gif)

<sub>Gravado no modo demonstração (`npm run demo`), com cursos fictícios.</sub>

## Objetivo

Muitos criadores publicam os próprios cursos em canais do Telegram: professores, comunidades, turmas e quem ensina de graça. O conteúdo é bom, mas o Telegram não foi feito para isso:

- as aulas ficam misturadas com avisos e conversas;
- não dá para saber qual aula você já assistiu nem onde parou;
- os materiais (PDFs, códigos, slides) ficam espalhados pelo canal;
- para achar a "Aula 14" é preciso rolar a conversa inteira.

O **Learngram** lê o canal que você escolher e o transforma numa página de curso, como a das plataformas de ensino. À esquerda fica o player. À direita ficam as aulas numeradas e separadas por módulo, com os arquivos de cada uma logo abaixo. O app também:

- marca as aulas que você já concluiu;
- lembra o segundo exato em que você parou;
- passa sozinho para a próxima aula.

## Por que ele foi feito

O projeto nasceu de uma necessidade pessoal: estudar cursos do Telegram sem perder o fio da meada. A primeira versão era um script que baixava os vídeos para uma pasta. Só que baixar tudo ocupa espaço e continua sem resolver a organização. Por isso a ideia virou uma plataforma que toca as aulas direto do Telegram, sem baixar nada, e que qualquer pessoa pode usar com a própria conta.

Algumas decisões guiaram o projeto:

- **Só front-end.** Não existe servidor do Learngram. O navegador conversa direto com o Telegram, então ninguém além de você vê sua conta, seus cursos ou seu progresso.
- **Cada pessoa usa a própria chave.** Você gera uma chave gratuita no site do Telegram (o passo a passo está [mais abaixo](#como-gerar-a-chave-do-telegram-api_id-e-api_hash)) e ela fica só no seu navegador.
- **Fácil de usar.** O próprio app ensina a conectar, e adicionar um curso é só escolher o canal numa lista.

## O que ele faz

- **Biblioteca de cursos**: cada canal vira um cartão com o seu progresso e um botão para continuar de onde parou.
- **Aulas em ordem**: pela ordem de postagem ou pelos números do título, com "Aula 2" antes de "Aula 10".
- **Módulos automáticos**: mensagens curtas como "MÓDULO 2 — ESTRUTURAS DE DADOS" viram títulos de seção.
- **Materiais junto da aula**: um arquivo postado logo depois de uma aula aparece como material dela.
- **Progresso salvo**: aulas concluídas, posição exata do vídeo e última aula vista.
- **Sincronização entre aparelhos (opcional)**: ligue em **Configurações** e os cursos e o progresso vão para um arquivo nas **Mensagens Salvas** da sua conta do Telegram. Em outro computador ou navegador, é só entrar com a mesma conta: o Learngram acha o arquivo, liga a sincronização lá e continua de onde você parou. Continua sem servidor: o arquivo fica só na sua conta e não leva a chave nem a sessão.
- **Uma aba por vez**: com o Learngram aberto em duas abas do mesmo navegador, só uma se conecta ao Telegram. A outra mostra o aviso "O Learngram está aberto em outra aba" com o botão **Usar aqui**, que passa a conexão para ela. Assim o Telegram não encerra a sua sessão por ver duas conexões iguais ao mesmo tempo.
- **Player completo**:
  - toca direto do Telegram, sem esperar o download;
  - velocidade de 0,75x a 2x;
  - passa sozinho para a próxima aula;
  - atalhos `Shift+N` (próxima aula), `Shift+P` (aula anterior) e `Shift+C` (alternar conclusão sem mudar de aula).
- **Busca e filtros**: procure uma aula pelo nome e filtre entre tudo, só aulas ou só arquivos.
- **Respeita conteúdo protegido**: em canais com "restringir salvamento de conteúdo", dá para assistir, mas os botões de baixar não aparecem, como nos apps oficiais.
- **Modo claro e escuro.**

## Prints

| Biblioteca | Adicionar curso |
| --- | --- |
| ![Biblioteca de cursos](docs/prints/biblioteca.png) | ![Escolhendo um canal para adicionar](docs/prints/adicionar.png) |

| Material de uma aula | Modo claro |
| --- | --- |
| ![Página de um arquivo do curso](docs/prints/arquivo.png) | ![Aula no modo claro](docs/prints/aula-claro.png) |

| Página inicial | Passo a passo dentro do app |
| --- | --- |
| ![Página inicial](docs/prints/inicio.png) | ![Tutorial para conectar o Telegram](docs/prints/tutorial.png) |

> Os prints foram feitos no modo demonstração (`npm run demo`), com cursos inventados.

## Como executar

### Online, sem instalar nada

Abra **https://learngram-nine.vercel.app** num navegador atual. A chave, a sessão e o progresso ficam só no seu navegador: o site não tem servidor e não recebe nenhum dado seu. No Chrome e no Edge dá para instalar como aplicativo pelo ícone de instalar na barra de endereço.

Para rodar no seu computador, siga os passos abaixo.

### O que você precisa

- [Node.js](https://nodejs.org/) **20.19 ou mais novo**. A versão LTS mais recente serve.
- Um navegador atual, como Chrome, Edge, Firefox ou Brave.
- Uma conta do Telegram que já participe dos canais dos cursos.

### Passo a passo

```bash
git clone https://github.com/ArmandoN3to/learngram.git
cd learngram
npm install
npm start
```

No Windows dá para pular o terminal: baixe o projeto e dê dois cliques em **`Learngram.cmd`**. Na primeira vez ele instala o que falta sozinho.

O Learngram abre numa janela própria e começa pela **configuração inicial**:

1. você diz o seu nome (ele aparece no menu da conta e dá para trocar em Configurações);
2. no Windows, o app cria o atalho **Learngram** na sua área de trabalho. Das próximas vezes, é só abrir por ele;
3. você conecta o Telegram: o app mostra o mesmo passo a passo descrito em [Como gerar a chave do Telegram](#como-gerar-a-chave-do-telegram-api_id-e-api_hash).

Para mexer no código, use `npm run dev`, que abre em **http://localhost:5174** com recarga automática. Nesse modo o app não cria o atalho.

> Use sempre o mesmo endereço e o mesmo navegador. A chave, a sessão e o progresso ficam guardados no navegador, separados por endereço. Em `localhost:5174` eles continuam lá na próxima vez. Em outro endereço ou em outro navegador, o app começa vazio.

### Ver sem conectar (modo demonstração)

```bash
npm run demo
```

O app abre em **http://localhost:5175** com três cursos de exemplo e um vídeo curto, sem nenhuma conexão com o Telegram. Serve para conhecer o Learngram ou mexer no visual sem precisar de conta.

### Gerar a versão para publicar

```bash
npm run build      # gera a pasta dist/
npm run preview    # testa o resultado
```

A pasta `dist/` é um site estático. Ela funciona em qualquer serviço de páginas estáticas (GitHub Pages, Netlify, Vercel, Cloudflare Pages…), dentro de qualquer pasta e sem configuração extra.

O site precisa ser servido por **HTTPS** ou em `localhost`. Fora disso o navegador não liga o service worker que faz o streaming dos vídeos.

### Atalho na área de trabalho (Windows)

A configuração inicial já cria o atalho. O servidor local faz isso rodando `scripts\criar-atalho.ps1` e só aceita o pedido vindo da própria página do Learngram. Para criar ou refazer o atalho à mão:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\criar-atalho.ps1
```

O atalho **Learngram** aparece na área de trabalho. A cada clique ele:

1. gera a versão nova se o código mudou;
2. liga um servidor local escondido em `http://localhost:5174`, que só o seu computador acessa;
3. abre o Learngram numa janela do Edge ou do Chrome, sem barra de endereço.

Os arquivos do atalho ficam na pasta `launcher/`. Se algo der errado, o registro fica em `launcher/servidor.log`.

## Como gerar a chave do Telegram (api_id e api_hash)

Para o Learngram conversar com o Telegram em seu nome, ele precisa de uma **chave de desenvolvedor** sua, formada pelo `api_id` e pelo `api_hash`. É grátis, leva uns 2 minutos e você só faz isso uma vez.

1. Acesse **[my.telegram.org](https://my.telegram.org/auth)** e digite o seu número com o código do país, por exemplo `+5511912345678`.
2. O Telegram manda um código **dentro do app do Telegram**, não por SMS. Digite esse código no site.
3. Clique em **API development tools**.
4. Preencha o formulário **Create new application**:

   | Campo | O que colocar |
   | --- | --- |
   | App title | `Learngram` (ou qualquer nome) |
   | Short name | `learngram` seguido de alguns números, por exemplo `learngram2048` (de 5 a 32 letras ou números) |
   | URL | deixe em branco |
   | Platform | `Web` |
   | Description | opcional |

5. Clique em **Create application**. A página vai mostrar:
   - **App api_id**: só números, por exemplo `12345678`;
   - **App api_hash**: 32 letras e números.
6. No Learngram, clique em **Conectar Telegram**, cole o `api_id` e o `api_hash` e avance.
7. Digite o seu número de telefone. O código de login chega no app do Telegram: digite-o no Learngram. Se a sua conta tiver verificação em duas etapas, o app também pede a sua senha.

Agora é só clicar em **Adicionar curso** e escolher o canal na lista, ou colar o link dele (`t.me/...`).

### Apareceu "ERROR" ao criar a aplicação?

Isso é comum no my.telegram.org. Tente, nesta ordem:

1. Desligue VPN, proxy e bloqueador de anúncios.
2. Use uma aba anônima ou outro navegador.
3. Troque o **Short name** por outro, porque ele precisa ser único.
4. Espere alguns minutos e tente de novo, porque o site limita o número de tentativas.

### Cuidados com a chave

- O `api_id`, o `api_hash` e a sessão dão acesso à sua conta. **Nunca compartilhe** esses dados e não use o Learngram em computadores de outras pessoas.
- Tudo fica guardado só no navegador em que você usou o app. Para sair da conta, use **Desconectar** no menu da sua foto. Para apagar tudo, use **Apagar tudo** na página **Configurar**.
- Com a sincronização ligada, a mensagem com o arquivo `learngram-progresso.json` nas suas Mensagens Salvas guarda os nomes dos cursos e o progresso, nunca a chave nem a sessão. Para parar, desligue a sincronização em **Configurações** e, se quiser, apague essa mensagem.
- Para encerrar o acesso pelo próprio Telegram, abra **Configurações → Dispositivos** no app do Telegram e encerre a sessão "Learngram".

## Limitações

- O Learngram mostra **vídeos, áudios e arquivos** postados no canal. Aulas hospedadas fora do Telegram, como no YouTube ou no Drive, não aparecem como aulas.
- A primeira abertura de um canal grande pode levar alguns segundos, porque o app lê todas as mensagens. Depois disso a lista fica guardada e abre na hora.
- Navegadores sem service worker (por exemplo, a aba anônima do Firefox) usam um modo compatível, que carrega a aula inteira antes de tocar.
- O Telegram limita a velocidade de leitura de cada conta. Em vídeos muito pesados, a primeira carga pode demorar.

## Como funciona

| Parte | Onde fica |
| --- | --- |
| Login, canais, leitura das mensagens e leitura dos arquivos em pedaços (GramJS por WebSocket) | `src/lib/telegram.ts` |
| Aulas, módulos, materiais, ordem e nomes | `src/lib/outline.ts` |
| Streaming dos vídeos (detalhado abaixo da tabela) | `public/sw.js`, `src/lib/stream.ts` |
| Estado salvo (chave, sessão, cursos e progresso) | `src/store.ts` (zustand, no `localStorage`) |
| Cache das mensagens e das fotos dos canais | IndexedDB (`idb-keyval`) |
| Sincronização entre aparelhos (arquivo nas Mensagens Salvas) | `src/lib/sync.ts`, `src/lib/syncData.ts` |
| Uma aba por vez falando com o Telegram (Web Locks, com BroadcastChannel de reserva) | `src/lib/tabLock.ts`, `src/lib/tabLockState.ts` |
| Tema e paleta de cores | `src/theme.ts`, `src/app.css`, [`PALETA.md`](PALETA.md) |
| Modo demonstração | `vite.demo.config.ts`, `scripts/demo/` |
| Testes | `src/lib/*.test.ts` (Vitest) |
| Atalho do Windows | `launcher/`, `scripts/criar-atalho.ps1` |

O streaming funciona assim:

1. O `<video>` pede `stream/<canal>_<mensagem>` com o cabeçalho `Range`.
2. O service worker repassa esse pedido para as abas abertas do Learngram. Só a que está com a vez (veja abaixo) responde.
3. Essa aba busca no Telegram só aquele pedaço do arquivo.

A sincronização funciona assim:

1. Ao abrir o app, ao voltar para a aba ou para a janela, a cada 2 minutos com o app aberto e alguns segundos depois de uma mudança, o Learngram confere o arquivo das Mensagens Salvas e baixa de novo só se outro aparelho gravou.
2. Ele junta o arquivo com o que está no navegador. Cada mudança guarda quando aconteceu (aula marcada ou desmarcada, posição do vídeo, curso adicionado, reorganizado ou removido), e fica sempre a mais nova.
3. Se o resultado tiver algo novo, ele edita a mesma mensagem com o arquivo atualizado. Logo antes de trocar o arquivo, confere se outro aparelho gravou nesse meio-tempo; se gravou, lê de novo e junta antes de gravar, para não apagar o que o outro enviou. Alguns segundos depois, confere outra vez.

Num navegador onde você ainda não ligou nem desligou a opção, o Learngram procura o arquivo ao abrir e ao entrar no Telegram. Se outro aparelho já guarda o progresso lá, ele liga a sincronização sozinho e avisa. Se você desligar, ele não liga de novo.

Como a junção não depende da ordem, dois aparelhos chegam ao mesmo resultado sem servidor para desempatar. Um curso removido num aparelho some dos outros, e o progresso de antes da remoção não volta se você adicionar o curso de novo.

Só uma aba por vez fala com o Telegram:

1. Todas as abas do mesmo navegador usam a mesma sessão, guardada no navegador. Se duas se conectarem ao mesmo tempo, o Telegram pode encerrar a sessão (`AUTH_KEY_DUPLICATED`), e aí é preciso entrar de novo. Outro navegador ou aparelho tem a própria sessão e pode ficar aberto junto.
2. A primeira aba que abre fica com a vez, que é um Web Lock do navegador. As outras mostram o aviso e esperam na fila, sem conectar, sincronizar nem tocar vídeo.
3. **Usar aqui** pede a vez: a aba que está com ela fecha a conexão, solta a vez e passa a mostrar o aviso. Se a aba com a vez fechar, a próxima da fila assume sozinha. Quem assume relê o progresso que a outra salvou.
4. Em navegadores sem Web Locks (por exemplo, o app aberto por `http://` fora do `localhost`), as abas combinam a vez por mensagens (BroadcastChannel).

**Stack:** React 19, TypeScript, Vite, Mantine 9, Tabler Icons, GramJS (`telegram`), zustand e react-router. O roteamento usa HashRouter para funcionar em hospedagem estática.

### Estrutura

```
public/            logo, ícones, manifest e service worker do streaming
src/
  components/      player, lista de aulas, cartões, modal de adicionar curso
  pages/           boas-vindas (nome e atalho), biblioteca, configurar, página do curso, aviso de outra aba
  lib/             Telegram, streaming, organização das aulas, sincronização, uma aba por vez
scripts/
  demo/            dados de exemplo do modo demonstração
  gerar-icones.ps1 gera os ícones a partir do desenho do logo
  criar-atalho.ps1 cria o atalho na área de trabalho
launcher/          servidor local e abertura em janela de app (Windows)
Learngram.cmd      abre o app com dois cliques (instala na primeira vez)
docs/prints/       imagens deste README
```

## Contribuindo

Sugestões e correções são bem-vindas. O [guia de contribuição](CONTRIBUTING.md) explica como rodar o projeto, onde mexer em cada coisa e o que o CI confere. Para começar, veja as [issues marcadas como `good first issue`](https://github.com/ArmandoN3to/learngram/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

```bash
npm run demo        # app com cursos de exemplo, sem Telegram
npm test            # testes
npm run lint        # ESLint
npm run typecheck   # tipos do TypeScript
```

Achou uma falha de segurança? Não abra uma issue: siga o [SECURITY.md](SECURITY.md). O histórico de versões está no [CHANGELOG.md](CHANGELOG.md).

## Aviso

O Learngram é um projeto independente e não tem ligação com o Telegram. Ele só mostra o conteúdo dos canais dos quais você já participa, e foi feito para cursos que você tem o direito de acessar: os que o próprio criador publica no canal dele, os de uma turma da qual você faz parte ou os gratuitos. **Não use o Learngram com conteúdo pirateado.** Respeite os direitos dos autores dos cursos.

## Licença

[MIT](LICENSE)
