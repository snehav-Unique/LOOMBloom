# LoomBloom

[Visit the live marketplace](https://loombloom-weaves.vercel.app) · [Browse the collection](https://loombloom-weaves.vercel.app/#customer)

LoomBloom connects customers and boutiques with handloom weavers. Explore sarees and dress materials, compare weave textures, preview a drape and work directly with a weaver on an order.

This branch adds private accounts. The walkthrough records orders and confirmations, but does not charge money, send email or arrange delivery.

## Getting started

Browse without an account, or choose **Create account** to register a username, display name and password. Each account has one role. Keep your credentials safe: there is no password reset yet.

| Account | What you can do |
| --- | --- |
| Customer | Browse, request a sample or customization, confirm an order and review it. |
| Weaver | Publish a collection, answer inquiries, quote a price and mark orders dispatched. |
| Boutique | Search by sourcing requirements, shortlist portfolios and request wholesale quotes. |

Published listings and weaver brands are public. Order history, messages and confirmations are visible to the participating accounts. Use separate browser profiles to try both sides of an order simultaneously.

## Complete a first order

1. Sign in as a customer. Choose a quantity in pieces for sarees or metres for dress material, then review the total and place the order.
2. Check the price and lead time. Select **Continue to payment**, choose a demo method and select **Simulate payment**.
3. Note the **LB-** reference and open **My orders** to revisit the confirmation.
4. After the weaver marks the order dispatched, choose **Confirm receipt** and leave a review.

For a two-person walkthrough, register a weaver, publish a listing in **Weaver Studio**, then open its shared link as a customer. Send a customization request if the weaver allows changes. The weaver replies in **Requests**, the customer accepts the quote and confirms checkout, and the weaver marks dispatch. The hosted catalogue routes 40 sarees to Sharadha Handlooms and 41 to Krish Handlooms. These sellers sign in to respond and dispatch; only unclaimed sample sellers offer simulated seller actions.

## Weaver video stories

Open **Weaver Studio → Video story** to preview and publish one public MP4, WebM or MOV clip (up to 4 MB). A new clip replaces your previous one. Choose **Remove story** to take it down. Customers see published videos under **From the loom**. The Sharadha Handlooms example is an illustrated sample.

## Weaver Studio → Ads

Choose one of your published products to preview, download or share a poster, video and caption. Ads use the listing photo, not an unrelated reference image. The Ads workspace is restricted to the signed-in weaver.

## Repository layout

| Folder | Contents |
| --- | --- |
| [assets](assets/) | Catalogue, fitting, mirror, drape, textures, stories and brand imagery |
| [js](js/) | Browser views, shared store, artwork and tracking |
| [scripts](scripts/) | Local preview, deployment and administrative tools |
| [scripts/training](scripts/training/) | Texture ranking and drape calibration |
| [notebooks](notebooks/) | GPU fitting experiments |
| [test](test/) and [e2e](e2e/) | API, desktop and mobile checks |

## Collection and fitting room

- Search by region, colour, price or fabric. Cotton, silk, silk-cotton and tussar are separate searches. Sort by **Material texture** or **Cost** (low to high).
- Texture sorting groups by declared fabric, then ranks scored examples within each group. The texture model trained on 2,283 cotton, mixed cotton and silk images and scored 57% on 163 held-out examples. It does not identify fibre content or override product labels. Mixed cotton is only a proxy for ranking silk-cotton. Unscored items keep their relative order within each group.
- The sample collection includes 70 generated designs across ten styles. These illustrate the catalogue rather than verified stock.
- **View HD texture** opens a representative material study, not a close-up of the exact item.
- Dress material opens as a stitched kurta illustration with an optional live mirror. No measurements are required. Orders are for unstitched fabric by the metre.
- **Virtual fitting room** offers live drape previews and alternative sarees by colour, fabric and price. Show your shoulders or tilt down to your hips or knees. If tracking loses you, choose upper or lower body and adjust the size and position. Camera frames stay in the browser on HTTPS or localhost. Fit and pattern placement are approximate.
- Photo rendering is separate from live tracking and requires consent before external processing. Use only images and media you have permission to share.

## Run locally

Use Node.js 24. From the application directory:

~~~powershell
npm ci
node server.mjs
~~~

Open [localhost:8020](http://localhost:8020). Set the PORT environment variable to change the HTTP port. Press Ctrl+C to stop the web server.

The default local PostgreSQL cluster uses port 55432. Its data and generated password are in the ignored .loom-data directory. Keep that directory private. Use LOOM_POSTGRES_URL for a separate PostgreSQL instance or LOOM_DATABASE for a SQLite test file.

### Phone preview

On a trusted private network, run `node scripts/phone.mjs` **instead of** the regular server. This starts localhost and an HTTPS preview on a private adapter. Open the printed HTTPS address from the same Wi-Fi. To choose an adapter, supply its private IPv4 address after the command. The script uses OpenSSL (included with Git for Windows) and creates a temporary self-signed certificate. Some phones require a trusted certificate for camera access. Use a trusted HTTPS origin if your browser blocks the camera.

For offline pose tracking, run `python scripts/cache-vision.py` once while online. To rebuild the catalogue texture scores, install Pillow, NumPy and scikit-learn and run `python scripts/training/train-texture.py "path/to/Fabric Classification.v2.zip"`.

## Storage and deployment

The Node.js API runs on Vercel with Neon PostgreSQL. The server accepts DATABASE_URL or POSTGRES_URL on Vercel. Account credentials are salted and hashed with scrypt; session cookies are HTTP-only and expire after seven days. The account marketplace starts with a clean sample catalogue, separate from legacy demo requests.

Orders and published listings persist on the server. Saved searches, shortlists and language preferences stay in the browser. The catalogue and inbox check for changes every 15 seconds while visible.

The deployment preparation script builds an allowlisted Vercel package under .loom-data/vercel-site. It excludes local credentials, databases and source datasets. Install the function dependencies in .vercel/output/functions/api.func before deploying the prebuilt package. Configure secrets through the hosting provider, never in browser scripts.

## Optional services

Copy [.env.example](.env.example) to the ignored local .env file and start with:

~~~powershell
node --env-file=.env server.mjs
~~~

- **Lyzr:** Set LYZR_API_KEY and the relevant agent IDs for listing drafts, campaigns, sourcing, styling and fitting assistance. The app provides local draft fallbacks. See [Lyzr agent API](https://docs.lyzr.ai/enterprise/api/agents/multimodal-chat).
- **Photo try-on:** The [hosted FASHN demo](https://huggingface.co/spaces/fashn-ai/fashn-vton-1-5) is subject to quota. HF_TOKEN is optional. For a CUDA server, configure FITTING_LOCAL_WEIGHTS and the Python settings in the environment example.
- **Video export:** Install FFmpeg on the rendering server or set FITTING_FFMPEG to its executable path.

## Tests

~~~powershell
npm test
npm run test:e2e
~~~

The browser tests use Chrome, an isolated in-memory database and port 8137. Set LOOM_E2E_CHANNEL to msedge to run with Microsoft Edge. The tests cover private checkout, account isolation, weaver publishing, buyer requests, language selection, collection search and fitting-room controls.
