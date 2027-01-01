import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Anchor,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Code,
  Container,
  CopyButton,
  Group,
  List,
  Loader,
  Modal,
  PasswordInput,
  PinInput,
  Stack,
  Stepper,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconCloudCheck,
  IconCloudExclamation,
  IconCopy,
  IconExternalLink,
  IconKey,
  IconLock,
  IconLogin2,
  IconRefresh,
  IconShieldLock,
  IconTrash,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useNavigate } from 'react-router-dom';
import { clear } from 'idb-keyval';
import { useApp } from '../store';
import { LoginFlow, friendlyError, testCredentials } from '../lib/telegram';
import { disconnect } from '../lib/disconnect';
import { syncNow, useSyncStatus } from '../lib/sync';
import { NOME_MAX } from './Boas';

function PrivacyNote() {
  return (
    <Alert variant="light" color="gray" icon={<IconShieldLock size={18} />} radius="lg">
      <Text fz="sm">
        O Learngram não tem servidor. Sua chave, sua sessão e seu progresso ficam guardados <b>só neste navegador</b>, e
        o navegador fala direto com o Telegram. Com a sincronização ligada, os cursos e o progresso também vão para as
        suas Mensagens Salvas. A sessão dá acesso à sua conta: não use o Learngram em computador compartilhado.
      </Text>
    </Alert>
  );
}

function StepCreateKey({ onNext }: { onNext: () => void }) {
  return (
    <Stack gap="lg">
      <Text c="dimmed">
        Para o Learngram conversar com o Telegram por você, ele precisa de uma chave de desenvolvedor sua. É grátis e
        leva uns 2 minutos.
      </Text>
      <List type="ordered" spacing="md" size="sm">
        <List.Item>
          Abra{' '}
          <Anchor href="https://my.telegram.org/auth" target="_blank" rel="noreferrer">
            my.telegram.org <IconExternalLink size={13} style={{ verticalAlign: -2 }} />
          </Anchor>{' '}
          e entre com o seu número com DDI (ex.: <Code>+5511912345678</Code>). O código chega <b>no app do Telegram</b>,
          não por SMS.
        </List.Item>
        <List.Item>
          Clique em <b>API development tools</b>.
        </List.Item>
        <List.Item>
          Preencha o formulário:
          <List size="sm" withPadding mt={6} spacing={4}>
            <List.Item>
              <b>App title:</b> <Code>Learngram</Code>
            </List.Item>
            <List.Item>
              <b>Short name:</b> <Code>learngram</Code> seguido de alguns números (ex.: <Code>learngram2048</Code>)
            </List.Item>
            <List.Item>
              <b>URL:</b> deixe em branco · <b>Platform:</b> <Code>Web</Code> · <b>Description:</b> opcional
            </List.Item>
          </List>
        </List.Item>
        <List.Item>
          Clique em <b>Create application</b>. Vão aparecer o <b>App api_id</b> (só números) e o <b>App api_hash</b>{' '}
          (letras e números). Deixe essa página aberta.
        </List.Item>
      </List>
      <Alert variant="light" color="yellow" icon={<IconAlertTriangle size={18} />} title="Apareceu “ERROR” ao criar?">
        <Text fz="sm">
          É comum. Desligue VPN e bloqueador de anúncios, tente numa aba anônima ou outro navegador, troque o short
          name, ou espere alguns minutos e tente de novo.
        </Text>
      </Alert>
      <Group justify="flex-end">
        <Button rightSection={<IconArrowRight size={16} />} onClick={onNext}>
          Já tenho o api_id e o api_hash
        </Button>
      </Group>
    </Stack>
  );
}

function StepKeys({ onBack, onNext }: { onBack: () => void; onNext: (id: number, hash: string) => void }) {
  const savedId = useApp((s) => s.apiId);
  const savedHash = useApp((s) => s.apiHash);
  const [apiId, setApiId] = useState(savedId ? String(savedId) : '');
  const [apiHash, setApiHash] = useState(savedHash ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idOk = /^\d{3,12}$/.test(apiId.trim());
  const hashOk = /^[a-f0-9]{32}$/i.test(apiHash.trim());

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await testCredentials(Number(apiId.trim()), apiHash.trim());
      onNext(Number(apiId.trim()), apiHash.trim().toLowerCase());
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="md">
      <Text c="dimmed">Copie e cole os dois valores da página do my.telegram.org.</Text>
      <TextInput
        label="App api_id"
        placeholder="Ex.: 12345678"
        size="md"
        inputMode="numeric"
        value={apiId}
        onChange={(e) => setApiId(e.currentTarget.value)}
        error={apiId && !idOk ? 'O api_id tem só números.' : undefined}
        leftSection={<IconKey size={18} />}
      />
      <TextInput
        label="App api_hash"
        placeholder="32 letras e números"
        size="md"
        value={apiHash}
        onChange={(e) => setApiHash(e.currentTarget.value)}
        error={apiHash && !hashOk ? 'O api_hash tem 32 caracteres (letras de a a f e números).' : undefined}
        leftSection={<IconLock size={18} />}
        styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
      />
      {error && (
        <Alert color="red" variant="light">
          {error}
        </Alert>
      )}
      <Group justify="space-between">
        <Button variant="default" leftSection={<IconArrowLeft size={16} />} onClick={onBack}>
          Voltar
        </Button>
        <Button disabled={!idOk || !hashOk} loading={busy} onClick={submit} rightSection={<IconArrowRight size={16} />}>
          Continuar
        </Button>
      </Group>
    </Stack>
  );
}

