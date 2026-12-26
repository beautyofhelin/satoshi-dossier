# Satoshi Dossier

**An open evidence board on who wrote Bitcoin. No verdict, just sources.**

[Open the board](https://beautyofhelin.github.io/satoshi-dossier/)

![The board on a desktop screen](docs/desktop.png)

## What is on it

- **A clock you can turn.** 581 public messages by Satoshi (31 October 2008 to 13 December 2010), counted by hour. Slide from UTC−8 to UTC+2 and open any hour to read what was sent.
- **20 clues** about timing, spelling, the 0.1.0 source code, the Patoshi mining pattern and the record that followed. Each shows the exact words or code and what it does *not* prove.
- **Seven names** with evidence for and against, and a side-by-side view. Six are unproven. Craig Wright was ruled out by the High Court in *COPA v Wright* [2024] EWHC 1198 (Ch).
- **A timeline** from 2008 to 2026.

<img src="docs/phone.png" alt="The board on a phone" width="300">

## Where the numbers come from

Message times come from the [Satoshi Nakamoto Institute's open data](https://github.com/NakamotoInstitute/nakamotoinstitute.org/tree/3a32a35c1b56bc6792ad4d4099b331a4ad56bf39/server/data): 39 mailing-list e-mails and 542 forum posts. Quoted text from other people is removed before spelling is counted. You can rebuild the file yourself:

```
npm run corpus
```

What is **not** counted: private e-mails released by their recipients, code commits, and the single 2014 P2P Foundation reply. A send time is not proof of where someone lived or when they slept.

Code quotes come from `bitcoin-0.1.0.rar` as [published by the Institute](https://satoshi.nakamotoinstitute.org/code/).

## Add to it

Know something that belongs on the board, or see a card that is wrong? Read [CONTRIBUTING.md](CONTRIBUTING.md). Challenges are as welcome as new clues.

## Run it locally

```
npm run serve   # then open http://localhost:8000
npm test
```

No build step, no dependencies, no third-party requests.

## Licence

Code is MIT. Short quotations belong to their authors. Fonts: Inter and IBM Plex Mono under the SIL Open Font License (see `vendor/fonts`).

Please do not contact or harass anyone named here.
