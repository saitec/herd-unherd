# Changing something

## Fix a sentence

Open [`site/index.html`](site/index.html) on GitHub, press the pencil, change the words, commit to `main`. It's live a few minutes later, once the check passes.

## Change more than a sentence

1. Make a branch.
2. `npm run dev`, and look at it at phone width too.
3. `npm install`, `npx playwright install chromium`, `npm run check`.
4. Open a pull request with a picture of what changed.
5. Green tick: it merges itself if you can push to this repo, and goes live. Not ready? Open it as a draft.

## What gets a yes

- Fewer words.
- Anything that makes it run smoother on an ordinary phone.
- One strange detail that rewards a second look.

## What gets a no

- Scores, levels or lives. It's a walk.
- Social links, newsletter forms, cookie banners, trackers.
- Models, pictures or sounds without a licence that allows commercial use.

## Undo a bad release

Revert the commit on `main` with GitHub's Revert button or `git revert`. The old version goes live by itself.
