# Mudrolíno

**Make a little screen time a moment of discovery.** Mudrolíno combines playful learning with a parent's familiar voice, inviting children to participate, explore, and learn.

An educational web app for preschoolers, with twenty-one touch-friendly games across literacy, numeracy, and logic, spoken instructions, parent-recorded audio, research-backed parent game guides, and printable worksheets. Built with React and TypeScript; family content stays on the device.

**[Try Mudrolíno](https://mudrolino.vercel.app)** · [Engineering decisions](docs/engineering-decisions.md) · [Run locally](#run-locally)

## Why I built it

I built Mudrolíno for my son. He loves playing—and keeps learning faster than I can add new challenges. The app is also used by a small circle of close friends, and I'm preparing to share it more widely.

We try to limit our children's screen time. When a screen is part of the day, I want it to offer something they can take part in. Letting a parent record the instructions and encouragement began as my hypothesis about making that experience more personal.

## A look inside

<img src="docs/images/home.png" alt="Mudrolíno home screen with twenty-one games grouped into literacy, numeracy, and logic, alongside the bear companion" width="900">

| Build a word from syllables | Record familiar encouragement |
| --- | --- |
| <img src="docs/images/syllable-assembly.png" alt="Syllable assembly game with the first syllable of voda placed and the remaining tile ready to tap" width="300"> | <img src="docs/images/parent-recordings.png" alt="Parent content screen with praise phrases and playback and microphone controls" width="300"> |

Screenshots show the Slovak UI. [Capture provenance](docs/images/manifest.json) records the source revision, build mode, seed, and viewport for each image.

## What the app offers

- **Twenty-one games in three categories** covering literacy (letters, syllables, words), numeracy (numbers, counting, comparison, addition), and logic (patterns, classification, matrices, mazes, mirror symmetry, visual coding, mental rotation, rule-switching, deductive clues, and sequencing). A game card starts play directly; instructions are spoken so children can participate before they can read, with gentle visual animations and progressive hints after the third wrong try.
- **A parent's own voice & research-backed guides:** record prompts and praise, add custom words, adjust game settings, and read how each game develops a child's skills alongside verified academic publications and curriculum links—available in the parent area and directly from inside any game behind the arithmetic parent gate. Custom recordings take priority over bundled audio and speech synthesis.
- **Local-first family content:** words and settings use local storage; recordings use IndexedDB. Export and merge-restore backups to move them between devices, without accounts or automatic cloud sync.
- **An installable PWA:** core games work offline after caching. The optional 3D bear companion sits in the game top bar beside the round counter and has a bundled still for reduced motion, offline use, or unavailable rendering.
- **Printable worksheets:** generate A4 activities from six games, using the same settings and content rules as on screen; print them or download a PDF.
- **Slovak and Czech:** switch language in the parent area, with first-run browser detection. Czech copy/content review and bundled recordings remain in progress; missing clips fall back to speech synthesis in the active language.

<details>
<summary>All twenty-one games</summary>

| Category | Game | Activity |
| --- | --- | --- |
| Literacy | Čítaj písmenká | Hear a letter and find its card. |
| Literacy | Čítaj slabiky | Hear a syllable and identify it. |
| Literacy | Čítaj slová | Match a syllabified word to a picture. |
| Literacy | Prvé písmenko | Choose the first letter of a spoken word. |
| Literacy | Skladaj slabiky | Arrange syllable tiles to build a word. |
| Literacy | Doplň slabiku | Choose the missing syllable. |
| Literacy | Doplň písmeno | Fill the missing letters in order. |
| Numeracy | Čítaj čísla | Hear a number and find its numeral. |
| Numeracy | Spočítaj predmety | Count objects and choose the number. |
| Numeracy | Viac alebo Menej | Compare two quantities. |
| Numeracy | Sčítaj | Add two groups of objects. |
| Logic | Dokonči rad | Continue a repeating, growing, or transferred pattern. |
| Logic | Čo nepatrí? | Spot the item that does not share the group's rule. |
| Logic | Čo patrí do okienka? | Complete a 2×2 or 3×3 relational matrix. |
| Logic | Bludisko | Guide the bear through a maze (touch drag, D-pad, or arrow keys; key & gate on hard). |
| Logic | Zrkadlo | Complete a symmetrical pixel pattern across the mirror axis. |
| Logic | Naviguj medvedíka | Program a sequence of arrows to reach the goal and debug collisions. |
| Logic | Otoč diel | Pick the rotated shape that fits the cutout without flipping. |
| Logic | Zmeň pravidlo! | Switch between matching by color and matching by shape (DCCS). |
| Logic | Detektív | Eliminate suspects using positive and negative visual/spoken clues. |
| Logic | Zoraď postupnosť | Order objects by size or arrange picture-story events in sequence. |

</details>

## How I build it

**Mudrolíno is developed entirely with coding agents.** I direct the product, define design and quality constraints, and evaluate the resulting experience through testing and use. Agents implement the code and supporting tooling.

I enjoy using [Matt Pocock's skills and engineering workflow](https://github.com/mattpocock/skills) to structure my work with coding agents. Earlier in this project, I used [obra/superpowers](https://github.com/obra/superpowers) for planning, implementation, and review.

As features accumulated, the controls and implementation became inconsistent. I pushed for shared components and a consistent design system, kept accounts in the backlog to make the initial scope achievable, and introduced automated quality checks to support continued development.

| Decision | What it means in this project |
| --- | --- |
| Reuse controls across games | Shared UI primitives, a common game shell, and a development component gallery keep styling, interaction, and accessibility behavior aligned. |
| Keep the first version local-first | No account setup or application backend for family content; explicit backups cover transfers while automatic sync remains future work. |
| Check behavior before accepting changes | Unit tests cover session/audio/data rules; browser profiles cover interaction, layout, accessibility, persistence, and offline behavior. |
| Evaluate generated 3D assets in the app | Meshy supplied the accepted bear model and rig; unsuitable stock motion was replaced with Blender-authored animation. The renderer stays lazy and optional. |

The [engineering case study](docs/engineering-decisions.md) explains the tradeoffs, rejected approaches, and links to implementation and tests.

## Stack and code map

React 19 · TypeScript · Vite · Tailwind CSS v4 · Radix UI · Motion · React Router · Three.js / React Three Fiber · Vitest · Playwright / axe-core · vite-plugin-pwa

| Area | Entry point |
| --- | --- |
| Routes, parent area, and game guides | [`src/App.tsx`](src/App.tsx), [`src/parent/`](src/parent/) |
| Game registration and shared game loops | [`gameCatalog.tsx`](src/shared/gameCatalog.tsx), [`FindItGame.tsx`](src/shared/components/FindItGame.tsx), [`src/shared/game/logic/`](src/shared/game/logic/) |
| Session lifecycle and timing | [`gameSessionController.ts`](src/shared/game/gameSessionController.ts) |
| Shared controls and component gallery | [`src/shared/ui/`](src/shared/ui/), [`src/shared/game/`](src/shared/game/) |
| Localized content and audio playback | [`contentRegistry.ts`](src/shared/contentRegistry.ts), [`audioManager.ts`](src/shared/services/audioManager.ts) |
| Backup and merge rules | [`src/shared/services/userData/`](src/shared/services/userData/) |
| Companion and lazy 3D renderer | [`src/avatar/`](src/avatar/) |
| Worksheets and PWA configuration | [`src/worksheets/`](src/worksheets/), [`pwaConfig.ts`](src/pwa/pwaConfig.ts) |

## Run locally

Use Node.js **22 (22.12+)**, **24**, or **26+** and npm.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The dev server binds to `0.0.0.0`, so it is also reachable on the local network. No credentials are needed to play the core games.

Optional feedback and production monitoring settings are documented in [`.env.example`](.env.example). The published bear loads from Vercel Blob. Authoring sources and evidence are retained only in the owner's [local MacBook archive](docs/local-archive.md); they are optional for app development. Existing R2 recovery covers 3D files only. See the [avatar workflow](docs/avatar-workflow.md).

For browser checks, install the matching browsers once after `npm ci` or a Playwright upgrade:

```bash
npm run setup:browsers
```

## Verification

| Command | Scope |
| --- | --- |
| `npm run lint` | TypeScript checks and ESLint. |
| `npm run test:unit` | Behavioral unit tests for sessions, audio, data, policies, and tooling. |
| `npm run verify:edit` | Lint, unit, pure checks, and audio inventory; selects browser suites from changed files. |
| `npm run verify:integration` | Functional browser contracts, representative geometry, development lifecycle, and production build/bundle checks. |
| `npm run verify:release` | Integration plus the full viewport matrix, WebKit, real media, offline/production checks, and strict audio inventory. |
| `npm run build` | Production output in `dist`; test builds use `dist-e2e`. |

Local authoring checks are separate: `npm run archive:verify` validates the
preserved snapshot, `npm run archive:link` connects the ignored authoring paths,
and `npm run archive:test` requires the private catalog/model evidence. Ordinary
unit tests use portable fixtures and do not require that archive.

**Current release limitation:** bundled recordings are still pending. Development accepts only the declared omissions and uses TTS fallback; strict audio/release verification remains failing until every recording is present. Earlier releases have explicit, recorded exceptions. A passing development profile does not establish release readiness.

Verification reports and traces stay under ignored artifact directories. Screenshot capture uses a seed and produces originals, review copies up to 320px wide, and a manifest:

```bash
# Against a running test-build preview:
npm run shots -- --base=http://127.0.0.1:4173 --seed=42 --scene=assembly-placed --viewport=phonePortrait
```

## Next experiments

The bear is a working proof of concept for learning the 3D model and animation pipeline. The longer-term hypothesis is a tutor with a parent's face and dress-up interactions. Parent avatars, wardrobe selection, rewards, and possible paid customization remain future work.

See the [documentation map](docs/README.md) for current guidance and history, [domain glossary](CONTEXT.md) for app vocabulary, [roadmap](ROADMAP.md) for priorities, and [engineering case study](docs/engineering-decisions.md) for implementation decisions. [AGENTS.md](AGENTS.md) defines contribution and verification conventions. When changing shared controls, update their development/test `/ui-kit` examples too.

## Disclaimer

This is a personal project. The views, code, and opinions expressed here are my own and do not represent those of my current or past employers.

## License

This project is licensed under the [MIT License](LICENSE).
