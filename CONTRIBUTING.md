# Contributing

The board gets better when people check it. Two ways in:

**No code:** use [Add evidence](https://beautyofhelin.github.io/satoshi-dossier/#submit) on the site, or open an issue with one of the two forms.

**Pull request, in three steps:**

1. Edit the right file in `data/`: `clues.json`, `suspects.json` or `timeline.json`. The site's **Copy JSON** button writes a clue for you. To challenge a card, add an entry to its `challenges` list:
   ```json
   "challenges": [
     { "title": "Short title", "summary": "Why this card is weak.", "source": { "label": "Where", "url": "https://…" } }
   ]
   ```
2. Run `npm test`.
3. Open the pull request and say in one line what changed.

## House rules

- Link the primary source. If only a secondary one exists, say so in the label.
- Quote exactly, typos included.
- Say what the clue does **not** prove.
- No accusations, private addresses, leaked documents or anything about family members beyond what they have said publicly.
- Nobody is "confirmed" without proof that can be checked, such as a signature from a known early key.
