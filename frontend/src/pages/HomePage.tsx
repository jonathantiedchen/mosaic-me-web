import { useEffect } from 'react';
import { ConfigPanel } from '../components/ConfigPanel';
import { ResultsTabs } from '../components/ResultsTabs';
import { FeedbackButton, FeedbackForm } from '../components/FeedbackWidget';
import { DownloadsCard } from '../components/DownloadsCard';
import { SaveCard } from '../components/SaveCard';
import { SavedMosaics } from '../components/SavedMosaics';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { AlertCircle, Github } from 'lucide-react';
import { useMosaic } from '../hooks/useMosaic';

const SHOWCASE = [
  { src: '/showcase/living-room.jpg', title: 'Above the sofa', note: '48 × 48 studs, 38 cm' },
  { src: '/showcase/leaning.jpg', title: 'Leaning against the wall', note: '48 × 48 studs, 38 cm' },
];

const STEPS = [
  { title: 'Upload a photo', text: 'Any picture works. Choose a size from 26 to 102 cm and square or round plates.' },
  { title: 'Preview and tweak', text: 'See it in real rooms or in 3D, and repaint single studs in the editor.' },
  { title: 'Order and build', text: 'Download instructions and a parts list for LEGO Pick-a-Brick or BrickLink.' },
];

export function HomePage() {
  const { error, mosaicData } = useMosaic();
  const hasResults = !!mosaicData;

  // The page swaps completely, so start at its top instead of wherever the last one was scrolled to
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [hasResults]);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader>
        <FeedbackButton />
        <a
          href="https://github.com/jonathantiedchen/mosaic-me-web"
          target="_blank"
          rel="noopener noreferrer"
          className="link-quiet"
        >
          <Github className="w-4 h-4" strokeWidth={1.75} />
          GitHub
        </a>
      </SiteHeader>

      <main className={`flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 pb-20 sm:pb-28 ${hasResults ? 'pt-4 sm:pt-6' : 'pt-8 sm:pt-14'}`}>
        {error && (
          <div role="alert" className="mb-8 rounded-panel bg-error/20 p-5 flex items-start gap-3.5">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-error-light" strokeWidth={1.75} />
            <div>
              <p className="font-semibold text-text-primary">Something went wrong</p>
              <p className="text-callout mt-0.5 text-text-subtle">{error}</p>
            </div>
          </div>
        )}

        {!hasResults ? (
          <>
            {/* Hero: one message, one action, and the thing you will get */}
            <section className="grid gap-12 lg:gap-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] items-center">
              <div>
                <h1 className="font-serif text-display">
                  Turn photos into <em className="text-accent">LEGO</em> art.
                </h1>
                <p className="text-lead text-text-secondary mt-6 mb-8 max-w-[30rem]">
                  Upload a photo and get a buildable mosaic, a preview of it in your home,
                  and the parts list to order it. Free, instant and without an account.
                </p>
                <ConfigPanel />
              </div>
              <figure className="m-0">
                <img
                  src="/showcase/shelf.jpg"
                  alt="A 48 × 48 LEGO mosaic on a picture ledge next to a vase"
                  width={1000}
                  height={750}
                  className="w-full h-auto lg:aspect-[4/5] object-cover object-[14%_50%] block rounded-panel"
                />
                <figcaption className="mt-3 text-caption text-text-muted">On a picture ledge. 48 × 48 studs, 38 cm</figcaption>
              </figure>
            </section>

            <SavedMosaics />

            {/* Showcase: real renders at true scale sell the idea */}
            <section className="mt-24 sm:mt-36" aria-labelledby="showcase-title">
              <div className="max-w-xl mb-8 sm:mb-10">
                <h2 id="showcase-title" className="font-serif text-title">Real rooms. True scale.</h2>
                <p className="text-text-secondary mt-3">
                  Every mosaic is previewed in real interior photos at its actual size, so you know how it will look before ordering a single brick.
                </p>
              </div>
              <div className="grid gap-8 sm:gap-6 sm:grid-cols-2">
                {SHOWCASE.map(({ src, title, note }) => (
                  <figure key={src} className="m-0">
                    <img
                      src={src}
                      alt={`A 48 × 48 LEGO mosaic ${title.toLowerCase()}`}
                      width={1000}
                      height={750}
                      loading="lazy"
                      className="w-full h-auto block rounded-panel"
                    />
                    <figcaption className="mt-3 text-caption text-text-muted">{title}. {note}</figcaption>
                  </figure>
                ))}
              </div>
            </section>

            <section className="mt-24 sm:mt-36" aria-labelledby="steps-title">
              <h2 id="steps-title" className="font-serif text-title mb-8 sm:mb-10">From photo to wall</h2>
              <ol className="grid gap-8 sm:gap-10 sm:grid-cols-3">
                {STEPS.map(({ title, text }, i) => (
                  <li key={title} className="flex sm:block gap-4">
                    <span className="font-serif text-heading text-accent w-6 flex-shrink-0" aria-hidden>{i + 1}</span>
                    <div>
                      <h3 className="text-headline font-semibold sm:mt-2">{title}</h3>
                      <p className="text-callout text-text-secondary mt-1.5">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </>
        ) : (
          /* Results: settings and downloads in a sidebar, the mosaic gets the room */
          <div className="grid gap-8 lg:gap-10 lg:grid-cols-[320px_minmax(0,1fr)] items-start">
            <aside className="space-y-4" aria-label="Settings and downloads">
              <ConfigPanel />
              <div className="panel divide-y divide-border">
                <DownloadsCard />
                <SaveCard key={mosaicData.sessionId} />
              </div>
              {mosaicData.sessionId && (
                <div className="panel p-5">
                  <FeedbackForm key={mosaicData.sessionId} sessionId={mosaicData.sessionId} title="How did we do?" />
                </div>
              )}
            </aside>
            {/* On phones the result comes first; settings follow below */}
            <section className="order-first lg:order-none min-w-0" aria-label="Your mosaic">
              <ResultsTabs />
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
