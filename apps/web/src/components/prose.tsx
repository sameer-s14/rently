import { PageHero } from './page-hero';

export const Prose = ({ title, intro, photo, sections, icons }: { title: string; intro: string; photo: string; sections: string[][]; icons?: React.ElementType[] }) => (
  <div className="area"><PageHero title={title} text={intro} photo={photo} />
    <ul className="wrap grid gap-5 pt-12 md:grid-cols-2">{sections.map(([h, t, id], i) => { const Icon = icons?.[i]; return (
      <li key={h} id={id} className={`card p-6 sm:p-7 ${i === sections.length - 1 && sections.length % 2 ? 'md:col-span-2' : ''}`}>{Icon && <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-pine text-sun"><Icon size={23} aria-hidden /></span>}<h2 className="text-xl font-semibold">{h}</h2><p className="mt-2 max-w-3xl leading-relaxed">{t}</p></li>
    ); })}</ul></div>
);
