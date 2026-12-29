export const Prose = ({ title, intro, sections }: { title: string; intro: string; sections: [string, string, string?][] }) => (
  <article className="wrap max-w-3xl pt-14"><h1 className="text-4xl font-bold">{title}</h1><p className="mt-4 text-lg">{intro}</p>
    {sections.map(([h, t, id]) => <section key={h} id={id} className="mt-10"><h2 className="text-xl font-semibold">{h}</h2><p className="mt-2 leading-relaxed">{t}</p></section>)}</article>
);
