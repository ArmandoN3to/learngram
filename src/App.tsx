import { lazy, Suspense } from 'react';
import {
  ActionIcon,
  Center,
  Loader,
  AppShell,
  Avatar,
  Container,
  Group,
  Menu,
  Text,
  Tooltip,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { IconBrandTelegram, IconLogout, IconMoon, IconSettings, IconSun, IconBooks } from '@tabler/icons-react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Logo } from './components/Logo';
import { useApp } from './store';
import { useTab } from './lib/tabLock';
import { canConnect } from './lib/tabLockState';
import { Boas } from './pages/Boas';
import { OutraAba } from './pages/OutraAba';

// Cada página vira um arquivo à parte, e o GramJS (a maior dependência) só carrega quando
// uma delas precisa dele. A primeira tela abre sem esperar o cliente do Telegram.
const Library = lazy(() => import('./pages/Library').then((m) => ({ default: m.Library })));
const Setup = lazy(() => import('./pages/Setup').then((m) => ({ default: m.Setup })));
const CoursePage = lazy(() => import('./pages/CoursePage').then((m) => ({ default: m.CoursePage })));

const Carregando = () => (
  <Center mih="50vh">
    <Loader color="brand" />
  </Center>
);

function ThemeToggle() {
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme('dark');
  return (
    <Tooltip label={scheme === 'dark' ? 'Tema claro' : 'Tema escuro'}>
      <ActionIcon
        variant="subtle"
        color="gray"
        size="lg"
        onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}
        aria-label="Trocar tema"
      >
        {scheme === 'dark' ? <IconSun size={20} /> : <IconMoon size={20} />}
      </ActionIcon>
    </Tooltip>
  );
}

function AccountMenu() {
  const nome = useApp((s) => s.nome) ?? '';
  const me = useApp((s) => s.me);
  const session = useApp((s) => s.session);
  const navigate = useNavigate();
  const conectado = Boolean(session && me);
  return (
    <Menu position="bottom-end" width={240} shadow="lg">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" size="lg" radius="xl" aria-label={`Conta de ${nome}`}>
          <Avatar size={30} radius="xl" color="brand" name={nome} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          <Text fz="sm" fw={600} c="bright" truncate>
            {nome}
          </Text>
          <Text fz="xs" truncate>
            {conectado ? (me!.username ? `@${me!.username}` : me!.name) : 'Telegram não conectado'}
          </Text>
        </Menu.Label>
        <Menu.Divider />
        {conectado ? (
          <Menu.Item leftSection={<IconBooks size={16} />} component={Link} to="/">
            Meus cursos
          </Menu.Item>
        ) : (
          <Menu.Item leftSection={<IconBrandTelegram size={16} />} component={Link} to="/configurar">
            Conectar Telegram
          </Menu.Item>
        )}
        <Menu.Item leftSection={<IconSettings size={16} />} component={Link} to="/configurar">
          Configurações
        </Menu.Item>
        {conectado && (
          <Menu.Item
            color="red"
            leftSection={<IconLogout size={16} />}
            onClick={async () => {
              const { logout } = await import('./lib/telegram');
              await logout();
              navigate('/');
            }}
          >
            Desconectar
          </Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}

export function App() {
  const nome = useApp((s) => s.nome);
  const tab = useTab();
  // Abrindo: num instante se sabe se outra aba já está usando o Telegram.
  if (tab.role === 'checking') return null;
  // Outra aba do Learngram está com a vez: esta só mostra o aviso, sem tocar aula nem sincronizar.
  if (!canConnect(tab)) return <OutraAba />;
  // configuração inicial: antes de tudo, a pessoa diz o nome
  if (!nome) return <Boas />;
  return (
    <AppShell header={{ height: 64 }} padding={0}>
      <AppShell.Header
        style={{
          backdropFilter: 'blur(12px)',
          background: 'light-dark(rgba(242,246,249,0.88), rgba(6,10,16,0.88))',
        }}
      >
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between" wrap="nowrap">
            <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }} aria-label="Learngram, início">
              <Logo size={30} />
            </Link>
            <Group gap="xs" wrap="nowrap">
              <ThemeToggle />
              <AccountMenu />
            </Group>
          </Group>
        </Container>
      </AppShell.Header>
      <AppShell.Main>
        <Suspense fallback={<Carregando />}>
          <Routes>
            <Route path="/" element={<Library />} />
            <Route path="/configurar" element={<Setup />} />
            <Route path="/curso/:id" element={<CoursePage />} />
            <Route path="/curso/:id/:msgId" element={<CoursePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell.Main>
    </AppShell>
  );
}
