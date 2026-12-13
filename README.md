# EchoAI

Sometimes I remember what I wrote in a document but have no idea what I called it. That's the problem I built EchoAI to solve.

You can ask something like "Find the PDF about faculty workload" and EchoAI will check filenames and the text it can read inside your documents. You can also drop a file into chat, ask for a conversion, and preview the result before downloading it.

## Running it locally

You'll need Node.js 22.13 or newer and npm.

```sh
git clone https://github.com/Josh20003/EchoAI.git
cd EchoAI
npm ci --legacy-peer-deps
```

On Windows, double-click **Start EchoAI.cmd** and leave the two minimized windows open. You can also start the API and website yourself in separate terminals.

```sh
npm run server
```

```sh
npm run dev -- --host 127.0.0.1
```

Open [EchoAI](http://127.0.0.1:3000/chat). If the browser says the connection was refused, check that the website is running on port 3000 and the [API](http://127.0.0.1:3001/health) is running on port 3001.

## What you can do

- **Convert a file without signing up.** Attach a PDF and try "Convert this to Word". You can switch formats by saying "Excel instead". Download the result before refreshing the page.
- **Keep your files together.** Sign in to save files, mark favorites, organize categories, and pin conversations. Attaching a file in chat gives you a choice of what to do with it.
- **Search a folder on your PC.** Sign in and choose **Folder** in the chat bar. The browser searches that folder locally for the current session. Choose **Save to My Files** if you want to upload a copy.

## Optional setup

File search and PDF exports to Word, Excel, and PowerPoint work without an API key. To enable other features, copy `.env.example` to `.env` if you don't have one yet. Restart the API after editing it.

| Feature | What you'll need |
| --- | --- |
| General AI chat | An OpenRouter key in `AI_API_KEY`, or another OpenAI-compatible provider |
| Office or image to PDF, PDF to JPG, and Office to Office | An iLovePDF project with `ILOVEPDF_PUBLIC_KEY` and `ILOVEPDF_SECRET_KEY`. These conversions send the file to iLovePDF. |
| Cloud file storage | A private Cloudflare R2 bucket. See the [storage guide](docs/STORAGE.md). |

By default, SQLite keeps account and file information in `.echoai/echoai.sqlite`. Saved files go in `.echoai/files/`. Keep both `.echoai/` and `.env` private.

See the [conversion guide](docs/FILE_CONVERSIONS.md) for supported formats and the limits of scanned PDFs.

## Development

The frontend uses React and Vite with components adapted from [React Bits](https://reactbits.dev/). The API uses Express and SQLite.

- `npm test` runs the server and search tests.
- `npm run test:ui` builds the site and runs Playwright tests in Microsoft Edge with temporary accounts.
- `npm run build` builds the frontend in `dist/`.

## License

MIT
