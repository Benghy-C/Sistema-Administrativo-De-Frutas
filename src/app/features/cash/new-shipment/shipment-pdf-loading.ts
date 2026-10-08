export const shipmentPdfLoadingStyles = `
  :root {
    color-scheme: light;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: #f7f8f5;
    color: #263022;
  }
  * { box-sizing: border-box; }
  body { margin: 0; }
  main {
    display: flex;
    min-height: 100vh;
    min-height: 100dvh;
    align-items: center;
    justify-content: center;
    padding: 2rem 1.5rem;
    text-align: center;
  }
  section { width: min(100%, 25rem); }
  img {
    display: block;
    width: 5rem;
    height: 5rem;
    object-fit: contain;
    margin: 0 auto 1.5rem;
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 650;
    letter-spacing: -.025em;
    line-height: 1.3;
  }
  p {
    margin: .75rem 0 0;
    color: #52634a;
    font-size: .9375rem;
    line-height: 1.6;
    text-wrap: balance;
  }
  .loading {
    display: flex;
    justify-content: center;
    gap: .5rem;
    margin-top: 1.75rem;
  }
  .loading span {
    width: .375rem;
    height: .375rem;
    border-radius: 50%;
    background: #ad5137;
    animation: pulse 1.4s ease-in-out infinite;
  }
  .loading span:nth-child(2) { animation-delay: .15s; }
  .loading span:nth-child(3) { animation-delay: .3s; }
  @keyframes pulse {
    0%, 80%, 100% { opacity: .3; }
    40% { opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .loading span { animation: none; }
  }
`;

export const shipmentPdfLoadingContent = `
  <main>
    <section role="status" aria-live="polite" aria-busy="true">
      <img alt="Florencia" width="80" height="80">
      <h1>Preparando tu PDF</h1>
      <p>El resumen del envío se abrirá aquí automáticamente.</p>
      <div class="loading" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>
    </section>
  </main>
`;
