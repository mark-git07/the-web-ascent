# The Web Ascent — Astro mountain portfolio

Astro generates the complete portfolio as static HTML. The homepage includes the header, five chapters, trail controls, accessible dialogs and project details. With JavaScript disabled, the chapters form a scrolling reading page with an illustrated landscape and working links.

The homepage script connects these elements to native browser events, restores saved preferences, and dynamically imports the Three.js scene. The simple view at `/?view=lite` skips the 3D download. No UI framework or hydration runtime is needed.

About, Contact, project descriptions and case studies at `/about/`, `/contact/`, `/projects/` and `/projects/{id}/` share content with the homepage. These routes ship no scripts.

## Develop

Use Node.js 22.23.4+ on the 22.x line, 24.15.0+ on the 24.x line, or 26+. Node.js 24 LTS is recommended. Use npm 9.6.5 or newer.

```sh
npm install
npm start
```

Open http://127.0.0.1:4174/. `npm run dev` is an alias. To use another port, run `npm start -- --port 4176`.

## Build and preview

```sh
npm run build
npm run preview
```

The production output is `dist/`; preview serves it at http://127.0.0.1:4175/. The existing Sites configuration points to this static output. Three.js and all images are bundled locally; the running site needs no API key, external CDN or backend.

## GitHub Actions and Cloudflare Pages

[Code quality and tests](.github/workflows/code-quality-tests.yml) runs when a pull request is opened, reopened or updated with new commits. Two GitHub-hosted runners work in parallel with Node.js 24 and the npm lockfile. New commits cancel any previous checks still running for the same pull request.

- **Code quality** runs `npm run lint`. Oxlint checks the project code and tests, skips vendored Three.js, and fails on warnings.
- **Build and test** runs the engine tests, builds Astro once, and tests the UI and generated HTML. It saves `dist/` as the `site` artifact for seven days.

[Deployment](.github/workflows/deployment.yml) publishes to Cloudflare Pages only after a pull request merges into `master`. A separate runner checks out `master`, builds the site from the lockfile, and publishes only if the checkout matches that merge commit. The PR artifact is available for review. Deployment never runs the PR checks again or uses the PR artifact. Direct pushes, unmerged closures and merges into other branches do not deploy.

