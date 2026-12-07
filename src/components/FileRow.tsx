import { ActionIcon, Group, Paper, Text, ThemeIcon, Tooltip } from '@mantine/core';
import {
  IconDownload,
  IconExternalLink,
  IconFile,
  IconFileTypePdf,
  IconFileZip,
  IconPhoto,
  IconFileSpreadsheet,
  IconFileText,
  IconLock,
  IconCode,
} from '@tabler/icons-react';
import type { Item } from '../lib/telegram';
import { canOpenInline, extOf, fmtSize } from '../lib/outline';
import { handleFileClick, streamUrl } from '../lib/stream';
import { mediaKey } from '../lib/telegram';

export function fileIcon(item: Item) {
  const ext = extOf(item);
  if (ext === 'pdf') return { Icon: IconFileTypePdf, color: 'red' };
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return { Icon: IconFileZip, color: 'yellow' };
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return { Icon: IconPhoto, color: 'teal' };
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return { Icon: IconFileSpreadsheet, color: 'green' };
  if (['doc', 'docx', 'txt', 'md', 'odt', 'rtf', 'ppt', 'pptx'].includes(ext))
    return { Icon: IconFileText, color: 'blue' };
  if (
    ['py', 'js', 'ts', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'html', 'css', 'json', 'ipynb', 'sql'].includes(ext)
  )
    return { Icon: IconCode, color: 'grape' };
  return { Icon: IconFile, color: 'gray' };
}

export function fileName(item: Item, title: string) {
  return item.fileName || `${title}.${extOf(item) || 'bin'}`;
}

export function FileActions({
  courseId,
  item,
  title,
  locked,
  size = 'md',
}: {
  courseId: string;
  item: Item;
  title: string;
  locked?: boolean;
  size?: 'sm' | 'md';
}) {
  if (locked) {
    return (
      <Tooltip label="O dono do canal bloqueou downloads deste conteúdo">
        <ThemeIcon variant="subtle" color="gray">
          <IconLock size={16} />
        </ThemeIcon>
      </Tooltip>
    );
  }
  const key = mediaKey(courseId, item.id);
  const name = fileName(item, title);
  return (
    <Group gap={4} wrap="nowrap">
      {canOpenInline(item) && (
        <Tooltip label="Abrir em nova aba">
          <ActionIcon
            component="a"
            href={streamUrl(key, { inline: name })}
            target="_blank"
            rel="noreferrer"
            onClick={(e: React.MouseEvent) => handleFileClick(e, key, name, 'inline')}
            variant="subtle"
            size={size === 'sm' ? 'md' : 'lg'}
            aria-label="Abrir"
          >
            <IconExternalLink size={18} />
          </ActionIcon>
        </Tooltip>
      )}
      <Tooltip label="Baixar">
        <ActionIcon
          component="a"
          href={streamUrl(key, { download: name })}
          download={name}
          onClick={(e: React.MouseEvent) => handleFileClick(e, key, name, 'download')}
          variant="subtle"
          size={size === 'sm' ? 'md' : 'lg'}
          aria-label="Baixar"
        >
          <IconDownload size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

export function FileRow({
  courseId,
  item,
  title,
  locked,
}: {
  courseId: string;
  item: Item;
  title: string;
  locked?: boolean;
}) {
  const { Icon, color } = fileIcon(item);
  return (
    <Paper withBorder p="sm" radius="md">
      <Group wrap="nowrap" gap="sm">
        <ThemeIcon variant="light" color={color} size={40} radius="md">
          <Icon size={22} />
        </ThemeIcon>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text fz="sm" fw={600} truncate>
            {title}
          </Text>
          <Text fz="xs" c="dimmed">
            {extOf(item).toUpperCase()} · {fmtSize(item.size)}
          </Text>
        </div>
        <FileActions courseId={courseId} item={item} title={title} locked={locked} />
      </Group>
    </Paper>
  );
}
