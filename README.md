# חשמל ומגנטיות: ספר לימוד חי

An interactive, Hebrew-only course in first-year university electricity and magnetism for physics majors, following
the Hebrew University syllabus of **77102 "חשמל ומגנטיות"** (6 credits, semester B):

- **Electrostatics:** Coulomb's law, flux and Gauss's law in integral and differential form, potential and energy, the curl and conservative fields, Poisson's and Laplace's equations with uniqueness and boundary conditions, conductors and the method of images, capacitance, dipoles and the multipole expansion, and dielectrics.
- **Currents and magnetostatics:** current and the continuity equation, the Drude model, Ohm's and Kirchhoff's laws, the Lorentz force and the Hall effect, magnetism as a relativistic effect, Biot–Savart, Ampère, the vector potential and the magnetic dipole.
- **Electrodynamics:** Faraday's law and inductance, RLC circuits from transients to impedances and resonance, magnetic materials, the displacement current, Maxwell's equations, and electromagnetic waves with the Poynting vector.

It is written for a student who studies alone, with the first-year mechanics course and calculus behind them. It runs on
the platform of [unimech](https://github.com/shaia/unimech) (77101, mechanics), itself built on
[emlab](https://github.com/shaia/emlab), the Bagrut course in electricity and magnetism. emlab is also where most of
the E&M physics engine and figures come from.

Each lesson is laid out as an open book: text on the right page and, on the left, a live figure the student can
touch. The course is built **questions first**: every lesson has a comprehension ladder of questions that climbs from
basic to exam level, and every chapter has multi-part review problems with model solutions. The syllabus asks
students to "use numerical tools to solve problems without a trivial analytic solution". So beside the live figures,
lessons link to **Python notebooks** (`public/notebooks/`) that the student can download or open in Colab.

## Status

- The platform is in place.
- The course map is on the home page: chapters 0–13, 80 lessons and their learning objectives, in `src/course.ts`.
- The question banks and the review problems are being written; lesson 2.2 (Gauss's law, integral form) is the reference lesson.

The syllabus as read, the decisions and the phases are in the working plan (kept outside the repo).

## Running it

Requires Node 22.23.4 or newer.

```sh
npm ci
npm run dev        # http://localhost:4451
npm run build      # static site in dist/
npm run preview    # serve dist/
```

The notebooks need Python 3.12+ and `pip install -r notebooks/requirements.txt`.

## Checks

```sh
npx vitest run         # physics engine and grading logic
npm run lint:content   # bank schema and TeX, question coverage, the ladder, misconceptions, glossary, notebooks
npx astro check        # types
npx playwright test    # end-to-end, against `npm run preview`
python scripts/run-notebooks.py   # executes every notebook; each ends in asserts against an analytic result
```

The build fails on any formula KaTeX rejects and on any lesson or question that breaks its schema.

## Layout

| Path | Holds |
| --- | --- |
| `src/course.ts` | The course map: chapters (with the syllabus items each covers), lessons and learning objectives |
| `src/content/questions/` | Question banks: one YAML file per lesson, plus `bagrut.yaml` (review problems) per chapter |
| `src/content/{misconceptions,glossary,videos}/` | Misconception register, glossary, verified YouTube videos |
| `src/content/lessons/` | Lessons, one MDX file each (`ch<N>/<id>-<slug>.mdx`) |
| `src/content/{workbook,summaries}/` | Per-lesson workbooks and chapter summaries |
| `src/physics/` | The physics engine, pure TypeScript with tests in `tests/physics/` |
| `src/sims/`, `src/figures3d/` | Live figures (Preact + canvas; three.js with a 2D fallback) |
| `public/notebooks/` | Python notebooks, one per lesson that has one (`ch<N>/<id>-<slug>.ipynb`) |
| `src/assessment/` | Question types, the bank schema and grading |
| `src/progress/` | The student's progress, kept in the browser, with export and import |

Progress lives in the student's browser only. The answer keys ship with the page, so the course suits self-study,
not secure testing.

Built with [Astro](https://astro.build), [Preact](https://preactjs.com) and [KaTeX](https://katex.org). The
visual design is inspired by [Every Joule](https://iamtechartist.com/every-joule/).
