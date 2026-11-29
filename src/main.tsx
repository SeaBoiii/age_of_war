import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/800.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/alegreya-sans/400-italic.css';
import '@fontsource/lilita-one/400.css';
import './index.css';
import './styles/skin.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(<App />);
