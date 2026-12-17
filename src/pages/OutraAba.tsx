import { useEffect } from 'react';
import { Button, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconArrowsExchange, IconBrowser } from '@tabler/icons-react';
import { claimHere, useTab } from '../lib/tabLock';
import { Moldura } from './Boas';

/**
 * Aviso da aba que está sem a vez: outra aba do Learngram é que fala com o Telegram agora.
 * "Usar aqui" pede a vez: a outra aba se desconecta e passa a mostrar este aviso.
 */
export function OutraAba() {
  const { role, reason } = useTab();
  const pedindo = role === 'claiming';
  const soltando = role === 'releasing';

  // Deixa claro na barra de abas qual delas está parada.
  useEffect(() => {
    const antes = document.title;
    document.title = `Em outra aba · ${antes}`;
    return () => {
      document.title = antes;
    };
  }, []);

  return (
    <Moldura>
      <Stack gap="lg">
        <Stack align="center" gap="sm" ta="center">
          <ThemeIcon size={64} radius="xl" variant="light">
            <IconBrowser size={34} />
          </ThemeIcon>
          <Title order={1} fz={26} style={{ letterSpacing: '-0.02em' }}>
            O Learngram está aberto em outra aba
          </Title>
          <Text c="dimmed">
            {reason === 'taken'
              ? 'Você passou a usar o Learngram em outra aba, então esta se desconectou do Telegram. '
              : 'Esta aba não se conectou ao Telegram. '}
            Só uma aba por vez pode usar a sua conta: duas conexões ao mesmo tempo podem fazer o Telegram encerrar a
            sessão, e aí seria preciso entrar de novo.
          </Text>
        </Stack>
        <Button
          size="md"
          loading={pedindo}
          disabled={soltando}
          onClick={claimHere}
          leftSection={<IconArrowsExchange size={18} />}
        >
          Usar aqui
        </Button>
        <Text c="dimmed" fz="xs" ta="center">
          {pedindo
            ? 'Pedindo para a outra aba se desconectar…'
            : 'A outra aba se desconecta e passa a mostrar este aviso. Se você fechar a outra aba, esta assume sozinha.'}
        </Text>
      </Stack>
    </Moldura>
  );
}
