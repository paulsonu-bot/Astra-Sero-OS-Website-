import {
  DOC_FORGE_THEMES,
  buildFlashcardsFromDoc,
  renderChartSvg,
  stripWatermarkText,
  type DocForgeChartData,
  type DocForgeDocument,
  type DocForgeFlashcard,
  type DocForgeThemePalette,
} from './docForge';

function slugifyFileName(raw: string, fallback = 'document'): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function stripHashHex(hex: string, fallback = '1E293B'): string {
  const clean = String(hex || '').replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(clean) ? clean.toUpperCase() : fallback;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Renders a Chart SVG into a crisp PNG data URL via Canvas for DOCX / Flashcard embedding.
 */
export async function renderChartToPngDataUrl(
  chart: DocForgeChartData,
  palette: DocForgeThemePalette,
  accentHex: string,
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const svg = renderChartSvg(chart, palette, accentHex);
  if (!svg) return null;
  try {
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    const dataUrl = await new Promise<string | null>((resolve) => {
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 1040;
          canvas.height = 440;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = palette.surface;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
    return dataUrl;
  } catch {
    return null;
  }
}

async function dataUrlToPngOrJpgBytes(
  dataUrl: string,
): Promise<{ bytes: Uint8Array; type: 'png' | 'jpg'; width: number; height: number } | null> {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = Math.min(960, img.naturalWidth || 640);
        const ratio = (img.naturalHeight || 420) / Math.max(1, img.naturalWidth || 640);
        const h = Math.max(80, Math.round(w * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const pngData = canvas.toDataURL('image/png');
        const b64 = pngData.split(',')[1] || '';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve({ bytes, type: 'png', width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * 1. Editable PowerPoint (.pptx) via pptxgenjs — supports images, animated GIFs, native editable charts & tables, ZERO watermarks.
 */
export async function exportDocForgeToPptx(doc: DocForgeDocument): Promise<boolean> {
  try {
    const mod = await import('pptxgenjs');
    const PptxGenJS = mod.default;
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.title = doc.title;
    if (doc.organizationHeader) pptx.author = doc.organizationHeader;

    const palette = DOC_FORGE_THEMES[doc.theme] || DOC_FORGE_THEMES['minimal-light'];
    const bgHex = stripHashHex(palette.bg);
    const surfaceHex = stripHashHex(palette.surface);
    const textHex = stripHashHex(palette.text);
    const mutedHex = stripHashHex(palette.muted);
    const borderHex = stripHashHex(palette.border);
    const accentHex = stripHashHex(doc.accentHex || palette.defaultAccent);

    const fontPtDelta = doc.fontScale === 'compact' ? -2 : doc.fontScale === 'large' ? 2 : 0;
    const bodyFace = 'Calibri';

    // Slide 1: Cover Slide (No Watermark)
    const cover = pptx.addSlide();
    cover.background = { color: bgHex };
    cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.12, fill: { color: accentHex } });

    const heroImg = doc.sections.find((s) => s.images[0])?.images[0];
    if (doc.organizationHeader) {
      cover.addText(doc.organizationHeader, {
        x: 0.85,
        y: 1.05,
        w: 7,
        h: 0.35,
        fontFace: bodyFace,
        fontSize: 13,
        bold: true,
        color: accentHex,
      });
    }
    cover.addText(doc.title, {
      x: 0.85,
      y: 1.7,
      w: heroImg ? 6.8 : 11.4,
      h: 2.0,
      fontFace: bodyFace,
      fontSize: 34 + fontPtDelta,
      bold: true,
      color: textHex,
      valign: 'top',
    });
    if (doc.subtitle) {
      cover.addText(doc.subtitle, {
        x: 0.85,
        y: 3.85,
        w: heroImg ? 6.8 : 11.4,
        h: 0.9,
        fontFace: bodyFace,
        fontSize: 15,
        color: mutedHex,
      });
    }
    cover.addShape(pptx.ShapeType.rect, { x: 0.85, y: 4.95, w: 2.4, h: 0.05, fill: { color: accentHex } });
    if (doc.dateText) {
      cover.addText(doc.dateText, {
        x: 0.85,
        y: 5.2,
        w: 6,
        h: 0.35,
        fontFace: bodyFace,
        fontSize: 11,
        color: mutedHex,
      });
    }
    if (heroImg?.dataUrl) {
      try {
        cover.addImage({
          data: heroImg.dataUrl,
          x: 8.0,
          y: 1.65,
          w: 4.55,
          h: 3.25,
          sizing: { type: 'cover', w: 4.55, h: 3.25 },
        });
      } catch {
        // ignore invalid image
      }
    }

    // Content Slides (1 slide per section)
    doc.sections.forEach((sec, idx) => {
      const slide = pptx.addSlide();
      slide.background = { color: bgHex };
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.08, fill: { color: accentHex } });

      slide.addText(`${String(idx + 1).padStart(2, '0')} / ${String(doc.sections.length).padStart(2, '0')}`, {
        x: 0.8,
        y: 0.35,
        w: 3,
        h: 0.28,
        fontFace: bodyFace,
        fontSize: 10,
        bold: true,
        color: accentHex,
      });

      slide.addText(sec.heading || `Slide ${idx + 1}`, {
        x: 0.8,
        y: 0.68,
        w: 11.6,
        h: 0.72,
        fontFace: bodyFace,
        fontSize: 24 + fontPtDelta,
        bold: true,
        color: textHex,
      });

      const hasChart = Boolean(sec.chart && sec.chart.labels.length >= 2);
      const slideImages = sec.images.slice(0, 2);
      const hasRightColumn = slideImages.length > 0 || hasChart;
      const leftWidth = hasRightColumn ? 6.85 : 11.7;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.75,
        y: 1.55,
        w: leftWidth,
        h: 5.15,
        fill: { color: surfaceHex },
        line: { color: borderHex, width: 1 },
      });

      const textRuns: Array<{ text: string; options: Record<string, unknown> }> = [];
      sec.paragraphs.forEach((p) => {
        textRuns.push({
          text: p,
          options: {
            color: textHex,
            fontSize: 14 + fontPtDelta,
            fontFace: bodyFace,
            paraSpaceAfter: 10,
          },
        });
      });
      sec.bullets.forEach((b) => {
        textRuns.push({
          text: b,
          options: {
            bullet: { code: '25B8', color: accentHex },
            color: textHex,
            fontSize: 14 + fontPtDelta,
            fontFace: bodyFace,
            paraSpaceAfter: 10,
          },
        });
      });
      if (sec.callout?.text) {
        textRuns.push({
          text: `${sec.callout.label ? `${sec.callout.label}: ` : ''}${sec.callout.text}`,
          options: {
            italic: true,
            color: accentHex,
            fontSize: 13 + fontPtDelta,
            fontFace: bodyFace,
            paraSpaceBefore: 8,
          },
        });
      }
      if (textRuns.length === 0) {
        textRuns.push({
          text: sec.heading || 'Key points',
          options: { color: textHex, fontSize: 14, fontFace: bodyFace },
        });
      }

      slide.addText(textRuns, {
        x: 1.0,
        y: 1.8,
        w: leftWidth - 0.5,
        h: 4.65,
        valign: 'top',
      });

      // Visual column (real photos / GIFs / native editable chart)
      if (hasChart && sec.chart) {
        const chartType =
          sec.chart.type === 'pie'
            ? pptx.ChartType.pie
            : sec.chart.type === 'line'
              ? pptx.ChartType.line
              : pptx.ChartType.bar;
        const chartY = slideImages.length > 0 ? 4.1 : 1.65;
        const chartH = slideImages.length > 0 ? 2.55 : 4.8;
        slide.addChart(
          chartType,
          [
            {
              name: sec.chart.title || 'Series 1',
              labels: sec.chart.labels,
              values: sec.chart.values,
            },
          ],
          {
            x: 7.85,
            y: chartY,
            w: 4.7,
            h: chartH,
            chartColors: [accentHex, '0F766E', 'D97706', '2563EB', '7C3AED'],
            showTitle: true,
            title: sec.chart.title,
            titleColor: textHex,
            titleFontSize: 12,
            valAxisLabelColor: mutedHex,
            catAxisLabelColor: mutedHex,
            showLegend: sec.chart.type === 'pie',
          },
        );
      }

      if (slideImages.length > 0) {
        if (slideImages.length === 1 || hasChart) {
          const im = slideImages[0];
          try {
            slide.addImage({
              data: im.dataUrl,
              x: 7.85,
              y: 1.6,
              w: 4.7,
              h: hasChart ? 2.25 : 4.1,
              sizing: { type: 'contain', w: 4.7, h: hasChart ? 2.25 : 4.1 },
            });
            if (im.caption && !hasChart) {
              slide.addText(im.caption.slice(0, 72), {
                x: 7.85,
                y: 5.8,
                w: 4.7,
                h: 0.7,
                fontFace: bodyFace,
                fontSize: 10,
                italic: true,
                color: mutedHex,
              });
            }
          } catch {
            // ignore
          }
        } else {
          // 2 stacked images on Visual-Heavy slide
          slideImages.forEach((im, imIdx) => {
            try {
              slide.addImage({
                data: im.dataUrl,
                x: 7.85,
                y: imIdx === 0 ? 1.55 : 4.2,
                w: 4.7,
                h: 2.35,
                sizing: { type: 'contain', w: 4.7, h: 2.35 },
              });
            } catch {
              // ignore
            }
          });
        }
      }
    });

    // Dedicated Tables / Invoice Totals Slides if present
    doc.tables.forEach((tbl, tIdx) => {
      const slide = pptx.addSlide();
      slide.background = { color: bgHex };
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.08, fill: { color: accentHex } });
      slide.addText(tbl.caption || `Data Table ${tIdx + 1}`, {
        x: 0.8,
        y: 0.6,
        w: 11.6,
        h: 0.55,
        fontFace: bodyFace,
        fontSize: 22,
        bold: true,
        color: textHex,
      });
      const tableRows = [
        tbl.columns.map((c) => ({
          text: c,
          options: { bold: true, fill: { color: stripHashHex(palette.tableHeaderBg) }, color: textHex },
        })),
        ...tbl.rows.slice(0, 14).map((r) =>
          r.map((cell) => ({
            text: cell,
            options: { fill: { color: surfaceHex }, color: textHex },
          })),
        ),
      ];
      slide.addTable(tableRows, {
        x: 0.8,
        y: 1.35,
        w: 11.7,
        fontFace: bodyFace,
        fontSize: 12,
        border: { pt: 1, color: borderHex },
      });

      if (tIdx === doc.tables.length - 1 && doc.totals?.grandTotal) {
        const summaryLines = [
          doc.totals.subtotal ? `Subtotal: ${doc.totals.subtotal}` : '',
          doc.totals.taxAmount ? `${doc.totals.taxLabel || 'Tax'}: ${doc.totals.taxAmount}` : '',
          `Grand Total: ${doc.totals.grandTotal}`,
        ]
          .filter(Boolean)
          .join('   |   ');
        slide.addText(summaryLines, {
          x: 0.8,
          y: 6.45,
          w: 11.7,
          h: 0.45,
          align: 'right',
          fontFace: bodyFace,
          fontSize: 13,
          bold: true,
          color: accentHex,
        });
      }
    });

    const cleanFooter = stripWatermarkText(doc.footerNote);
    if (cleanFooter && doc.sections.length === 0) {
      const noteSlide = pptx.addSlide();
      noteSlide.background = { color: bgHex };
      noteSlide.addText(cleanFooter, { x: 1, y: 3, w: 11, h: 1, color: mutedHex, fontSize: 14 });
    }

    await pptx.writeFile({ fileName: `${slugifyFileName(doc.title, 'presentation')}.pptx` });
    return true;
  } catch {
    return false;
  }
}

