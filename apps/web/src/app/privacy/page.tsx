import { Prose } from '@/components/prose';
export const metadata = { title: 'Privacy' };
export default function Page() {
  return <Prose title="Privacy" photo="/products/ipad.jpg" intro="What this demo stores, and who can see it." sections={[
    ['What is stored', 'Your account details, listings, bookings, messages, uploads and the identity details you submit. Passwords are stored only as secure hashes.'],
    ['Who can see it', 'Your public profile shows your name, photo, city, bio and ratings. Your email and phone are shared with the other person in a booking after payment. Identity documents are limited to you and administrators.'],
    ['Cookies', 'One cookie keeps you signed in. There are no advertising or tracking cookies.'],
    ['Please use sample data', 'This is a demonstration. Do not upload real identity documents or anything sensitive.'],
  ]} />;
}
