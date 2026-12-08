import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Card,
  Group,
  Progress,
  ScrollArea,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  UnstyledButton,
} from '@mantine/core';
import { IconCheck, IconPaperclip, IconPlayerPlayFilled, IconSearch, IconHeadphones } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useMediaQuery } from '@mantine/hooks';
import type { Course, Progress as Prog } from '../store';
import { fmtDuration, fmtSize, fmtTotal, type Outline } from '../lib/outline';
import { fileIcon } from './FileRow';

interface Props {
  course: Course;
  outline: Outline;
  progress: Prog;
  activeId?: number;
}

export function LessonList({ course, outline, progress, activeId }: Props) {
  const [filter, setFilter] = useState<'tudo' | 'aulas' | 'arquivos'>('tudo');
  const [query, setQuery] = useState('');
  const desktop = useMediaQuery('(min-width: 62em)');
  const viewport = useRef<HTMLDivElement>(null);

  const total = outline.lessons.length;
  const done = outline.lessons.filter((l) => progress.done[l.item.id]).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const seconds = outline.lessons.reduce((s, l) => s + (l.item.duration ?? 0), 0);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return outline.entries.filter((e) => {
      if (e.type === 'section') return !q && filter !== 'arquivos';
      if (filter === 'aulas' && e.type !== 'lesson') return false;
      if (filter === 'arquivos' && e.type !== 'file') return false;
      if (!q) return true;
      const title = e.type === 'lesson' ? e.lesson.title : e.title;
      return title.toLowerCase().includes(q);
    });
  }, [outline, filter, query]);

  // Centraliza a aula atual rolando só a lista. scrollIntoView rolaria a página inteira junto
  // e esconderia o título do curso.
  useEffect(() => {
    const vp = viewport.current;
    const el = vp?.querySelector<HTMLElement>('[data-active]');
    if (!vp || !el) return;
    const v = vp.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.top >= v.top && r.bottom <= v.bottom) return;
    vp.scrollTo({ top: vp.scrollTop + r.top - v.top - (v.height - r.height) / 2, behavior: 'smooth' });
  }, [activeId, entries]);

  return (
    <Card padding={0} className={desktop ? 'sticky-aside' : undefined}>
      <Stack gap="sm" p="md" pb="xs">
        <Box>
          <Group justify="space-between" mb={6}>
            <Text fz="sm" fw={600}>
              {done} de {total} aulas
            </Text>
            <Text fz="sm" fw={700} c="brand">
              {pct}%
            </Text>
          </Group>
          <Progress value={pct} size="md" radius="xl" />
          <Text fz="xs" c="dimmed" mt={6}>
            {seconds ? `${fmtTotal(seconds)} de vídeo` : ''}
            {outline.files.length ? `${seconds ? ' · ' : ''}${outline.files.length} arquivos` : ''}
          </Text>
        </Box>
        <TextInput
          placeholder="Buscar aula"
          leftSection={<IconSearch size={16} />}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        {outline.files.length > 0 && (
          <SegmentedControl
            fullWidth
            size="xs"
            value={filter}
            onChange={(v) => setFilter(v as typeof filter)}
            data={[
              { value: 'tudo', label: 'Tudo' },
              { value: 'aulas', label: `Aulas (${total})` },
              { value: 'arquivos', label: `Arquivos (${outline.files.length})` },
            ]}
          />
        )}
      </Stack>
      <ScrollArea
        h={desktop ? 'calc(100vh - 330px)' : undefined}
        mah={desktop ? undefined : '60vh'}
        viewportRef={viewport}
        type="auto"
      >
        <Stack gap={2} p="xs" pt={0}>
          {entries.length === 0 && (
            <Text ta="center" c="dimmed" fz="sm" py="xl">
              Nada encontrado.
            </Text>
          )}
          {entries.map((e) => {
            if (e.type === 'section') {
              return (
                <Text
                  key={`s${e.id}`}
                  fz={11}
                  fw={700}
                  tt="uppercase"
                  c="dimmed"
                  px="sm"
                  pt="md"
                  pb={4}
                  style={{ letterSpacing: '0.06em' }}
                >
                  {e.title}
                </Text>
              );
            }
            if (e.type === 'lesson') {
              const { lesson } = e;
              const active = lesson.item.id === activeId;
              const isDone = !!progress.done[lesson.item.id];
              return (
                <UnstyledButton
                  key={lesson.item.id}
                  component={Link}
                  to={`/curso/${course.id}/${lesson.item.id}`}
                  className="lesson-row"
                  data-active={active || undefined}
                >
                  {isDone ? (
                    <ThemeIcon size={26} radius="xl" color="green" variant={active ? 'filled' : 'light'}>
                      <IconCheck size={15} stroke={3} />
                    </ThemeIcon>
                  ) : active ? (
                    <ThemeIcon size={26} radius="xl">
                      <IconPlayerPlayFilled size={12} />
                    </ThemeIcon>
                  ) : (
                    <ThemeIcon size={26} radius="xl" variant="default">
                      <Text fz={11} fw={700}>
                        {lesson.n}
                      </Text>
                    </ThemeIcon>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text className="lesson-title" fz="sm" fw={active ? 700 : 500} lineClamp={2} lh={1.35}>
                      {lesson.title}
                    </Text>
                    <Group gap={6} mt={2}>
                      {lesson.item.kind === 'audio' && <IconHeadphones size={12} color="var(--mantine-color-dimmed)" />}
                      <Text fz="xs" c="dimmed">
                        {[`Aula ${lesson.n}`, fmtDuration(lesson.item.duration)].filter(Boolean).join(' · ')}
                      </Text>
                      {lesson.files.length > 0 && (
                        <Group gap={2}>
                          <IconPaperclip size={12} color="var(--mantine-color-dimmed)" />
                          <Text fz="xs" c="dimmed">
                            {lesson.files.length}
                          </Text>
                        </Group>
                      )}
                    </Group>
                  </div>
                </UnstyledButton>
              );
            }
            const { Icon, color } = fileIcon(e.item);
            const active = e.item.id === activeId;
            return (
              <UnstyledButton
                key={`f${e.item.id}`}
                component={Link}
                to={`/curso/${course.id}/${e.item.id}`}
                className="lesson-row"
                data-active={active || undefined}
                style={{ paddingLeft: filter === 'arquivos' ? 12 : 50, paddingTop: 6, paddingBottom: 6 }}
              >
                <ThemeIcon size={22} radius="sm" variant="light" color={color}>
                  <Icon size={14} />
                </ThemeIcon>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text className="lesson-title" fz="xs" fw={500} truncate>
                    {e.title}
                  </Text>
                  <Text fz={11} c="dimmed">
                    {fmtSize(e.item.size)}
                  </Text>
                </div>
              </UnstyledButton>
            );
          })}
        </Stack>
      </ScrollArea>
    </Card>
  );
}
