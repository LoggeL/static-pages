// Einstieg der Seite. Der Plan startet sofort; 2,5D, 3D, Scan, Dialoge und Tour kommen erst bei Bedarf.
import './ui/style.css';
import { boot } from './app/boot.js';
import { showFatal } from './ui/toast.js';

boot().catch((err) => {
  console.error(err);
  showFatal('Die Seite konnte nicht gestartet werden.', String(err?.message || err));
});
