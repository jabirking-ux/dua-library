import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

export type SvgIconName =
  | 'actions/add'
  | 'actions/back'
  | 'actions/delete'
  | 'actions/duplicate'
  | 'actions/edit'
  | 'actions/filter'
  | 'actions/upload'
  | 'backup/backup'
  | 'backup/restore'
  | 'branding/app-logo'
  | 'empty-states/empty-favorites'
  | 'empty-states/empty-library'
  | 'empty-states/empty-search'
  | 'navigation/favorites'
  | 'navigation/library'
  | 'navigation/search'
  | 'navigation/settings'
  | 'sections/benefits'
  | 'sections/dua'
  | 'sections/meaning';

const SVG_REGISTRY: Record<SvgIconName, string> = {
  'actions/add': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 5V19" />
  <path d="M5 12H19" />
</svg>`,
  'actions/back': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M15 18L9 12L15 6" />
</svg>`,
  'actions/delete': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3 6H21" />
  <path d="M19 6V20C19 21 18 22 17 22H7C6 22 5 21 5 20V6" />
  <path d="M8 6V4C8 3 9 2 10 2H14C15 2 16 3 16 4V6" />
  <path d="M10 11V17" />
  <path d="M14 11V17" />
</svg>`,
  'actions/duplicate': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <rect x="9" y="9" width="12" height="12" rx="2.5" />
  <path d="M5 15H4.5C3.12 15 2 13.88 2 12.5V4.5C2 3.12 3.12 2 4.5 2H12.5C13.88 2 15 3.12 15 4.5V5" />
</svg>`,
  'actions/edit': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 20H21" />
  <path d="M16.5 3.5A2.121 2.121 0 0 1 19.5 6.5L7 19L3 20L4 16L16.5 3.5Z" />
</svg>`,
  'actions/filter': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4 6H20" />
  <path d="M7 12H17" />
  <path d="M10 18H14" />
</svg>`,
  'actions/upload': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M21 15V19C21 20.1 20.1 21 19 21H5C3.9 21 3 20.1 3 19V15" />
  <path d="M17 8L12 3L7 8" />
  <path d="M12 3V15" />
</svg>`,
  'backup/backup': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 16V4" />
  <path d="M8 8L12 4L16 8" />
  <path d="M4 15V18C4 19.1 4.9 20 6 20H18C19.1 20 20 19.1 20 18V15" />
</svg>`,
  'backup/restore': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 4V16" />
  <path d="M8 12L12 16L16 12" />
  <path d="M4 15V18C4 19.1 4.9 20 6 20H18C19.1 20 20 19.1 20 18V15" />
</svg>`,
  'branding/app-logo': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <rect x="8" y="8" width="104" height="104" rx="28" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-width="2" stroke-opacity="0.16" />
  <path d="M36 86V49C36 35.745 46.745 25 60 25C73.255 25 84 35.745 84 49V86" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.35" />
  <path d="M60 40C56.5 40 53.5 42.3 52.5 45.5C55.2 44.3 58.3 45.2 59.8 47.7C61.3 50.2 60.6 53.4 58.3 55.1C61.7 56.1 65.4 54.4 66.8 51.1C68.2 47.8 66.9 43.9 63.8 42.1C62.6 40.7 61.3 40 60 40Z" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M28 64C39 60.5 50 62 60 68C70 62 81 60.5 92 64V88C81 84.5 70 86 60 92C50 86 39 84.5 28 88V64Z" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M60 68V92" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
  <path d="M37 72.5C43.5 71.2 49.5 72.3 54 75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-opacity="0.6" />
  <path d="M83 72.5C76.5 71.2 70.5 72.3 66 75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-opacity="0.6" />
</svg>`,
  'empty-states/empty-favorites': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <circle cx="60" cy="60" r="48" fill="currentColor" fill-opacity="0.05" />
  <path d="M60 88C60 88 31 69.5 31 48.5C31 38.8 38.6 31.5 48 31.5C53.6 31.5 58.6 34.4 60 38.6C61.4 34.4 66.4 31.5 72 31.5C81.4 31.5 89 38.8 89 48.5C89 69.5 60 88 60 88Z" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.55" />
  <path d="M44 46C45.5 42.5 48.5 40.5 52 40" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.35" />
</svg>`,
  'empty-states/empty-library': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <circle cx="60" cy="60" r="48" fill="currentColor" fill-opacity="0.05" />
  <path d="M26 42C38 38.5 50 40 60 46.5C70 40 82 38.5 94 42V82C82 78.5 70 80 60 86.5C50 80 38 78.5 26 82V42Z" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.55" />
  <path d="M60 46.5V86.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-opacity="0.45" />
  <path d="M36 53C42.5 51.8 48.5 52.8 53 55.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.35" />
  <path d="M36 63C42.5 61.8 48.5 62.8 53 65.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.35" />
  <path d="M84 53C77.5 51.8 71.5 52.8 67 55.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.35" />
  <path d="M84 63C77.5 61.8 71.5 62.8 67 65.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.35" />
</svg>`,
  'empty-states/empty-search': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <circle cx="60" cy="60" r="48" fill="currentColor" fill-opacity="0.05" />
  <circle cx="53" cy="53" r="22" stroke="currentColor" stroke-width="2.2" stroke-opacity="0.55" />
  <path d="M86 86L69 69" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-opacity="0.55" />
  <path d="M44 53H62" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.35" />
</svg>`,
  'navigation/favorites': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 20.5C12 20.5 4 15.2 4 9.2C4 6.4 6.2 4.2 8.9 4.2C10.5 4.2 11.9 5 12 6.2C12.1 5 13.5 4.2 15.1 4.2C17.8 4.2 20 6.4 20 9.2C20 15.2 12 20.5 12 20.5Z" />
</svg>`,
  'navigation/library': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M2 5.5C5.5 4.5 9 5 12 7C15 5 18.5 4.5 22 5.5V18.5C18.5 17.5 15 18 12 20C9 18 5.5 17.5 2 18.5V5.5Z" />
  <path d="M12 7V20" />
</svg>`,
  'navigation/search': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="11" cy="11" r="7" />
  <path d="M20 20L16.1 16.1" />
</svg>`,
  'navigation/settings': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="3" />
  <path d="M19.4 15A1.65 1.65 0 0 0 19.73 16.82L19.79 16.88A2 2 0 1 1 16.96 19.71L16.9 19.65A1.65 1.65 0 0 0 15.08 19.32A1.65 1.65 0 0 0 14 20.85V21A2 2 0 1 1 10 21V20.91A1.65 1.65 0 0 0 8.92 19.38A1.65 1.65 0 0 0 7.1 19.71L7.04 19.77A2 2 0 1 1 4.21 16.94L4.27 16.88A1.65 1.65 0 0 0 4.6 15.06A1.65 1.65 0 0 0 3.07 14H2.92A2 2 0 1 1 2.92 10H3.01A1.65 1.65 0 0 0 4.54 8.92A1.65 1.65 0 0 0 4.21 7.1L4.15 7.04A2 2 0 1 1 6.98 4.21L7.04 4.27A1.65 1.65 0 0 0 8.86 4.6H8.92A1.65 1.65 0 0 0 10 3.07V2.92A2 2 0 1 1 14 2.92V3.01A1.65 1.65 0 0 0 15.08 4.54A1.65 1.65 0 0 0 16.9 4.21L16.96 4.15A2 2 0 1 1 19.79 6.98L19.73 7.04A1.65 1.65 0 0 0 19.4 8.86V8.92A1.65 1.65 0 0 0 20.93 10H21.08A2 2 0 1 1 21.08 14H20.99A1.65 1.65 0 0 0 19.4 15Z" />
</svg>`,
  'sections/benefits': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 3L14.3 8.2L20 9.1L15.8 13L16.9 18.7L12 15.9L7.1 18.7L8.2 13L4 9.1L9.7 8.2L12 3Z" />
</svg>`,
  'sections/dua': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5 19V11C5 7.134 8.134 4 12 4C15.866 4 19 7.134 19 11V19" />
  <path d="M3 19H21" />
  <path d="M12 8.5C10.5 8.5 9.3 9.7 9.3 11.2C9.3 12.7 10.5 13.9 12 13.9C13.1 13.9 14.1 13.2 14.5 12.2C13.4 12.5 12.2 11.9 11.8 10.8C11.5 9.9 11.9 9 12.6 8.6C12.4 8.5 12.2 8.5 12 8.5Z" />
</svg>`,
  'sections/meaning': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4 6H20" />
  <path d="M4 12H16" />
  <path d="M4 18H12" />
</svg>`,
};

export interface SvgIconProps {
  name: SvgIconName;
  size?: number;
  color?: string;
  filled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SvgIcon({
  name,
  size = 24,
  color = '#141A18',
  filled = false,
  style,
}: SvgIconProps) {
  let xml = SVG_REGISTRY[name].replace(/currentColor/g, color);
  if (filled && name === 'navigation/favorites') {
    xml = xml.replace('fill="none"', `fill="${color}"`);
  }

  return <SvgXml xml={xml} width={size} height={size} style={style} />;
}