/**
 * 2. Editable Word Document (.docx) via `docx` library — styled headings, bullets, tables & embedded PNG photos/charts, ZERO watermarks.
 */
export async function exportDocForgeToDocx(doc: DocForgeDocument): Promise<boolean> {
  try {
    const docx = await import('docx');
    const palette = DOC_FORGE_THEMES[doc.theme] || DOC_FORGE_THEMES['minimal-light'];
    const accent = stripHashHex(doc.accentHex || palette.defaultAccent);
    const ptMult = doc.fontScale === 'compact' ? 0.92 : doc.fontScale === 'large' ? 1.12 : 1;

    const children: Array<InstanceType<typeof docx.Paragraph> | InstanceType<typeof docx.Table>> = [];

    if (doc.organizationHeader) {
      children.push(
        new docx.Paragraph({
          spacing: { after: 60 },
          children: [
            new docx.TextRun({
              text: doc.organizationHeader,
              bold: true,
              size: Math.round(24 * ptMult),
              color: accent,
            }),
          ],
        }),
      );
    }

    if (doc.gstNumber) {
      children.push(
        new docx.Paragraph({
          spacing: { after: 80 },
          children: [
            new docx.TextRun({
              text: `GSTIN: ${doc.gstNumber}`,
              size: Math.round(18 * ptMult),
              color: '57534E',
            }),
          ],
        }),
      );
    }

    children.push(
      new docx.Paragraph({
        heading: docx.HeadingLevel.TITLE,
        spacing: { after: 100 },
        children: [
          new docx.TextRun({
            text: doc.title,
            bold: true,
            size: Math.round(44 * ptMult),
            color: '111827',
          }),
        ],
      }),
    );

    if (doc.subtitle) {
      children.push(
        new docx.Paragraph({
          spacing: { after: 160 },
          children: [
            new docx.TextRun({
              text: doc.subtitle,
              size: Math.round(22 * ptMult),
              color: '4B5563',
            }),
          ],
        }),
      );
    }

    if (doc.dateText || doc.documentNumber) {
      const refParts = [
        doc.documentNumber ? `Ref: ${doc.documentNumber}` : '',
        doc.dateText ? `Date: ${doc.dateText}` : '',
      ].filter(Boolean);
      children.push(
        new docx.Paragraph({
          spacing: { after: 180 },
          children: [
            new docx.TextRun({
              text: refParts.join('  •  '),
              size: Math.round(19 * ptMult),
              color: '4B5563',
            }),
          ],
        }),
      );
    }

    if (doc.headerMeta.length > 0) {
      const metaRows = doc.headerMeta.map(
        (m) =>
          new docx.TableRow({
            children: [
              new docx.TableCell({
                width: { size: 32, type: docx.WidthType.PERCENTAGE },
                shading: { type: docx.ShadingType.CLEAR, fill: 'F4F4F5' },
                children: [
                  new docx.Paragraph({
                    children: [new docx.TextRun({ text: m.label, bold: true, size: 19 })],
                  }),
                ],
              }),
              new docx.TableCell({
                width: { size: 68, type: docx.WidthType.PERCENTAGE },
                children: [
                  new docx.Paragraph({
                    children: [new docx.TextRun({ text: m.value, size: 19 })],
                  }),
                ],
              }),
            ],
          }),
      );
      children.push(
        new docx.Table({
          width: { size: 100, type: docx.WidthType.PERCENTAGE },
          rows: metaRows,
        }),
      );
      children.push(new docx.Paragraph({ spacing: { after: 180 }, children: [] }));
    }

    for (const sec of doc.sections) {
      if (sec.heading) {
        children.push(
          new docx.Paragraph({
            heading: docx.HeadingLevel.HEADING_2,
            spacing: { before: 220, after: 100 },
            children: [
              new docx.TextRun({
                text: sec.heading,
                bold: true,
                size: Math.round(28 * ptMult),
                color: accent,
              }),
            ],
          }),
        );
      }

      for (const p of sec.paragraphs) {
        children.push(
          new docx.Paragraph({
            spacing: { after: 110 },
            children: [
              new docx.TextRun({
                text: p,
                size: Math.round(21 * ptMult),
                color: '1F2937',
              }),
            ],
          }),
        );
      }

      for (const b of sec.bullets) {
        children.push(
          new docx.Paragraph({
            bullet: { level: 0 },
            spacing: { after: 70 },
            children: [
              new docx.TextRun({
                text: b,
                size: Math.round(21 * ptMult),
                color: '1F2937',
              }),
            ],
          }),
        );
      }

      for (const im of sec.images) {
        const parsed = await dataUrlToPngOrJpgBytes(im.dataUrl);
        if (parsed) {
          const targetW = Math.min(460, parsed.width);
          const targetH = Math.round((targetW * parsed.height) / Math.max(1, parsed.width));
          children.push(
            new docx.Paragraph({
              spacing: { before: 100, after: 40 },
              children: [
                new docx.ImageRun({
                  type: 'png',
                  data: parsed.bytes,
                  transformation: { width: targetW, height: targetH },
                }),
              ],
            }),
          );
          if (im.caption) {
            children.push(
              new docx.Paragraph({
                spacing: { after: 120 },
                children: [
                  new docx.TextRun({ text: im.caption, italics: true, size: 17, color: '6B7280' }),
                ],
              }),
            );
          }
        }
      }

      if (sec.chart && sec.chart.labels.length >= 2) {
        const chartPng = await renderChartToPngDataUrl(sec.chart, DOC_FORGE_THEMES['minimal-light'], `#${accent}`);
        if (chartPng) {
          const parsedChart = await dataUrlToPngOrJpgBytes(chartPng);
          if (parsedChart) {
            children.push(
              new docx.Paragraph({
                spacing: { before: 120, after: 120 },
                children: [
                  new docx.ImageRun({
                    type: 'png',
                    data: parsedChart.bytes,
                    transformation: { width: 480, height: 204 },
                  }),
                ],
              }),
            );
          }
        }
      }

      if (sec.callout?.text) {
        children.push(
          new docx.Paragraph({
            spacing: { before: 100, after: 140 },
            shading: { type: docx.ShadingType.CLEAR, fill: 'F8FAFC' },
            children: [
              ...(sec.callout.label
                ? [new docx.TextRun({ text: `${sec.callout.label}: `, bold: true, size: 20, color: accent })]
                : []),
              new docx.TextRun({ text: sec.callout.text, size: 20, color: '1F2937' }),
            ],
          }),
        );
      }
    }

    for (const tbl of doc.tables) {
      if (tbl.caption) {
        children.push(
          new docx.Paragraph({
            spacing: { before: 200, after: 80 },
            children: [new docx.TextRun({ text: tbl.caption, bold: true, size: 22, color: accent })],
          }),
        );
      }
      const headerRow = new docx.TableRow({
        tableHeader: true,
        children: tbl.columns.map(
          (col) =>
            new docx.TableCell({
              shading: { type: docx.ShadingType.CLEAR, fill: 'F1F5F9' },
              children: [
                new docx.Paragraph({
                  children: [new docx.TextRun({ text: col, bold: true, size: 19 })],
                }),
              ],
            }),
        ),
      });
      const bodyRows = tbl.rows.map(
        (r) =>
          new docx.TableRow({
            children: r.map(
              (cell) =>
                new docx.TableCell({
                  children: [
                    new docx.Paragraph({
                      children: [new docx.TextRun({ text: cell, size: 19 })],
                    }),
                  ],
                }),
            ),
          }),
      );
      children.push(
        new docx.Table({
          width: { size: 100, type: docx.WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows],
        }),
      );
      children.push(new docx.Paragraph({ spacing: { after: 160 }, children: [] }));
    }

    if (doc.totals?.grandTotal) {
      const totalLines = [
        doc.totals.subtotal ? `Subtotal: ${doc.totals.subtotal}` : '',
        doc.totals.taxAmount ? `${doc.totals.taxLabel || 'GST'}: ${doc.totals.taxAmount}` : '',
        `Grand Total: ${doc.totals.grandTotal}`,
        doc.totals.amountInWords ? `In Words: ${doc.totals.amountInWords}` : '',
      ].filter(Boolean);
      for (const tl of totalLines) {
        children.push(
          new docx.Paragraph({
            alignment: docx.AlignmentType.RIGHT,
            spacing: { after: 60 },
            children: [
              new docx.TextRun({
                text: tl,
                bold: tl.startsWith('Grand Total'),
                size: tl.startsWith('Grand Total') ? 24 : 20,
                color: tl.startsWith('Grand Total') ? accent : '1F2937',
              }),
            ],
          }),
        );
      }
    }

    const cleanFooter = stripWatermarkText(doc.footerNote);
    if (cleanFooter) {
      children.push(
        new docx.Paragraph({
          spacing: { before: 240 },
          children: [new docx.TextRun({ text: cleanFooter, size: 18, color: '6B7280' })],
        }),
      );
    }

    const wordDoc = new docx.Document({
      sections: [{ children }],
    });
    const blob = await docx.Packer.toBlob(wordDoc);
    triggerBlobDownload(blob, `${slugifyFileName(doc.title, 'document')}.docx`);
    return true;
  } catch {
    return false;
  }
}

