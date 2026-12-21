# DLP Deck • existing local application

Use the project's virtual environment. The unit suite includes local HTTP downloads. Check for skipped FFmpeg scenarios. Never use personal cookies, live media, the user's output directory or the default server port in automated QA. Review existing edits before starting.

| Change | Read together | Focused check |
| --- | --- | --- |
| Analysis or recovery | dlp_deck/analysis/probe.py, recovery/classify.py and engine.py under dlp_deck, static/js/features/analysis.js | recovery |
| Queue or resume | dlp_deck/downloads/job.py, actions.py and partial_files.py, static/js/features/queue.js | resume |
| Server lifecycle | localserver.py, dlp_deck/main.py, static/js/features/server-link.js | unit |

## Pilot acceptance • resume a download

1. Reuse SlowFile from tests/test_partial_files.py with a generated MP4. Isolate DLP_DECK_DATA_DIR and output_dir in a temporary directory, disable auto_cookies and auto_update in config.json. Launch server.py --no-browser --port with a free loopback port.
2. In the UI start the local URL and wait until bytes arrive. Close the last tab and wait for server exit. Reopen on the same isolated data and check the interrupted card, saved bytes and accessible Resume action.
3. Resume once. Check a positive Range offset on the fixture server, exactly one playable final file, no duplicate suffix, no pending record or leftover job directory. Verify the French and English labels.
4. Repeat with Discard. Check only that job's partial files disappear. Stop the test server and clean up its temporary data.
5. Keep evidence for each assertion. Existing Python tests cover separate parts of this scenario. The full browser journey remains manual until automated.

## Example ticket • DLP-1 (illustrative only)

Keep the queue active while recovery is running. During retrying and updating, the same URL and mode cannot start twice, cancellation stays available and the last-tab interruption remains recoverable. Verify both backend busy() and the card state. Never create this example in the real backlog automatically.
