import { useState } from 'react';
import { Alert, Box, Button, Card, Center, Code, Stack, Text, TextInput, ThemeIcon, Title } from '@mantine/core';
import { IconAlertTriangle, IconArrowRight, IconBrandTelegram, IconCheck, IconUser } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { LogoMark } from '../components/Logo';
import { useApp } from '../store';

export const NOME_MAX = 40;

type Atalho =
  | { estado: 'criado'; caminho: string }
  | { estado: 'falhou'; erro: string }
  /** sem o servidor local (npm run dev, site publicado, outro sistema): segue sem atalho */
  | { estado: 'indisponivel' };

/** Pede ao servidor local do Learngram (launcher/servidor.mjs) para pôr o atalho na área de trabalho. */
async function criarAtalho(): Promise<Atalho> {
  try {
    const r = await fetch('./__learngram/atalho', { method: 'POST', signal: AbortSignal.timeout(25_000) });
    if (r.status === 404 || r.status === 405 || r.status === 501) return { estado: 'indisponivel' };
    const corpo = await r.json().catch(() => null);
    if (!corpo) return { estado: 'indisponivel' };
    if (r.ok && corpo.ok) return { estado: 'criado', caminho: corpo.caminho };
    return { estado: 'falhou', erro: corpo.erro || 'Não deu para criar o atalho.' };
  } catch {
    return { estado: 'indisponivel' };
  }
}

/** Cartão no meio da tela, das telas que aparecem antes do app (boas-vindas, aviso de outra aba). */
export function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <Box pos="relative" mih="100dvh" style={{ overflow: 'hidden' }}>
      <div className="hero-glow" />
      <Center mih="100dvh" p="md" pos="relative">
        <Card padding="xl" w="100%" maw={460}>
          {children}
        </Card>
      </Center>
    </Box>
  );
}

/**
 * Configuração inicial, antes de tudo:
 * 1. a pessoa diz o nome;
 * 2. o Learngram cria o atalho na área de trabalho;
 * 3. segue para a conexão com o Telegram (chave da API e login).
 */
export function Boas() {
  const setNome = useApp((s) => s.setNome);
  // quem já tinha o Telegram conectado começa com o nome da conta sugerido
  const sugestao = useApp((s) => s.me?.name ?? '');
  const conectado = useApp((s) => Boolean(s.session));
  const navigate = useNavigate();
  const [nome, setValor] = useState(sugestao);
  const [busy, setBusy] = useState(false);
  const [atalho, setAtalho] = useState<Exclude<Atalho, { estado: 'indisponivel' }> | null>(null);
  const ok = nome.trim().length > 0;

  // termina a configuração: grava o nome (o que tira esta tela) e vai para o Telegram
  const concluir = () => {
    navigate(conectado ? '/' : '/configurar', { replace: true });
    setNome(nome);
  };

  const continuar = async () => {
    if (!ok || busy) return;
    setBusy(true);
    const r = await criarAtalho();
    setBusy(false);
    if (r.estado === 'indisponivel') return concluir();
    setAtalho(r);
  };

  if (atalho) {
    return (
      <Moldura>
        <Stack gap="lg">
          <Stack align="center" gap="sm" ta="center">
            {atalho.estado === 'criado' ? (
              <ThemeIcon size={64} radius="xl" color="green" variant="light">
                <IconCheck size={34} />
              </ThemeIcon>
            ) : (
              <ThemeIcon size={64} radius="xl" color="yellow" variant="light">
                <IconAlertTriangle size={34} />
              </ThemeIcon>
            )}
            <Title order={1} fz={26} style={{ letterSpacing: '-0.02em' }}>
              {atalho.estado === 'criado' ? `Tudo certo, ${nome.trim().split(' ')[0]}!` : 'Atalho não criado'}
            </Title>
            {atalho.estado === 'criado' ? (
              <Text c="dimmed">
                O atalho <b>Learngram</b> está na sua área de trabalho. Das próximas vezes, é só abrir por ele.
              </Text>
            ) : (
              <Text c="dimmed">
                {atalho.erro} Você pode criar depois rodando <Code>scripts\criar-atalho.ps1</Code>. O resto funciona
                normalmente.
              </Text>
            )}
          </Stack>
          {!conectado && (
            <Alert variant="light" color="gray" radius="lg" icon={<IconBrandTelegram size={18} />}>
              <Text fz="sm">
                Agora falta conectar o Telegram: você cria uma chave da API (grátis, uns 2 minutos) e entra com a sua
                conta.
              </Text>
            </Alert>
          )}
          <Button size="md" onClick={concluir} rightSection={<IconArrowRight size={16} />} data-autofocus>
            {conectado ? 'Ir para meus cursos' : 'Conectar meu Telegram'}
          </Button>
        </Stack>
      </Moldura>
    );
  }

  return (
    <Moldura>
      <Stack gap="lg">
        <Stack align="center" gap="sm" ta="center">
          <LogoMark size={64} />
          <Title order={1} fz={28} style={{ letterSpacing: '-0.02em' }}>
            Boas-vindas ao Learngram
          </Title>
          <Text c="dimmed">Antes de começar, como você quer ser chamado?</Text>
        </Stack>
        <TextInput
          label="Seu nome"
          placeholder="Ex.: Ana Souza"
          size="md"
          maxLength={NOME_MAX}
          value={nome}
          onChange={(e) => setValor(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && continuar()}
          leftSection={<IconUser size={18} />}
          autoFocus
        />
        <Button size="md" disabled={!ok} loading={busy} onClick={continuar} rightSection={<IconArrowRight size={16} />}>
          Começar
        </Button>
        <Text c="dimmed" fz="xs" ta="center">
          O nome fica só neste navegador. Dá para trocar depois em Configurações.
        </Text>
      </Stack>
    </Moldura>
  );
}