/**
 * 3A. Spreadsheet (.xlsx) via SheetJS — multi-sheet tables + outline + totals, ZERO watermarks.
 */
export async function exportDocForgeToXlsx(doc: DocForgeDocument): Promise<boolean> {
  try {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();

    if (doc.tables.length > 0) {
      doc.tables.forEach((tbl, idx) => {
        const aoa = [tbl.columns, ...tbl.rows];
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = tbl.columns.map((_, cIdx) => {
          const maxLen = aoa.reduce((best, r) => Math.max(best, String(r[cIdx] ?? '').length), 10);
          return { wch: Math.min(44, maxLen + 4) };
        });
        const sheetName = (tbl.caption || (doc.tables.length === 1 ? 'Data' : `Table_${idx + 1}`))
          .replace(/[:\\/?*[\]]/g, '')
          .slice(0, 31);
        XLSX.utils.book_append_sheet(wb, ws, sheetName || `Sheet_${idx + 1}`);
      });
    }

    const outlineRows: string[][] = [['Section', 'Summary', 'Key Points']];
    doc.sections.forEach((s) => {
      outlineRows.push([
        s.heading,
        s.paragraphs.join(' '),
        s.bullets.join(' • '),
      ]);
    });
    if (doc.totals?.grandTotal) {
      outlineRows.push(['Subtotal', doc.totals.subtotal || '', '']);
      if (doc.totals.taxAmount) {
        outlineRows.push([doc.totals.taxLabel || 'Tax', doc.totals.taxAmount, '']);
      }
      outlineRows.push(['Grand Total', doc.totals.grandTotal, doc.totals.amountInWords || '']);
    }

    if (outlineRows.length > 1 || doc.tables.length === 0) {
      const wsOutline = XLSX.utils.aoa_to_sheet(outlineRows);
      wsOutline['!cols'] = [{ wch: 28 }, { wch: 46 }, { wch: 52 }];
      XLSX.utils.book_append_sheet(wb, wsOutline, 'Outline');
    }

    XLSX.writeFile(wb, `${slugifyFileName(doc.title, 'spreadsheet')}.xlsx`);
    return true;
  } catch {
    return false;
  }
}

