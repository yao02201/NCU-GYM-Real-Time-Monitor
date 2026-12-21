import {language, setLanguage, t} from '../i18n.mjs?v=20261221-merch';

function applyLanguage(value, persist = true) {
  setLanguage(value);
  document.documentElement.lang = language === 'zh' ? 'zh-Hant' : 'en';
  document.title = t('merchPageTitle');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-aria]')) node.setAttribute('aria-label', t(node.dataset.i18nAria));
  for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', String(button.dataset.language === language));
  const subject = language === 'zh' ? 'i-GYM 猛男年曆｜預購與募資洽詢' : 'i-GYM Muscle Calendar — Preorder & support';
  const body = language === 'zh' ? '你好！我對猛男年曆有興趣，想了解預購／募資支持方式、售價與出貨資訊。\n\n' : 'Hi! I’m interested in the Muscle Calendar. Please share preorder/support options, pricing, and delivery details.\n\n';
  for (const link of document.querySelectorAll('[data-email-link]')) link.href = `mailto:tim0922319290@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  if (persist) try {localStorage.setItem('i-gym-language', language);} catch {}
}

let initialLanguage = 'en';
try {initialLanguage = localStorage.getItem('i-gym-language') ?? 'en';} catch {}
applyLanguage(initialLanguage, false);
for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => applyLanguage(button.dataset.language));
