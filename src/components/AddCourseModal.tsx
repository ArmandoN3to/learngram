import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { IconCheck, IconLink, IconLock, IconSearch } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../store';
import { friendlyError, listChannels, looksLikeLink, resolveLink, type ChannelInfo } from '../lib/telegram';

let cache: ChannelInfo[] | null = null;

export function AddCourseModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [channels, setChannels] = useState<ChannelInfo[] | null>(cache);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const courses = useApp((s) => s.courses);
  const addCourse = useApp((s) => s.addCourse);
  const navigate = useNavigate();

  useEffect(() => {
    if (!opened) return;
    setQuery('');
    setError(null);
    listChannels()
      .then((c) => {
        cache = c;
        setChannels(c);
      })
      .catch((e) => setError(friendlyError(e)));
  }, [opened]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = channels ?? [];
    if (!q || looksLikeLink(q)) return list;
    return list.filter((c) => c.title.toLowerCase().includes(q) || c.username?.toLowerCase().includes(q));
  }, [channels, query]);

  const pick = (c: ChannelInfo) => {
    addCourse({
      id: c.id,
      accessHash: c.accessHash,
      kind: c.kind,
      title: c.title,
      username: c.username,
      noforwards: c.noforwards,
    });
    onClose();
    navigate(`/curso/${c.id}`);
  };

  const openLink = async () => {
    setBusy(true);
    setError(null);
    try {
      pick(await resolveLink(query, channels ?? []));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const isLink = looksLikeLink(query);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={700}>Adicionar curso</Text>}
      size="lg"
      centered
      radius="lg"
    >
      <Stack gap="md">
        <Text fz="sm" c="dimmed">
          Escolha um canal ou grupo do qual você já participa no Telegram, ou cole o link dele.
        </Text>
        <TextInput
          placeholder="Buscar pelo nome ou colar link (t.me/...)"
          leftSection={isLink ? <IconLink size={18} /> : <IconSearch size={18} />}
          size="md"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && isLink && openLink()}
          autoFocus
          rightSectionWidth={isLink ? 92 : undefined}
          rightSection={
            isLink ? (
              <Button size="compact-sm" mr={6} loading={busy} onClick={openLink}>
                Abrir
              </Button>
            ) : null
          }
        />
        {error && (
          <Alert color="red" variant="light">
            {error}
          </Alert>
        )}
        {!channels && !error && (
          <Center py={48}>
            <Stack align="center" gap="xs">
              <Loader />
              <Text fz="sm" c="dimmed">
                Carregando seus canais…
              </Text>
            </Stack>
          </Center>
        )}
        {channels && (
          <ScrollArea.Autosize mah={420} type="auto" offsetScrollbars>
            <Stack gap={2}>
              {filtered.length === 0 && (
                <Text c="dimmed" ta="center" py="xl" fz="sm">
                  Nenhum canal encontrado com “{query}”.
                </Text>
              )}
              {filtered.map((c) => {
                const added = courses.some((x) => x.id === c.id);
                return (
                  <UnstyledButton
                    key={c.id}
                    className="lesson-row"
                    onClick={() => (added ? (onClose(), navigate(`/curso/${c.id}`)) : pick(c))}
                    style={{ alignItems: 'center' }}
                  >
                    <Avatar radius="md" color="initials" name={c.title} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text fw={600} fz="sm" truncate>
                        {c.title}
                      </Text>
                      <Group gap={6}>
                        <Text fz="xs" c="dimmed">
                          {c.broadcast ? 'Canal' : 'Grupo'}
                          {c.members ? ` · ${c.members.toLocaleString('pt-BR')} membros` : ''}
                        </Text>
                        {c.noforwards && (
                          <Badge size="xs" variant="light" color="yellow" leftSection={<IconLock size={10} />}>
                            protegido
                          </Badge>
                        )}
                      </Group>
                    </div>
                    {added ? (
                      <Badge variant="light" color="green" leftSection={<IconCheck size={12} />}>
                        Adicionado
                      </Badge>
                    ) : (
                      <Text fz="sm" c="brand" fw={600}>
                        Adicionar
                      </Text>
                    )}
                  </UnstyledButton>
                );
              })}
            </Stack>
          </ScrollArea.Autosize>
        )}
      </Stack>
    </Modal>
  );
}
