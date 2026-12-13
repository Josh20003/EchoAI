# File conversions in chat

Attach a file and ask “convert this PDF to Word”, “convert this to Excel”, or “convert this to PowerPoint”. Guests can convert attachments and download the result in chat. Signed-in users can also name a file from My Files.

Attaching or dropping a file opens a choice of actions. The browser holds the file until you give instructions. Use **Cancel** to discard it, choose a format to convert it, or use **Save to My Files** to save the original to your account. Choosing conversion sends the file to the applicable processor. A converted attachment stays in the tab until you download it or explicitly save it. Refreshing the page clears temporary downloads.

Short replies work across formats. After attaching a document, try "Okay to Word", "Excel instead", "Yes, as a PowerPoint presentation" or "to JPG". A short correction immediately after a conversion reuses the original attachment in the current chat. To convert the latest download instead, say "Convert it to PDF" or give the output filename. Only compatible targets appear in the file prompt.

## Supported formats

| Conversion | Engine | Output |
| --- | --- | --- |
| DOC/DOCX → PDF | iLovePDF | Office document exported to PDF |
| XLS/XLSX → PDF | iLovePDF | Spreadsheet exported to PDF |
| PPT/PPTX → PDF | iLovePDF | Presentation exported to PDF |
| JPG/JPEG/PNG → PDF | iLovePDF | Image converted to PDF |
| PDF → JPG | iLovePDF | Page images; multiple pages may arrive in a ZIP |
| PDF → Word (.docx) | EchoAI local converter | Editable extracted text and embedded images. Layout is approximate; image-only pages remain page images. |
| PDF → Excel (.xlsx) | EchoAI local converter | Detected tables become cells, with one worksheet per PDF page. Pages without detected tables become text rows. |
| PDF → PowerPoint (.pptx) | EchoAI local converter | One page image per slide, with extracted text in speaker notes. Text within the images is not independently editable. |

Conversions may alter the source layout. Original spreadsheet formulas cannot be recovered from a PDF. Scanned PDFs need OCR for editable text or cells. Word and PowerPoint preserve scanned pages as images; an entirely image-only PDF cannot currently become editable Excel cells. Mixed PDFs flag pages without extractable text in the corresponding worksheet.

### Converting between Office formats

Word, Excel and PowerPoint can each be converted to either of the other two formats. EchoAI sends the original to iLovePDF for one Office-to-PDF export, then converts that PDF on the EchoAI backend. The temporary PDF stays out of My Files and account storage. The intermediate must be a single PDF up to 30 MB and 60 pages. PowerPoint outputs use page images. Excel extracts table cells or rows and cannot recover formulas. Word extracts text and images with approximate layout. Both steps share the conversion time limit.

## Setup

Use Node.js 22.13+ (verified on 24.15). Run `npm ci --legacy-peer-deps`, `npm run server` and `npm run dev`.

PDF → Word, Excel and PowerPoint require no additional API key, credits or external document upload. The PDF renderer and Office writers run on the backend, outside the browser bundle.

Office exports, image to PDF and PDF to JPG require an iLoveAPI project from https://www.iloveapi.com/user/projects. Set `ILOVEPDF_PUBLIC_KEY` and `ILOVEPDF_SECRET_KEY` in the ignored local `.env`, then restart the backend. Keys stay server-side, separate from OpenRouter credentials.

`/api/conversions/status` requires sign-in and reports tool availability without exposing keys. Local tools remain available without an iLovePDF key. Configuration presence alone does not validate provider credentials or credits.

## Implementation and limits

`shared/conversions.js` defines fourteen tools and chat intents. `server/conversions.js` validates binary input and dispatches to iLovePDF or `server/local-conversions.js`. The latter forks a separate Node process running `server/pdf-office-worker.js`. A native renderer failure cannot crash the HTTP server. Cancellation and deadlines stop the owned process. API secrets are removed from its environment. No shell commands or caller-supplied paths are executed.

Local conversion uses PDFParse/PDF.js, docx, write-excel-file and PptxGenJS. PDF JavaScript evaluation is disabled. Spreadsheet values are strings or numbers, never formulas. Files are generated in memory. The iLovePDF workflow retains assigned-host validation and best-effort task deletion.

- Input: 30 MB maximum; output: 75 MB maximum.
- Local PDFs: up to 60 pages, with text, cell, image-count and raster limits.
- Two simultaneous conversions per server; a 120-second deadline per conversion.
- No automatic provider-processing retries.

Guests can make up to 10 conversion attempts per IP address in a 10-minute window. The limit is in memory per backend process. The server also enforces two concurrent conversions. For a public deployment, set a shared provider budget and configure proxy and network limits. External conversions use the server owner's iLovePDF credits.

The server binds to loopback. Only conversion requests can access file tools as a guest. General AI, storage and file management require an authenticated account. See [storage and privacy](STORAGE.md).

## Verification

The automated tests cover real DOCX/XLSX/PPTX generation. Tests inspect Office XML, source text across pages, table values, literal formula-like strings, slide images, image-only pages, OCR errors, limits, cancellation, deadlines and local HTTP routing without a key or network call.

Browser tests cover guest conversions, explicit saves, reloads after saving and real downloads. Local tests use no iLovePDF credits.

An earlier live iLovePDF check also converted a DOCX attachment into a valid PDF. Example outputs are under the ignored `artifacts/conversions/` directory.

References: [iLoveAPI](https://www.iloveapi.com/docs/api-reference), [PDFParse](https://github.com/mehmet-kozan/pdf-parse), [docx](https://docx.js.org/), [write-excel-file](https://github.com/catamphetamine/write-excel-file), [PptxGenJS](https://gitbrent.github.io/PptxGenJS/).