function StepLogin({ apiId, apiHash, onBack }: { apiId: number; apiHash: string; onBack: () => void }) {
  const flow = useRef<LoginFlow | null>(null);
  const [stage, setStage] = useState<'phone' | 'code' | 'password'>('phone');
  const [phone, setPhone] = useState('+55 ');
  const [code, setCode] = useState('');
  const [codeLength, setCodeLength] = useState(5);
  const [password, setPassword] = useState('');
  const [hint, setHint] = useState<string | undefined>();
  const [viaApp, setViaApp] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    flow.current = new LoginFlow(apiId, apiHash);
    return () => {
      // se a pessoa sair no meio, fecha a conexão que não virou sessão
      if (!useApp.getState().session) flow.current?.cancel();
    };
  }, [apiId, apiHash]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const done = () => {
    notifications.show({
      color: 'green',
      icon: <IconCheck size={18} />,
      title: 'Telegram conectado',
      message: 'Agora adicione o canal do seu curso.',
    });
    navigate('/?adicionar=1');
  };

  const sendCode = () =>
    run(async () => {
      const sent = await flow.current!.sendCode(phone);
      setViaApp(sent.viaApp);
      setCodeLength(sent.length);
      setStage('code');
      setCode('');
    });

  const submitCode = (value = code) =>
    run(async () => {
      const r = await flow.current!.submitCode(value);
      if (r === 'ok') return done();
      setHint(await flow.current!.passwordHint().catch(() => undefined));
      setStage('password');
    });

  const submitPassword = () =>
    run(async () => {
      await flow.current!.submitPassword(password);
      done();
    });

  return (
    <Stack gap="md">
      {stage === 'phone' && (
        <>
          <Text c="dimmed">Entre com a conta do Telegram que participa dos canais dos cursos.</Text>
          <TextInput
            label="Seu número de telefone"
            description="Com DDI e DDD. Ex.: +55 11 91234-5678"
            size="md"
            value={phone}
            onChange={(e) => setPhone(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendCode()}
            inputMode="tel"
            autoFocus
          />
        </>
      )}
      {stage === 'code' && (
        <Stack gap="sm" align="center" py="sm">
          <Text ta="center">
            {viaApp ? (
              <>
                Enviamos um código para o seu <b>app do Telegram</b> (na conversa “Telegram”).
              </>
            ) : (
              <>Enviamos um código por SMS para {phone}.</>
            )}
          </Text>
          <PinInput
            length={codeLength}
            size="lg"
            styles={{ root: { maxWidth: '100%' }, pinInput: { minWidth: 0 } }}
            type="number"
            oneTimeCode
            autoFocus
            value={code}
            onChange={setCode}
            onComplete={(v) => submitCode(v)}
          />
          <Anchor component="button" fz="sm" onClick={() => setStage('phone')}>
            Usar outro número ou pedir código de novo
          </Anchor>
        </Stack>
      )}
      {stage === 'password' && (
        <>
          <Text c="dimmed">Sua conta tem verificação em duas etapas. Digite a senha que você criou no Telegram.</Text>
          <PasswordInput
            label="Senha da verificação em duas etapas"
            description={hint ? `Dica: ${hint}` : undefined}
            size="md"
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitPassword()}
            autoFocus
          />
        </>
      )}
      {error && (
        <Alert color="red" variant="light">
          {error}
        </Alert>
      )}
      <Group justify="space-between">
        <Button variant="default" leftSection={<IconArrowLeft size={16} />} onClick={onBack} disabled={busy}>
          Voltar
        </Button>
        {stage === 'phone' && (
          <Button loading={busy} onClick={sendCode} disabled={phone.replace(/\D/g, '').length < 8}>
            Enviar código
          </Button>
        )}
        {stage === 'code' && (
          <Button loading={busy} onClick={() => submitCode()} disabled={code.length < codeLength}>
            Entrar
          </Button>
        )}
        {stage === 'password' && (
          <Button loading={busy} onClick={submitPassword} disabled={!password}>
            Entrar
          </Button>
        )}
      </Group>
    </Stack>
  );
}

