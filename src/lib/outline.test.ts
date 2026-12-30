import { describe, expect, it } from 'vitest';
import type { Course } from '../store';
import {
  buildOutline,
  canOpenInline,
  captionLine,
  extOf,
  fileBase,
  fmtDuration,
  fmtSize,
  fmtTotal,
  itemTitle,
  numericKey,
} from './outline';
import type { Item } from './telegram';

let nextId = 1;
const item = (kind: Item['kind'], text = '', extra: Partial<Item> = {}): Item => ({
  id: nextId++,
  date: 0,
  kind,
  text,
  ...extra,
});
const video = (text: string, extra: Partial<Item> = {}) => item('video', text, extra);
const file = (fileName: string, extra: Partial<Item> = {}) => item('file', '', { fileName, ...extra });
const texto = (text: string) => item('text', text);

const curso = (extra: Partial<Course> = {}): Course => ({
  id: '1',
  kind: 'channel',
  title: 'Curso',
  addedAt: 0,
  order: 'postagem',
  nameSource: 'legenda',
  sections: true,
  ...extra,
});

describe('captionLine', () => {
  it('pula linhas só com hashtags, pontuação ou emoji', () => {
    expect(captionLine('#aula01\n**Aula 1: Variáveis**')).toBe('Aula 1: Variáveis');
    expect(captionLine('---\n🔥🔥\nTítulo')).toBe('Título');
  });

  it('remove hashtags sem cortar nomes de linguagens ou notas musicais', () => {
    expect(captionLine('#aula_08\n**C#8 e F#7** #curso')).toBe('C#8 e F#7');
    expect(captionLine('**#aula_08**\nAula 8')).toBe('Aula 8');
  });

  it('remove hashtags depois de pontuação ou emoji', () => {
    expect(captionLine('Aula 1 (#python)')).toBe('Aula 1 (');
    expect(captionLine('Aula 1,#tag')).toBe('Aula 1,');
    expect(captionLine('🔥#aula01 Variáveis')).toBe('🔥 Variáveis');
  });

  it('devolve vazio quando não há texto', () => {
    expect(captionLine('')).toBe('');
    expect(captionLine('***\n#tag')).toBe('');
  });
});

describe('fileBase', () => {
  it('tira a extensão e troca _ por espaço', () => {
    expect(fileBase(file('Aula_01_Intro.mp4'))).toBe('Aula 01 Intro');
    expect(fileBase(file('relatorio.final.pdf'))).toBe('relatorio.final');
  });

  it('devolve vazio sem nome de arquivo', () => {
    expect(fileBase(video('x'))).toBe('');
  });
});

describe('itemTitle', () => {
  it('usa a legenda primeiro, ou o arquivo quando pedido', () => {
    const it1 = video('Aula 1 - Boas-vindas', { fileName: 'aula_1.mp4' });
    expect(itemTitle(it1, 'legenda')).toBe('Aula 1 - Boas-vindas');
    expect(itemTitle(it1, 'arquivo')).toBe('aula 1');
  });

  it('cai para a outra fonte quando a preferida está vazia', () => {
    expect(itemTitle(video('', { fileName: 'intro.mp4' }), 'legenda')).toBe('intro');
    expect(itemTitle(video('Só legenda'), 'arquivo')).toBe('Só legenda');
  });

  it('tem um nome padrão para aula e arquivo sem título', () => {
    expect(itemTitle(video(''), 'legenda')).toBe('Aula sem título');
    expect(itemTitle(item('file'), 'legenda')).toBe('Arquivo sem nome');
  });

  it('corta títulos muito longos', () => {
    const t = itemTitle(video('a'.repeat(200)), 'legenda');
    expect(t).toHaveLength(138);
    expect(t.endsWith('…')).toBe(true);
  });
});

describe('numericKey', () => {
  it('junta os números da legenda e do arquivo', () => {
    expect(numericKey(video('Módulo 2 Aula 10', { fileName: 'parte_3.mp4' }))).toEqual([2, 10, 3]);
  });

  it('devolve null quando não há número', () => {
    expect(numericKey(video('Introdução'))).toBeNull();
  });
});

describe('buildOutline: ordem pelos números', () => {
  it('põe "Aula 2" antes de "Aula 10" e os sem número no fim', () => {
    const items = [
      texto('MÓDULO 1'),
      video('Aula 10'),
      video('Aula 2'),
      video('Aula 1'),
      video('Introdução'),
      file('material.pdf'),
    ];
    const o = buildOutline(items, curso({ order: 'numeros' }));

    expect(o.lessons.map((l) => l.title)).toEqual(['Aula 1', 'Aula 2', 'Aula 10', 'Introdução']);
    expect(o.lessons.map((l) => l.n)).toEqual([1, 2, 3, 4]);
    // Sem módulos nesse modo, mesmo com sections ligado.
    expect(o.hasSections).toBe(false);
    expect(o.entries.some((e) => e.type === 'section')).toBe(false);
  });

  it('compara número por número ("Módulo 1 Aula 5" antes de "Módulo 2 Aula 1")', () => {
    const items = [video('Módulo 2 Aula 1'), video('Módulo 1 Aula 5')];
    const o = buildOutline(items, curso({ order: 'numeros' }));
    expect(o.lessons.map((l) => l.title)).toEqual(['Módulo 1 Aula 5', 'Módulo 2 Aula 1']);
  });

  it('desempata pela ordem de postagem', () => {
    const a = video('Aula 3 parte A');
    const b = video('Aula 3 parte B');
    const o = buildOutline(
      [b, a].sort((x, y) => y.id - x.id),
      curso({ order: 'numeros' }),
    );
    expect(o.lessons.map((l) => l.item.id)).toEqual([a.id, b.id]);
  });
});

