# PixelMint Studio asset manifest

All paths below are relative to `public/`. Blank spaces reserve the final media proportions. The build indexes available image files in `src/generated/media.json`.

| Asset | Purpose | Dimensions / ratio | Status |
| --- | --- | --- | --- |
| `brand/pms-logo.png` | Complete supplied studio badge | 1536 × 1536 | Authentic |
| `brand/pms-logo-header.webp` | Header and footer badge | 120 × 120 | Optimised from the supplied badge |
| `brand/favicon.png`, `brand/apple-touch-icon.png` | Browser and device icons | 96 × 96 and 180 × 180 | Derived from the supplied leaf |
| `brand/social-card.png` | Link sharing preview | 1200 × 630 | Studio-branded composition |
| `brand/pixel-leaf.webp` | Static preview of the interactive 3D sculpture | 1050 × 850 | Original render of the site’s geometric model |
| `editorial/leaf-hero.webp`, `editorial/leaf-hero-small.webp` | Homepage botanical sculpture | 1672 × 941 and 860 × 484 | Original generated artwork |
| `projects/ss-builders.webp`, `projects/ss-builders-gallery.webp` | Construction homepage and gallery | 1031 × 895 and 1432 × 895 | Authentic (ssbuildersmvs.com) |
| `projects/draughtsman-studio.webp`, `projects/draughtsman-studio-gallery.webp` | Architecture homepage and Selected Works | 1432 × 895 | Authentic (draughtsmanstudio.com) |
| `projects/archidraft.webp`, `projects/archidraft-gallery.webp` | ARCHI DRAFT platform & Stage 07 Refine view | 1600 × 1000 & gallery | Authentic (archidraft.draughtsmanstudio.com) |
| `projects/anas-portfolio.webp`, `projects/anas-portfolio-gallery.webp` | Founder portfolio & practice view | 1600 × 1000 & gallery | Authentic (anasbio.vercel.app) |
| `invitations/{riyazur-umme,raisa-owaise,riyazur-walima}{,-small}.webp` | Digital invitations showcase (3 live cards) | Portrait + thumbnails | Authentic |
| `films/identity-in-print.{mp4,webp}`, `films/interface-in-motion.{mp4,webp}` | Motion studies and posters | 1152 × 648 | Original eight-second silent films |
| `editorial/team-{creative,engineering,design,growth}.webp` | Team discipline still lifes | 768 × 512 | Original generated artwork |
| `team/*.webp` | Team portrait frames | 900 × 900 | Discipline artwork until real portraits supplied |

## Design archive

The Showcase reads the generated collection in `content/media.manifest.json`. Add source artwork to the sibling logos, posters, thumbnails, visiting cards or motion folders, edit `content/media.overrides.json` and run `npm run assets:ingest`. Responsive image sizes, redacted print copies, video posters and film previews are generated in `public/media/`.

Real portfolio images can use a different filename through the project's `media` field. Team portraits should keep the face in the centre of the crop. The concept projects use editable CSS compositions and do not require external artwork.

## Typography

Geist and Geist Mono are local variable fonts. The Roboto Flex display cut is a condensed Latin subset. The corresponding SIL Open Font License notices are included in `fonts/`.
