import { useEffect, useMemo } from 'react';
import {
  ActionIcon,
  Alert,
  Anchor,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Center,
  Container,
  Grid,
  Group,
  Loader,
  Menu,
  Progress,
  Spoiler,
  Stack,
  Switch,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core';
import {
  IconArrowLeft,
  IconBrandTelegram,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCircleCheck,
  IconDownload,
  IconExternalLink,
  IconLock,
  IconMoodEmpty,
  IconRefresh,
  IconSettings,
  IconTrash,
  IconGauge,
} from '@tabler/icons-react';
import { useHotkeys } from '@mantine/hooks';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useApp, useProgress, type Course } from '../store';
import { forgetCourseCache, useAvatar, useCourseItems } from '../lib/useCourse';
import {
  canOpenInline,
  captionLine,
  extOf,
  fmtDate,
  fmtDuration,
  fmtSize,
  type Lesson,
  type Outline,
} from '../lib/outline';
import { mediaKey, type Item } from '../lib/telegram';
import { handleFileClick, streamUrl } from '../lib/stream';
import { Player } from '../components/Player';
import { LessonList } from '../components/LessonList';
import { FileRow, fileIcon, fileName } from '../components/FileRow';

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <Text className="caption-text" fz="sm">
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <Anchor key={i} href={p} target="_blank" rel="noreferrer" fz="sm">
            {p}
          </Anchor>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

