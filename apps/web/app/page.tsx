import { en } from '../lib/i18n/en';

export default function WelcomePage() {
  return (
    <section className="mx-auto max-w-3xl px-5 pt-24 text-center">
      <h1 className="font-medium text-[length:var(--o-text-display)] leading-[1.02] tracking-[-0.045em]">
        {en.welcome.headlineLead} <span className="text-muted">{en.welcome.headlineTail}</span>
      </h1>
      <p className="mx-auto mt-5 max-w-[34rem] text-lede text-muted">{en.welcome.lede}</p>
    </section>
  );
}