The [master ruleset](https://github.com/mark-git07/the-web-ascent/rules/29868309) requires a pull request that is up to date with `master`. Both GitHub Actions checks, **Code quality** and **Build and test**, must pass before merging. No reviewer approval is required. Only the deployment job uses the `production` environment and Cloudflare secrets.

### Merged branch cleanup

[Delete merged branch](.github/workflows/delete-merged-branch.yml) runs independently of deployment when a pull request merges into `master`. It deletes the remote source branch only if it belongs to this repository, is unprotected, and still points to the pull request's last commit. It leaves local branches, forks, the default branch, and unmerged pull requests alone.

The job uses the built-in GitHub Actions token with `contents: write`. No Cloudflare credentials are needed. Keep GitHub’s repository-wide automatic branch deletion setting off if you want cleanup limited to merges into `master`.

### Enable production deployments

1. Use a Cloudflare Pages project with `master` as its production branch. For a new Direct Upload project, sign in with `npx wrangler@4.136.3 login`, then run `npx wrangler@4.136.3 pages project create the-web-ascent --production-branch master`. Replace `the-web-ascent` if necessary. For a Git-connected project, turn off automatic production deployments and set preview branches to **None** in [Cloudflare branch deployment controls](https://developers.cloudflare.com/pages/configuration/branch-build-controls/). This leaves publishing to GitHub Actions.
2. Create a [Cloudflare API token](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/) with **Account → Cloudflare Pages → Edit** scoped to the target account. Copy the account ID from Cloudflare.
3. In GitHub, go to **Settings → Environments** and create `production`. Restrict deployments to the `master` branch where supported. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as environment secrets. Keep the token out of the repository.
4. In **Settings → Secrets and variables → Actions → Variables**, add the **repository variable** `CLOUDFLARE_PAGES_PROJECT` with the exact Pages project name, without the `.pages.dev` suffix. GitHub checks this variable before it enters the production environment.
5. Once the workflows are on `master`, merge a pull request into `master` and open **Actions → Deployment** to see the Pages URL. Remove the repository variable to pause deployments while keeping PR checks active.

To reproduce CI locally from a clean checkout, run `npm ci`, `npm run lint`, `npm test`, then `node --test tests/build/*.test.js`. The last command checks the output already built by `npm test`.

## Source layout

- `src/pages/index.astro`: generated homepage and entry point for progressive enhancement.
- `src/pages/about.astro` and `src/pages/contact.astro`: generated profile and contact information.
- `src/pages/projects/index.astro`: generated project descriptions and case-study links.
- `src/pages/projects/[id].astro`: generated case study for every project in the shared content data.
- `src/layouts/PageLayout.astro`: shared document and page metadata.
- `src/layouts/ReadingLayout.astro`: static header, scrolling content and footer for reading pages.
- `src/reading.css` and `src/components/ProjectArtwork.astro`: reading-page design and local concept illustrations.
- `src/components/*.astro` generate the header, icons, mountain canvas, stories, navigation, and detail panels.
- `src/lib/portfolio.js` connects the rendered chapters and controls to progress, theme and motion preferences.
- `src/lib/dialog.js` manages the native dialog, keyboard focus, clipboard and view selection.
- `src/lib/mountain.js` loads the world, manages pointer input and landmarks, and handles WebGL failure and cleanup.
- `src/lib/content.js`: editable biography, interests, projects and contact information.
- `src/lib/core.js` and `controls.js`: navigation, safe links, gentle pointer/wheel controls and browser lifecycle helpers.
- `src/scene/`: mountain, terrain, hiker and wildlife. Vendored Three.js 0.187.0 and its MIT license live in `src/scene/vendor/`.
- `src/styles.css`: the established responsive appearance and themes.
- `public/assets/`: local hiker and fallback illustrations.
- `astro.config.mjs`: Astro static build.
- `vitest.config.js`: DOM test configuration.
- `dist/`: generated deployment output; edit the source files above, then rebuild.

The page keeps a single scene across chapter changes. It releases event listeners, animation frames, observers and GPU resources on departure, while preserving them when the page enters the browser’s back-forward cache.

## Existing behavior

Drag or scroll to move the smaller hiker uphill; he does not travel automatically. The current overview camera, planted walking gait, full pants, compact boots, gentle input sensitivity, deer and birds are preserved. The deer keep their latest shorter centered front folds, articulated rear hocks and reduced bend angles. No water or floating guide markers are added.

Choose chapters or use arrow keys, Home and End. Open landmarks and sample projects for details; Escape dismisses the dialog and restores focus. The theme control changes the lighting and remembers the choice when browser storage is available. The motion control pauses the hiker and scenery. Reduced-motion preferences stop animation and camera easing.

The help dialog can switch to a simple image view at `?view=lite`. It also appears automatically if WebGL is unavailable or lost. Chapter navigation and all portfolio details remain available there.

## Personalize

Edit `src/lib/content.js` to replace the clearly marked sample projects and biography. Each project's `id` is its URL slug; use a unique, lowercase slug such as `orbit`. Its `description` becomes the reading-page introduction and meta description, `detail` supplies the design approach, and `stack` lists its tools and focus. Set `sample` to `false` when replacing a concept with real work. Rebuild after edits to update the generated pages; the homepage dialogs use the same source.

The `profile` object supplies the About and Contact copy, focus areas and interests. Set `profile.email` to the address you want visitors to see, then rebuild. An empty or invalid address shows the contact notice in both views. A valid address enables the email link. Project links accept complete HTTP/HTTPS URLs only.

## Verify

```sh
npm test
npm run test:build
```

`npm test` runs the engine tests, generates the production HTML, then exercises the homepage script against that HTML in jsdom. The UI tests cover focus, navigation, dialogs, motion preferences, storage and clipboard failures. Scene tests keep the real engine and replace the GPU boundary to check scene ownership, asynchronous cleanup, context loss and browser-cache restoration.

`npm run test:build` generates all seven pages and checks their HTML, navigation, chapter text, metadata, profile and project content with scripts disabled. Use the preview to verify real WebGL rendering.

In a restricted environment that blocks Astro's global telemetry settings directory, prefix Astro commands with `ASTRO_TELEMETRY_DISABLED=1`, for example `ASTRO_TELEMETRY_DISABLED=1 npm run test:build`.

`.openai/hosting.json` preserves this Site’s identity, static output directory and private audience when publishing.
