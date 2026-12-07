# Vector (Simulation)

Paper memecoin trading for Solana. Discover includes a snapshot of recent Pump.fun launches. Token names, symbols, mint addresses, launch times, and thumbnail artwork come from Pump.fun. Charts, prices, order flow, holder metrics, and SOL balances are simulated.

## Run locally

Open `index.html` in a browser, or serve the folder with `python -m http.server 8000` and open `http://localhost:8000`. The app has no build step, API keys, server dependency, or on-chain transactions. Preferences and paper trades are saved in the current browser.

## Launches and God Mode

**Launches** releases coins from the bundled Pump.fun catalog into a new simulated market roughly every 14 seconds while the tab is active. You can pause or resume the feed. These are new launches in the simulator, and the original Pump.fun launch dates are catalog metadata.

Open the profile avatar and enable **God Mode** to override the profit ratio for new paper buys. Filled buys start a simulated rally and temporary volume surge. The portfolio tracks virtual balance, realized and unrealized P&L, fills, and deposits.

## Publish on GitHub Pages

1. Unzip the download. Add its contents to the repository root, including `icons/` and `token-catalog.js`. You can use the GitHub web uploader or commit with GitHub Desktop.
2. Commit and push to `main`.
3. Open the repository’s **Settings → Pages**. Select **Deploy from a branch**, then **main** and **/(root)**. Save the setup.

See the [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Token artwork

This snapshot contains 1,100 distinct launches with verified thumbnails, created between 2026-12-05 14:02 UTC and 2026-12-07 02:06 UTC. The catalog was assembled from recent results for a range of Pump.fun search terms. It works without live API calls. Each sprite sheet in `icons/catalog-*.webp` contains up to 256 thumbnails in 16 columns and 16 rows. The index of an entry in `token-catalog.js` selects its sheet and cell. The project bundles the Solana logo supplied from [PNGAll](https://www.pngall.com/wp-content/uploads/10/Solana-Crypto-Logo-PNG.png).
