export function Features() {
  return (
    <section className="features" aria-label="Product principles">
      <article>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3L21 7V12Q21 18 12 22Q3 18 3 12V7Z" />
          <path d="M8 12L11 15L16 9" />
        </svg>
        <h3>Private by design</h3>
        <p>Processed on your device.</p>
      </article>
      <article>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2L3 14H11L10 22L21 9H13Z" />
        </svg>
        <h3>Browser-powered</h3>
        <p>Designed for local conversion.</p>
      </article>
      <article>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7L12 2L21 7L12 12ZM3 12L12 17L21 12M3 17L12 22L21 17" />
        </svg>
        <h3>Batch processing</h3>
        <p>Multiple files. One workflow.</p>
      </article>
    </section>
  );
}
