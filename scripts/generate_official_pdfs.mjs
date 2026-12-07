import fs from 'fs';
import path from 'path';
import { marked } from 'marked';
import { execSync } from 'child_process';
import katex from 'katex';

const ARTIFACT_DIR = 'C:\\Users\\admin\\.gemini\\antigravity\\brain\\e591fab7-9d1a-48f1-8095-c69ea2886b23';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const DOCUMENTS = [
  {
    id: 'academic-paper',
    isMalay: false,
    mdPath: path.join(ARTIFACT_DIR, 'ACADEMIC_RESEARCH_PAPER_JOHOR_HAB_WATCH.md'),
    title: 'A Multi-Sensor Biophysical Framework for Retrospective Hindcasting and Operational Early Warning of Harmful Algal Blooms in Tropical Coastal Aquaculture',
    htmlOut: path.resolve('public/Johor_HAB_Watch_Academic_Research_Paper.html'),
    pdfOut: path.resolve('public/Johor_HAB_Watch_Academic_Research_Paper.pdf'),
    headerLeft: 'Johor HAB Watch | Scientific Research Framework',
    headerRight: 'Academic Research Manuscript',
  },
  {
    id: 'dokumen-rujukan',
    isMalay: true,
    mdPath: path.join(ARTIFACT_DIR, 'DOKUMEN_RUJUKAN_SAINTIFIK_DAN_TEKNIKAL_JOHOR_HAB_WATCH.md'),
    title: 'Dokumen Rujukan Saintifik dan Spesifikasi Teknikal Johor HAB Watch',
    htmlOut: path.resolve('public/Dokumen_Rujukan_Saintifik_dan_Teknikal.html'),
    pdfOut: path.resolve('public/Dokumen_Rujukan_Saintifik_dan_Teknikal.pdf'),
    headerLeft: 'Johor HAB Watch | Spesifikasi Teknikal',
    headerRight: 'Dokumen Rujukan Operasi & SOP',
  }
];

function preprocessMarkdownAndRenderMath(md, isMalay) {
  let text = md;

  // 1. Convert GitHub-style alert callouts to custom HTML classes
  text = text.replace(/^>\s*\[!NOTE\]\s*(.*)$/gim, '<div class="callout callout-note"><strong>NOTE:</strong> $1</div>');
  text = text.replace(/^>\s*\[!IMPORTANT\]\s*(.*)$/gim, '<div class="callout callout-important"><strong>IMPORTANT:</strong> $1</div>');
  text = text.replace(/^>\s*\[!WARNING\]\s*(.*)$/gim, '<div class="callout callout-warning"><strong>WARNING:</strong> $1</div>');
  text = text.replace(/^>\s*\[!TIP\]\s*(.*)$/gim, '<div class="callout callout-tip"><strong>TIP:</strong> $1</div>');

  // 2. Protect Mermaid code blocks
  text = text.replace(/```mermaid([\s\S]*?)```/g, (match, code) => {
    return `<div class="mermaid-container"><div class="mermaid">\n${code.trim()}\n</div></div>`;
  });

  // 3. Replace mobile emojis in tables with elegant, publication-grade academic status badges
  if (isMalay) {
    text = text.replace(/❌\s*/g, '<span class="badge badge-unmet">Tiada / Terhad</span> ');
    text = text.replace(/✅\s*/g, '<span class="badge badge-met">Disokong</span> ');
    text = text.replace(/⚠️\s*/g, '<span class="badge badge-partial">Sebahagian</span> ');
  } else {
    text = text.replace(/❌\s*/g, '<span class="badge badge-unmet">Unsupported</span> ');
    text = text.replace(/✅\s*/g, '<span class="badge badge-met">Operational</span> ');
    text = text.replace(/⚠️\s*/g, '<span class="badge badge-partial">Limited</span> ');
  }

  // 4. Tokenize display math $$ ... $$ BEFORE marked processes it
  const blockMathMap = new Map();
  let blockIdx = 0;
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match, expr) => {
    const token = `@@KATEXBLOCKTOKEN${blockIdx++}XYZ@@`;
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
        output: 'html'
      });
      blockMathMap.set(token, `<div class="katex-display-container">${rendered}</div>`);
    } catch (e) {
      blockMathMap.set(token, `<div class="katex-display-container"><code>${expr}</code></div>`);
    }
    return `\n\n${token}\n\n`;
  });

  // 5. Tokenize parenthesized inline math ($ ... $) with unbreakable wrappers
  const inlineMathMap = new Map();
  let inlineIdx = 0;
  text = text.replace(/\(\$([^\$\n]+?)\$\)/g, (match, expr) => {
    const token = `@@KATEXINLINETOKEN${inlineIdx++}XYZ@@`;
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
        output: 'html'
      });
      inlineMathMap.set(token, `<span style="white-space: nowrap;">(${rendered})</span>`);
    } catch (e) {
      inlineMathMap.set(token, `<span>(${expr})</span>`);
    }
    return token;
  });

  // 6. Tokenize remaining inline math $ ... $ BEFORE marked processes it
  text = text.replace(/\$([^\$\n]+?)\$/g, (match, expr) => {
    const token = `@@KATEXINLINETOKEN${inlineIdx++}XYZ@@`;
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
        output: 'html'
      });
      inlineMathMap.set(token, `<span style="white-space: nowrap;">${rendered}</span>`);
    } catch (e) {
      inlineMathMap.set(token, `<code>${expr}</code>`);
    }
    return token;
  });

  // 6b. Prevent awkward line breaks on inequalities, units, and backticked parentheticals in body text
  text = text.replace(/([<>]|≤|≥)\s*(\d)/g, '$1\u00a0$2');
  text = text.replace(/(\d+)\s*(km|m\/s|mg\/m³|µg\/L|cells\/L|sel\/L)/g, '$1\u00a0$2');
  text = text.replace(/\(\s*`([^`]+)`\s*\)/g, '(`$1`)');

  // 7. Parse Markdown with marked
  let html = marked.parse(text);

  // 7. Re-inject pre-rendered KaTeX HTML
  for (const [token, rendered] of blockMathMap.entries()) {
    html = html.replace(new RegExp(`<p>\\s*${token}\\s*<\\/p>`, 'g'), rendered);
    html = html.replace(new RegExp(token, 'g'), rendered);
  }
  for (const [token, rendered] of inlineMathMap.entries()) {
    html = html.replace(new RegExp(token, 'g'), rendered);
  }

  return html;
}

function buildHtml(doc, bodyHtml) {
  // Read local KaTeX CSS to eliminate external CDN dependency for fonts and layout
  let katexCss = '';
  try {
    const katexCssPath = path.resolve('node_modules/katex/dist/katex.min.css');
    if (fs.existsSync(katexCssPath)) {
      katexCss = fs.readFileSync(katexCssPath, 'utf-8');
    }
  } catch (err) {
    console.warn('Could not read local katex.min.css:', err);
  }

  return `<!DOCTYPE html>
