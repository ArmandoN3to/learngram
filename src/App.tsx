import {
  ActionIcon,
  AppShell,
  Avatar,
  Button,
  Container,
  Group,
  Menu,
  Text,
  Tooltip,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { IconLogout, IconMoon, IconSettings, IconSun, IconBooks } from '@tabler/icons-react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Logo } from './components/Logo';
import { useApp } from './store';
import { logout } from './lib/telegram';
import { Library } from './pages/Library';
import { Setup } from './pages/Setup';
import { CoursePage } from './pages/CoursePage';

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
  const me = useApp((s) => s.me);
  const session = useApp((s) => s.session);
  const navigate = useNavigate();
  if (!session || !me) {
    return (
      <Button component={Link} to="/configurar" size="sm">
        Conectar Telegram
      </Button>
    );
  }
  return (
    <Menu position="bottom-end" width={240} shadow="lg">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" size="lg" radius="xl" aria-label="Conta">
          <Avatar size={30} radius="xl" color="brand" name={me.name} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          <Text fz="sm" fw={600} c="bright" truncate>
            {me.name}
          </Text>
          {me.username && <Text fz="xs">@{me.username}</Text>}
        </Menu.Label>
        <Menu.Divider />
        <Menu.Item leftSection={<IconBooks size={16} />} component={Link} to="/">
          Meus cursos
        </Menu.Item>
        <Menu.Item leftSection={<IconSettings size={16} />} component={Link} to="/configurar">
          Configurações
        </Menu.Item>
        <Menu.Item
          color="red"
          leftSection={<IconLogout size={16} />}
          onClick={async () => {
            await logout();
            navigate('/');
          }}
        >
          Desconectar
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export function App() {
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
        <Routes>
          <Route path="/" element={<Library />} />
          <Route path="/configurar" element={<Setup />} />
          <Route path="/curso/:id" element={<CoursePage />} />
          <Route path="/curso/:id/:msgId" element={<CoursePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell.Main>
    </AppShell>
  );
}
