export type Lang = 'vi' | 'en';
const KEY = 'my-via-lang';
let current: Lang = 'vi';

export const getLang = () => current;
export const setLang = (lang: Lang) => {
  current = lang;
  document.documentElement.lang = lang;
};
export const saveLang = (lang: Lang) => localStorage.setItem(KEY, lang);
/** Ngôn ngữ đã chọn, hoặc theo trình duyệt ở lần mở đầu tiên. */
export const initialLang = (): Lang => {
  const saved = localStorage.getItem(KEY);
  if (saved === 'vi' || saved === 'en') return saved;
  return navigator.language.startsWith('vi') ? 'vi' : 'en';
};

/** Hai bản dịch nằm cạnh nhau tại chỗ dùng. App vẽ lại toàn bộ khi đổi ngôn ngữ. */
export const t = (vi: string, en: string) => (current === 'vi' ? vi : en);

/** Nhãn tiếng Anh hay gặp trong file của hãng. */
const VENDOR: Record<string, string> = {
  Lighting: 'Đèn', Backlight: 'Đèn phím', Underglow: 'Đèn gầm', Brightness: 'Độ sáng',
  Effect: 'Hiệu ứng', 'Effect Speed': 'Tốc độ', Color: 'Màu', General: 'Chung', Audio: 'Âm thanh',
};
export const vendor = (label: string) => (current === 'vi' ? (VENDOR[label] ?? label) : label);
