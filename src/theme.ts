import { createTheme, virtualColor, type MantineColorsTuple } from '@mantine/core';

/*
 * Paleta do Learngram (o plano completo está em PALETA.md)
 *   #060A10 Noite    #0C1B2A Abismo    #1F3B57 Oceano    #9FB7C9 Névoa    #F2F6F9 Gelo
 * Cor de ação: Névoa no modo escuro, Oceano no claro.
 */

// Névoa: botões e links no modo escuro (índice 5 = #9FB7C9)
const mist: MantineColorsTuple = [
  '#F2F6F9',
  '#E2EAF0',
  '#CBD8E2',
  '#B6C8D6',
  '#A9BFCF',
  '#9FB7C9',
  '#87A1B6',
  '#6F889E',
  '#566E83',
  '#3E5468',
];

// Oceano: botões e links no modo claro (índice 7 = #1F3B57)
const ocean: MantineColorsTuple = [
  '#EEF3F8',
  '#D6E1EB',
  '#AFC3D6',
  '#86A3BF',
  '#5F82A5',
  '#45698E',
  '#2F5072',
  '#1F3B57',
  '#162C42',
  '#0C1B2A',
];

// Superfícies do modo escuro: 0 texto (Gelo), 2 texto secundário, 4 bordas (Oceano),
// 5 hover, 6 cartões e campos (Abismo), 7 fundo da página (Noite).
const dark: MantineColorsTuple = [
  '#F2F6F9',
  '#BCCCD9',
  '#8399AD',
  '#5D7488',
  '#1F3B57',
  '#132A40',
  '#0C1B2A',
  '#060A10',
  '#04070B',
  '#020306',
];

// Cinzas do modo claro, puxados para o mesmo azul: 3 bordas, 6 texto secundário.
const gray: MantineColorsTuple = [
  '#F2F6F9',
  '#E6EDF3',
  '#D9E3EB',
  '#C5D3DF',
  '#9FB7C9',
  '#7F95A8',
  '#5F7489',
  '#43586C',
  '#2C3F52',
  '#0C1B2A',
];

// Exceção: avisos em areia suave (substitui o amarelo padrão).
const yellow: MantineColorsTuple = [
  '#FFF8E6',
  '#FCEDC4',
  '#F7DC94',
  '#F0C866',
  '#E8B847',
  '#E2AE35',
  '#C9962A',
  '#A97C21',
  '#88631A',
  '#6A4D14',
];

const font = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: { light: 7, dark: 5 },
  autoContrast: true,
  colors: {
    mist,
    ocean,
    dark,
    gray,
    yellow,
    brand: virtualColor({ name: 'brand', light: 'ocean', dark: 'mist' }),
  },
  black: '#0C1B2A',
  white: '#FFFFFF',
  fontFamily: font,
  headings: { fontFamily: font, fontWeight: '750' },
  defaultRadius: 'md',
  cursorType: 'pointer',
  components: {
    Button: { defaultProps: { fw: 600 } },
    Card: { defaultProps: { withBorder: true, radius: 'lg' } },
    Paper: { defaultProps: { radius: 'lg' } },
    Tooltip: { defaultProps: { withArrow: true, openDelay: 300 } },
  },
});
