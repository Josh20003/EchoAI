# EchoAI website storage

## Run locally

Use Node.js 22.13 or newer. Run `npm ci --legacy-peer-deps`, then start `npm run server` and `npm run dev` in separate terminals. Open [EchoAI](http://127.0.0.1:3000/chat). The welcome screen is public. Guests can [convert attachments](FILE_CONVERSIONS.md) and download temporary results. Attachments are saved only when requested. Select **Create account** to start with an empty library. Use **Sign out** below **Security** in Settings.

The server creates `.echoai/echoai.sqlite` for accounts, password hashes, expiring sessions, file metadata, extracted text, preferences, categories and remembered file chats. Original files are stored under `.echoai/files/` by default. Keep this directory private and on persistent storage. When backing up SQLite, use a consistent SQLite backup or stop the backend first. Back up any local originals too. The R2 bucket alone cannot restore an account.

**Previous browser files** appear as an optional import under **Settings → Account** for the first registered account, in the same browser and origin where the files were added. Use this only on your own browser profile. The import copies the original uploads into the signed-in account. Sample files and old chat history are excluded.

## Set up a private Cloudflare R2 bucket

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/). Select your account and open **Storage & databases → R2 object storage**. If asked to activate R2, review the [current pricing](https://developers.cloudflare.com/r2/pricing/) and any billing requirements before accepting. Standard storage has a shared monthly free allowance. Usage beyond the allowance may incur charges.
2. Choose **Create bucket**. Use a dedicated name such as `echoai-files`, Standard storage and automatic location. Leave public access off. The website uses the backend for access. No public URL or bucket CORS rule is required.
3. On the R2 overview, find the **Account ID** and open **Manage API Tokens**. Follow [Cloudflare's R2 credentials guide](https://developers.cloudflare.com/r2/api/tokens/). Create an **Object Read & Write** token scoped to the new bucket only. Save the **Access Key ID** and **Secret Access Key** in a password manager. EchoAI uses the S3 credentials. Keep secrets out of chat, screenshots, Git and frontend code.
4. From the EchoAI project folder, run `npm run setup:r2` in a private terminal. Enter the account ID, bucket name and the two S3 credentials. The credential prompts hide typing. Confirm the small upload, read and delete test. Upon success, the script saves `.echoai/r2.json`. This is a local plaintext secrets file. Limit OS access to the backend user.
5. Restart the backend with `npm run server`. Reload the website and check **Settings → Storage**. Upload a harmless text file, download it, compare the contents, then delete the test file. R2 objects have opaque keys under `echoai/<account-id>/<file-id>`.

The built-in endpoint uses a standard bucket without a jurisdiction restriction. The server can also read `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` from server-side environment variables. A local `.echoai/r2.json` takes precedence. Configure only one method. If a setup file already exists, the script refuses to overwrite it.

**Existing files stay where they were uploaded.** New uploads use the configured bucket, with temporary local staging during upload. Keep the original bucket connected for earlier R2 files. If R2 is unreachable the server reports an error. It never silently redirects those uploads to a different destination. The Storage Overview counts the signed-in user's saved library, excluding chat-only results. Check Cloudflare for account-wide billing.

## Search in the website

- **My Files** searches the account's saved names and readable content. The per-file upload limit is 100 MiB. Extraction is limited to 100,000 characters, with PDF limits of 30 MiB and 60 pages. DOCX, XLSX and PPTX extraction reads selected XML text from archives up to 12 MiB. TXT, MD and CSV text is supported. A scan without a text layer needs OCR. Files that cannot be read remain available for download.
- **Folder** in the signed-in chat opens the browser's folder chooser. Select a small folder, then ask “Find the PDF on my PC about database architecture.” Search matches words in filenames and readable content. Results offer **Download** and **Save to My Files**. Saving sends the selected file to the account. Search itself runs in the browser. It does not send the folder to an AI provider. It cannot see other folders or automatically sync changes. Disconnect, refresh or sign out to release the selection.
- Browser folder search skips dot-prefixed paths and node_modules. It scans filenames and checks up to 80 eligible documents per query when needed. It reads up to 150,000 bytes of text or 30 PDF pages and skips PDF and Office content over 12 MiB. Select a narrower folder for hard-to-find files. Local folder results are excluded from saved history. Browser support for folder selection varies.
- General chat requests send text to the configured AI provider. **Ask EchoAI** in a file preview sends the question and up to 10,000 characters of extracted text. [File conversions](FILE_CONVERSIONS.md) may use an external provider depending on the requested format.

## Deployment scope

This is a local website. Public hosting needs a persistent backend disk, HTTPS, an explicit allowed origin, protected secrets, abuse and storage limits, and a backup plan. Password reset and email verification are not configured. Sessions expire after seven days. The API listens on loopback. Keep the development server private.