function Perfil() {
  const salvo = useApp((s) => s.nome) ?? '';
  const setNome = useApp((s) => s.setNome);
  const [nome, setValor] = useState(salvo);
  useEffect(() => setValor(salvo), [salvo]);
  const ok = nome.trim().length > 0 && nome.trim() !== salvo;

  const salvar = () => {
    if (!ok) return;
    setNome(nome);
    notifications.show({ color: 'green', icon: <IconCheck size={18} />, message: 'Nome atualizado.' });
  };

  return (
    <Card padding="lg">
      <Group wrap="nowrap" align="flex-end">
        <Avatar size={52} radius="xl" color="brand" name={nome.trim() || salvo} />
        <TextInput
          label="Seu nome"
          description="Aparece no menu da sua conta e na saudação."
          style={{ flex: 1 }}
          maxLength={NOME_MAX}
          value={nome}
          onChange={(e) => setValor(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && salvar()}
          error={nome.trim() ? undefined : 'Digite um nome.'}
        />
        <Button disabled={!ok} onClick={salvar}>
          Salvar
        </Button>
      </Group>
    </Card>
  );
}

/** "hoje às 14:32", "ontem às 09:10" ou "em 12/12/2026 às 18:00". */
function fmtWhen(ts: number) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => x.toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day(d) === day(new Date())) return `hoje às ${time}`;
  if (day(d) === day(yesterday)) return `ontem às ${time}`;
  return `em ${d.toLocaleDateString('pt-BR')} às ${time}`;
}

function SyncCard() {
  const on = useApp((s) => s.sync);
  const setSync = useApp((s) => s.setSync);
  const { state, lastAt, error } = useSyncStatus();
  const failed = state === 'error';

  return (
    <Card padding="lg">
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Box>
          <Text fw={600}>Sincronizar entre aparelhos</Text>
          <Text c="dimmed" fz="sm" mt={4}>
            Guarda seus cursos e o progresso num arquivo nas <b>Mensagens Salvas</b> do seu Telegram. Em outro navegador
            ou computador, é só entrar com a mesma conta: o Learngram acha o arquivo, liga a sincronização lá e continua
            de onde você parou. A chave e a sessão nunca vão para o arquivo.
          </Text>
        </Box>
        <Switch
          size="md"
          mt={2}
          checked={!!on}
          onChange={(e) => setSync(e.currentTarget.checked)}
          aria-label="Sincronizar entre aparelhos"
        />
      </Group>

      {on && (
        <Group justify="space-between" mt="md" gap="sm">
          <Group gap={8} wrap="nowrap">
            {state === 'syncing' ? (
              <Loader size={14} />
            ) : failed ? (
              <IconCloudExclamation size={18} color="var(--mantine-color-red-6)" />
            ) : (
              <IconCloudCheck size={18} color="var(--mantine-color-dimmed)" />
            )}
            <Text fz="sm" c={failed ? 'red' : 'dimmed'}>
              {state === 'syncing'
                ? 'Sincronizando…'
                : failed
                  ? 'A última sincronização falhou.'
                  : lastAt
                    ? `Sincronizado ${fmtWhen(lastAt)}`
                    : 'Ainda não sincronizado'}
            </Text>
          </Group>
          <Button
            size="compact-sm"
            variant="light"
            leftSection={<IconRefresh size={14} />}
            disabled={state === 'syncing'}
            onClick={() => syncNow()}
          >
            Sincronizar agora
          </Button>
        </Group>
      )}

      {on && failed && error && (
        <Alert color="red" variant="light" mt="sm" icon={<IconAlertTriangle size={18} />}>
          <Text fz="sm">{error}</Text>
        </Alert>
      )}
    </Card>
  );
}