function CourseMenu({ course, sync }: { course: Course; sync: (full?: boolean) => void }) {
  const update = useApp((s) => s.updateCourse);
  const remove = useApp((s) => s.removeCourse);
  const navigate = useNavigate();
  const check = (on: boolean) => (on ? <IconCheck size={16} /> : <Box w={16} />);
  return (
    <Menu position="bottom-end" width={280} shadow="lg">
      <Menu.Target>
        <Button variant="default" leftSection={<IconSettings size={16} />}>
          Organizar
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Ordem das aulas</Menu.Label>
        <Menu.Item
          leftSection={check(course.order === 'postagem')}
          onClick={() => update(course.id, { order: 'postagem' })}
        >
          Ordem em que foram postadas
        </Menu.Item>
        <Menu.Item
          leftSection={check(course.order === 'numeros')}
          onClick={() => update(course.id, { order: 'numeros' })}
        >
          Pelos números no título
          <Text fz="xs" c="dimmed">
            “Aula 2” antes de “Aula 10”
          </Text>
        </Menu.Item>
        <Menu.Label>Nome das aulas</Menu.Label>
        <Menu.Item
          leftSection={check(course.nameSource === 'legenda')}
          onClick={() => update(course.id, { nameSource: 'legenda' })}
        >
          Texto da mensagem
        </Menu.Item>
        <Menu.Item
          leftSection={check(course.nameSource === 'arquivo')}
          onClick={() => update(course.id, { nameSource: 'arquivo' })}
        >
          Nome original do arquivo
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item
          leftSection={check(course.sections && course.order === 'postagem')}
          disabled={course.order !== 'postagem'}
          onClick={() => update(course.id, { sections: !course.sections })}
        >
          Agrupar em módulos
          <Text fz="xs" c="dimmed">
            Usa mensagens como “Módulo 2” como título
          </Text>
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item leftSection={<IconRefresh size={16} />} onClick={() => sync()}>
          Buscar aulas novas
        </Menu.Item>
        <Menu.Item leftSection={<IconRefresh size={16} />} onClick={() => sync(true)}>
          Ler o canal inteiro de novo
        </Menu.Item>
        {course.username && (
          <Menu.Item
            leftSection={<IconBrandTelegram size={16} />}
            component="a"
            href={`https://t.me/${course.username}`}
            target="_blank"
            rel="noreferrer"
          >
            Abrir no Telegram
          </Menu.Item>
        )}
        <Menu.Divider />
        <Menu.Item
          color="red"
          leftSection={<IconTrash size={16} />}
          onClick={() => {
            remove(course.id);
            forgetCourseCache(course.id);
            navigate('/');
          }}
        >
          Remover da biblioteca
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

function LessonView({
  course,
  lesson,
  outline,
  onGo,
}: {
  course: Course;
  lesson: Lesson;
  outline: Outline;
  onGo: (id: number) => void;
}) {
  const progress = useProgress(course.id);
  const setDone = useApp((s) => s.setDone);
  const speed = useApp((s) => s.speed);
  const setSpeed = useApp((s) => s.setSpeed);
  const autoplay = useApp((s) => s.autoplay);
  const setAutoplay = useApp((s) => s.setAutoplay);
  const idx = outline.lessons.indexOf(lesson);
  const prev = outline.lessons[idx - 1];
  const next = outline.lessons[idx + 1];
  const done = !!progress.done[lesson.item.id];
  // Descrição = legenda sem a linha que já virou o título.
  const caption = lesson.item.text
    .split(/\r?\n/)
    .filter((l, i, all) => !(captionLine(l) === lesson.title && all.findIndex((x) => captionLine(x)) === i))
    .join('\n')
    .trim();
  const showCaption = !!caption.replace(/#\S+/g, '').trim();

  useHotkeys([
    ['shift+N', () => next && onGo(next.item.id)],
    ['shift+P', () => prev && onGo(prev.item.id)],
    [
      'shift+C',
      (event) => {
        if (!event.repeat) setDone(course.id, lesson.item.id, !done);
      },
    ],
  ]);

  return (
    <Stack gap="lg">
      <Player course={course} item={lesson.item} onEnded={() => autoplay && next && onGo(next.item.id)} />

      <Box>
        <Group gap="xs" mb={6}>
          <Badge variant="light">Aula {lesson.n}</Badge>
          {lesson.section && (
            <Text fz="sm" c="dimmed" truncate maw={360}>
              {lesson.section}
            </Text>
          )}
        </Group>
        <Title order={2} fz={{ base: 22, sm: 26 }} lh={1.25}>
          {lesson.title}
        </Title>
        <Text fz="sm" c="dimmed" mt={6}>
          {[fmtDuration(lesson.item.duration), fmtSize(lesson.item.size), `postada em ${fmtDate(lesson.item.date)}`]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Box>

      <Group justify="space-between" gap="sm">
        <Group gap="xs">
          <Tooltip label="Aula anterior (Shift+P)">
            <ActionIcon
              variant="default"
              size="lg"
              disabled={!prev}
              onClick={() => prev && onGo(prev.item.id)}
              aria-label="Aula anterior"
            >
              <IconChevronLeft size={18} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Alternar conclusão (Shift+C)" events={{ hover: true, focus: true, touch: false }}>
            <Button
              variant={done ? 'light' : 'filled'}
              color={done ? 'green' : undefined}
              leftSection={done ? <IconCircleCheck size={18} /> : <IconCheck size={18} />}
              onClick={() => {
                setDone(course.id, lesson.item.id, !done);
                if (!done && next) onGo(next.item.id);
              }}
            >
              {done ? 'Concluída' : next ? 'Concluir e ir para a próxima' : 'Marcar como concluída'}
            </Button>
          </Tooltip>
          <Tooltip label="Próxima aula (Shift+N)">
            <ActionIcon
              variant="default"
              size="lg"
              disabled={!next}
              onClick={() => next && onGo(next.item.id)}
              aria-label="Próxima aula"
            >
              <IconChevronRight size={18} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Group gap="md">
          <Menu position="bottom-end">
            <Menu.Target>
              <Button variant="subtle" color="gray" leftSection={<IconGauge size={18} />}>
                {String(speed).replace('.', ',')}x
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Velocidade</Menu.Label>
              {SPEEDS.map((s) => (
                <Menu.Item
                  key={s}
                  onClick={() => setSpeed(s)}
                  leftSection={s === speed ? <IconCheck size={14} /> : <Box w={14} />}
                >
                  {String(s).replace('.', ',')}x
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
          <Switch
            label="Próxima automática"
            checked={autoplay}
            onChange={(e) => setAutoplay(e.currentTarget.checked)}
          />
          {!course.noforwards && (
            <Tooltip label="Baixar esta aula">
              <ActionIcon
                component="a"
                href={streamUrl(mediaKey(course.id, lesson.item.id), { download: fileName(lesson.item, lesson.title) })}
                download={fileName(lesson.item, lesson.title)}
                onClick={(e: React.MouseEvent) =>
                  handleFileClick(
                    e,
                    mediaKey(course.id, lesson.item.id),
                    fileName(lesson.item, lesson.title),
                    'download',
                  )
                }
                variant="subtle"
                color="gray"
                size="lg"
                aria-label="Baixar aula"
              >
                <IconDownload size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>

      {lesson.files.length > 0 && (
        <Box>
          <Text fw={700} mb="xs">
            Materiais desta aula
          </Text>
          <Stack gap="xs">
            {lesson.files.map((f) => (
              <FileRow key={f.item.id} courseId={course.id} item={f.item} title={f.title} locked={course.noforwards} />
            ))}
          </Stack>
        </Box>
      )}

      {showCaption && (
        <Card padding="lg">
          <Text fw={700} mb="xs">
            Descrição
          </Text>
          <Spoiler maxHeight={140} showLabel="Ver mais" hideLabel="Ver menos">
            <Linkified text={caption} />
          </Spoiler>
        </Card>
      )}
    </Stack>
  );
}

function FileView({ course, item, title }: { course: Course; item: Item; title: string }) {
  const { Icon, color } = fileIcon(item);
  const key = mediaKey(course.id, item.id);
  const name = fileName(item, title);
  return (
    <Card padding={40}>
      <Stack align="center" ta="center" gap="md">
        <ThemeIcon size={88} radius="xl" variant="light" color={color}>
          <Icon size={44} />
        </ThemeIcon>
        <Title order={2} fz={24}>
          {title}
        </Title>
        <Text c="dimmed" fz="sm">
          {[extOf(item).toUpperCase(), fmtSize(item.size), `postado em ${fmtDate(item.date)}`]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {course.noforwards ? (
          <Alert color="yellow" variant="light" icon={<IconLock size={18} />}>
            O dono do canal bloqueou o download deste conteúdo. Abra pelo app do Telegram.
          </Alert>
        ) : (
          <Group>
            {canOpenInline(item) && (
              <Button
                component="a"
                href={streamUrl(key, { inline: name })}
                target="_blank"
                rel="noreferrer"
                onClick={(e: React.MouseEvent) => handleFileClick(e, key, name, 'inline')}
                variant="light"
                leftSection={<IconExternalLink size={18} />}
              >
                Abrir
              </Button>
            )}
            <Button
              component="a"
              href={streamUrl(key, { download: name })}
              download={name}
              onClick={(e: React.MouseEvent) => handleFileClick(e, key, name, 'download')}
              leftSection={<IconDownload size={18} />}
            >
              Baixar
            </Button>
          </Group>
        )}
        {item.text.trim() && item.text.trim() !== title && (
          <Box maw={560} ta="left" w="100%">
            <Linkified text={item.text.trim()} />
          </Box>
        )}
        <Text fz="xs" c="dimmed">
          Mantenha esta aba aberta até o download terminar.
        </Text>
      </Stack>
    </Card>
  );
}

export function CoursePage() {
  const { id, msgId } = useParams();
  const course = useApp((s) => s.courses.find((c) => c.id === id));
  const session = useApp((s) => s.session);
  const progress = useProgress(id ?? '');
  const setLast = useApp((s) => s.setLast);
  const navigate = useNavigate();
  const avatar = useAvatar(course);
  const { outline, progress: loading, error, syncing, sync } = useCourseItems(session ? course : undefined);

  const selected = useMemo(() => {
    if (!outline) return null;
    const n = Number(msgId);
    const lesson = outline.lessons.find((l) => l.item.id === n);
    if (lesson) return { lesson };
    const file = outline.files.find((f) => f.item.id === n);
    if (file) return { file };
    return null;
  }, [outline, msgId]);

  // Sem aula na URL: abre a última vista ou a primeira não concluída.
  useEffect(() => {
    if (!outline || !course || selected) return;
    const last = outline.lessons.find((l) => l.item.id === progress.last);
    const target = last ?? outline.lessons.find((l) => !progress.done[l.item.id]) ?? outline.lessons[0];
    const fallback = target?.item.id ?? outline.files[0]?.item.id;
    if (fallback) navigate(`/curso/${course.id}/${fallback}`, { replace: true });
  }, [outline, course, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (course && selected?.lesson) setLast(course.id, selected.lesson.item.id);
  }, [course?.id, selected?.lesson?.item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!course) return <Navigate to="/" replace />;

  const go = (mid: number) => navigate(`/curso/${course.id}/${mid}`);

  const header = (
    <Group justify="space-between" mb="lg" wrap="nowrap" gap="sm">
      <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
        <Tooltip label="Meus cursos">
          <ActionIcon
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            size="lg"
            aria-label="Voltar para meus cursos"
          >
            <IconArrowLeft size={20} />
          </ActionIcon>
        </Tooltip>
        <Avatar src={avatar} name={course.title} color="initials" radius="md" />
        <Box style={{ minWidth: 0 }}>
          <Group gap={8} wrap="nowrap">
            <Title order={1} fz={{ base: 18, sm: 22 }} lineClamp={1}>
              {course.title}
            </Title>
            {course.noforwards && (
              <Tooltip label="Conteúdo protegido: dá para assistir, mas não baixar">
                <Badge variant="light" color="yellow" leftSection={<IconLock size={11} />}>
                  protegido
                </Badge>
              </Tooltip>
            )}
          </Group>
          {syncing && outline && (
            <Group gap={6}>
              <Loader size={10} />
              <Text fz="xs" c="dimmed">
                Procurando aulas novas…
              </Text>
            </Group>
          )}
        </Box>
      </Group>
      <CourseMenu course={course} sync={sync} />
    </Group>
  );

  if (!session) {
    return (
      <Container size="sm" py={64}>
        <Alert color="yellow" title="Telegram desconectado" variant="light">
          <Text fz="sm" mb="md">
            Para assistir, conecte sua conta do Telegram de novo.
          </Text>
          <Button component={Link} to="/configurar">
            Conectar
          </Button>
        </Alert>
      </Container>
    );
  }

  return (
    <Container size="xl" py="lg">
      {header}

      {error && (
        <Alert color="red" variant="light" mb="lg" title="Não deu para ler o canal">
          <Text fz="sm" mb="sm">
            {error}
          </Text>
          <Group>
            <Button size="xs" variant="light" color="red" onClick={() => sync()}>
              Tentar de novo
            </Button>
            {/Configura/.test(error) && (
              <Button size="xs" variant="default" component={Link} to="/configurar">
                Ir para Configurações
              </Button>
            )}
          </Group>
        </Alert>
      )}

      {!outline && !error && (
        <Center py={80}>
          <Card padding="xl" w={420} maw="100%">
            <Stack align="center" gap="md" ta="center">
              <Loader />
              <Text fw={700}>Organizando o curso…</Text>
              <Text c="dimmed" fz="sm">
                Na primeira vez o Learngram lê todas as mensagens do canal. Depois fica guardado e abre na hora.
              </Text>
              {loading && (
                <Box w="100%">
                  <Progress value={(loading.done / loading.total) * 100} animated />
                  <Text fz="xs" c="dimmed" mt={6}>
                    {loading.done.toLocaleString('pt-BR')} de ~{loading.total.toLocaleString('pt-BR')} mensagens
                  </Text>
                </Box>
              )}
            </Stack>
          </Card>
        </Center>
      )}

      {outline && outline.lessons.length === 0 && outline.files.length === 0 && (
        <Card padding={48}>
          <Stack align="center" ta="center" gap="sm">
            <ThemeIcon size={64} radius="xl" variant="light" color="gray">
              <IconMoodEmpty size={32} />
            </ThemeIcon>
            <Title order={3}>Nenhum vídeo ou arquivo neste canal</Title>
            <Text c="dimmed" maw={440}>
              O Learngram mostra vídeos, áudios e arquivos postados no canal. Se o curso usa links externos, abra pelo
              Telegram.
            </Text>
          </Stack>
        </Card>
      )}

      {outline && (outline.lessons.length > 0 || outline.files.length > 0) && (
        <Grid gap="xl">
          <Grid.Col span={{ base: 12, md: 8 }}>
            {selected?.lesson && <LessonView course={course} lesson={selected.lesson} outline={outline} onGo={go} />}
            {selected?.file && <FileView course={course} item={selected.file.item} title={selected.file.title} />}
          </Grid.Col>
          <Grid.Col span={{ base: 12, md: 4 }}>
            <LessonList course={course} outline={outline} progress={progress} activeId={Number(msgId)} />
          </Grid.Col>
        </Grid>
      )}
    </Container>
  );
}
