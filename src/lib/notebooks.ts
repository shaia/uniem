/**
 * Python notebooks (the syllabus's fourth learning outcome: numerical tools). A notebook is a static file in
 * public/notebooks/ch<N>/<lesson slug>-<name>.ipynb, so it ships with the site as is. This module finds a
 * lesson's notebook at build time and builds its two links: a download from this site, and "open in Colab",
 * which reads the same file from the public GitHub repository.
 *
 * Build time only (node:fs): import it from .astro frontmatter and from scripts, never from an island.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { url } from './url';

/** The public repository Colab opens notebooks from; the deploy branch is master. */
export const NOTEBOOK_REPO = 'shaia/uniem';
export const NOTEBOOK_BRANCH = 'master';

export interface NotebookRef {
  /** lesson id, '2.2' */
  lesson: string;
  /** file name, '2-2-gauss-flux.ipynb' */
  file: string;
  /** path under public/, 'notebooks/ch2/2-2-gauss-flux.ipynb' */
  path: string;
  /** site link for the download */
  href: string;
  /** Google Colab link to the same file in the repository */
  colab: string;
}

const slug = (id: string) => id.replace('.', '-');

/** The notebook of lesson `id`, or null. A lesson has at most one notebook. */
export function notebookFor(id: string, root = process.cwd()): NotebookRef | null {
  const ch = id.split('.')[0];
  const dir = join(root, 'public', 'notebooks', `ch${ch}`);
  if (!existsSync(dir)) return null;
  const prefix = `${slug(id)}-`;
  const file = readdirSync(dir).find((f) => f.startsWith(prefix) && f.endsWith('.ipynb'));
  if (!file) return null;
  const path = `notebooks/ch${ch}/${file}`;
  return {
    lesson: id,
    file,
    path,
    href: url(path),
    colab: `https://colab.research.google.com/github/${NOTEBOOK_REPO}/blob/${NOTEBOOK_BRANCH}/public/${path}`,
  };
}
