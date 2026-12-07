import fs from 'fs';
import path from 'path';
import { marked } from 'marked';
import { execSync } from 'child_process';
import katex from 'katex';

const ARTIFACT_DIR = 'C:\\Users\\admin\\.gemini\\antigravity\\brain\\e591fab7-9d1a-48f1-8095-c69ea2886b23';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const MD_PATH = path.join(ARTIFACT_DIR, 'HAB_Watch_Concept_Paper_and_Core_Methodology.md');

function preprocessMarkdownAndRenderMath(md) {
  let text = md;

  // 1. Convert GitHub alert callouts to elegant styled divs
  text = text.replace(/^>\s*\[!NOTE\]\s*(.*)$/gim, '<div class="callout callout-note"><strong>NOTE:</strong> $1</div>');
  text = text.replace(/^>\s*\[!IMPORTANT\]\s*(.*)$/gim, '<div class="callout callout-important"><strong>IMPORTANT:</strong> $1</div>');
  text = text.replace(/^>\s*\[!WARNING\]\s*(.*)$/gim, '<div class="callout callout-warning"><strong>WARNING:</strong> $1</div>');
  text = text.replace(/^>\s*\[!TIP\]\s*(.*)$/gim, '<div class="callout callout-tip"><strong>TIP:</strong> $1</div>');

  // 2. Tokenize Mermaid code blocks BEFORE marked processes them
  const mermaidMap = new Map();
  let mermaidIdx = 0;
  text = text.replace(/```mermaid([\s\S]*?)```/g, (match, code) => {
    const token = `@@MERMAIDTOKEN${mermaidIdx++}XYZ@@`;
    mermaidMap.set(token, `<div class="mermaid-container"><div class="mermaid">\n${code.trim()}\n</div></div>`);
    return `\n\n${token}\n\n`;
  });

  // 3. Status badges
  text = text.replace(/❌\s*/g, '<span class="badge badge-unmet">Unsupported</span> ');
  text = text.replace(/✅\s*/g, '<span class="badge badge-met">Operational</span> ');
  text = text.replace(/⚠️\s*/g, '<span class="badge badge-partial">Limited</span> ');

  // 4. Tokenize display math $$ ... $$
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
      console.warn('KaTeX Block Error:', e.message, 'for expr:', expr);
      blockMathMap.set(token, `<div class="katex-display-container"><code>${expr}</code></div>`);
    }
    return `\n\n${token}\n\n`;
  });

  // 5. Tokenize inline math $ ... $
  const inlineMathMap = new Map();
  let inlineIdx = 0;
  text = text.replace(/\$([^\$\n]+?)\$/g, (match, expr) => {
    const token = `@@KATEXINLINETOKEN${inlineIdx++}XYZ@@`;
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
        output: 'html'
      });
      inlineMathMap.set(token, rendered);
    } catch (e) {
      console.warn('KaTeX Inline Error:', e.message, 'for expr:', expr);
      inlineMathMap.set(token, `<code>${expr}</code>`);
    }
    return token;
  });

  // Prevent awkward line breaks
  text = text.replace(/([<>]|≤|≥)\s*(\d)/g, '$1\u00a0$2');
  text = text.replace(/(\d+)\s*(km|m\/s|mg\/m³|µg\/L|cells\/L|dB)/g, '$1\u00a0$2');

  // Parse Markdown with marked
  let html = marked.parse(text);

  // Re-inject KaTeX HTML
  for (const [token, rendered] of blockMathMap.entries()) {
    html = html.replace(new RegExp(`<p>\\s*${token}\\s*<\\/p>`, 'g'), rendered);
    html = html.replace(new RegExp(token, 'g'), rendered);
  }
  for (const [token, rendered] of inlineMathMap.entries()) {
    html = html.replace(new RegExp(token, 'g'), rendered);
  }
  for (const [token, rendered] of mermaidMap.entries()) {
    html = html.replace(new RegExp(`<p>\\s*${token}\\s*<\\/p>`, 'g'), rendered);
    html = html.replace(new RegExp(token, 'g'), rendered);
  }

  return html;
}

