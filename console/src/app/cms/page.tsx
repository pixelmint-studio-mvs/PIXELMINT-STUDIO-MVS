import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import fallbackStudioImages from '../../generated/studio-images.json';
import { ConsoleShell } from '../../components/ConsoleShell';
import { WebsiteCmsView } from '../../components/WebsiteCmsView';

function studioImages(): string[] {
  const base = path.resolve(process.cwd(), '../public');
  if (!existsSync(base)) {
    return fallbackStudioImages;
  }
  const found = ['hero', 'brand', 'editorial', 'programmes', 'invitations', 'projects', 'media'].flatMap((dir) => {
    const dirPath = path.join(base, dir);
    if (!existsSync(dirPath)) return [];
    return readdirSync(dirPath, { recursive: true, encoding: 'utf8' })
      .filter((name) => /\.(webp|png|jpe?g|avif)$/i.test(name))
      .map((name) => '/' + dir + '/' + name.split(path.sep).join('/'));
  });
  return found.length > 0 ? found.sort() : fallbackStudioImages;
}

export default function ConsoleCmsPage() {
  return (
    <ConsoleShell
      title="Website CMS"
      subtitle="Operate site settings, FAQs, portfolio items, and owner-verified testimonials & statistics."
      requiredPermission="cms.write"
    >
      <WebsiteCmsView images={studioImages()} />
    </ConsoleShell>
  );
}
