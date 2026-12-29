'use client';
import { useQuery } from '@tanstack/react-query';
import { ProductCondition } from '@rently/shared';
import { useState } from 'react';
import { api, type Uploaded } from '@/lib/api';
import { label } from '@/lib/format';
import { Uploader } from '../uploader';
import { Button, Field, Notice, useAction } from '../ui';

const num = (s: string) => (s.trim() ? Number(s) : null);
const Group = ({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) => <fieldset className="card p-6"><legend className="sr-only">{title}</legend><h2 className="text-lg font-semibold">{title}</h2>{text && <p className="mt-1 text-sm">{text}</p>}<div className="mt-5 space-y-5">{children}</div></fieldset>;

/** `onSaved` gets the saved listing, and whether the owner also asked to submit it. */
export function ProductForm({ product: p, onSaved }: { product?: any; onSaved: (saved: any, submit: boolean) => Promise<void> }) {
  const { data: categories } = useQuery({ queryKey: ['categories'], queryFn: () => api<any[]>('/categories') });
  const { run, busy, error } = useAction();
  const [f, setF] = useState({
    name: p?.name ?? '', description: p?.description ?? '', category: p?.category?._id ?? '', brand: p?.brand ?? '', model: p?.model ?? '', condition: p?.condition ?? 'GOOD', serialNumber: p?.serialNumber ?? '', city: p?.city ?? '', area: p?.area ?? '',
    hourly: String(p?.rates.hourly ?? ''), daily: String(p?.rates.daily ?? ''), weekly: String(p?.rates.weekly ?? ''), monthly: String(p?.rates.monthly ?? ''), deposit: String(p?.deposit ?? ''), minDays: String(p?.minDays ?? 1), maxDays: String(p?.maxDays ?? 30),
    pickup: p?.pickup ?? true, delivery: p?.delivery ?? false, deliveryFee: String(p?.deliveryFee ?? ''), terms: p?.terms ?? '', accessories: (p?.accessories ?? []).join('\n'), requiresEnhancedKyc: p?.requiresEnhancedKyc ?? false,
  });
  // Photos already on the listing are identified by their URL, new ones by upload id.
  const existing = (m: any, type: string): Uploaded => ({ id: m.url, url: m.url, resourceType: type });
  const [images, setImages] = useState<Uploaded[]>((p?.images ?? []).map((i: any) => existing(i, 'image')));
  const [video, setVideo] = useState<Uploaded[]>(p?.video ? [existing(p.video, 'video')] : []);
  const [up, setUp] = useState({ i: false, v: false });
  const text = (k: keyof typeof f) => ({ value: f[k] as string, onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })), className: 'field' });
  const check = (k: 'pickup' | 'delivery' | 'requiresEnhancedKyc', t: string) => <label className="flex min-h-9 items-center gap-3 text-[15px] text-ink"><input type="checkbox" className="h-5 w-5 accent-pine" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{t}</label>;
  const money = (k: keyof typeof f, t: string, optional = true) => <Field label={t} optional={optional}>{(a) => <input {...a} type="number" min={1} step={1} inputMode="numeric" required={!optional} {...text(k)} />}</Field>;
  const draft = !p || ['DRAFT', 'REJECTED'].includes(p.status);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const wants = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'submit';
    const body = {
      name: f.name, description: f.description, category: f.category, brand: f.brand, model: f.model, condition: f.condition, serialNumber: f.serialNumber, city: f.city, area: f.area, images: images.map((i) => i.id), video: video[0]?.id ?? null,
      rates: { hourly: num(f.hourly), daily: Number(f.daily), weekly: num(f.weekly), monthly: num(f.monthly) }, deposit: Number(f.deposit), minDays: Number(f.minDays), maxDays: Number(f.maxDays), pickup: f.pickup, delivery: f.delivery, deliveryFee: Number(f.deliveryFee) || 0,
      terms: f.terms, accessories: f.accessories.split('\n').map((s: string) => s.trim()).filter(Boolean), requiresEnhancedKyc: f.requiresEnhancedKyc,
    };
    void run(wants ? 'submit' : 'save', async () => onSaved(await api(p ? `/products/${p._id}` : '/products', { method: p ? 'PATCH' : 'POST', body }), wants), p ? 'Listing saved' : 'Draft saved');
  };
  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6">
      {p && !draft && <Notice>Changing the name, description, photos or category sends the listing back for review. Prices and terms update straight away.</Notice>}
      <Group title="Photos and video" text="Use your own photos in daylight. The first one is the cover."><Uploader category="PRODUCT_IMAGE" value={images} onChange={setImages} onBusy={(i) => setUp((x) => ({ ...x, i }))} label="Photos, up to 10" /><Uploader category="PRODUCT_VIDEO" max={1} accept="video/mp4,video/webm,video/quicktime" value={video} onChange={setVideo} onBusy={(v) => setUp((x) => ({ ...x, v }))} label="Video (optional)" hint="MP4, WebM or MOV, up to 50 MB" /></Group>
      <Group title="About the item">
        <Field label="Name" hint="Brand, model and what comes with it">{(a) => <input {...a} required minLength={4} maxLength={120} {...text('name')} />}</Field><Field label="Description" hint="What it is good for and any quirks. At least 20 characters.">{(a) => <textarea {...a} required minLength={20} maxLength={4000} rows={5} {...text('description')} />}</Field>
        <div className="grid gap-5 sm:grid-cols-2"><Field label="Category">{(a) => <select {...a} required {...text('category')}><option value="">Choose one</option>{categories?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>}</Field><Field label="Condition">{(a) => <select {...a} {...text('condition')}>{Object.values(ProductCondition).map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>}</Field><Field label="Brand" optional>{(a) => <input {...a} maxLength={60} {...text('brand')} />}</Field><Field label="Model" optional>{(a) => <input {...a} maxLength={60} {...text('model')} />}</Field></div>
        <Field label="Accessories included" optional hint="One on each line">{(a) => <textarea {...a} rows={3} {...text('accessories')} />}</Field><Field label="Serial number" optional hint="Private. Only you and administrators can see it.">{(a) => <input {...a} maxLength={80} {...text('serialNumber')} />}</Field>
      </Group>
      <Group title="Price (₹)" text="Renters always get the cheapest mix of daily, weekly and monthly rates."><div className="grid gap-5 sm:grid-cols-2">{money('daily', 'Per day', false)}{money('hourly', 'Per hour')}{money('weekly', 'Per week')}{money('monthly', 'Per month')}</div><Field label="Security deposit" hint="Held during the rental and returned after inspection">{(a) => <input {...a} type="number" min={0} step={1} required inputMode="numeric" {...text('deposit')} />}</Field></Group>
      <Group title="Rental rules"><div className="grid gap-5 sm:grid-cols-2"><Field label="Shortest rental (days)">{(a) => <input {...a} type="number" min={1} max={365} required {...text('minDays')} />}</Field><Field label="Longest rental (days)">{(a) => <input {...a} type="number" min={1} max={365} required {...text('maxDays')} />}</Field></div><Field label="Your terms" optional>{(a) => <textarea {...a} rows={3} maxLength={2000} {...text('terms')} />}</Field>{check('requiresEnhancedKyc', 'High-value item: ask renters for enhanced verification')}</Group>
      <Group title="Location and handover"><div className="grid gap-5 sm:grid-cols-2"><Field label="City">{(a) => <input {...a} required minLength={2} maxLength={60} {...text('city')} />}</Field><Field label="Area" optional hint="A neighbourhood is enough">{(a) => <input {...a} maxLength={80} {...text('area')} />}</Field></div>{check('pickup', 'Renters can pick it up')}{check('delivery', 'I can deliver it')}{f.delivery && <Field label="Delivery fee (₹)" optional>{(a) => <input {...a} type="number" min={0} step={1} inputMode="numeric" {...text('deliveryFee')} />}</Field>}</Group>
      {error && <Notice tone="bad">{error.message}</Notice>}
      <div className="flex flex-wrap gap-3">{draft && <Button type="submit" value="submit" busy={busy === 'submit'} disabled={!!busy || up.i || up.v || !images.length}>Save and send for approval</Button>}<Button type="submit" value="save" className={draft ? 'btn-ghost' : 'btn-primary'} busy={busy === 'save'} disabled={!!busy || up.i || up.v}>{draft ? 'Save draft' : 'Save changes'}</Button></div>
    </form>
  );
}
