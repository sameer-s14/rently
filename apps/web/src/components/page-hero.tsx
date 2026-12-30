import { Img } from './ui';

/** The green opening band shared by the information pages, with a real photo beside the words. */
export const PageHero = ({ title, text, photo, children }: { title: string; text?: string; photo: string; children?: React.ReactNode }) => (
  <section className="on-dark relative overflow-hidden bg-pine">
    <div className="wrap grid items-stretch lg:grid-cols-[1.1fr_1fr]">
      <div className="py-12 lg:py-20 lg:pr-12"><h1 className="text-4xl font-bold text-white sm:text-[3.4rem] sm:leading-[1.05]">{title}</h1>{text && <p className="mt-5 max-w-xl text-lg text-white/85">{text}</p>}{children && <div className="mt-8 flex flex-wrap items-center gap-3">{children}</div>}</div>
      <div className="relative -mx-4 h-56 overflow-hidden sm:-mx-6 lg:absolute lg:inset-y-0 lg:right-0 lg:left-[56%] lg:mx-0 lg:h-auto lg:rounded-l-[3rem]"><Img src={photo} alt="" sizes="(max-width: 1024px) 100vw, 44vw" priority /></div>
    </div>
  </section>
);
