import { useEffect, useRef, useState } from 'react';
import { Button, Loader, Progress, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconAlertTriangle, IconHeadphones, IconRefresh } from '@tabler/icons-react';
import { useApp, type Course } from '../store';
import { friendlyError, mediaKey, type Item } from '../lib/telegram';
import { ensureServiceWorker, fetchWhole, streamUrl } from '../lib/stream';

interface Props {
  course: Course;
  item: Item;
  onEnded: () => void;
}

export function Player({ course, item, onEnded }: Props) {
  const key = mediaKey(course.id, item.id);
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [sw, setSw] = useState<boolean | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const speed = useApp((s) => s.speed);
  const setPos = useApp((s) => s.setPos);
  const setDone = useApp((s) => s.setDone);
  const lastSave = useRef(0);
  const markedDone = useRef(false);

  useEffect(() => {
    ensureServiceWorker().then(setSw);
  }, []);

  useEffect(() => {
    setState('loading');
    setError('');
    markedDone.current = false;
  }, [key, attempt]);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed, state]);

  // Modo alternativo (navegador sem service worker): baixa a aula inteira e toca da memória.
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobProg, setBlobProg] = useState(0);
  useEffect(() => {
    if (sw !== false) return;
    const ctrl = new AbortController();
    let url: string | null = null;
    setBlobUrl(null);
    setBlobProg(0);
    fetchWhole(key, (d, t) => setBlobProg(d / t), ctrl.signal)
      .then((b) => {
        url = URL.createObjectURL(b);
        setBlobUrl(url);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setError(friendlyError(e));
        setState('error');
      });
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [sw, key, attempt]);

  const onLoaded = () => {
    const el = ref.current!;
    el.playbackRate = speed;
    const saved = useApp.getState().progress[course.id]?.pos[item.id];
    if (saved && saved > 5 && el.duration && saved < el.duration - 10) el.currentTime = saved;
    setState('ready');
  };

  const onTime = () => {
    const el = ref.current!;
    const now = Date.now();
    if (now - lastSave.current > 4000) {
      lastSave.current = now;
      setPos(course.id, item.id, Math.floor(el.currentTime));
    }
    if (!markedDone.current && el.duration && el.currentTime / el.duration > 0.92) {
      markedDone.current = true;
      setDone(course.id, item.id, true);
    }
  };

  const onError = async () => {
    let msg = 'Não foi possível tocar esta aula.';
    if (!sw) {
      setError(`O navegador não consegue tocar este formato (${item.mime}). Baixe o arquivo para assistir.`);
      setState('error');
      return;
    }
    try {
      const r = await fetch(streamUrl(key), { headers: { Range: 'bytes=0-0' } });
      if (!r.ok) msg = (await r.text()) || msg;
      else msg = `O navegador não consegue tocar este formato (${item.mime}). Baixe o arquivo para assistir.`;
    } catch {
      /* mantém a mensagem padrão */
    }
    setError(msg);
    setState('error');
  };

  const isAudio = item.kind === 'audio';
  const src = sw ? `${streamUrl(key)}#${attempt}` : (blobUrl ?? undefined);
  const common = {
    ref,
    src,
    controls: true,
    autoPlay: true,
    preload: 'metadata' as const,
    onLoadedMetadata: onLoaded,
    onTimeUpdate: onTime,
    onEnded: () => {
      setPos(course.id, item.id, 0);
      setDone(course.id, item.id, true);
      onEnded();
    },
    onError,
    onWaiting: () => setBuffering(true),
    onPlaying: () => setBuffering(false),
    onCanPlay: () => setBuffering(false),
    controlsList: course.noforwards ? 'nodownload' : undefined,
    onContextMenu: course.noforwards ? (e: React.MouseEvent) => e.preventDefault() : undefined,
  };

  return (
    <div className="player-shell" style={isAudio ? { aspectRatio: 'auto', padding: 24 } : undefined}>
      {isAudio ? (
        <Stack align="center" gap="md">
          <ThemeIcon size={72} radius="xl" variant="light">
            <IconHeadphones size={36} />
          </ThemeIcon>
          <audio key={key + attempt} {...common} style={{ width: '100%' }} />
        </Stack>
      ) : (
        <video key={key + attempt} {...common} playsInline />
      )}

      {(state === 'loading' || buffering) && state !== 'error' && (
        <div
          className="player-overlay"
          style={{ background: state === 'loading' ? 'rgba(0,0,0,.6)' : 'transparent', pointerEvents: 'none' }}
        >
          <Loader color="white" />
          {state === 'loading' && sw !== false && (
            <Text fz="sm" c="gray.4">
              Buscando a aula no Telegram…
            </Text>
          )}
          {state === 'loading' && sw === false && (
            <Stack gap={6} align="center" w={260}>
              <Text fz="sm" c="gray.4">
                Modo compatível: carregando a aula inteira… {Math.round(blobProg * 100)}%
              </Text>
              <Progress value={blobProg * 100} w="100%" size="sm" />
              <Text fz="xs" c="gray.5">
                Seu navegador não permite assistir enquanto carrega. No Chrome ou Edge a aula começa na hora.
              </Text>
            </Stack>
          )}
        </div>
      )}

      {state === 'error' && (
        <div className="player-overlay">
          <ThemeIcon size={48} radius="xl" color="red" variant="light">
            <IconAlertTriangle />
          </ThemeIcon>
          <Text maw={420}>{error}</Text>
          <Button
            variant="white"
            color="dark"
            leftSection={<IconRefresh size={16} />}
            onClick={() => setAttempt((a) => a + 1)}
          >
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  );
}
