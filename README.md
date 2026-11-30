# Answer Sheet Evaluator (Java)

An AI-powered answer sheet evaluation application that allows users to upload photos of student answer sheets, provide an answer key, and automatically generate marks with question-wise feedback.

The application uses a lightweight Java server (JDK only, no additional Java libraries required) to serve the web interface and communicate with the Claude API for answer evaluation.

## 🚀 Features

- **Answer Key Management:** Add or edit questions, expected answers, and marks.
- **Answer Sheet Upload:** Upload student answer sheet images.
- **AI-Powered Evaluation:** Evaluate answers using the Claude API.
- **Automatic Marking:** Generate marks for individual questions.
- **Question-wise Feedback:** View feedback for each evaluated answer.
- **Manual Review:** Check or modify marks after evaluation.
- **CSV Export:** Export evaluation results for further use.
- **Lightweight Java Server:** Runs using the Java JDK without additional Java libraries.

## 🛠️ Technologies Used

- Java 11 or newer
- HTML5
- CSS3
- JavaScript
- Claude API (Anthropic)

## 📋 Prerequisites

Before running the application, ensure you have:

1. **Java 11 or newer** (Java 17 or 21 recommended).
2. **Visual Studio Code** with Microsoft's Extension Pack for Java.
3. **Anthropic API Key** from the [Anthropic Console](https://console.anthropic.com).

**Note:** Claude API usage is billed separately and is not included with a Claude.ai chat subscription.

## 🔑 API Key Configuration

Choose either of the following methods.

### Option A: Using `api-key.txt`

1. Create a file named `api-key.txt` in the project root directory.
2. Paste your Anthropic API key on a single line.
3. Save the file.

The file is already included in `.gitignore`, so your API key will not be committed to GitHub.

### Option B: Using an Environment Variable

**Windows PowerShell:**

```powershell
setx ANTHROPIC_API_KEY "your-api-key"
```

Restart VS Code after setting the variable.

**macOS/Linux:**

```bash
export ANTHROPIC_API_KEY="your-api-key"
```

Start VS Code from the same terminal.

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/guptaniharika8953/Smart-Answer-Sheet-Evaluation-System.git
```

### 2. Open the Project

Extract the project ZIP file if necessary, then open the project folder in VS Code:

**File → Open Folder → answer-sheet-evaluator-java**

### 3. Run the Application

Open:

```text
src/App.java
```

Click **Run** above the `main()` method, or press **F5** and select:

```text
Run Answer Sheet Evaluator
```

### 4. Access the Application

When the terminal displays:

```text
Open http://localhost:8080
```

Open the address in your browser.

### Alternative: Run Using Terminal

Navigate to the project directory:

```bash
cd answer-sheet-evaluator-java
```

Run:

```bash
java src/App.java
```

To use a different port:

```bash
PORT=9000 java src/App.java
```

On Windows PowerShell, set the `PORT` environment variable before starting the application.

## 📖 How to Use

1. **Configure the Answer Key:** Edit the sample questions, expected answers, and marks.
2. **Upload Answer Sheets:** Upload or drag and drop one image per student.
3. **Evaluate Answer Sheets:** Start the evaluation process. Each sheet typically takes around 30 seconds.
4. **Review Results:** Open an evaluated sheet to view question-wise feedback and marks.
5. **Modify Marks:** Manually correct marks whenever required.
6. **Export Results:** Download the evaluation results in CSV format.

## 📁 Project Structure

```text
answer-sheet-evaluator-java/
│
├── src/
│   └── App.java
│
├── web/
│   ├── index.html
│   ├── style.css
│   └── app.js
│
├── .vscode/
│   └── launch.json
│
├── .gitignore
└── README.md
```

## 🔒 Security and Important Notes

- The Java server listens on `localhost` only.
- The Anthropic API key remains on the server and is never sent to the browser.
- Uploaded images are resized to a maximum of 1600 pixels in the browser before being sent for evaluation.
- The AI model is configured through the `MODEL` variable at the top of `web/app.js`.
- The currently configured model is `claude-sonnet-5-5`.
- AI-generated marks should always be reviewed manually, particularly for answers marked illegible or missing.

## 🔮 Future Enhancements

- Student-wise performance tracking.
- Faculty dashboard and student management.
- Database integration for storing evaluation records.
- Downloadable detailed evaluation reports.
- Improved accuracy through advanced AI evaluation techniques.
- Support for additional answer sheet formats.

## 👩‍💻 Project Team

| Name | Roll Number |
|---|---|
| Niharika Gupta | 2401330100233 |
| Om Singh | 2401330100240 |
| Medhavi | 2401330100218 |

**Faculty Guide:** Mr. Ibrar Ahmed  
**Subject Code:** BCSE0556

---

**Project:** Answer Sheet Evaluator (Java)  
**Purpose:** Academic Project
