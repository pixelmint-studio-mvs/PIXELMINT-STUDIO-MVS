import { StudioCopy } from './StudioCopy';
import { Compass, FileSearch, LifeBuoy, MessagesSquare, Smartphone, SwatchBook } from 'lucide-react';
import { reasons } from '@/config/site';
import { Label } from './Studio';
import './why-pixelmint.css';

const icons = {
  compass: Compass,
  swatches: SwatchBook,
  phone: Smartphone,
  search: FileSearch,
  conversation: MessagesSquare,
  support: LifeBuoy,
};

export function WhyPixelMint() {
  return (
    <section id="why-pixelmint" className="why-studio section" aria-labelledby="why-studio-heading">
      <div className="wrap">
        <Label>Why PixelMint</Label>
        <h2 id="why-studio-heading"><StudioCopy slot="why">How we <em>work.</em></StudioCopy></h2>
        <div className="why-principles">
          {reasons.map(([symbol, title, description]) => {
            const Icon = icons[symbol];
            return (
              <article key={symbol} className={symbol === 'compass' ? 'why-principle why-strategy' : 'why-principle'}>
                <div className="why-symbol" aria-hidden="true">
                  <Icon strokeWidth={symbol === 'compass' ? 1 : 1.55} />
                </div>
                <div className="why-copy">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
