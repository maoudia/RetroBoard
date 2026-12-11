## report
Everything about the board in front of you leaves through one door, the **Export** button. The retro report is one of its destinations: key figures, the podium of the most voted ideas, the ideas by column and the actions. It downloads as **one self-contained HTML file** that opens offline; with a passphrase, the file asks for it before showing anything.

## preview
Every file you save is shown first as you will receive it: the report and the Confluence HTML in an isolated frame, Markdown rendered, CSV and TSV as a table, JSON folded. The file name and size are shown; **Save** writes exactly what you see, **Back** returns to the destinations without saving anything.

## destinations
In advanced mode the same dialog also writes a **SQLite database** (in Files), a Markdown or JSON file for a **git repository** with the commands that commit it (nothing is pushed by the page and no token is asked for), and a **backup** to keep in your drive folder: the encrypted board file, which restores the board into the same link, or a JSON copy. **Actions only** filters every destination except Jira (which is already actions) and the backup (the whole board). A **passphrase** of at least 12 characters encrypts the files you save, never what you copy; open such a file again in your profile, **My data**. Files are named after the board and the day.

Your own things leave from your profile instead, under **My data**: the settings file, your teams, your library and the vault file.

## slack
The Slack summary is copied in one click. In advanced mode you can also post it straight to a channel: paste the URL of an incoming webhook from your Slack workspace. That URL stays **on this device** (never sent to the board, to the other participants or to the relay, and left out of the settings file); "Forget the URL" erases it. If Slack cannot be reached, copy the summary and paste it instead.
