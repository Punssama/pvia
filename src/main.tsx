import '@fontsource-variable/nunito';
import {createRoot} from 'react-dom/client';
import {App} from './App';
import {initialLang, setLang} from './lib/i18n';
import './style.css';

setLang(initialLang());
createRoot(document.getElementById('root')!).render(<App />);
