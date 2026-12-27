# One window for every AI

A single chat window on top of AI Wallet and the AI Connect SDK. If the answering account runs out of allowance, the page switches to the other available source, says so in the chat, and re-asks the same question.

## Run
1. Install AI Wallet (Chrome Web Store or Firefox Add-ons) and connect at least one AI account.
2. `npx @tensorpass/aiconnect site-key localhost` (sign-in needed), then `cp .env.example .env.local` and paste the key. The key is optional, but without it there are no free answers and no TensorPass sign-in.
3. `npm install && npm run dev`, open http://localhost:5173. Restart `npm run dev` after editing `.env.local`.

## Test the fallback
- Real: connect the wallet AND sign in to a web account (the "Connect your AI" window offers OpenRouter / TensorPass plan), use a source with a tiny balance, keep asking.
- Demo: open "Demo controls", tick "Simulate a limit", ask a question. The current source is marked spent and the next one answers.

## Structure
`src/main.tsx` creates the client once and renders the provider (or finishes sign-in on `/callback`). `src/App.tsx` holds the chat, the sources rail and the fallback logic. Fallback is triggered by the SDK's `refusal` codes, not by guessing error text.

## Deploy (Vercel or Netlify)
1. Push this folder to a GitHub repository (`.env.local` is git-ignored).
2. Import the repo in Vercel or Netlify. Build command `npm run build`, output directory `dist`. `vercel.json` and `public/_redirects` route `/callback` to the app, which the web sign-in needs.
3. Create a site key for the deployed domain: `npx @tensorpass/aiconnect site-key your-app.vercel.app`. Add it to the host as the environment variable `VITE_TENSORPASS_SITE_KEY` and redeploy (Vite reads it at build time). The localhost key will not work on the public domain.
4. Optional, for TensorPass's Explore list: publish `tensorpass-key=<your key>` at `/.well-known/tensorpass-site.txt` (put it in `public/.well-known/`).
5. Test on the public URL with AI Wallet installed, including a web sign-in through `/callback`.
