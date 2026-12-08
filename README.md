# LoomBloom

LoomBloom is a Tech4Bharat / GAVS marketplace prototype for buying sarees and dress materials directly from weavers. The three fixed demo roles share synthetic listings, requests and orders in one local SQLite database.

## Run locally

From the repository root with **Node.js 24**:

```sh
node server.mjs
```

Open **http://localhost:8020** in Chrome or Edge. There is no install or build step. The server listens on loopback. The default database is `.loom-data/jury.sqlite`. Use `PORT` to override the port and `LOOM_DATABASE` to point at a separate file for a clean rehearsal. The previous SQLite database is still available at `.loom-data/marketplace.sqlite`.

- **Weaver Studio** starts as Sharada Handlooms. Create another demo brand or change its promotion style under Brand. The inbox groups the demo weavers’ requests, and Results counts recorded activity.
- **Customer Shop** supports text, photo colour matching, and filters. Save a query to revisit its matches in For You. Listing language switches translated product text. The red Ilkal saree supports customization and photo pins. The blue Gadwal saree has customization locked. Use Requests & Orders for samples, demo paid trials, and quoted orders.
- **Boutique Desk** extracts editable sourcing requirements. Use the built-in blue cotton example for an eligible Gadwal listing and alternatives that miss budget, capacity or delivery. Open the portfolio to see past work, shortlist, or request a sample or wholesale quote.

Use demo-cleared product media and anonymous text. Approved listings, attached media, and request history are accessible to anyone using these local demo roles. Browser-only use has local persistence subject to browser storage limits and a seeded portfolio example when server matching is unavailable.

## Optional Lyzr setup

Copy `.env.example` to the ignored local `.env` and configure an authorized Agent Studio API key. Enter agent IDs for any existing Listing, Campaign, Sourcing, and Style agents. Start with `node --env-file=.env server.mjs`. Credentials stay in Node. The server validates structured responses and falls back to local drafts on missing configuration, timeouts or invalid output. Consent controls cover transcript and sourcing requests. Campaign sends approved listing facts after publication. Style sends the selected occasion and allowed catalogue colours. [Chat request and response](https://docs.lyzr.ai/enterprise/api/agents/multimodal-chat)

To provision a missing agent, add the provider, model, and model credential ID authorized in the Lyzr workspace. Create and verify the Listing agent first. Repeat the command with `campaign`, `sourcing`, and `style` as credits allow.

```sh
node --env-file=.env scripts/lyzr-agents.mjs --create listing
node --env-file=.env scripts/lyzr-agents.mjs --check
```

Creation saves the new ID in the ignored `.env` and sets message storage off for the new agent. Verification sends synthetic examples and can use inference credits. It reports per-agent results without displaying credentials or model responses. If creation times out, check Agent Studio for the new agent before retrying. [Lyzr Create Agent API](https://docs.lyzr.ai/enterprise/api/agents/create)

| Status | Capability |
| --- | --- |
| Live locally | Approval-gated publication with playable media, SQLite persistence, server-side boutique matching, versioned specifications and quotes, poster PNG, caption/storyboard, promotional WebM where supported, and device share where supported. |
| Device-dependent | Browser dictation, read-aloud with a matching device voice, and the optional local camera overlay. Text instructions, sample transcripts and the mannequin remain available. Browser speech recognition may use the browser provider’s service. |
| Simulated | Synthetic roles and catalogue, reference clip made from an existing still, role-switched order chat, illustrative 3D colours and drape, checkout, dispatch, receipt, reviews and internet call rehearsal. The promotional WebM animates approved product imagery or a labeled demo reference. |
| Blocked for live use | Lyzr inference needs authorized credentials and agent IDs. Private multi-user messaging and calls need authenticated participant access, media authorization and WebRTC signaling. Real commerce and any automated social publication are outside the local demo. |

## 90-second judge script

1. **0–25 seconds.** Open Weaver Studio and start in **ಕನ್ನಡ**. Try dictation or tap **Use sample transcript**, attach demo media, and generate the editable listing. Show the written guidance if no Kannada voice is installed. Review the photo and playable clip, optionally add a story, and approve publication.
2. **25–58 seconds.** In Customer Shop, filter for **Karnataka** and open the red Ilkal listing. Open the weaver story, change the border swatch and rotate the mannequin. Send the spec. In Weaver → Requests, respond with ₹2,600 and 12 days. Switch to Customer → Requests & Orders to accept and complete demo checkout.
3. **58–90 seconds.** In Boutique Desk tap **Use example** and **Find eligible weavers**. Show the differences on the alternatives and open the Gadwal portfolio. Request a sample and show the request in the Weaver inbox. If there is time, mark the customer order as demo dispatched.

## Tests

Run the server tests with `npm test`. To install the test dependencies and run the Playwright journey on desktop and mobile:

```sh
npm ci
npm run test:e2e
```

The browser tests use installed Chrome by default. Set `LOOM_E2E_CHANNEL=msedge` to use installed Edge instead. The tests start their own server on port 8137 with an in-memory demo database and use a fresh browser context for each viewport. Failure screenshots and traces go to `.loom-data/playwright-results`.
