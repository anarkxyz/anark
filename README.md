<p align="center"><img src="brand/profile.png" width="180" alt="ANARK"></p>

# ANARK

A hooded stranger stands in the middle of the market and reads the numbers out loud.

[anark.xyz](https://anark.xyz) | [@anarkxyz](https://x.com/anarkxyz)

## What is on the page

- **Inside the hood:** names of real coins as they launch, live, on six networks.
- **The numbers:** what a study of 15.2 million pump.fun coins found.
- **The wall:** about once an hour the site looks at the market, picks one number it can back up and complains about it.
- **The notes:** ten things nobody here says out loud. Each one can be posted from the page.
- **The coin:** address, market cap and 24-hour line, straight from public data. Hidden until `site/config.js` has an address.

It opens in the visitor's browser language. There are 14.

## How it works

`site/` is the whole website: plain HTML, CSS and JavaScript, no build step. Any static server will do.

`collector/` does the counting:

```sh
npm run wall       # listen for four minutes, write one line on the wall
npm run listen     # write down new coins as they are created
npm run check      # read what is left in each one after 60 minutes
npm run report     # rebuild site/data/record.json
npm test
```

`.github/workflows/publish.yml` runs the wall every hour and publishes the site. The numbers land in `site/data/wall.json`, the words are in `site/wall-text.js`.

## What the numbers mean

- **Coins and wallets** on the wall are counted only after their account is found on Solana. If the live stream drops, nothing is counted that hour.
- **Empty** means less than 1 SOL left in the bonding curve when we looked. That includes coins nobody ever bought. Coins priced in anything other than SOL are left out.
- **Names** made of slurs, links or our own name are never shown.

Sources: [PumpPortal](https://pumpportal.fun) for pump.fun launches, [GeckoTerminal](https://www.geckoterminal.com) for new pools and the 24-hour line, [Jupiter](https://jup.ag) for the coin's first hour, [DexScreener](https://dexscreener.com) after that, Solana itself for balances. The study is [Meme Coin Factories, arXiv 2609.10246](https://arxiv.org/html/2609.10246v1).

Nothing here holds a wallet or trades. If a number looks wrong, open an issue with the mint address.

## License

Code: MIT. Typeface: [Geologica](https://fonts.google.com/specimen/Geologica), OFL.
