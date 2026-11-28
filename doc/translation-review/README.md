# Translation proof sheets

The Swahili, Tagalog and Yoruba text has not been reviewed by a native speaker. These sheets are for that review.

| Language | Sheet |
|---|---|
| Swahili | [sw.csv](sw.csv) |
| Tagalog | [tl.csv](tl.csv) |
| Yoruba | [yo.csv](yo.csv) |

Each has 458 strings. The 89 added since 2.11.1 come first, so start there if time is short.

## For the reviewer

1. Open the sheet in Excel, LibreOffice or Google Sheets (it is UTF-8).
2. Compare **current_translation** with **english**.
3. If a string is wrong or sounds unnatural, write the better text in **correction**. Leave it empty if the current text is fine. Use **comment** for questions.
4. Keep words in braces such as `{count}` exactly as they are; HymnFlow fills them in.
5. Keep it short: most strings are button labels.
6. Send the file back, or attach it to an [issue](https://github.com/ebena107/HymnFlow/issues).

## For the maintainer

Copy accepted corrections into `public/i18n/<lang>.json`, run `python scripts/combine_translations.py`, then `npm test`. The sheets are a snapshot: see [TRANSLATING.md](../TRANSLATING.md).
