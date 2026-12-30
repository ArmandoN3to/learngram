import { notifications } from '@mantine/notifications';
import { useApp } from '../store';

const ID = 'desconectar';

export async function disconnect() {
  notifications.show({
    id: ID,
    loading: true,
    message: 'Desconectando do Telegram…',
    autoClose: false,
    withCloseButton: false,
  });

  let ended = false;
  try {
    ended = await (await import('./telegram')).logout();
  } catch {
    useApp.getState().setSession(undefined, undefined);
  }

  if (ended) {
    notifications.update({
      id: ID,
      loading: false,
      color: 'green',
      message: 'Telegram desconectado deste navegador.',
      autoClose: 4000,
      withCloseButton: true,
    });
    return;
  }
  notifications.update({
    id: ID,
    loading: false,
    color: 'yellow',
    title: 'Desconectado só neste navegador',
    message:
      'O Telegram não respondeu, então a sessão pode continuar ativa na sua conta. Para encerrá-la, abra Configurações > Dispositivos no app do Telegram e remova “Learngram”.',
    autoClose: false,
    withCloseButton: true,
  });
}
