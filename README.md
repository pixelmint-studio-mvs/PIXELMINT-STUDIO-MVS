# PixelMint Studio MVS

A responsive studio portfolio built around Media and Visual Systems, the official PixelMint badge and a draggable, keyboard-operable 3D mint leaf. The interface uses locally hosted fonts and a WebGL leaf with canvas and static-image fallbacks. Two original eight-second films, screenshot case studies and four discipline still lifes anchor the homepage. It also includes service comparison, design archive, team, ARCHI DRAFT preview, six-step project planner, PixelMint Society and AI Creative Arena.

## Run the website

Use Node.js 24 LTS with npm. From the project directory run:

```sh
npm ci
npm run dev
```

The development server prints the local address. To validate and serve the production export:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

The production server defaults to http://127.0.0.1:3000. Set `HOST` and `PORT` to change the bind address. Serve `out/` from the root of a static host, or run the included Node server. The included local server serves clean routes, status-code redirects, static headers and a custom 404. Netlify and Cloudflare Pages can use the exported `_headers` and `_redirects`. For a GitHub Pages project subpath, configure a custom domain at its root or adapt and verify the root-relative asset and link paths first.

The downloadable package includes a prebuilt `out/` directory. On Node 24 it can also be previewed immediately with `node scripts/serve.mjs`, without installing dependencies. Git stores reproducible source. The build output is ignored by Git.

## Routes

| Area | Pages |
| --- | --- |
| Studio | Home, Services, Work, Showcase, About, Contact, Privacy, Terms |
| Portfolio | Seven case-study pages under `/work/<slug>/`, with three original concepts explicitly identified |
| Upcoming | `/work/archi-draft/` covers CAD workflows, Student Academy and its integrated PIXMINT BOT 2.0 assistant |
| Society | Overview, registration, exam, status, portal login, portal, verification, privacy and terms |
| Arena | Overview, registration, rules, submissions and gallery |

The application pre-renders every public page, with page-specific metadata, social cards, sitemap and robots directives. Personal workflows use no-index directives. Canonical and sharing URLs use `NEXT_PUBLIC_SITE_URL`. Set it to the actual public domain before a public release. Search indexing and admission decisions are separate from access control.

## Project structure

| Location | Responsibility |
| --- | --- |
| `src/app` | Next.js App Router, layouts, clean routes, metadata, design tokens and responsive styles |
| `src/components` | Navigation, reusable sections, 3D interaction, accessible archive viewer, filters, planner and community workflows |
| `src/lib/sculpture.ts` | Geometry, WebGL lighting and a canvas fallback for the interactive models |
| `src/config/site.ts` | Brand, public contacts, team, services, process and FAQs |
| `src/config/projects.ts` | Real projects, concept classification and upcoming work |
| `src/config/community.ts` | Public programme information, integration URLs, budget options, verification flags and archive manifest |
| `public/brand` and `public/fonts` | Official logo, derivatives, render fallback, sharing image, typefaces and font licences |
| `server` | Optional Node/SQLite backend, private registrations, cookie sessions, exams, artwork submissions and certificate lookup |
| `scripts` | Media discovery, static export finalisation and production server |

## Adding artwork

Use [ASSET-MANIFEST.md](ASSET-MANIFEST.md) for filenames, placement and recommended proportions. The build discovers images that exist on disk. Missing client artwork keeps its reserved space. The three concept study covers and the interactive brand model are studio-site graphics. They are identified independently of real client work.

For archive pieces add the image **and** its approved title, category and descriptive alt text in `archiveSlots`. Rebuild after a content change. Unverified testimonials, statistics and price records are omitted. Historical quote text and exact archive source filenames were unavailable. Supply authorised originals before publishing them. Instagram is hidden until the studio confirms its official account.

## Enquiries

The planner validates six stages and shows a full review. The default flow opens the visitor’s email client after consent, or copies the brief for WhatsApp. A visitor sends the message in their chosen app. No enquiry database or mail delivery service is presumed.

For direct submission set `NEXT_PUBLIC_CONTACT_ENDPOINT` before building. Use an HTTPS endpoint under the studio’s control. It receives the reviewed fields, selected services and consent as JSON. It must validate input, apply its own abuse controls and return success only after accepting the enquiry. Private API keys belong on that endpoint.

## Society and Arena

The default static build displays honest closed or offline states. No production intakes, dates, actual student records, approved certificate register, prizes or private service credentials were supplied.

There are two supported ways to connect the workflows:

1. Set the corresponding managed HTTPS service URLs in `src/config/community.ts` and rebuild. These links hand off to the studio’s approved provider.
2. Serve the included Node API on the same origin. Set `NEXT_PUBLIC_COMMUNITY_API=/api/community` at **build time**. Set `COMMUNITY_ENABLED=1`, `COMMUNITY_DATA_DIR` to an absolute private directory outside the web root, and `PUBLIC_ORIGIN` to the exact public HTTPS origin at **runtime**. The server creates a private SQLite database and an artwork directory. Provide persistent storage, backups and TLS through the hosting platform. Static-only hosts require an external managed service for these workflows.

The private catalogue defaults to `server/programmes.json` with empty arrays. Set `COMMUNITY_CONFIG` to a private configuration file outside the repository for live content. Each programme requires a unique `id`, `name` and `open` flag. Optional `starts` and `ends` use ISO timestamps. Society records can include `modules`, `announcements` and a private `exam` object with `title`, optional `minutes`, and `questions` containing `id`, `prompt`, `choices` and a zero-based `correct` answer. Publish matching approved descriptions in the public catalogue. Keep answer keys and personal records out of Git and `public/`.

Registration issues a random reference and a separate one-time-displayed private access key. Applicants use their registered email and access key to sign in. Cookies expire after eight hours. The application reference alone grants no access. This is a possession-based sign-in and does not verify mailbox ownership. The studio should verify a student's identity before assigning an exam or enrolling them.

Staff administer records in restricted server-side storage or their existing administrative service. There is no public administrative interface. Authorised staff set the member status to `Examination pending` to enable the exam, or `Selected` to unlock course modules. The exam snapshots its questions at first access, persists answers and grades the saved attempt on final submission. Staff decide admissions independently. The portal reads assigned modules, progress records and certificates. Staff issue certificate records with an unpredictable reference and a status such as `Valid` or `Revoked`.

Arena submissions require a registered participant, an open challenge, a declared original work, and AI disclosure. The service accepts one private PNG, JPEG or WebP upload up to 5 MB per participant registration. An existing submission returns its original receipt on retry. Staff review submitted files and participant permission before adding an item to the public gallery. Uploads remain outside the public document root.

## Release configuration

Copy `.env.example` to `.env.local` for Next.js build-time settings. Supply Node runtime variables through your host, shell, or `node --env-file=.env.local scripts/serve.mjs`. The static bundle cannot read server secrets. Review the draft policy text, course information, pricing and publication permissions before opening the relevant programmes.

The Git destination supplied for this project is https://github.com/pixelmint-studio-mvs/PIXELMINT-STUDIO-MVS. Use an authorised account and reconcile any existing remote history before pushing. The static export can be deployed independently of the source repository.
