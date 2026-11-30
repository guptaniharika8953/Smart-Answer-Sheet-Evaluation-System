# Answer Sheet Evaluator (Java)

Upload photos of student answer sheets, enter an answer key, and get marks with question-wise feedback.
A small Java server (JDK only, no libraries to install) serves the web page and sends each sheet to the Claude API.

## What you need

1. **Java 11 or newer** (Java 17 or 21 is a good choice). Check with `java -version`.
2. **VS Code** with the **Extension Pack for Java** (Microsoft).
3. **A Claude API key** from https://console.anthropic.com (API usage is billed separately from a Claude.ai chat plan).

## Set your API key (pick one)

**Option A: file (simplest).** Create a file named `api-key.txt` in this folder and paste the key on one line.
It is already listed in `.gitignore`, so it will not be committed.

**Option B: environment variable.** Set `ANTHROPIC_API_KEY` before starting VS Code.
- Windows (PowerShell): `setx ANTHROPIC_API_KEY "your-key"` then restart VS Code.
- macOS/Linux: `export ANTHROPIC_API_KEY="your-key"` in the terminal, then start VS Code from it with `code .`

## Run it in VS Code

1. Unzip the project and open the folder: **File > Open Folder** and choose `answer-sheet-evaluator-java`.
2. Open `src/App.java`.
3. Click **Run** above `public static void main`, or press **F5** and choose "Run Answer Sheet Evaluator".
4. When the terminal prints `Open http://localhost:8080`, open that address in your browser.

### Or run from a terminal

```
cd answer-sheet-evaluator-java
java src/App.java
```

To use another port: `PORT=9000 java src/App.java` (macOS/Linux) or set `PORT` in PowerShell first.

## How to use

1. **Answer key:** edit the example questions, expected answers and marks.
2. **Upload:** drop one image per student. Flat, well-lit photos read best.
3. **Evaluate sheets:** each sheet takes about half a minute.
4. Open a sheet to check or change any mark, then **Export CSV**.

## Project layout

```
src/App.java        Java server (static files, /api/status, /api/evaluate)
web/index.html      Page
web/style.css       Light purple and beige theme
web/app.js          Answer key, upload, results, CSV export
.vscode/launch.json VS Code run configuration
```

## Notes

- The server listens on `localhost` only, and your API key stays on the server. It is never sent to the browser.
- Photos are shrunk to 1600 pixels in the browser before they are sent.
- The model is set by `MODEL` at the top of `web/app.js` (currently `claude-sonnet-5-5`).
- AI marking is a first pass. Always review marks, especially any marked illegible or missing, before sharing them.
