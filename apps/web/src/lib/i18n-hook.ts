import { useCallback } from 'react';
import { productName, translate } from './i18n';
import { useUiStore } from '../store/ui';

export function useI18n() {
  const locale = useUiStore((state) => state.locale);
  const setLocale = useUiStore((state) => state.setLocale);
  const t = useCallback((key: string) => translate(locale, key), [locale]);
  return { locale, setLocale, t, productName: productName[locale] };
}
