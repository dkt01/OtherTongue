# Breached-password list

`breached-passwords.txt` is the list that sign-up uses to refuse a weak password ([sign-in spec](../../../docs/specs/auth.md) section 3.5). The API includes it at build time (`include_str!`), so the image needs no extra file.

## Source and licence

| Item | Value |
|---|---|
| Source | `Passwords/Common-Credentials/Pwdb_top-100000.txt` in the SecLists project (<https://github.com/danielmiessler/SecLists>). The 100,000 most common passwords of a public password database. |
| Version | Commit `12274c98fdebe98c7a7284914436a472ed469aed` of SecLists (the last change of this file, 2025-03-22). SHA-256 of the source file: `07f876a616f08fb2cc5c3e0ce04e4a6d1123380580472b0997baebc4e8226977`. |
| Licence | MIT, copyright Daniel Miessler and the SecLists contributors (<https://github.com/danielmiessler/SecLists/blob/master/LICENSE>). The project licence is BSD-3-Clause, and MIT is compatible with it. |
| Chosen by | The human, question S2 of the sign-in spec (bead OtherTongue-uei.74): a public list of the most common passwords with a permissive licence. |
| Licence check | `legal-privacy` checks the licence before the merge of bead OtherTongue-uei.36. |

The list holds passwords, not accounts or people: it has no email address and no username. Every entry is a password that many people have used.

## Format

One entry on each line. Each entry has 12 code points or more, and is in lowercase NFKC form. Shorter entries cannot match, because a password has 12 code points or more ([sign-in spec](../../../docs/specs/auth.md) section 3.2, rule 3). The file is sorted and has no duplicate. A test in `src/auth/password.rs` checks the form of each entry.

The API checks `lowercase(NFKC(password))` against the list. A password in any case, or in a full-width form, matches.

## Rebuild

Download the source file at the commit above, then run:

```bash
node apps/api/data/build-breached-passwords.mjs Pwdb_top-100000.txt
```

To use a newer version of the source, change the commit, the SHA-256 and the licence line in this file in the same change, and ask `legal-privacy` to check them.
