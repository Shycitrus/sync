import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const W = 841.89;
const H = 595.28;

function latin(value: string): string {
  return value.replace(/[^\n\r\t\u0020-\u00FF]/g, "");
}

export async function buildDiploma(input: { name: string; course: string; institution: string }): Promise<Blob> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([W, H]);
  const ink = rgb(0.16, 0.2, 0.18);
  const green = rgb(0.22, 0.4, 0.33);
  page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: green, borderWidth: 2 });
  page.drawRectangle({ x: 26, y: 26, width: W - 52, height: H - 52, borderColor: green, borderWidth: 0.6 });
  const eyebrow = "DIPLOMA";
  page.drawText(eyebrow, {
    x: (W - font.widthOfTextAtSize(eyebrow, 12)) / 2,
    y: H - 120,
    size: 12,
    font,
    color: green,
  });
  const name = latin(input.name).trim() || "Formando";
  page.drawText(name, {
    x: Math.max(48, (W - bold.widthOfTextAtSize(name, 32)) / 2),
    y: H - 230,
    size: 32,
    font: bold,
    color: ink,
  });
  const course = latin(input.course).trim();
  if (course) {
    page.drawText(course, {
      x: Math.max(48, (W - font.widthOfTextAtSize(course, 16)) / 2),
      y: H - 280,
      size: 16,
      font,
      color: ink,
    });
  }
  const school = latin(input.institution).trim();
  if (school) {
    page.drawText(school, {
      x: Math.max(48, (W - font.widthOfTextAtSize(school, 13)) / 2),
      y: H - 320,
      size: 13,
      font,
      color: rgb(0.38, 0.42, 0.4),
    });
  }
  const studio = "Prumo Formaturas";
  page.drawText(studio, {
    x: (W - font.widthOfTextAtSize(studio, 11)) / 2,
    y: 70,
    size: 11,
    font,
    color: green,
  });
  const bytes = await pdf.save();
  return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" });
}
