import { lazy, Suspense, useEffect, useState } from 'react';
import { Badge, Box, Button, Card, Container, Group, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import {
  IconCheckbox,
  IconListNumbers,
  IconPaperclip,
  IconPlus,
  IconShieldLock,
  IconBrandTelegram,
  IconBooks,
} from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../store';
import { LogoMark } from '../components/Logo';
import { CourseCard } from '../components/CourseCard';
// O modal fala com o Telegram: só carrega quando a pessoa abre.
const AddCourseModal = lazy(() => import('../components/AddCourseModal').then((m) => ({ default: m.AddCourseModal })));

const features = [
  {
    icon: IconListNumbers,
    title: 'Aulas em ordem',
    text: 'Os vídeos do canal viram uma lista numerada, com módulos e o nome de cada aula.',
  },
  {
    icon: IconCheckbox,
    title: 'Progresso salvo',
    text: 'Marque o que já assistiu e volte exatamente do minuto em que parou.',
  },
  {
    icon: IconPaperclip,
    title: 'Materiais ao lado',
    text: 'PDFs e arquivos aparecem junto da aula em que foram postados.',
  },
];

function Welcome() {
  return (
    <Box pos="relative" style={{ overflow: 'hidden' }}>
      <div className="hero-glow" />
      <Container size="md" py={{ base: 56, sm: 96 }} pos="relative">
        <Stack align="center" gap="lg" ta="center">
          <LogoMark size={72} />
          <Badge variant="light" size="lg" leftSection={<IconBrandTelegram size={14} />}>
            Para cursos postados no Telegram
          </Badge>
          <Title order={1} fz={{ base: 34, sm: 52 }} lh={1.1} maw={760} style={{ letterSpacing: '-0.03em' }}>
            Seus cursos do Telegram, organizados como uma plataforma de verdade.
          </Title>
          <Text c="dimmed" fz={{ base: 'md', sm: 'lg' }} maw={560}>
            Conecte sua conta, escolha o canal do curso e assista às aulas em ordem, com progresso salvo e os materiais
            ao lado. Sem baixar nada.
          </Text>
          <Group mt="sm">
            <Button component={Link} to="/configurar" size="lg" radius="xl" px={32}>
              Conectar meu Telegram
            </Button>
          </Group>
          <Group gap={6} c="dimmed">
            <IconShieldLock size={16} />
            <Text fz="sm">Tudo fica no seu navegador. O Learngram não tem servidor.</Text>
          </Group>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg" mt={72}>
          {features.map((f) => (
            <Card key={f.title} padding="lg">
              <ThemeIcon size={44} radius="md" variant="light">
                <f.icon size={24} />
              </ThemeIcon>
              <Text fw={700} mt="md">
                {f.title}
              </Text>
              <Text c="dimmed" fz="sm" mt={4}>
                {f.text}
              </Text>
            </Card>
          ))}
        </SimpleGrid>
      </Container>
    </Box>
  );
}

export function Library() {
  const session = useApp((s) => s.session);
  const courses = useApp((s) => s.courses);
  const nome = useApp((s) => s.nome) ?? '';
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  // Depois da primeira abertura o modal fica montado, para a animação de fechar funcionar.
  const [modalCarregado, setModalCarregado] = useState(false);
  if (adding && !modalCarregado) setModalCarregado(true);

  useEffect(() => {
    if (params.get('adicionar') && session) {
      setAdding(true);
      setParams({}, { replace: true });
    }
  }, [params, session, setParams]);

  if (!session) return <Welcome />;

  return (
    <Container size="xl" py={40}>
      <Group justify="space-between" align="flex-end" mb={32}>
        <Box>
          <Text c="dimmed" fz="sm">
            Olá, {nome.split(' ')[0]}
          </Text>
          <Title order={1} fz={32} style={{ letterSpacing: '-0.02em' }}>
            Meus cursos
          </Title>
        </Box>
        <Button leftSection={<IconPlus size={18} />} onClick={() => setAdding(true)} radius="xl">
          Adicionar curso
        </Button>
      </Group>

      {courses.length === 0 ? (
        <Card padding={48} style={{ borderStyle: 'dashed' }}>
          <Stack align="center" gap="sm" ta="center">
            <ThemeIcon size={64} radius="xl" variant="light">
              <IconBooks size={32} />
            </ThemeIcon>
            <Title order={3}>Nenhum curso ainda</Title>
            <Text c="dimmed" maw={420}>
              Adicione o canal ou grupo do Telegram onde o curso é postado. As aulas aparecem aqui em ordem.
            </Text>
            <Button mt="sm" leftSection={<IconPlus size={18} />} onClick={() => setAdding(true)}>
              Adicionar primeiro curso
            </Button>
          </Stack>
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 4 }} spacing="lg">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </SimpleGrid>
      )}

      {modalCarregado && (
        <Suspense fallback={null}>
          <AddCourseModal opened={adding} onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </Container>
  );
}
