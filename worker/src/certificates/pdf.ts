import QRCode from 'qrcode';

export interface CertificatePdfInput {
  certificateNumber: string;
  holderName: string;
  courseTitle: string;
  issuerName: string;
  issuedAt: string;
  verifyBaseUrl: string;
}

const ENCODER = new TextEncoder();

function escapePdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .trim();
}

export function buildCertificateVerifyUrl(baseUrl: string, certificateNumber: string): string {
  const normalized = (baseUrl || 'https://pixelmintstudiomvs.com/society/verify/').replace(/\/?$/, '/');
  return `${normalized}?ref=${encodeURIComponent(certificateNumber)}`;
}

function renderQrPdfRectangles(verifyUrl: string, originX: number, originY: number, boxSize: number): string {
  const qr = QRCode.create(verifyUrl, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const cell = boxSize / size;
  const ops: string[] = [];
  // White quiet-zone background
  ops.push('1 1 1 rg');
  ops.push(`${(originX - 8).toFixed(2)} ${(originY - 8).toFixed(2)} ${(boxSize + 16).toFixed(2)} ${(boxSize + 16).toFixed(2)} re f`);
  // Dark modules (#0D241C)
  ops.push('0.051 0.141 0.110 rg');
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.modules.get(row, col)) {
        const x = originX + col * cell;
        // PDF origin is bottom-left, QR matrix row 0 is top
        const y = originY + boxSize - (row + 1) * cell;
        ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
      }
    }
  }
  return ops.join('\n');
}

function buildSinglePagePdf(contentStream: string): Uint8Array {
  const pageW = 842;
  const pageH = 595;
  const streamBytes = ENCODER.encode(contentStream);

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>\nendobj\n',
    `7 0 obj\n<< /Length ${streamBytes.byteLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n%\xFF\xFF\xFF\xFF\n';
  const parts: Uint8Array[] = [ENCODER.encode(header)];
  let offset = parts[0]?.byteLength ?? 0;
  const offsets: number[] = [0];

  for (const objStr of objects) {
    offsets.push(offset);
    const bytes = ENCODER.encode(objStr);
    parts.push(bytes);
    offset += bytes.byteLength;
  }

  const xrefOffset = offset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i += 1) {
    const pos = String(offsets[i] ?? 0).padStart(10, '0');
    xrefLines.push(`${pos} 00000 n \n`);
  }
  xrefLines.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );
  const trailerBytes = ENCODER.encode(xrefLines.join(''));
  parts.push(trailerBytes);

  const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const pdf = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of parts) {
    pdf.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return pdf;
}

/**
 * Generates a deterministic ISO PDF-1.4 certificate with embedded vector QR matrix.
 * Contains strictly approved registry metadata (zero student email/phone PII).
 */
export function generateCertificatePdf(input: CertificatePdfInput): Uint8Array {
  const verifyUrl = buildCertificateVerifyUrl(input.verifyBaseUrl, input.certificateNumber);
  const holder = escapePdfText(input.holderName);
  const course = escapePdfText(input.courseTitle);
  const issuer = escapePdfText(input.issuerName);
  const certNo = escapePdfText(input.certificateNumber);
  const issuedDate = escapePdfText(input.issuedAt.slice(0, 10));
  const displayVerify = escapePdfText(verifyUrl);
  const qrOps = renderQrPdfRectangles(verifyUrl, 666, 72, 108);

  const content = [
    // Cream parchment canvas (#F7F5EE)
    '0.969 0.961 0.933 rg',
    '0 0 842 595 re f',
    // Dark forest outer border (#0D241C)
    '0.051 0.141 0.110 RG',
    '4 w',
    '24 24 794 547 re S',
    // Accent rule (#1F4E3D)
    '0.122 0.306 0.239 RG',
    '1.2 w',
    '36 36 770 523 re S',
    // Header dark band
    '0.051 0.141 0.110 rg',
    '36 476 770 83 re f',
    // Lime accent stripe (#C6FF3D)
    '0.776 1.000 0.239 rg',
    '36 472 770 4 re f',
    // Header Brand Title
    'BT',
    '0.969 0.961 0.933 rg',
    '/F1 13 Tf',
    '64 520 Td',
    '(PIXELMINT STUDIO MVS  //  PIXELMINT SOCIETY) Tj',
    '0 -20 Td',
    '0.776 1.000 0.239 rg',
    '/F2 10 Tf',
    '(VERIFIED LEARNING CREDENTIAL) Tj',
    'ET',
    // Certificate Main Body
    'BT',
    '0.051 0.141 0.110 rg',
    '/F1 11 Tf',
    '64 426 Td',
    '(CERTIFICATE OF COMPLETION) Tj',
    '0 -28 Td',
    '/F2 12 Tf',
    '(THIS IS TO CERTIFY THAT) Tj',
    '0 -38 Td',
    '/F3 30 Tf',
    `(${holder}) Tj`,
    '0 -32 Td',
    '/F2 12 Tf',
    '(HAS SUCCESSFULLY COMPLETED ALL CURRICULUM AND ASSESSMENT REQUIREMENTS FOR) Tj',
    '0 -34 Td',
    '/F1 20 Tf',
    `(${course}) Tj`,
    '0 -34 Td',
    '/F2 11 Tf',
    `(ISSUED BY: ${issuer}) Tj`,
    'ET',
    // Bottom Divider
    '0.051 0.141 0.110 RG',
    '0.8 w',
    '64 196 m 636 196 l S',
    // Registry Details
    'BT',
    '0.051 0.141 0.110 rg',
    '/F1 10 Tf',
    '64 168 Td',
    `(CERTIFICATE NUMBER: ${certNo}) Tj`,
    '0 -18 Td',
    '/F2 10 Tf',
    `(ISSUE DATE: ${issuedDate}) Tj`,
    '0 -18 Td',
    '(STATUS: VERIFIED REGISTRY RECORD) Tj',
    '0 -22 Td',
    `/F2 8.5 Tf`,
    `(VERIFY ONLINE: ${displayVerify}) Tj`,
    'ET',
    qrOps,
  ].join('\n');

  return buildSinglePagePdf(content);
}