function Connected() {
  const me = useApp((s) => s.me)!;
  const apiId = useApp((s) => s.apiId);
  const resetAll = useApp((s) => s.resetAll);
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    await disconnect();
    setLeaving(false);
  };

  return (
    <Stack gap="lg">
      <Card padding="lg">
        <Group justify="space-between" wrap="nowrap">
          <Group wrap="nowrap">
            <Avatar size={52} radius="xl" color="brand" name={me.name} />
            <Box>
              <Group gap={8}>
                <Text fw={700} fz="lg">
                  {me.name}
                </Text>
                <Badge color="green" variant="light" leftSection={<IconCheck size={12} />}>
                  Conectado
                </Badge>
              </Group>
              <Text c="dimmed" fz="sm">
                {me.username ? `@${me.username}` : ''}
                {me.username && me.phone ? ' · ' : ''}
                {me.phone ? `+${me.phone.slice(0, 2)} ••••• ${me.phone.slice(-4)}` : ''}
              </Text>
            </Box>
          </Group>
          <Button variant="light" color="red" leftSection={<IconLogin2 size={16} />} loading={leaving} onClick={leave}>
            Desconectar
          </Button>
        </Group>
      </Card>

      <SyncCard />

      <Card padding="lg">
        <Text fw={600} mb={4}>
          Chave em uso
        </Text>
        <Group gap="xs">
          <Text c="dimmed" fz="sm">
            api_id
          </Text>
          <Code>{apiId}</Code>
          <CopyButton value={String(apiId)}>
            {({ copied, copy }) => (
              <Button size="compact-xs" variant="subtle" onClick={copy} leftSection={<IconCopy size={12} />}>
                {copied ? 'Copiado' : 'Copiar'}
              </Button>
            )}
          </CopyButton>
        </Group>
      </Card>

      <Card padding="lg">
        <Group justify="space-between" wrap="nowrap">
          <Box>
            <Text fw={600}>Apagar tudo deste navegador</Text>
            <Text c="dimmed" fz="sm">
              Remove chave, sessão, cursos e progresso. Seus canais no Telegram não mudam, nem a cópia sincronizada nas
              Mensagens Salvas, se houver.
            </Text>
          </Box>
          <Button
            variant="default"
            color="red"
            leftSection={<IconTrash size={16} />}
            onClick={() => setConfirm(true)}
            style={{ flexShrink: 0 }}
          >
            Apagar
          </Button>
        </Group>
      </Card>

      <Modal opened={confirm} onClose={() => setConfirm(false)} title="Apagar todos os dados?" centered>
        <Text fz="sm" mb="lg">
          Isso desconecta o Telegram e apaga os cursos e o progresso salvos neste navegador. Não dá para desfazer.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirm(false)}>
            Cancelar
          </Button>
          <Button
            color="red"
            loading={leaving}
            onClick={async () => {
              await leave();
              await clear();
              resetAll();
              setConfirm(false);
              navigate('/');
            }}
          >
            Apagar tudo
          </Button>
        </Group>
      </Modal>
    </Stack>
  );
}

export function Setup() {
  const session = useApp((s) => s.session);
  const savedId = useApp((s) => s.apiId);
  const savedHash = useApp((s) => s.apiHash);
  const [active, setActive] = useState(savedId && savedHash ? 2 : 0);
  const [keys, setKeys] = useState<{ id: number; hash: string } | null>(
    savedId && savedHash ? { id: savedId, hash: savedHash } : null,
  );

  return (
    <Container size={680} py={48}>
      <Stack gap="xl">
        <Box>
          <Title order={1} fz={32}>
            {session ? 'Configurações' : 'Conectar ao Telegram'}
          </Title>
          <Text c="dimmed" mt={6}>
            {session
              ? 'Sua conta do Telegram conectada a este navegador.'
              : 'Três passos rápidos e seus cursos do Telegram viram uma plataforma de estudos.'}
          </Text>
        </Box>

        {session && <Perfil />}

        {session ? (
          <Connected />
        ) : (
          <Card padding="xl">
            <Stepper active={active} onStepClick={(i) => i < active && setActive(i)} size="sm" mb="xl">
              <Stepper.Step label="Criar chave" description="my.telegram.org">
                <Box mt="lg">
                  <StepCreateKey onNext={() => setActive(1)} />
                </Box>
              </Stepper.Step>
              <Stepper.Step label="Colar chave" description="api_id e api_hash">
                <Box mt="lg">
                  <StepKeys
                    onBack={() => setActive(0)}
                    onNext={(id, hash) => {
                      setKeys({ id, hash });
                      setActive(2);
                    }}
                  />
                </Box>
              </Stepper.Step>
              <Stepper.Step label="Entrar" description="sua conta">
                <Box mt="lg">
                  {keys && <StepLogin apiId={keys.id} apiHash={keys.hash} onBack={() => setActive(1)} />}
                </Box>
              </Stepper.Step>
            </Stepper>
          </Card>
        )}

        {!session && <Perfil />}

        <PrivacyNote />
      </Stack>
    </Container>
  );
}
