---
name: ship-live
description: Take a website repo all the way live and leave it in a state other people and agents can run. Use when someone says "push it live", "put it on GitHub Pages", "ship this site", "make the repo proper" or asks for a README, screenshots or docs for a site repo. Covers repo layout, checks, automatic deploys, proof that the live site matches, a screenshot gallery, README.md, AGENTS.md and CONTRIBUTING.md.
---

# Ship it live, completely

"Push it live" means all of this, in one go, without being asked for each part:

1. The code is on the default branch.
2. The public address works, and you opened it.
3. The next push goes live by itself.
4. Someone who has never seen the repo can run it, change it and fix it.

A link that works today but needs you tomorrow isn't finished.

## 1. Look before you publish

A public repo shows its whole history. Before pushing, check the files and the history for:

- keys, tokens, passwords, `.env` files, personal emails and phone numbers that aren't meant for the public
- prices, contracts, client names, meeting notes, competitor research
- fonts, photos and logos: is there a licence, and is it in the repo?
- working notes sitting inside the folder that gets served

Tell the owner what you found. If the repo is private and they asked for a public site, say plainly that the site will be public.

## 2. Give every folder one job

| Folder | Holds |
| --- | --- |
| `site/` (or `apps/<name>/`) | Only what visitors download |
| `render/`, `scripts/` | What makes the assets |
| `tests/` | The checks and the screenshot maker |
| `docs/` | How it works, and `docs/screens/` |
| `.claude/skills/` | Skills like this one |

Move with `git mv`, then search for every old path. Don't restructure a repo that already has a clear layout.

## 3. Write one check that behaves like a visitor

One command, under two minutes, exits 1 on failure. It should:

- open every page, and fail on script errors and missing files
- try sizes from 320 px to 1920 px, and fail if anything runs off the side
- click the main things: menu, forms, the button that makes money
- find dead links
- turn animations off and confirm that nothing moves

Break something on purpose once and see it fail. A check that has never failed proves nothing.

## 4. Make it go live by itself

Copy `templates/live.yml` to `.github/workflows/` and set the folder and address. On every push it runs the check, copies the folder to `gh-pages`, and compares every live file with the repo.

- `scripts/deploy-pages.sh <folder>` adds one commit to `gh-pages`. No force-push.
- `scripts/verify-live.mjs <folder> <url>` waits for the host, then compares every file.

Good to know:

- Pushing a `gh-pages` branch to a public repo usually switches Pages on. If it doesn't: Settings, Pages, Deploy from a branch, `gh-pages`, `/ (root)`.
- Pages rebuilds by itself after the push. Don't also ask for a rebuild: the two cancel each other.
- The site sits at `/<repo>/`, so every path must be relative.
- Add an empty `.nojekyll`, or files starting with `_` go missing.
- Add a `404.html`, a title, a description and a 1200×630 share picture with a full `https://` address.
- Your own domain: Settings, Pages, Custom domain, then the DNS records. The owner has to do this part.

## 5. Take the pictures

Screenshots come from a script, so they can be retaken after any change. Take:

- every page at desktop and phone size
- every state of anything interactive
- one short moving picture of the best moment, for the top of the README

Look at them before you commit. Half-loaded pictures and blank frames are the usual fault. Keep each under about 200 KB and generate the gallery page from the same script.

## 6. Write three files for three readers

**README.md, for someone deciding whether to care.** 1,000 to 2,000 words with plenty of pictures. In this order: what it is, the live link, moving picture, run it in a minute, "I want to change X, open Y", how it goes live, what it takes to keep it going, and whose third-party work is in it.

**AGENTS.md, for a coding agent.** Under 100 lines, because it's read on every task. Commands, where things are, what "done" means, rules, and the traps you fell into yourself. Point `CLAUDE.md` at it with one line: `@AGENTS.md`. Leave out anything the agent can see by opening the code.

**CONTRIBUTING.md, for a person who wants to change something.** Start with the smallest job, fixing a sentence in the browser. Then what gets a yes, what gets a no, and how to undo a bad release.

Write down each fact once and link to it from elsewhere. Run every command you print.

## 7. Fill in the About box, and leave no credits

Every repo, every time:

- **About, description:** one line written for this repo alone. Say what it is and what's odd or good about it. Never reuse a line from another repo, and rewrite it when the site changes.
- **About, website:** the GitHub Pages address, so the live version is one click away.
- **README, near the top:** `**Hosted version:** <address>`. If there is a public copy on Claude showing the same design, add `**Cloud artifact version:** <address>`. Don't link a private or outdated copy.
- **No credits for the agent.** No "made with" lines, badges, commit trailers, pull request footers or agent names as the commit author. The repo belongs to its owner.
- **Keep other people's credits.** Licences, `THIRD-PARTY.md` and names of artists stay.

An agent may not be allowed to change the About box. If so, give the owner this to run:

```bash
gh repo edit OWNER/REPO --description "One line about this repo" --homepage "https://OWNER.github.io/REPO/"
```

## 8. Prove it, then say it

- The workflow run is green. Open it and look.
- `verify-live.mjs` says every file matches.
- You opened the public address in a browser and looked at a picture of it.
- Every link and picture in the README works on GitHub.

Then tell the owner, briefly: the address, what's public now, how updates happen, what only they can do, and what you didn't test.