function buildHtml(bodyHtml) {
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
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>HAB Watch: Concept Paper & Core Scientific Methodology</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  
  <style>
    ${katexCss}
  </style>

  <script src="https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js"></script>

  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap');

    @page {
      size: A4 portrait;
      margin: 18mm 15mm 20mm 15mm;
      @top-left {
        content: "HAB Watch | Concept Paper & Research Methodology";
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7.5pt;
        color: #64748b;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 4px;
      }
      @top-right {
        content: "Research Prototype v2.6";
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7.5pt;
        color: #64748b;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 4px;
      }
      @bottom-left {
        content: "HAB Watch • Coastal Environmental Telemetry & Aquaculture Decision Support";
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7pt;
        color: #94a3b8;
        border-top: 1px solid #e2e8f0;
        padding-top: 4px;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: 'Inter', -apple-system, sans-serif;
        font-size: 7pt;
        color: #64748b;
        border-top: 1px solid #e2e8f0;
        padding-top: 4px;
      }
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 9.2pt;
      line-height: 1.55;
      color: #1e293b;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }

    .document-wrapper {
      max-width: 100%;
      margin: 0 auto;
      padding: 5px 0;
    }

    h1 {
      font-size: 18pt;
      font-weight: 800;
      line-height: 1.25;
      color: #0f172a;
      margin-top: 0;
      margin-bottom: 8px;
      border-bottom: 3px solid #0284c7;
      padding-bottom: 10px;
      page-break-after: avoid;
    }

    h2 {
      font-size: 13pt;
      font-weight: 700;
      color: #0369a1;
      margin-top: 24px;
      margin-bottom: 10px;
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 5px;
      page-break-after: avoid;
    }

    h3 {
      font-size: 10.5pt;
      font-weight: 700;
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
      padding-left: 22px;
    }

    li {
      margin-bottom: 4px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin: 14px 0;
      font-size: 8pt;
      page-break-inside: avoid;
      background: #ffffff;
    }

    th {
      background-color: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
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

    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 7.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }

    .badge-met {
      background-color: #dcfce7;
      color: #15803d;
      border: 1px solid #bbf7d0;
    }

    .badge-unmet {
      background-color: #fee2e2;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }

    .badge-partial {
      background-color: #fef3c7;
      color: #b45309;
      border: 1px solid #fde68a;
    }

    .callout {
      padding: 10px 14px;
      margin: 14px 0;
      border-radius: 6px;
      border-left: 4px solid #0284c7;
      background-color: #f0f9ff;
      font-size: 8.5pt;
      page-break-inside: avoid;
    }

    .callout-note {
      border-left-color: #0284c7;
      background-color: #f0f9ff;
    }

    .callout-important {
      border-left-color: #7c3aed;
      background-color: #f5f3ff;
    }

    .callout-warning {
      border-left-color: #eab308;
      background-color: #fefce8;
    }

    .callout-tip {
      border-left-color: #10b981;
      background-color: #ecfdf5;
    }

    .katex-display-container {
      margin: 14px 0;
      padding: 10px 14px;
      background: #f8fafc;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
      overflow-x: auto;
      page-break-inside: avoid;
    }

    .katex-display {
      margin: 0 !important;
    }

    .mermaid-container {
      margin: 16px 0;
      padding: 12px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      display: flex;
      justify-content: center;
      page-break-inside: avoid;
    }

    code {
      font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
      font-size: 8pt;
      background: #f1f5f9;
      padding: 1.5px 4px;
      border-radius: 3px;
      color: #0f172a;
    }

    hr {
      border: none;
      border-top: 1px solid #e2e8f0;
      margin: 18px 0;
    }
  </style>
</head>
<body>
  <div class="document-wrapper">
    ${bodyHtml}
  </div>

  <script>
    mermaid.initialize({
      startOnLoad: true,
      theme: 'default',
      securityLevel: 'loose',
      flowchart: {
        useMaxWidth: true,
        htmlLabels: true,
        curve: 'basis'
      }
    });
  </script>
</body>
</html>`;
}

async function run() {
  console.log('Generating Concept Paper & Core Methodology PDF from source markdown...');

  if (!fs.existsSync(MD_PATH)) {
    throw new Error(`Markdown file not found: ${MD_PATH}`);
  }

  const rawMd = fs.readFileSync(MD_PATH, 'utf-8');
  const processedHtml = preprocessMarkdownAndRenderMath(rawMd);
  const fullHtml = buildHtml(processedHtml);

  const htmlOutPublic = path.resolve('public/HAB_Watch_Concept_Paper_and_Core_Methodology.html');
  const htmlOutArtifact = path.join(ARTIFACT_DIR, 'HAB_Watch_Concept_Paper_and_Core_Methodology.html');
  fs.writeFileSync(htmlOutPublic, fullHtml, 'utf-8');
  fs.writeFileSync(htmlOutArtifact, fullHtml, 'utf-8');
  console.log(`✓ HTML compiled: ${htmlOutPublic}`);

  const pdfOutPublic = path.resolve('public/HAB_Watch_Concept_Paper_and_Core_Methodology.pdf');
  const pdfOutArtifact = path.join(ARTIFACT_DIR, 'HAB_Watch_Concept_Paper_and_Core_Methodology.pdf');
  const fileUrl = `file:///${htmlOutPublic.replace(/\\/g, '/')}`;

  if (fs.existsSync(pdfOutPublic)) fs.unlinkSync(pdfOutPublic);

  console.log(`Rendering PDF via Chrome headless (virtual time budget: 10s)...`);
  execSync(
    `"${CHROME_PATH}" --headless=new --disable-gpu --virtual-time-budget=10000 --no-pdf-header-footer --print-to-pdf="${pdfOutPublic}" "${fileUrl}"`,
    { stdio: 'inherit' }
  );

  if (fs.existsSync(pdfOutPublic)) {
    fs.copyFileSync(pdfOutPublic, pdfOutArtifact);
    const sizeMb = (fs.statSync(pdfOutPublic).size / (1024 * 1024)).toFixed(2);
    console.log(`✓ PDF successfully generated:`);
    console.log(`   Public:   ${pdfOutPublic} (${sizeMb} MB)`);
    console.log(`   Artifact: ${pdfOutArtifact}`);
  } else {
    throw new Error('PDF output file was not created by Chrome headless.');
  }
}

run().catch((err) => {
  console.error('Fatal error during PDF generation:', err);
  process.exit(1);
});
