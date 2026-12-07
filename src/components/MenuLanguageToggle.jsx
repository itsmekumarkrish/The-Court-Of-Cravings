import React from 'react';
import { useMenuLanguage } from '../utils/menuLanguage';

const LANG_OPTIONS = [
  { value: 'en', label: 'EN', title: 'English Menu' },
  { value: 'kn', label: 'ಕನ್ನಡ', title: 'Kannada Menu (ಕನ್ನಡ)' }
];

/**
 * Compact segmented switch [ EN | ಕನ್ನಡ ] placed beside search / view controls.
 */
export default function MenuLanguageToggle({ idPrefix = 'menu' }) {
  const [lang, setLang] = useMenuLanguage();

  return (
    <div
      className="view-mode-toggle lang-mode-toggle"
      role="group"
      aria-label="Menu language"
    >
      {LANG_OPTIONS.map(({ value, label, title }) => {
        const isActive = lang === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setLang(value)}
            className={`view-mode-btn lang-mode-btn ${isActive ? 'active' : ''}`}
            title={title}
            aria-pressed={isActive}
            id={`${idPrefix}-lang-${value}-btn`}
          >
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
