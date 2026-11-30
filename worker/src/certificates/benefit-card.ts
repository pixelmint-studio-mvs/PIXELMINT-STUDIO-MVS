import QRCode from 'qrcode';

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!)).replace(/[\u0000-\u001f\u007f]/g,' ');
export async function renderBenefitCard(name:string,category:string,id:string,status:string,url:string) {
  const qr=await QRCode.toString(url,{type:'svg',errorCorrectionLevel:'M',margin:4,color:{dark:'#123426',light:'#ffffff'}});
  const nested=qr.replace('<svg ','<svg x="920" y="226" width="224" height="224" ');
  const nameWidth=Array.from(name).length>28?' textLength="785" lengthAdjust="spacingAndGlyphs"':'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1440" viewBox="0 0 1200 720">
  <defs><linearGradient id="green" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#184d37"/><stop offset="1" stop-color="#071c15"/></linearGradient></defs>
  <rect width="1200" height="720" rx="26" fill="url(#green)"/><rect x="20" y="20" width="1160" height="680" rx="16" fill="none" stroke="#c9b980"/>
  <g font-family="Arial,sans-serif" fill="#f8f5e8">
  <text x="64" y="88" font-size="25" letter-spacing="3">PIXELMINT STUDIO MVS</text>
  <text x="64" y="155" font-size="44" font-family="Georgia,serif" font-style="italic">First Anniversary Benefit Card</text>
  <text x="64" y="310" font-size="132" font-weight="700" fill="#d5f593">50% OFF</text>
  <text x="68" y="371" font-size="31">${escape(category)}</text>
  <text x="68" y="447" font-size="37"${nameWidth}>${escape(name)}</text>
  ${nested}<text x="1032" y="482" text-anchor="middle" font-size="20">Scan to verify</text>
  <path d="M64 514 H1136" stroke="#909f84"/>
  <text x="68" y="563" font-size="22">Activated 05 Dec 2026</text><text x="490" y="563" font-size="22">Valid through 05 Dec 2027 IST</text>
  <text x="68" y="630" font-size="23" font-family="monospace">${escape(id)}</text>
  <text x="1140" y="630" text-anchor="end" font-size="24" fill="#d5f593">${escape(status.toUpperCase())}</text>
  </g></svg>`;
}
