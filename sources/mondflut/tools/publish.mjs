// Kopiert das Spiel (ohne Tests und Vertrag) nach public/mondflut und docs/mondflut.
import { cp, mkdir, rm } from 'node:fs/promises';

const source = new URL('../', import.meta.url);
const root = new URL('../../../', import.meta.url);

for (const target of ['public/mondflut/', 'docs/mondflut/']) {
  const directory = new URL(target, root);
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  for (const entry of ['index.html', 'styles.css', 'src']) {
    await cp(new URL(entry, source), new URL(entry, directory), { recursive: true });
  }
  console.log(`veröffentlicht: ${target}`);
}
