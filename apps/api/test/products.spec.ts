import { Role } from '@rently/shared';
import { day, Harness, startApp } from './harness';

describe('listings', () => {
  let h: Harness;
  let owner: Awaited<ReturnType<Harness['user']>>;
  let admin: typeof owner;
  beforeAll(async () => {
    h = await startApp();
    [owner, admin] = [await h.user([Role.RENTER, Role.OWNER]), await h.user([Role.ADMIN])];
  });
  afterAll(() => h.stop());

  it('stays hidden from the public until an administrator approves it', async () => {
    const id = (await owner.post('/products', await h.productBody(owner)).expect(201)).body._id;
    await h.http().get(`/api/products/${id}`).expect(404);
    await owner.get(`/products/${id}`).expect(200);
    await owner.post(`/products/${id}/submit`).expect(200);
    await h.http().get(`/api/products/${id}`).expect(404);
    await owner.post(`/products/${id}/decision`, { action: 'approve' }).expect(403);
    await admin.post(`/products/${id}/decision`, { action: 'approve' }).expect(200);
    const list = await h.http().get('/api/products').expect(200);
    expect(list.body.items.map((p: any) => p._id)).toContain(id);
  });

  it('never exposes the serial number publicly', async () => {
    const id = await h.product(owner);
    for (const path of [`/api/products/${id}`, '/api/products']) expect(JSON.stringify((await h.http().get(path).expect(200)).body)).not.toContain('SECRET-123');
    expect((await owner.get(`/products/${id}/edit`).expect(200)).body.serialNumber).toBe('SECRET-123');
    await (await h.user()).get(`/products/${id}/edit`).expect(403);
  });

  it('needs a verified owner and a photo before review', async () => {
    const id = (await owner.post('/products', await h.productBody(owner, { images: [] })).expect(201)).body._id;
    await owner.post(`/products/${id}/submit`).expect(400);
    const fresh = await h.user([Role.OWNER], { kycStatus: 'PENDING' });
    const other = (await fresh.post('/products', await h.productBody(fresh)).expect(201)).body._id;
    expect((await fresh.post(`/products/${other}/submit`).expect(403)).body.code).toBe('KYC_REQUIRED');
  });

  it('sends content edits back to review but lets price changes through', async () => {
    const id = await h.product(owner);
    expect((await owner.patch(`/products/${id}`, { rates: { daily: 1200 } }).expect(200)).body.status).toBe('APPROVED');
    expect((await owner.patch(`/products/${id}`, { name: 'Something else entirely' }).expect(200)).body.status).toBe('PENDING_APPROVAL');
  });

  it('blocks edits by other owners and rejects invalid input', async () => {
    const id = await h.product(owner);
    const rival = await h.user([Role.OWNER]);
    await rival.patch(`/products/${id}`, { deposit: 1 }).expect(403);
    await owner.patch(`/products/${id}`, { rates: { daily: -5 } }).expect(400);
    await owner.patch(`/products/${id}`, { minDays: 20, maxDays: 2 }).expect(400);
    await owner.patch(`/products/${id}`, { pickup: false, delivery: false }).expect(400);
    await rival.post('/products', await h.productBody(owner)).expect(400); // someone else's upload
    await h.http().get('/api/products/not-an-id').expect(400);
  });

  it('filters by price, dates and text, and treats search text literally', async () => {
    const id = await h.product(owner, { name: 'Zeiss (rare) lens', rates: { daily: 77 } });
    const ids = async (q: string) => (await h.http().get(`/api/products?limit=100&${q}`).expect(200)).body.items.map((p: any) => p._id);
    expect(await ids('q=zeiss%20cameras')).toEqual([id]);
    expect(await ids('q=(rare')).toEqual([id]);
    expect(await ids('minPrice=70&maxPrice=80')).toEqual([id]);
    await owner.post(`/availability/${id}`, { dates: [day(3)], blocked: true }).expect(200);
    expect(await ids(`q=zeiss&from=${day(2)}&to=${day(4)}`)).toEqual([]);
    expect(await ids(`q=zeiss&from=${day(5)}&to=${day(6)}`)).toEqual([id]);
  });

  it('checks file contents rather than the claimed type', async () => {
    const send = (body: Buffer, category: string) => h.http().post('/api/media').set(owner.auth).field('category', category).attach('file', body, { filename: 'x.jpg', contentType: 'image/jpeg' });
    await send(Buffer.from('<script>alert(1)</script>'), 'PRODUCT_IMAGE').expect(400);
    await send(Buffer.from('%PDF-1.7 some document'), 'PRODUCT_IMAGE').expect(400);
    await h.http().post('/api/media').field('category', 'PRODUCT_IMAGE').expect(401);
  });

  it('serves private files only through a valid signed link', async () => {
    const f = await h.upload(owner, 'KYC');
    await h.http().get(f.url).expect(200);
    await h.http().get(f.url.split('?')[0]).expect(403);
    await h.http().get(f.url.replace(/sig=./, 'sig=x')).expect(403);
  });
});