describe('buildOutline: ordem de postagem com módulos', () => {
  const items = [
    texto('MÓDULO 1 — INTRODUÇÃO'),
    video('Aula 1 - Boas-vindas'),
    file('slides-aula1.pdf'),
    texto('Bom dia pessoal, amanhã tem conteúdo novo!'),
    texto('AVISO IMPORTANTE'),
    texto('Módulo 2: Estruturas'),
    video('Aula 2'),
    texto('Confira o módulo em https://exemplo.com'),
  ];
  const o = buildOutline(items, curso());

  it('transforma textos curtos em módulos e descarta conversa e links', () => {
    expect(o.hasSections).toBe(true);
    const sections = o.entries.filter((e) => e.type === 'section').map((e) => e.type === 'section' && e.title);
    // "AVISO IMPORTANTE" vira módulo, mas fica vazio e é removido.
    expect(sections).toEqual(['MÓDULO 1 — INTRODUÇÃO', 'Módulo 2: Estruturas']);
  });

  it('reconhece títulos de módulos em inglês e espanhol', () => {
    const titulos = [
      'Module 2',
      'chapter 3',
      'Section 1',
      'Unit 5',
      'Week 4',
      'Part 2',
      'Lesson 7',
      'Sección 1',
      'Seccion 2',
      'Lección 3',
      'Leccion 4',
      'Capítulo 5',
      'Capitulo 6',
    ];
    const entradas = titulos.flatMap((titulo) => [texto(titulo), video('Introdução')]);
    expect(buildOutline(entradas, curso()).lessons.map((aula) => aula.section)).toEqual(titulos);
  });

  it('ignora palavras parecidas e lições sem número', () => {
    for (const titulo of ['Department news', 'Partial results', 'Lesson plan', 'Lección de hoy']) {
      expect(buildOutline([texto(titulo), video('Introdução')], curso()).hasSections).toBe(false);
    }
  });

  it('liga o material à aula postada logo antes', () => {
    const [aula1, aula2] = o.lessons;
    expect(aula1.files.map((f) => f.title)).toEqual(['slides-aula1']);
    expect(o.files[0].lessonN).toBe(1);
    expect(aula2.files).toEqual([]);
  });

  it('guarda em qual módulo cada aula está', () => {
    expect(o.lessons.map((l) => l.section)).toEqual(['MÓDULO 1 — INTRODUÇÃO', 'Módulo 2: Estruturas']);
  });

  it('mantém a sequência módulo → aula → material', () => {
    expect(o.entries.map((e) => e.type)).toEqual(['section', 'lesson', 'file', 'section', 'lesson']);
  });

  it('remove módulo que sobra no fim e desliga hasSections se nada sobrar', () => {
    const r = buildOutline([video('Aula 1'), texto('MÓDULO EXTRA')], curso());
    expect(r.entries.map((e) => e.type)).toEqual(['lesson']);
    expect(r.hasSections).toBe(false);
  });

  it('ignora módulos quando a opção está desligada', () => {
    const r = buildOutline(items, curso({ sections: false }));
    expect(r.entries.some((e) => e.type === 'section')).toBe(false);
    expect(r.lessons).toHaveLength(2);
  });

  it('arquivo antes da primeira aula fica sem aula', () => {
    const r = buildOutline([file('ementa.pdf'), video('Aula 1')], curso());
    expect(r.files[0].lessonN).toBeUndefined();
    expect(r.lessons[0].files).toEqual([]);
  });
});

describe('formatação', () => {
  it('fmtDuration', () => {
    expect(fmtDuration(undefined)).toBe('');
    expect(fmtDuration(0)).toBe('0:00');
    expect(fmtDuration(65)).toBe('1:05');
    expect(fmtDuration(3725)).toBe('1:02:05');
  });

  it('fmtTotal', () => {
    expect(fmtTotal(600)).toBe('10 min');
    expect(fmtTotal(5400)).toBe('1h 30min');
  });

  it('fmtSize', () => {
    expect(fmtSize(undefined)).toBe('');
    expect(fmtSize(500)).toBe('500 B');
    expect(fmtSize(1536)).toBe('2 KB');
    expect(fmtSize(5.5 * 1024 * 1024)).toBe('5,5 MB');
  });

  it('extOf usa o nome do arquivo ou o tipo', () => {
    expect(extOf(file('Apostila.PDF'))).toBe('pdf');
    expect(extOf(video('', { mime: 'video/mp4' }))).toBe('mp4');
  });

  it('canOpenInline aceita PDF, imagem e texto', () => {
    expect(canOpenInline(file('a.pdf', { mime: 'application/pdf' }))).toBe(true);
    expect(canOpenInline(file('a.png', { mime: 'image/png' }))).toBe(true);
    expect(canOpenInline(file('a.zip', { mime: 'application/zip' }))).toBe(false);
  });
});
