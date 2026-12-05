import { ActionIcon, Avatar, Box, Button, Card, Group, Menu, Progress, Stack, Text } from '@mantine/core';
import { IconDots, IconPlayerPlayFilled, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useApp, useProgress, type Course } from '../store';
import { useAvatar, forgetCourseCache } from '../lib/useCourse';

function hue(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function CourseCard({ course }: { course: Course }) {
  const avatar = useAvatar(course);
  const progress = useProgress(course.id);
  const removeCourse = useApp((s) => s.removeCourse);
  const total = course.stats?.lessons ?? 0;
  const done = Object.keys(progress.done).length;
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const h = hue(course.title);
  const started = !!progress.last;
  const link = `/curso/${course.id}${progress.last ? `/${progress.last}` : ''}`;

  return (
    <Card className="course-card" padding={0}>
      <Box
        h={96}
        style={{
          background: `linear-gradient(135deg, hsl(${198 + (h % 34)} 36% 36%), hsl(${208 + (h % 18)} 52% 13%))`,
          position: 'relative',
        }}
      >
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon
              variant="subtle"
              color="white"
              style={{ position: 'absolute', top: 10, right: 10 }}
              aria-label="Opções do curso"
            >
              <IconDots size={18} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item
              color="red"
              leftSection={<IconTrash size={16} />}
              onClick={() => {
                removeCourse(course.id);
                forgetCourseCache(course.id);
              }}
            >
              Remover da biblioteca
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Box>
      <Stack gap="sm" p="lg" pt={0} style={{ flex: 1 }}>
        <Avatar
          src={avatar}
          name={course.title}
          color="initials"
          size={60}
          radius="lg"
          mt={-30}
          style={{ border: '3px solid var(--mantine-color-body)' }}
        />
        <Box style={{ flex: 1 }}>
          <Text fw={700} fz="lg" lineClamp={2} lh={1.3}>
            {course.title}
          </Text>
          <Text c="dimmed" fz="sm" mt={4}>
            {course.stats
              ? `${course.stats.lessons} ${course.stats.lessons === 1 ? 'aula' : 'aulas'}${course.stats.files ? ` · ${course.stats.files} ${course.stats.files === 1 ? 'arquivo' : 'arquivos'}` : ''}`
              : 'Ainda não aberto'}
          </Text>
        </Box>
        <Box>
          <Group justify="space-between" mb={6}>
            <Text fz="xs" c="dimmed">
              {done} de {total || '—'} concluídas
            </Text>
            <Text fz="xs" fw={700}>
              {pct}%
            </Text>
          </Group>
          <Progress value={pct} size="sm" radius="xl" />
        </Box>
        <Button
          component={Link}
          to={link}
          variant={started ? 'filled' : 'light'}
          leftSection={<IconPlayerPlayFilled size={14} />}
          fullWidth
        >
          {started ? 'Continuar' : 'Começar'}
        </Button>
      </Stack>
    </Card>
  );
}
