import PDFDocument from 'pdfkit';

const stamp = (d: Date) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'medium' });

export function renderAgreementPdf(a: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `Rental agreement ${a.reference}`, Author: 'Rently' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);

    doc.fillColor('#0e3b2e').font('Helvetica-Bold').fontSize(20).text('Rental agreement');
    doc.moveDown(0.3).fillColor('#555').font('Helvetica').fontSize(9).text(`Reference ${a.reference}   Version ${a.version}   Created ${stamp(a.createdAt)} IST`);
    if (a.status !== 'SIGNED') doc.moveDown(0.5).fillColor('#a33').font('Helvetica-Bold').fontSize(11).text('DRAFT: not signed by both parties');
    a.sections.forEach((s: any, i: number) => {
      doc.moveDown(0.9).fillColor('#111').font('Helvetica-Bold').fontSize(11).text(`${i + 1}. ${s.heading}`);
      doc.moveDown(0.15).fillColor('#333').font('Helvetica').fontSize(10).text(s.body, { lineGap: 2 });
    });
    doc.moveDown(1.4).fillColor('#111').font('Helvetica-Bold').fontSize(12).text('Signatures');
    for (const [role, s] of [['Owner', a.ownerSignature], ['Renter', a.renterSignature]] as const) {
      doc.moveDown(0.6).fillColor('#111').font('Helvetica-Bold').fontSize(10).text(role);
      if (s?.name) {
        doc.font('Times-Italic').fontSize(18).text(s.name);
        doc.font('Helvetica').fontSize(8).fillColor('#555').text(`Signed ${stamp(s.at)} IST   Account ${s.user}`);
      } else doc.font('Helvetica').fontSize(10).fillColor('#a33').text('Not signed');
    }
    doc.moveDown(1.4).fillColor('#555').font('Helvetica').fontSize(8)
      .text(`Content SHA-256: ${a.contentHash}`)
      .text('This is a demonstration e-signature. It is not a certified digital signature under the Information Technology Act, 2000.');
    doc.end();
  });
}