/**
 * 3B. RFC-4180 CSV Export — ZERO watermarks.
 */
export function buildDocForgeCsv(doc: DocForgeDocument): string {
  const esc = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [];

  if (doc.tables.length > 0) {
    doc.tables.forEach((tbl) => {
      if (tbl.caption) lines.push(esc(tbl.caption));
      lines.push(tbl.columns.map(esc).join(','));
      tbl.rows.forEach((r) => lines.push(r.map(esc).join(',')));
      lines.push('');
    });
  } else {
    lines.push(['Section', 'Paragraphs', 'Key Points'].map(esc).join(','));
    doc.sections.forEach((s) => {
      lines.push([s.heading, s.paragraphs.join(' '), s.bullets.join(' | ')].map(esc).join(','));
    });
  }
  return lines.join('\n').trim();
}

export function exportDocForgeToCsv(doc: DocForgeDocument): void {
  const csv = buildDocForgeCsv(doc);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, `${slugifyFileName(doc.title, 'data')}.csv`);
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * 4. High-Resolution Shareable Flashcard / Premium Note PNG (1080x1350) — STRICT ZERO WATERMARKS.
 */
export async function renderFlashcardCanvasPng(
  card: DocForgeFlashcard,
  themeId: DocForgeDocument['theme'],
  accentHex: string,
): Promise<{ dataUrl: string; blob: Blob | null }> {
  const palette = DOC_FORGE_THEMES[themeId] || DOC_FORGE_THEMES['warm-gold'];
  const accent = accentHex || palette.defaultAccent;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null };
  }

  // Wait for Noto Sans Devanagari + Inter fonts
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent hairline
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 14);

  const pad = 80;
  const contentW = W - pad * 2;
  let y = 96;

  // Kicker + Card Index
  ctx.font = '600 22px "Inter", "Noto Sans Devanagari", sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(card.kicker.slice(0, 44).toUpperCase(), pad, y);

  const indexText = `${String(card.index).padStart(2, '0')} / ${String(card.total).padStart(2, '0')}`;
  const idxWidth = ctx.measureText(indexText).width;
  ctx.fillStyle = palette.muted;
  ctx.fillText(indexText, W - pad - idxWidth, y);

  y += 58;

  // Headline
  ctx.font = '700 46px "Inter", "Noto Sans Devanagari", sans-serif';
  ctx.fillStyle = palette.text;
  const titleLines = wrapCanvasLines(ctx, card.title, contentW).slice(0, 3);
  for (const tl of titleLines) {
    ctx.fillText(tl, pad, y);
    y += 58;
  }

  y += 14;
  ctx.fillStyle = palette.border;
  ctx.fillRect(pad, y, contentW, 2);
  y += 38;

  // Optional concept photo embedded cleanly without cropping text
  if (card.imageDataUrl) {
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = card.imageDataUrl!;
    });
    if (loaded) {
      const boxH = 310;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, y, contentW, boxH, 20);
      ctx.clip();
      const scale = Math.max(contentW / loaded.width, boxH / loaded.height);
      const drawW = loaded.width * scale;
      const drawH = loaded.height * scale;
      ctx.drawImage(loaded, pad + (contentW - drawW) / 2, y + (boxH - drawH) / 2, drawW, drawH);
      ctx.restore();
      y += boxH + 40;
    }
  }

  // Summary paragraph
  if (card.summary) {
    ctx.font = '400 28px "Inter", "Noto Sans Devanagari", sans-serif';
    ctx.fillStyle = palette.muted;
    const sumLines = wrapCanvasLines(ctx, card.summary, contentW).slice(0, 4);
    for (const sl of sumLines) {
      ctx.fillText(sl, pad, y);
      y += 40;
    }
    y += 20;
  }

  // Bullet Points
  for (const pt of card.points.slice(0, 5)) {
    if (y > H - 150) break;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(pad + 10, y - 9, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '500 29px "Inter", "Noto Sans Devanagari", sans-serif';
    ctx.fillStyle = palette.text;
    const bLines = wrapCanvasLines(ctx, pt, contentW - 36).slice(0, 3);
    for (const bl of bLines) {
      ctx.fillText(bl, pad + 32, y);
      y += 40;
    }
    y += 14;
  }

  // Author line ONLY if user entered one — NO automatic watermark!
  if (card.authorLine) {
    ctx.fillStyle = palette.border;
    ctx.fillRect(pad, H - 108, contentW, 1.5);
    ctx.font = '600 24px "Inter", "Noto Sans Devanagari", sans-serif';
    ctx.fillStyle = palette.muted;
    ctx.fillText(card.authorLine, pad, H - 62);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  return { dataUrl, blob };
}

export async function downloadFlashcardPng(
  card: DocForgeFlashcard,
  themeId: DocForgeDocument['theme'],
  accentHex: string,
): Promise<boolean> {
  const { blob } = await renderFlashcardCanvasPng(card, themeId, accentHex);
  if (!blob) return false;
  triggerBlobDownload(blob, `${slugifyFileName(card.title, 'flashcard')}-${card.index}.png`);
  return true;
}

export { buildFlashcardsFromDoc };
