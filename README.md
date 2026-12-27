# Skopos

A live globe of conflicts, alliances and world news. This repository holds the website: the front page, Skopos for the browser, and the job that collects headlines. The Windows installer is under Releases.

- `site/` is the website. `site/app/` is Skopos in the browser.
- `collect/` reads each news outlet's own public feed and opens new stories to see where they happened. It keeps only the headline, link, outlet, time and place, and follows each site's robots.txt.
- `.github/workflows/site.yml` publishes everything, and refreshes the headlines about every 15 minutes. GitHub pauses it after 60 days without a change to the repository; one click under Actions starts it again.

Skopos is a personal, non-commercial project. The map and headlines can be late or wrong. Credits and licenses are listed in the app under Sources, Credits and privacy.
