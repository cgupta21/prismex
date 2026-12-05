import { PrismaticAnimation } from './PrismaticAnimation';

interface HeroProps {
  inputFormat: string;
  outputFormat: string;
}

export function Hero({ inputFormat, outputFormat }: HeroProps) {
  return (
    <section className="hero" aria-labelledby="headline">
      <div className="hero-copy">
        <div className="eyebrow">
          <i className="dot" aria-hidden="true" />
          THE UNIVERSAL FILE CONVERTER
        </div>
        <h1 id="headline">
          Change format.
          <br />
          <span>Keep control.</span>
        </h1>
        <p className="intro">
          Transform images, documents, media and data. Your files never need to
          leave your device.
        </p>
        <div className="tech">
          <span>LOCAL PROCESSING</span>
          <span>NO SIGN-UP</span>
          <span>FREE</span>
        </div>
      </div>

      <PrismaticAnimation
        inputFormat={inputFormat}
        outputFormat={outputFormat}
      />
    </section>
  );
}