<html lang="${doc.isMalay ? 'ms' : 'en'}">
<head>
  <meta charset="utf-8">
  <title>${doc.title}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  
  <!-- Embedded KaTeX CSS for 100% offline, crisp mathematical formulas -->
  <style>
    ${katexCss}
  </style>

  <!-- Mermaid for clean vector diagrams -->
  <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>

  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');

    @page {
      size: A4 portrait;
      margin: 18mm 15mm 20mm 15mm;
      @top-left {
        content: "${doc.headerLeft}";
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7.5pt;
        color: #64748b;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 4px;
      }
      @top-right {
        content: "${doc.headerRight}";
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7.5pt;
        color: #64748b;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 4px;
      }
      @bottom-left {
        content: "CONFIDENTIAL & PROPRIETARY | For Academic Evaluation Only";
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7.5pt;
        color: #94a3b8;
      }
      @bottom-right {
        content: "Page " counter(page);
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7.5pt;
        font-weight: 600;
        color: #475569;
      }
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 9.5pt;
      line-height: 1.6;
      color: #1e293b;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }

    .document-wrapper {
      max-width: 100%;
      margin: 0 auto;
      padding: 10px 0;
    }

    /* Academic Title Block */
    h1 {
      font-size: 19pt;
      font-weight: 700;
      line-height: 1.25;
      color: #0f172a;
      margin-top: 0;
      margin-bottom: 14px;
      border-bottom: 3px solid #0284c7;
      padding-bottom: 10px;
      page-break-after: avoid;
    }

    h2 {
      font-size: 13.5pt;
      font-weight: 600;
      color: #0369a1;
      margin-top: 26px;
      margin-bottom: 10px;
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 5px;
      page-break-after: avoid;
    }

    h3 {
      font-size: 10.5pt;
      font-weight: 600;
      color: #1e293b;
      margin-top: 18px;
      margin-bottom: 8px;
      page-break-after: avoid;
    }

    h4 {
      font-size: 9.5pt;
      font-weight: 600;
      color: #334155;
      margin-top: 14px;
      margin-bottom: 6px;
      page-break-after: avoid;
    }

    p {
      margin: 8px 0;
      text-align: justify;
    }

    ul, ol {
      margin: 8px 0;
      padding-left: 24px;
    }

    li {
      margin-bottom: 4px;
    }

    /* Formal Academic Table Styling */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 16px 0;
      font-size: 8pt;
      page-break-inside: avoid;
      background: #ffffff;
    }

    th {
      background-color: #f1f5f9;
      color: #0f172a;
      font-weight: 600;
      text-align: left;
      padding: 7px 8px;
      border: 1px solid #cbd5e1;
      border-top: 2px solid #0284c7;
    }

    td {
      padding: 6px 8px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }

    tr:nth-child(even) td {
      background-color: #f8fafc;
    }

    /* Publication-Grade Status Badges */
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 7.5pt;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: 0.2px;
      vertical-align: middle;
      white-space: nowrap;
    }

    .badge-met {
      background-color: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
    }

    .badge-unmet {
      background-color: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }

    .badge-partial {
      background-color: #fffbeb;
      color: #b45309;
      border: 1px solid #fde68a;
    }

    /* Callout & Alert Boxes */
    .callout {
      margin: 14px 0;
      padding: 10px 14px;
      border-radius: 6px;
      border-left: 4px solid #0284c7;
      background-color: #f0f9ff;
      page-break-inside: avoid;
      font-size: 9pt;
    }

    .callout-important {
      border-left-color: #dc2626;
      background-color: #fef2f2;
      color: #991b1b;
    }

    .callout-warning {
      border-left-color: #ea580c;
      background-color: #fff7ed;
      color: #9a3412;
    }

    .callout-note {
      border-left-color: #0284c7;
      background-color: #f0f9ff;
      color: #075985;
    }

    .callout-tip {
      border-left-color: #16a34a;
      background-color: #f0fdf4;
      color: #166534;
    }

    blockquote {
      margin: 12px 0;
      padding: 8px 16px;
      border-left: 4px solid #94a3b8;
      background-color: #f8fafc;
      color: #334155;
      font-style: italic;
      page-break-inside: avoid;
    }

    /* Mermaid Diagrams Styling */
    .mermaid-container {
      display: flex;
      justify-content: center;
      margin: 18px 0;
      padding: 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      page-break-inside: avoid;
    }

    .mermaid {
      max-width: 100%;
    }

    .mermaid svg {
      max-width: 100% !important;
      height: auto !important;
    }

    img {
      max-width: 100% !important;
      height: auto !important;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      margin: 14px auto 6px auto;
      display: block;
      page-break-inside: avoid;
    }

    /* Code Blocks */
    code {
      font-family: 'Consolas', 'Courier New', monospace;
      font-size: 8.5pt;
      background-color: #f1f5f9;
      padding: 1.5px 4px;
      border-radius: 3px;
      color: #0f172a;
    }

    pre code {
      display: block;
      padding: 10px 14px;
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      overflow-x: auto;
      line-height: 1.45;
      page-break-inside: avoid;
    }

    hr {
      border: none;
      border-top: 1px solid #e2e8f0;
      margin: 20px 0;
    }

    /* KaTeX Styling */
    .katex {
      font-size: 1.02em !important;
      text-rendering: auto;
      white-space: nowrap !important;
    }

    .katex-display-container {
      margin: 14px 0;
      padding: 6px 0;
      text-align: center;
      overflow-x: auto;
      overflow-y: hidden;
      page-break-inside: avoid;
    }

    @media print {
      body {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print {
        display: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="document-wrapper">
    ${bodyHtml}
  </div>

  <script>
    if (typeof mermaid !== 'undefined') {
      mermaid.initialize({
        startOnLoad: true,
        theme: 'neutral',
        flowchart: { curve: 'linear', useMaxWidth: true },
        securityLevel: 'loose'
      });
    }
  </script>
</body>
</html>`;
}

async function run() {
  console.log('Starting Publication-Grade PDF & HTML Generation (Server-Side KaTeX & Clean Badges)...\n');

  for (const doc of DOCUMENTS) {
    if (!fs.existsSync(doc.mdPath)) {
      console.warn(`File not found: ${doc.mdPath}, skipping.`);
      continue;
    }

    console.log(`Processing: ${doc.id}`);
    const rawMd = fs.readFileSync(doc.mdPath, 'utf-8');
    const processedHtml = preprocessMarkdownAndRenderMath(rawMd, doc.isMalay);
    const fullHtml = buildHtml(doc, processedHtml);

    // Save HTML
    fs.writeFileSync(doc.htmlOut, fullHtml, 'utf-8');
    console.log(`  -> HTML saved: ${doc.htmlOut} (${fs.statSync(doc.htmlOut).size} bytes)`);

    // Generate PDF via Chrome headless
    console.log(`  -> Rendering PDF via Chrome headless...`);
    const fileUrl = `file:///${doc.htmlOut.replace(/\\/g, '/')}`;
    if (fs.existsSync(doc.pdfOut)) fs.unlinkSync(doc.pdfOut);

    try {
      execSync(
        `"${CHROME_PATH}" --headless=new --disable-gpu --virtual-time-budget=9000 --no-pdf-header-footer --print-to-pdf="${doc.pdfOut}" "${fileUrl}"`,
        { stdio: 'inherit' }
      );
      if (fs.existsSync(doc.pdfOut)) {
        const sizeMb = (fs.statSync(doc.pdfOut).size / (1024 * 1024)).toFixed(2);
        console.log(`  -> PDF generated successfully: ${doc.pdfOut} (${sizeMb} MB)`);
        
        // Sync to artifact directory
        const artifactPdf = path.join(ARTIFACT_DIR, path.basename(doc.pdfOut));
        const artifactHtml = path.join(ARTIFACT_DIR, path.basename(doc.htmlOut));
        fs.copyFileSync(doc.pdfOut, artifactPdf);
        fs.copyFileSync(doc.htmlOut, artifactHtml);
        console.log(`  -> Synced to artifact directory: ${artifactPdf}`);
      }
    } catch (err) {
      console.error(`  -> Chrome render error for ${doc.id}:`, err);
    }
    console.log('');
  }

  console.log('All PDF and HTML documents generated successfully!');
}

run();
