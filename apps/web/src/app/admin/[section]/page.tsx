'use client';
import { notFound, useParams } from 'next/navigation';
import { SECTIONS } from '@/components/dash/admin-sections';

export default function AdminSection() {
  const { section } = useParams<{ section: string }>();
  const Section = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : null;
  if (!Section) notFound();
  return <Section key={section} />;
}
