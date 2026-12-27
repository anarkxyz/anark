# ANARK

A hooded stranger standing in the middle of the market, reading the numbers out loud.

`site/` is the whole website: plain HTML, CSS and JavaScript, no build step. Serve it with any static server. It opens in the visitor's browser language (14 languages, listed in `site/i18n.js`).

`collector/` made the one-hour check quoted on the site:

```sh
npm run listen     # write down new coins as they are created
npm run check      # read what is left in each one after 60 minutes
npm run report     # rebuild site/data/record.json
npm test
```

"Empty" means less than 1 SOL left in the bonding curve at the time of the check. That includes coins nobody ever bought.

The live names come from the public PumpPortal stream (pump.fun) and GeckoTerminal's new pools (Base, BNB Chain, Robinhood Chain, Ethereum, Ink). Balances are read from Solana, through a public RPC or your own (`SOLANA_RPC`). Nothing here holds a wallet or trades.

Study figures: [Meme Coin Factories, arXiv 2609.10246](https://arxiv.org/html/2609.10246v1). Typeface: [Geologica](https://fonts.google.com/specimen/Geologica) (OFL). Code: MIT.
