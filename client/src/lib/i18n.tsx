import { createContext, ReactNode, useContext, useState } from 'react';

export type Lang = 'en' | 'hi';

const DICT: Record<string, { en: string; hi: string }> = {
  Overview: { en: 'Overview', hi: 'सारांश डैशबोर्ड' },
  'Cases & FIRs': { en: 'Cases & FIRs', hi: 'प्रकरण एवं एफआईआर' },
  Reports: { en: 'Reports', hi: 'रिपोर्ट्स' },
  'Import workbook': { en: 'Import workbook', hi: 'एक्सेल आयात' },
  'Export records': { en: 'Export records', hi: 'एक्सेल निर्यात' },
  'Master data': { en: 'Master data', hi: 'मास्टर डेटा' },
  'Users & roles': { en: 'Users & roles', hi: 'उपयोगकर्ता एवं भूमिकाएँ' },
  'Audit trail': { en: 'Audit trail', hi: 'ऑडिट लॉग' },
  'Global search…': { en: 'Global search…', hi: 'सभी रिकॉर्ड खोजें…' },
  'Operational Overview': { en: 'Operational Overview', hi: 'संचालन डैशबोर्ड' },
  'New record': { en: 'New record', hi: 'नया रिकॉर्ड' },
  'Case Wizard': { en: 'Case Wizard', hi: 'केस विज़ार्ड' },
  'Export filtered': { en: 'Export filtered', hi: 'फ़िल्टर निर्यात' },
  WORKSPACE: { en: 'WORKSPACE', hi: 'कार्यक्षेत्र' },
  'RECORD MODULES': { en: 'RECORD MODULES', hi: 'रिकॉर्ड मॉड्यूल' },
  ADMINISTRATION: { en: 'ADMINISTRATION', hi: 'प्रशासन' },
  'Sign in to Casebook': { en: 'Sign in to Casebook', hi: 'केसबुक में लॉगिन करें' },
  'Two-Factor Verification': { en: 'Two-Factor Verification', hi: 'द्वि-चरणीय सत्यापन' },
};

const I18nCtx = createContext<{
  lang: Lang;
  toggleLang: () => void;
  t: (key: string) => string;
}>({
  lang: 'en',
  toggleLang: () => {},
  t: (k) => k,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(
    () => (localStorage.getItem('casebook-lang') === 'hi' ? 'hi' : 'en')
  );

  function toggleLang() {
    const next: Lang = lang === 'en' ? 'hi' : 'en';
    localStorage.setItem('casebook-lang', next);
    setLang(next);
  }

  function t(key: string): string {
    return DICT[key]?.[lang] || key;
  }

  return <I18nCtx.Provider value={{ lang, toggleLang, t }}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  return useContext(I18nCtx);
}
