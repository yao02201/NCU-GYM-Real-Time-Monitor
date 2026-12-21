import {language, setLanguage, t} from '../i18n.mjs?v=20261221-merch-offer';

function applyLanguage(value, persist = true) {
  setLanguage(value);
  document.documentElement.lang = language === 'zh' ? 'zh-Hant' : 'en';
  document.title = t('merchPageTitle');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-aria]')) node.setAttribute('aria-label', t(node.dataset.i18nAria));
  for (const node of document.querySelectorAll('[data-i18n-alt]')) node.setAttribute('alt', t(node.dataset.i18nAlt));
  for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', String(button.dataset.language === language));
  const subject = language === 'zh' ? 'i-GYM 猛男年曆｜預購與募資洽詢' : 'i-GYM Muscle Calendar — Preorder & support';
  const body = language === 'zh' ? '你好！我想洽詢猛男年曆預購（定價 NT$299，七折優惠 NT$209.3），請提供規格、出貨與支持企劃的資訊。\n\n' : 'Hi! I’m interested in preordering the Muscle Calendar (list price NT$299, preorder price NT$209.3, 30% off). Please share specifications, delivery details, and support options.\n\n';
  for (const link of document.querySelectorAll('[data-email-link]')) link.href = `mailto:tim0922319290@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  if (persist) try {localStorage.setItem('i-gym-merch-language', language);} catch {}
}

let initialLanguage = 'zh';
try {initialLanguage = localStorage.getItem('i-gym-merch-language') ?? 'zh';} catch {}
applyLanguage(initialLanguage, false);
for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => applyLanguage(button.dataset.language));
