import { Group, Text } from '@mantine/core';

/** Livro aberto cuja página direita vira um avião de papel. Mesmo desenho de public/logo.svg. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1060 1060" aria-hidden>
      <rect width="1060" height="1060" rx="230" fill="#0C1B2A" />
      <g transform="translate(-98 -98)" fill="#F2F6F9">
        <path d="M346 492C440 518 520 550 566 597V835C520 783 440 752 346 745Z" />
        <path
          fillRule="evenodd"
          d="M584 835V600C584 547 614 516 652 497L929 385L822 745C720 762 640 790 584 835ZM893 425L630 611C616 624 608 644 605 668L590 790C601 751 614 722 634 699Z"
        />
      </g>
    </svg>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <Group gap={10} wrap="nowrap">
      <LogoMark size={size} />
      <Text fw={800} fz={size * 0.68} lh={1} style={{ letterSpacing: '-0.03em' }}>
        Learn<span className="wordmark-accent">gram</span>
      </Text>
    </Group>
  );
}
