import { existsSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Lets fixtures resolve `astro-adapter-nitro/*` the way an installed package would. */
export default function setup() {
  const link = fileURLToPath(new URL('../node_modules/astro-adapter-nitro', import.meta.url));
  if (!existsSync(link)) symlinkSync('..', link, 'dir');
}
